/* Smoky Tales server. No packages to install: Node 20 or newer is enough. */
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const { createCore, Fail } = require('./docs/core.js');
const seed = require('./docs/seed.js');

/* ---------- settings ---------- */
const envFile = path.join(__dirname, '.env');
if (fs.existsSync(envFile) && !process.env.NO_ENV_FILE) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^(["'])(.*)\1$/, '$2');
  }
}
const E = process.env;
const PORT = E.PORT || 3000;
const BASE_URL = (E.BASE_URL || E.RENDER_EXTERNAL_URL || `http://localhost:${PORT}`).replace(/\/$/, '');
const DATA = path.resolve(E.DATA_DIR || path.join(__dirname, 'data'));
const STATIC = path.join(__dirname, 'docs');
const sandbox = (E.SQUARE_ENV || 'sandbox') !== 'production';
const SQUARE = E.SQUARE_API_BASE || (sandbox ? 'https://connect.squareupsandbox.com' : 'https://connect.squareup.com');
const SCOPES = 'MERCHANT_PROFILE_READ PAYMENTS_READ PAYMENTS_WRITE DEVICE_CREDENTIAL_MANAGEMENT';

if ((E.ADMIN_PASSWORD || '').length < 10) stop('Set ADMIN_PASSWORD in .env (10 characters or more).');
if ((E.APP_SECRET || '').length < 32) stop('Set APP_SECRET in .env (32 characters or more). It protects the saved Square login.');
function stop(msg) { console.error(msg + ' See README.md.'); process.exit(1); }

/* ---------- storage: one JSON file, replaced whole on every save ---------- */
fs.mkdirSync(path.join(DATA, 'img'), { recursive: true });
const shopFile = path.join(DATA, 'shop.json'), squareFile = path.join(DATA, 'square.json');
const write = (file, value) => {
  fs.writeFileSync(file + '.tmp', JSON.stringify(value), { mode: 0o600 });
  fs.renameSync(file + '.tmp', file);
};
const state = fs.existsSync(shopFile) ? JSON.parse(fs.readFileSync(shopFile, 'utf8')) : seed();
for (const o of state.orders) {                             // tidy up if the server stopped mid-payment
  if (o.terminalId === 'starting') { o.terminalId = ''; o.tries--; }
  if (o.payment === 'processing') o.payment = 'check';
}
const core = createCore(state, () => write(shopFile, state));

/* The Square login is encrypted on disk */
const KEY = crypto.scryptSync(E.APP_SECRET, 'smoky-tales-square', 32);
let sq = null;
function saveSquare(v) {
  sq = v;
  if (!v) return fs.rmSync(squareFile, { force: true });
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', KEY, iv);
  const body = Buffer.concat([c.update(JSON.stringify(v), 'utf8'), c.final()]);
  write(squareFile, { iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), body: body.toString('base64') });
}
if (fs.existsSync(squareFile)) {
  try {
    const f = JSON.parse(fs.readFileSync(squareFile, 'utf8')), b = s => Buffer.from(s, 'base64');
    const d = crypto.createDecipheriv('aes-256-gcm', KEY, b(f.iv));
    d.setAuthTag(b(f.tag));
    sq = JSON.parse(Buffer.concat([d.update(b(f.body)), d.final()]).toString('utf8'));
  } catch { console.error('The saved Square login could not be read (was APP_SECRET changed?). Connect Square again in Admin.'); }
}

/* ---------- Square ---------- */
const configured = () => !!(E.SQUARE_APP_ID && E.SQUARE_APP_SECRET);
async function squareCall(method, url, body, auth) {
  const headers = { 'Square-Version': '2025-01-23', 'Content-Type': 'application/json' };
  if (auth) headers.Authorization = auth;
  let r;
  try { r = await fetch(SQUARE + url, { method, headers, body: body && JSON.stringify(body), signal: AbortSignal.timeout(25000) }); }
  catch { throw Object.assign(new Fail('Square did not answer. Check the order in Square before trying again.', 502), { unknown: true }); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const e = j.errors?.[0];
    throw Object.assign(new Fail(e?.detail || j.message || 'Square refused the request', r.status >= 500 ? 502 : 402), { unknown: r.status >= 500 });
  }
  return j;
}
const tokenCall = extra => squareCall('POST', '/oauth2/token', { client_id: E.SQUARE_APP_ID, client_secret: E.SQUARE_APP_SECRET, ...extra });
let refreshing = null;
async function square(method, url, body) {
  if (!sq) throw new Fail('Connect Square in Admin first', 409);
  if (new Date(sq.expires) - Date.now() < 22 * 864e5) {      // logins last 30 days; renew after about 8
    refreshing ||= tokenCall({ grant_type: 'refresh_token', refresh_token: sq.refresh })
      .then(t => { if (sq) saveSquare({ ...sq, access: t.access_token, refresh: t.refresh_token || sq.refresh, expires: t.expires_at }); })
      .finally(() => { refreshing = null; });
    try { await refreshing; } catch (e) { if (new Date(sq?.expires) < Date.now()) throw new Fail('The Square login expired. Connect again in Admin.', 409); }
  }
  if (!sq) throw new Fail('Connect Square in Admin first', 409);
  return squareCall(method, url, body, 'Bearer ' + sq.access);
}
const squareStatus = () => ({
  configured: configured(), connected: !!sq, sandbox, merchant: sq?.merchant || '', locations: sq?.locations || [],
  locationId: sq?.locationId || '', terminal: !!sq?.deviceId, pairing: sq?.pairing?.code || ''
});

async function payOnline(b) {
  if (!sq) throw new Fail('Card payment is not set up yet. Choose pay at the counter.', 409);
  if (typeof b.sourceId !== 'string' || !b.sourceId) throw new Fail('Enter your card details');
  const { order: o, repeat } = core.placeOrder(b, true);
  if (repeat) return core.publicOrder(o);                    // same tap sent twice: never charge twice
  try {
    const { payment } = await square('POST', '/v2/payments', {
      source_id: b.sourceId, idempotency_key: o.id, location_id: sq.locationId,
      amount_money: { amount: o.total, currency: 'USD' }, reference_id: String(o.no), note: `${state.shop.name} order ${o.no}`.slice(0, 500)
    });
    if (payment.status !== 'COMPLETED') throw Object.assign(new Fail('Payment is still being checked', 502), { unknown: true });
    o.payment = 'paid'; o.method = 'online card'; o.paymentId = payment.id;
    core.save();
  } catch (e) {
    if (!e.unknown) { core.dropOrder(o); throw new Fail(`Card not accepted: ${e.message}`, 402); }
    o.payment = 'check'; core.save();                        // may or may not have gone through: staff look it up
  }
  return core.publicOrder(o);
}

/* Counter payment: the amount appears on the shop's Square Terminal and the customer taps or dips */
async function chargeTerminal(oid) {
  const o = core.order(oid);
  if (!sq?.deviceId) throw new Fail('Pair a Square Terminal first', 409);
  if (o.status === 'cancelled') throw new Fail('That order was cancelled');
  if (o.payment !== 'unpaid') throw new Fail('This order is not waiting for payment');
  if (o.restricted && !o.idChecked) throw new Fail('Check ID before taking payment');
  if (o.terminalId) return o;
  o.terminalId = 'starting'; o.tries = (o.tries || 0) + 1; core.save();
  try {
    const { checkout } = await square('POST', '/v2/terminals/checkouts', {
      idempotency_key: `${o.id}-${o.tries}`,
      checkout: { amount_money: { amount: o.total, currency: 'USD' }, reference_id: String(o.no), note: `Order ${o.no}`, device_options: { device_id: sq.deviceId } }
    });
    o.terminalId = checkout.id;
  } catch (e) {
    if (e.unknown) o.tries--;                                // retry reuses the same key, so Square cannot open two
    o.terminalId = ''; core.save(); throw e;
  }
  core.save();
  return o;
}
async function terminalStatus(oid, cancel) {
  const o = core.order(oid);
  if (!o.terminalId || o.terminalId === 'starting') return o;
  const { checkout } = await square(cancel ? 'POST' : 'GET', `/v2/terminals/checkouts/${encodeURIComponent(o.terminalId)}${cancel ? '/cancel' : ''}`);
  if (checkout.status === 'COMPLETED') { o.payment = 'paid'; o.method = 'Square Terminal'; o.paymentId = checkout.payment_ids?.[0]; o.terminalId = ''; }
  if (checkout.status === 'CANCELED') o.terminalId = '';
  core.save();
  return o;
}

async function squareAdmin(method, p, b) {
  switch (`${method} ${p}`) {
    case 'GET /admin/square': return squareStatus();
    case 'POST /admin/square/location':
      if (!sq?.locations.some(l => l.id === b.id)) throw new Fail('Pick one of your Square locations');
      saveSquare({ ...sq, locationId: b.id, deviceId: '', pairing: null }); return squareStatus();
    case 'POST /admin/square/pair': {
      const { device_code: d } = await square('POST', '/v2/devices/codes', {
        idempotency_key: crypto.randomUUID(), device_code: { name: 'Smoky Tales counter', product_type: 'TERMINAL_API', location_id: sq?.locationId }
      });
      saveSquare({ ...sq, pairing: { id: d.id, code: d.code } }); return squareStatus();
    }
    case 'POST /admin/square/pair-check':
      if (sq?.pairing) {
        const { device_code: d } = await square('GET', `/v2/devices/codes/${encodeURIComponent(sq.pairing.id)}`);
        if (d.status === 'PAIRED') saveSquare({ ...sq, deviceId: d.device_id, pairing: null });
        else if (d.status === 'EXPIRED') { saveSquare({ ...sq, pairing: null }); throw new Fail('That code expired. Get a new one.'); }
      }
      return squareStatus();
    case 'POST /admin/square/disconnect':
      if (sq) {
        await squareCall('POST', '/oauth2/revoke', { client_id: E.SQUARE_APP_ID, access_token: sq.access }, 'Client ' + E.SQUARE_APP_SECRET).catch(() => {});
        saveSquare(null);
      }
      return squareStatus();
  }
  throw new Fail('Not found', 404);
}

async function squareCallback(q, session) {
  const expected = session.state; session.state = null;
  const got = q.get('state') || '';
  if (!expected || !same(expected, got)) throw new Fail('That Square login link expired. Start again from Admin.');
  if (!q.get('code')) throw new Fail('Square login was cancelled');
  const t = await tokenCall({ grant_type: 'authorization_code', code: q.get('code'), redirect_uri: BASE_URL + '/square/callback' });
  const { locations = [] } = await squareCall('GET', '/v2/locations', null, 'Bearer ' + t.access_token);
  const open = locations.filter(l => l.status === 'ACTIVE').map(l => ({ id: l.id, name: l.name }));
  if (!open.length) throw new Fail('That Square account has no active location');
  saveSquare({
    access: t.access_token, refresh: t.refresh_token, expires: t.expires_at,
    merchant: locations[0].business_name || open[0].name, locations: open, locationId: open[0].id,
    // Square's own test Terminal, so counter payments can be tried in sandbox without hardware
    deviceId: sandbox ? '9fa747a2-25ff-48ee-b078-04381f7c828f' : ''
  });
}

/* ---------- admin sign-in ---------- */
const sessions = new Map(), hits = new Map();
const same = (a, b) => crypto.timingSafeEqual(crypto.createHash('sha256').update(a).digest(), crypto.createHash('sha256').update(b).digest());
function sessionOf(req) {
  const t = /(?:^|;\s*)st_admin=([a-f0-9]{64})/.exec(req.headers.cookie || '')?.[1], s = t && sessions.get(t);
  if (s && s.until > Date.now()) return s;
  if (t) sessions.delete(t);
  return null;
}
function limit(req, name, max, minutes) {
  const ip = E.TRUST_PROXY === '1' ? String(req.headers['x-forwarded-for'] || '').split(',').at(-1).trim() : req.socket.remoteAddress;
  const k = name + ip, now = Date.now(), h = (hits.get(k) || []).filter(t => now - t < minutes * 6e4);
  if (h.length >= max) throw new Fail('Too many tries. Wait a few minutes.', 429);
  h.push(now); hits.set(k, h);
}
setInterval(() => {
  const now = Date.now();
  for (const [k, h] of hits) if (now - h.at(-1) > 36e5) hits.delete(k);
  for (const [k, s] of sessions) if (s.until < now) sessions.delete(k);
}, 6e5).unref();
const cookie = (v, age) => `st_admin=${v}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${BASE_URL.startsWith('https') ? '; Secure' : ''}`;

/* ---------- product photos ---------- */
function storePhoto(b) {
  const m = /^data:image\/(jpeg|png|webp);base64,(.+)$/.exec(b.img || '');
  if (!m) return b;
  const buf = Buffer.from(m[2], 'base64');
  const ok = { jpeg: buf[0] === 0xff && buf[1] === 0xd8, png: buf.toString('latin1', 1, 4) === 'PNG', webp: buf.toString('latin1', 8, 12) === 'WEBP' }[m[1]];
  if (!ok) throw new Fail('That photo could not be used. Try a JPG or PNG.');
  const name = crypto.randomBytes(12).toString('hex') + '.' + m[1];
  fs.writeFileSync(path.join(DATA, 'img', name), buf);
  return { ...b, img: 'img/' + name };
}

/* ---------- web server ---------- */
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', svg: 'image/svg+xml', png: 'image/png', jpeg: 'image/jpeg', webp: 'image/webp', csv: 'text/csv; charset=utf-8', webmanifest: 'application/manifest+json' };
const HEADERS = {
  'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'X-Frame-Options': 'DENY',
  'Content-Security-Policy': "default-src 'self'; script-src 'self' https://web.squarecdn.com https://sandbox.web.squarecdn.com; " +
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://web.squarecdn.com https://sandbox.web.squarecdn.com; " +
    "font-src 'self' https://fonts.gstatic.com https://square-fonts-production-f.squarecdn.com https://d1g145x70srn7h.cloudfront.net; img-src 'self' data: blob:; " +
    "connect-src 'self' https://pci-connect.squareup.com https://pci-connect.squareupsandbox.com https://web.squarecdn.com https://sandbox.web.squarecdn.com https://*.ingest.sentry.io; " +
    "frame-src https:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
};
if (BASE_URL.startsWith('https')) HEADERS['Strict-Transport-Security'] = 'max-age=31536000';

function readBody(req) {
  return new Promise((ok, bad) => {
    const parts = []; let size = 0;
    req.on('data', c => { size += c.length; if (size > 6e6) { bad(new Fail('That file is too large', 413)); req.destroy(); } else parts.push(c); });
    req.on('end', () => {
      try { const j = JSON.parse(Buffer.concat(parts).toString('utf8') || '{}'); ok(j && typeof j === 'object' ? j : {}); }
      catch { bad(new Fail('Bad request')); }
    });
    req.on('error', bad);
  });
}
function send(res, status, body, type, extra) {
  res.writeHead(status, { ...HEADERS, 'Content-Type': type, 'Cache-Control': 'no-cache', ...extra });
  res.end(body);
}
const json = (res, status, v, extra) => send(res, status, JSON.stringify(v), 'application/json', { 'Cache-Control': 'no-store', ...extra });

function serveFile(res, p) {
  const isImg = /^\/img\/[\w-]+\.(jpeg|png|webp)$/.test(p);
  const file = isImg ? path.join(DATA, p) : path.join(STATIC, p === '/' ? 'index.html' : path.normalize(p));
  if (!isImg && !file.startsWith(STATIC + path.sep)) return send(res, 404, 'Not found', 'text/plain');
  fs.readFile(file, (err, buf) => {
    if (err) return send(res, 404, 'Not found', 'text/plain');
    if (file.endsWith('index.html')) buf = buf.toString('utf8').replace('data-mode="demo"', 'data-mode="live"');
    send(res, 200, buf, TYPES[path.extname(file).slice(1)] || 'application/octet-stream', isImg ? { 'Cache-Control': 'public, max-age=31536000, immutable' } : {});
  });
}

async function api(req, res, p) {
  const m = req.method, session = sessionOf(req);
  // Browsers cannot send this header from another site, which blocks forged requests
  if (m !== 'GET' && req.headers['x-smoky'] !== '1') throw new Fail('Bad request', 403);

  if (p === '/admin/login' && m === 'POST') {
    limit(req, 'login', 8, 15);
    const b = await readBody(req);
    if (!same(String(b.password || ''), E.ADMIN_PASSWORD)) throw new Fail('Wrong password', 401);
    const t = crypto.randomBytes(32).toString('hex');
    sessions.set(t, { until: Date.now() + 12 * 36e5, state: null });
    return json(res, 200, {}, { 'Set-Cookie': cookie(t, 43200) });
  }
  if (p.startsWith('/admin/')) {
    if (!session) throw new Fail('Sign in to continue', 401);
    if (p === '/admin/logout') { session.until = 0; return json(res, 200, {}, { 'Set-Cookie': cookie('', 0) }); }
    if (p === '/admin/square/connect' && m === 'GET') {
      if (!configured()) throw new Fail('Add SQUARE_APP_ID and SQUARE_APP_SECRET first');
      session.state = crypto.randomBytes(24).toString('hex');
      const q = new URLSearchParams({ client_id: E.SQUARE_APP_ID, scope: SCOPES, state: session.state, redirect_uri: BASE_URL + '/square/callback' });
      if (!sandbox) q.set('session', 'false');
      res.writeHead(302, { Location: `${SQUARE}/oauth2/authorize?${q}` });
      return res.end();
    }
    const b = m === 'GET' ? {} : await readBody(req);
    if (p.startsWith('/admin/square')) return json(res, 200, await squareAdmin(m, p, b));
    const t = /^\/admin\/orders\/([a-f0-9]+)\/(terminal|terminal-check|terminal-cancel)$/.exec(p);
    if (t && m === 'POST') return json(res, 200, t[2] === 'terminal' ? await chargeTerminal(t[1]) : await terminalStatus(t[1], t[2] === 'terminal-cancel'));
    return json(res, 200, core.handle(m, p, p === '/admin/products' ? storePhoto(b) : b));
  }
  if (p === '/store' && m === 'GET') {
    return json(res, 200, { ...core.handle(m, p), pay: sq ? { appId: E.SQUARE_APP_ID, locationId: sq.locationId, sandbox } : null });
  }
  if (p === '/orders' && m === 'POST') {
    limit(req, 'order', 20, 60);
    const b = await readBody(req);
    return json(res, 200, b.sourceId ? await payOnline(b) : core.handle(m, p, b));
  }
  if (m === 'GET') return json(res, 200, core.handle(m, p));
  throw new Fail('Not found', 404);
}

http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x'), p = decodeURIComponent(url.pathname);
    if (p.startsWith('/api/')) return await api(req, res, p.slice(4));
    if (req.method !== 'GET' && req.method !== 'HEAD') throw new Fail('Not found', 404);
    if (p === '/healthz') return send(res, 200, 'ok', 'text/plain');
    if (p === '/square/callback') {
      const s = sessionOf(req);
      if (!s) throw new Fail('Sign in to Admin, then connect Square again', 401);
      await squareCallback(url.searchParams, s);
      res.writeHead(302, { Location: '/#admin-square' });
      return res.end();
    }
    serveFile(res, p);
  } catch (e) {
    if (!(e instanceof Fail) && !(e instanceof URIError)) console.error(e);
    if (!res.headersSent) json(res, e.status || (e instanceof URIError ? 400 : 500), { error: e instanceof Fail ? e.message : 'Something went wrong. Try again.' });
  }
}).listen(PORT, () => console.log(`Smoky Tales is running at ${BASE_URL} (Square ${sandbox ? 'sandbox' : 'PRODUCTION'}, ${sq ? 'connected' : 'not connected'})`));
