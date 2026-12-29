/* Runs the real server against a pretend Square. Start with: npm test */
'use strict';
const { test, before, after } = require('node:test'), assert = require('node:assert');
const http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), { spawn } = require('child_process');

const calls = []; let decline = false, proc, fake, base, cookie = '';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'smoky-'));

const seed = require('../docs/seed.js');
before(async () => {
  const s = seed(), set = (id, o) => Object.assign(s.products.find(p => p.id === id), o);
  set('takis', { stock: 5 }); set('juul-menthol', { stock: 0 });
  fs.writeFileSync(path.join(dir, 'shop.json'), JSON.stringify(s));
  fake = http.createServer((req, res) => {
    let s = ''; req.on('data', c => { s += c; }); req.on('end', () => {
      const body = s ? JSON.parse(s) : {}, k = `${req.method} ${req.url}`; calls.push({ k, body, auth: req.headers.authorization });
      const out = (v, code = 200) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(v)); };
      if (k === 'POST /oauth2/token') return out({ access_token: 'tok-secret', refresh_token: 'ref', expires_at: new Date(Date.now() + 30 * 864e5).toISOString() });
      if (k === 'GET /v2/locations') return out({ locations: [{ id: 'L1', name: 'Counter', status: 'ACTIVE', business_name: 'Test Shop' }] });
      if (k === 'POST /v2/payments') return decline ? out({ errors: [{ detail: 'Card declined.' }] }, 402) : out({ payment: { id: 'P1', status: 'COMPLETED' } });
      if (k === 'POST /v2/terminals/checkouts') return out({ checkout: { id: 'T1', status: 'PENDING' } });
      if (k === 'GET /v2/terminals/checkouts/T1') return out({ checkout: { id: 'T1', status: 'COMPLETED', payment_ids: ['P2'] } });
      out({}, 404);
    });
  });
  await new Promise(r => fake.listen(0, r));
  const port = 20000 + Math.floor(Math.random() * 20000); base = `http://localhost:${port}`;
  proc = spawn(process.execPath, [path.join(__dirname, '../server.js')], { env: { ...process.env, NO_ENV_FILE: '1', PORT: port, BASE_URL: base, DATA_DIR: dir, ADMIN_PASSWORD: 'test-password-1', APP_SECRET: 'x'.repeat(40), SQUARE_APP_ID: 'app', SQUARE_APP_SECRET: 'sec', SQUARE_API_BASE: `http://localhost:${fake.address().port}` }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise(r => proc.stdout.once('data', r));
});
after(() => { proc.kill(); fake.close(); fs.rmSync(dir, { recursive: true, force: true }); });

const call = async (method, p, body, headers = {}) => {
  const r = await fetch(base + '/api' + p, { method, redirect: 'manual', headers: { 'X-Smoky': '1', cookie, ...headers }, body: body && JSON.stringify(body) });
  return { status: r.status, headers: r.headers, body: await r.json().catch(() => null) };
};
let n = 0;
const order = (id, x = {}) => ({ key: 'test-key-' + n++, items: [{ id, qty: 1 }], name: 'Pat', phone: '555-010-0100', over21: true, ...x });

test('admin is locked until sign-in', async () => {
  assert.equal((await call('GET', '/admin/data')).status, 401);
  assert.equal((await call('POST', '/admin/login', { password: 'nope' })).status, 401);
  assert.equal((await call('POST', '/admin/login', { password: 'test-password-1' }, { 'X-Smoky': '' })).status, 403);
  const r = await call('POST', '/admin/login', { password: 'test-password-1' });
  assert.equal(r.status, 200); assert.match(r.headers.get('set-cookie'), /HttpOnly; SameSite=Lax/);
  cookie = r.headers.get('set-cookie').split(';')[0];
});
test('server files and saved data are not served', async () => {
  for (const p of ['/server.js', '/..%2fserver.js', '/%2e%2e/server.js', '/data/shop.json', '/.env']) assert.equal((await fetch(base + p)).status, 404, p);
  assert.match(await (await fetch(base + '/')).text(), /data-mode="live"/);
});
test('Square login rejects a forged return, then connects and encrypts the token', async () => {
  assert.equal((await fetch(base + '/square/callback?code=c&state=bad', { headers: { cookie } })).status, 400);
  const go = await call('GET', '/admin/square/connect'); assert.equal(go.status, 302);
  const state = new URL(go.headers.get('location')).searchParams.get('state');
  const back = await fetch(`${base}/square/callback?code=c&state=${state}`, { headers: { cookie }, redirect: 'manual' });
  assert.equal(back.status, 302);
  assert.equal((await call('GET', '/admin/square')).body.merchant, 'Test Shop');
  assert.ok(!fs.readFileSync(path.join(dir, 'square.json'), 'utf8').includes('tok-secret'));
  assert.ok(!JSON.stringify((await call('GET', '/store')).body).includes('tok-secret'));
});
test('21+ items can never be paid online', async () => {
  const r = await call('POST', '/orders', order('backwoods', { sourceId: 'cnon' }));
  assert.equal(r.status, 403); assert.ok(!calls.some(c => c.k === 'POST /v2/payments'));
  const mixed = await call('POST', '/orders', order('coke', { sourceId: 'cnon', items: [{ id: 'coke', qty: 1 }, { id: 'raw-kss', qty: 1 }] }));
  assert.equal(mixed.status, 403);
});
test('online card: server sets the price, and a repeat is not charged twice', async () => {
  const b = order('coke', { sourceId: 'cnon', items: [{ id: 'coke', qty: 2, price: 1 }] });
  const [a, c] = await Promise.all([call('POST', '/orders', b), call('POST', '/orders', b)]);
  assert.equal(a.body.no, c.body.no);
  const pays = calls.filter(x => x.k === 'POST /v2/payments');
  assert.equal(pays.length, 1); assert.equal(pays[0].body.amount_money.amount, 538); // 2 x 2.49 + 8%
  assert.equal(pays[0].auth, 'Bearer tok-secret');
});
test('a declined card leaves no order and puts stock back', async () => {
  const stock = async () => (await call('GET', '/store')).body.products.find(p => p.id === 'takis').stock;
  const was = await stock(); decline = true;
  assert.equal((await call('POST', '/orders', order('takis', { sourceId: 'x' }))).status, 402); decline = false;
  assert.equal(await stock(), was);
});
test('counter sale needs ID, then the Terminal, then handover', async () => {
  await call('POST', '/orders', order('backwoods'));
  const o = (await call('GET', '/admin/data')).body.orders[0], p = '/admin/orders/' + o.id;
  assert.equal((await call('POST', p + '/terminal', {})).status, 400);
  assert.equal((await call('POST', p, { paid: true })).status, 400);
  await call('POST', p, { idChecked: true });
  assert.equal((await call('POST', p, { status: 'done' })).status, 400);
  assert.equal((await call('POST', p + '/terminal', {})).body.terminalId, 'T1');
  assert.equal((await call('POST', p, { paid: true })).status, 400);
  assert.equal((await call('POST', p, { status: 'cancelled' })).status, 400);
  assert.equal((await call('POST', p + '/terminal-check', {})).body.payment, 'paid');
  assert.equal((await call('POST', p, { status: 'done' })).body.status, 'done');
});
test('orders are refused without an age confirmation or stock', async () => {
  assert.equal((await call('POST', '/orders', order('coke', { over21: false }))).status, 403);
  assert.equal((await call('POST', '/orders', order('juul-menthol'))).status, 400);
});
test('products: add with photo, import, and safe defaults', async () => {
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  const r = await call('POST', '/admin/products', { name: 'New thing', cat: 'glass', price: '10.50', img: png });
  assert.equal(r.body.price, 1050); assert.equal(r.body.restricted, true);
  assert.equal((await fetch(base + '/' + r.body.img)).headers.get('content-type'), 'image/png');
  assert.equal((await call('POST', '/admin/products', { name: 'x', cat: 'glass', price: '1', img: 'data:image/svg+xml;base64,AAAA' })).status, 400);
  const i = (await call('POST', '/admin/import', { csv: 'Name,Category,Price,Age restricted\n"Tea, iced",Drinks and snacks,2.49,no\nCandle,Gifts,9,\nBad,Gifts,abc,\nNew thing,Glass and pipes,11,' })).body;
  assert.deepEqual([i.added, i.updated, i.errors.length], [2, 1, 1]);
  const d = (await call('GET', '/admin/data')).body, get = name => d.products.find(p => p.name === name);
  assert.equal(get('Tea, iced').restricted, false); assert.equal(get('Candle').restricted, true);
  assert.equal(get('New thing').img, r.body.img);
});
test('specials: charged at the special price, ended ones are not, and a changed total is refused', async () => {
  const S = b => call('POST', '/admin/specials', b), price = async () => (await call('GET', '/store')).body.products.find(p => p.id === 'bic').sale;
  assert.equal((await S({ id: 'bic', sale: '1.99' })).status, 400);
  assert.equal((await S({ id: 'bic', sale: '1.00', ends: Date.now() - 1 })).status, 400);
  assert.equal((await S({ id: 'bic', sale: '1.00', ends: Date.now() + 700 })).status, 200);
  assert.equal(await price(), 100);
  assert.equal((await call('POST', '/orders', order('bic', { total: 108 }))).body.total, 108);
  await new Promise(r => setTimeout(r, 750));
  assert.equal(await price(), null);
  const late = await call('POST', '/orders', order('bic', { total: 108 }));
  assert.equal(late.status, 409);
  await S({ id: 'bic', sale: '1.50' });
  const p = (await call('GET', '/admin/data')).body.products.find(x => x.id === 'bic');
  const e = await call('POST', '/admin/products', { ...p, price: '1.99', name: 'BIC edited' });
  assert.equal(e.body.sale, 150);
  await S({ id: 'bic', sale: null }); assert.equal(await price(), null);
});
