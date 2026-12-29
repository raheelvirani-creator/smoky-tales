/* Smoky Tales screens. The server marks the page data-mode="live"; anywhere else it runs as a demo in this browser. */
{
'use strict';
const LIVE = document.documentElement.dataset.mode === 'live';
const $ = i => document.getElementById(i);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LOGO = '<img src="logo.png" alt="" width="720" height="720">';
const usd = c => '$' + (c / 100).toFixed(2);
const mem = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('smoky.' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('smoky.' + k, JSON.stringify(v)); return true; } catch { return false; } }
};
const newKey = () => [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
const ic = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const I = {
  home: ic('<path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>'),
  menu: ic('<path d="M12 6c-3-2-6-2-9-1v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1zM12 6v14"/>'),
  bag: ic('<path d="M5 8h14l1 13H4zM8.5 8V6.500a3.500 3.500 0 0 1 7 0V8"/>'),
  deal: ic('<path d="M12 3h8a1 1 0 0 1 1 1v8l-9 9-9-9z"/><circle cx="16.500" cy="7.500" r="1.300"/>'),
  orders: ic('<path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6"/>'),
  plus: ic('<path d="M12 5v14M5 12h14"/>'), find: ic('<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>')
};

/* ---------- data: real server, or the same rules running in this browser ---------- */
let demo;
if (!LIVE) {
  let st = mem.get('shop', null);
  if (st?.v !== 2) {                     // new starter list: keep anything this person added, and their orders
    const old = st; st = smokySeed();
    if (old?.v === 1) {
      const was = 'robusto maduro sampler genie travel-hookah shisha coals pod-kit coils tobacco-liquid beaker spoon king-papers cones torch flip grinder ashtray cola lemon chips'.split(' ');
      for (const c of old.categories) if (!st.categories.some(k => k.id === c.id)) st.categories.push(c);
      st.products.unshift(...old.products.filter(p => !was.includes(p.id)));
      Object.assign(st, { orders: old.orders, nextNo: old.nextNo, shop: /Sample Street/.test(old.shop.address) ? st.shop : old.shop });
    }
    mem.set('shop', st);
  }
  demo = { state: st, square: mem.get('demoSquare', false), admin: false };
  demo.core = SmokyCore.createCore(st, () => {
    if (!mem.set('shop', st)) toast('This browser is not saving changes. They will clear when you leave.');
  });
}
async function call(method, path, body) {
  if (LIVE) {
    const r = await fetch('/api' + path, { method, headers: { 'Content-Type': 'application/json', 'X-Smoky': '1' }, body: body && JSON.stringify(body) })
      .catch(() => { throw Object.assign(new Error('No connection. Check your internet and try again.'), { offline: true }); });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(j.error || 'Something went wrong. Try again.'), { status: r.status, offline: r.status >= 500 });
    return j;
  }
  await 0;
  const c = demo.core;
  if (path === '/admin/login') { demo.admin = true; return {}; }
  if (path === '/admin/logout') { demo.admin = false; return {}; }
  if (path.startsWith('/admin') && !demo.admin) throw Object.assign(new Error('Sign in to continue'), { status: 401 });
  if (path.startsWith('/admin/square')) {
    if (path.endsWith('/demo')) { demo.square = body.on; mem.set('demoSquare', body.on); }
    return { configured: true, connected: demo.square, sandbox: true, merchant: 'Sample Square account', locations: [{ id: 'demo', name: 'Main counter' }], locationId: 'demo', terminal: demo.square };
  }
  const t = /^\/admin\/orders\/(\w+)\/(terminal[\w-]*)$/.exec(path);
  if (t) {
    const o = c.order(t[1]);
    if (o.restricted && !o.idChecked) throw new Error('Check ID before taking payment');
    if (t[2] === 'terminal') o.terminalId = 'demo';
    else { o.terminalId = ''; if (t[2] === 'terminal-check') { o.payment = 'paid'; o.method = 'Square Terminal (demo)'; } }
    c.save(); return o;
  }
  if (path === '/orders' && body?.sourceId) {
    const { order: o } = c.placeOrder(body, true);
    o.payment = 'paid'; o.method = 'online card (demo)'; c.save();
    return c.publicOrder(o);
  }
  const out = structuredClone(c.handle(method, path, body));
  if (path === '/store') out.pay = demo.square ? { demo: true } : null;
  return out;
}

/* ---------- state ---------- */
let store = null, admin = null, sqr = null, find = '', busy = false, cardForm = null, photo, timer, drawn = 0;
let bag = mem.get('bag', {}), mine = mem.get('mine', []), who = mem.get('who', { name: '', phone: '' }), orderKey = newKey();
let adminFind = '', adminCat = '', showOld = false;
const prod = id => store.products.find(p => p.id === id);
const pic = p => p.img ? `<img src="${esc(p.img)}" alt="" loading="lazy">` : SmokyArt.svg(p.art, p.c1, p.c2);
const lines = () => Object.entries(bag).map(([id, qty]) => ({ p: prod(id), id, qty })).filter(l => l.p);
const count = () => lines().reduce((n, l) => n + l.qty, 0);
const cost = p => p.sale || p.price;   // the server only sends a sale price while the special is on
const tag = p => p.sale ? `<span class="price now">${usd(p.sale)}</span> <s>${usd(p.price)}</s>` : `<span class="price">${usd(p.price)}</span>`;
const until = t => new Date(t).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
const NIC = 'WARNING: This product contains nicotine. Nicotine is an addictive chemical.';

function toast(t) { const e = $('toast'); e.textContent = t; e.className = 'on'; clearTimeout(toast.t); toast.t = setTimeout(() => { e.className = ''; }, 3200); }
function setBag(id, qty) {
  const p = prod(id), max = Math.min(20, p?.stock ?? 20);
  if (qty > max) { qty = max; toast(max === 20 ? 'The limit is 20 of each item' : `Only ${max} left`); }
  if (qty < 1) delete bag[id]; else bag[id] = qty;
  orderKey = newKey(); mem.set('bag', bag); chrome();
}

/* ---------- top bar, tabs, age check ---------- */
function chrome() {
  const h = route(), n = count(), at = h === 'home' ? 'home' : /^(menu|cat-|item-)/.test(h) ? 'menu' : /^(bag|orders|specials)/.exec(h)?.[0];
  const tab = (id, label) => `<a href="#${id === 'deal' ? 'specials' : id}" ${at === (id === 'deal' ? 'specials' : id) ? 'aria-current="page"' : ''}>${I[id]}<span>${label}</span>${id === 'bag' && n ? `<span class="count" aria-label="${n} items">${n}</span>` : ''}</a>`;
  const top = (id, label) => `<a href="#${id}" ${at === id ? 'aria-current="page"' : ''}>${label}${id === 'bag' && n ? `<span class="count">${n}</span>` : ''}</a>`;
  const adm = h.startsWith('admin');
  $('top').innerHTML = `${LIVE ? '' : '<p class="demo">Prototype with starter products and prices. No real orders or payments.</p>'}<div>
    <a class="brand" href="#home"><img src="wordmark.png" alt="${esc(store?.shop.name || 'Smoky Tales')} home"></a><span class="sp"></span>
    ${adm ? '<a class="mini" href="#home">View shop</a>' : `<nav class="links" aria-label="Pages">${top('home', 'Home')}${top('menu', 'Menu')}${top('specials', 'Specials')}${top('orders', 'Orders')}${top('bag', 'Bag')}</nav>${LIVE ? '' : '<a class="mini" href="#admin">Admin</a>'}`}</div>`;
  $('tabs').hidden = adm;
  $('tabs').style.display = adm ? 'none' : '';
  $('tabs').innerHTML = tab('home', 'Home') + tab('menu', 'Menu') + tab('deal', 'Specials') + tab('bag', 'Bag') + tab('orders', 'Orders');
}
function gate(no) {
  const g = $('gate'), ok = mem.get('over21', false) || gate.ok || route().startsWith('admin');
  g.hidden = ok;
  for (const e of [$('top'), $('view'), $('tabs')]) e.inert = !ok;
  if (ok) return;
  g.innerHTML = `<div role="dialog" aria-modal="true" aria-labelledby="gt">${LOGO}
    ${no ? '<h2 id="gt">Sorry, this shop is for adults 21 and older</h2><button class="btn line" data-act="gate-back">Go back</button>'
      : '<h2 id="gt">Are you 21 or older?</h2><p class="soft">We sell tobacco and smoking products. You will show a valid ID at pickup.</p><button class="btn" data-act="gate-yes" id="yes21">Yes, I am 21 or older</button><button class="btn line" data-act="gate-no">No</button>'}</div>`;
}

/* ---------- shop screens ---------- */
const card = p => {
  const out = p.stock === 0;
  return `<article class="card ${out ? 'out' : ''}">${p.restricted || p.sale ? `<span class="tags">${p.sale ? '<span class="badge r">Special</span>' : ''}${p.restricted ? '<span class="badge">21+</span>' : ''}</span>` : ''}<a class="shot" href="#item-${esc(p.id)}" tabindex="-1" aria-hidden="true">${pic(p)}</a>
  <div class="info"><h3><a href="#item-${esc(p.id)}">${esc(p.name)}</a></h3><div class="buy"><span>${tag(p)}</span>
  ${out ? '<span class="badge g">Sold out</span>' : `<button class="add" data-act="add" data-id="${esc(p.id)}" aria-label="Add ${esc(p.name)} to bag">${I.plus}</button>`}</div></div></article>`;
};
const catLinks = () => store.categories.filter(c => store.products.some(p => p.cat === c.id));
const foot = () => `<footer class="foot"><div class="wrap"><div class="stackv"><div class="brand">${esc(store.shop.name)}</div>
  <p>${esc(store.shop.address)}<br>${esc(store.shop.hours)}${store.shop.phone ? '<br>' + esc(store.shop.phone) : ''}</p><a href="#admin">Staff sign-in</a></div>
  <div class="stackv"><p class="warn">${NIC}</p><p class="small">For adults 21 and older. A valid government photo ID is checked at pickup. Pickup only, no delivery or shipping.</p><p class="small">Brand names belong to their owners. Drawings are illustrations, not product photos.</p></div></div></footer>`;

function homeView() {
  const cats = catLinks(), a = c => { const p = store.products.find(x => x.cat === c.id && x.art === c.art) || { c1: '#1A1A1A', c2: '#FBD433' }; return SmokyArt.svg(c.art, p.c1, p.c2); };
  const f = store.products.filter(p => p.featured), list = f.length ? f : store.products.slice(0, 8);
  return `<section class="hero"><div><div class="say"><h1>Order ahead, pick up at the counter</h1><p>Browse the whole shop, build your bag and we will have it ready.</p><a class="btn" href="#menu">Start an order</a></div><div class="pic"><img src="logo.png" alt="Smoky Tales Vape and More number 3, Escape to Euphoria" width="720" height="720"></div></div></section>
  <section class="gold"><div class="wrap stackv"><h2>Shop the menu</h2><div class="cats">${cats.map(c => `<a class="cat" href="#cat-${esc(c.id)}"><span>${a(c)}</span>${esc(c.name)}</a>`).join('')}</div></div></section>
  ${deals().length ? `<section class="wrap stackv"><div class="row between"><h2>Specials</h2><a class="link" href="#specials">See all specials</a></div><div class="grid">${deals().slice(0, 4).map(card).join('')}</div></section>` : ''}
  <section class="wrap stackv"><div class="row between"><h2>Popular right now</h2><a class="link" href="#menu">See everything</a></div><div class="grid">${list.map(card).join('')}</div></section>${foot()}`;
}
const deals = () => store.products.filter(p => p.sale);
function specialsView() {
  const ds = deals();
  return `<section class="deal"><div class="wrap banner"><div class="stackv"><h1>Specials</h1><p>${ds.length ? 'Marked down for a limited time. The special price is already in your bag total.' : 'No specials right now. Check back soon.'}</p></div>${LOGO}</div></section>
  <div class="wrap">${ds.length ? `<div class="grid">${ds.map(card).join('')}</div>` : '<p><a class="btn" href="#menu">Browse the menu</a></p>'}</div>${foot()}`;
}
function menuList(cat) {
  const q = find.trim().toLowerCase();
  const hit = p => (!q || (p.name + ' ' + p.desc).toLowerCase().includes(q)) && (!cat || q || p.cat === cat);
  const out = catLinks().map(c => [c, store.products.filter(p => p.cat === c.id && hit(p))]).filter(x => x[1].length);
  return out.length ? out.map(([c, ps]) => `<section class="sect"><h2>${esc(c.name)}</h2><div class="grid">${ps.map(card).join('')}</div></section>`).join('')
    : `<div class="stackv" style="justify-items:center;text-align:center;padding:50px 0"><h2>${q ? 'Nothing matches that search' : 'Nothing here yet'}</h2><a class="btn" href="#menu" data-act="clear">See the full menu</a></div>`;
}
const menuView = cat => `<h1 hidden>Menu</h1><div class="bar"><div><label class="find">${I.find}<input id="find" type="search" placeholder="Search the shop" aria-label="Search the shop" value="${esc(find)}"></label>
  <nav class="chips" aria-label="Categories"><a href="#menu" ${cat ? '' : 'aria-current="true"'}>All</a>${catLinks().map(c => `<a href="#cat-${esc(c.id)}" ${cat === c.id ? 'aria-current="true"' : ''}>${esc(c.name)}</a>`).join('')}</nav></div></div>
  <div class="wrap" id="list">${menuList(cat)}</div>`;

function itemView(id) {
  const p = prod(id);
  if (!p) return `<div class="wrap stackv"><h1>That item is gone</h1><p><a class="btn" href="#menu">Back to the menu</a></p></div>`;
  const c = store.categories.find(x => x.id === p.cat), out = p.stock === 0;
  return `<div class="wrap"><a class="link" href="#cat-${esc(p.cat)}">Back to ${esc(c?.name || 'menu')}</a><div class="one"><div class="shot">${pic(p)}</div>
  <div class="stackv" style="align-content:start"><div class="row">${p.restricted ? '<span class="badge">21+ with ID</span>' : ''}${p.stock !== null && p.stock > 0 && p.stock <= 5 ? `<span class="badge y">Only ${p.stock} left</span>` : ''}</div>
  <h1>${esc(p.name)}</h1><p class="big">${tag(p)}</p>${p.sale ? `<p><span class="badge r">Special</span> You save ${usd(p.price - p.sale)}${p.saleEnds ? `. Ends ${until(p.saleEnds)}` : ''}</p>` : ''}<p>${esc(p.desc)}</p>${p.nicotine ? `<p class="warn">${NIC}</p>` : ''}
  ${out ? '<button class="btn" disabled>Sold out</button>' : `<div class="row"><span class="qty"><button data-act="q-" aria-label="Fewer">−</button><b id="q">1</b><button data-act="q+" aria-label="More">+</button></span><button class="btn red" data-act="add" data-id="${esc(p.id)}" style="flex:1">Add to bag</button></div>`}
  <p class="soft small">${p.restricted ? 'Reserve it here, then pay at the counter and show your ID.' : 'Pay online or at the counter.'}</p></div></div></div>`;
}

function totals(ls) {
  const sub = ls.reduce((n, l) => n + cost(l.p) * l.qty, 0), tax = Math.round(sub * store.shop.taxRate / 100);
  return { sub, tax, total: sub + tax, r: ls.some(l => l.p.restricted) };
}
const sums = (sub, tax, total) => `<dl class="sum"><dt>Subtotal</dt><dd>${usd(sub)}</dd><dt>Tax</dt><dd>${usd(tax)}</dd><dt class="t">Total</dt><dd class="t">${usd(total)}</dd></dl>`;
function bagView() {
  const ls = lines(), t = totals(ls), online = store.pay && !t.r;
  if (!ls.length) return `<div class="wrap stackv" style="justify-items:center;text-align:center;padding-top:60px"><div style="width:180px">${SmokyArt.svg('tin', '#1A1A1A', '#FBD433')}</div><h1>Your bag is empty</h1><a class="btn" href="#menu">Browse the menu</a></div>`;
  return `<div class="wrap"><h1 style="margin-bottom:16px">Your bag</h1><div class="two"><div>${ls.map(l => `<div class="item"><a class="shot" href="#item-${esc(l.id)}" aria-label="${esc(l.p.name)}">${pic(l.p)}</a><div><h3>${esc(l.p.name)}</h3><span class="soft">${usd(cost(l.p) * l.qty)}</span>${l.p.sale ? ' <span class="badge r">Special</span>' : ''}${l.p.restricted ? ' <span class="badge">21+</span>' : ''}</div>
    <span class="qty"><button data-act="less" data-id="${esc(l.id)}" id="less-${esc(l.id)}" aria-label="One fewer ${esc(l.p.name)}">−</button><b>${l.qty}</b><button data-act="more" data-id="${esc(l.id)}" id="more-${esc(l.id)}" aria-label="One more ${esc(l.p.name)}">+</button></span></div>`).join('')}</div>
  <form class="panel" id="checkout" novalidate><h2>Pickup details</h2><p class="soft">${esc(store.shop.address)}<br>${esc(store.shop.hours)}</p>
  <label class="f">Name<input id="c-name" autocomplete="name" maxlength="60" value="${esc(who.name)}"></label>
  <label class="f">Mobile number<input id="c-phone" type="tel" autocomplete="tel" inputmode="tel" maxlength="20" value="${esc(who.phone)}"></label>
  ${sums(t.sub, t.tax, t.total)}
  ${t.r ? '<p class="note"><b>Pay at the counter.</b> Your bag has 21+ items, so we hold it and you pay in person after we check your ID.</p>' : ''}
  <label class="check"><input type="checkbox" id="c-age"><span>I am 21 or older${t.r ? ' and will bring a valid photo ID' : ''}</span></label>
  ${online ? `<div class="stackv"><h3>Pay by card</h3>${store.pay.demo ? '<p class="note small">In the live app, Square’s secure card form appears here. The prototype takes no card.</p>' : '<div id="card">Loading the secure card form…</div>'}</div>` : ''}
  <p class="err" id="c-err" role="alert"></p>
  ${online ? `<button class="btn red wide" name="pay" value="card">Pay ${usd(t.total)}${store.pay.demo ? ' (demo)' : ''}</button><button class="btn line wide" name="pay" value="counter">Pay at the counter instead</button>` : '<button class="btn red wide" name="pay" value="counter">Reserve for pickup</button>'}</form></div></div>`;
}
async function mountCard() {
  cardForm = null;
  if (!$('card') || !store.pay || store.pay.demo) return;
  const turn = drawn;
  try {
    if (!window.Square) await new Promise((ok, bad) => {
      const s = document.createElement('script');
      s.src = store.pay.sandbox ? 'https://sandbox.web.squarecdn.com/v1/square.js' : 'https://web.squarecdn.com/v1/square.js';
      s.onload = ok; s.onerror = bad; document.head.append(s);
    });
    const c = await Square.payments(store.pay.appId, store.pay.locationId).card();
    if (turn !== drawn) return;
    $('card').textContent = ''; await c.attach('#card'); cardForm = c;
  } catch { if (turn === drawn && $('card')) $('card').textContent = 'The card form did not load. You can still pay at the counter.'; }
}
async function checkout(e) {
  e.preventDefault();
  if (busy) return;
  const how = e.submitter?.value || 'counter', err = m => { $('c-err').textContent = m; };
  who = { name: $('c-name').value.trim(), phone: $('c-phone').value.trim() }; mem.set('who', who); err('');
  if (!who.name) return err('Enter a name for the order');
  if (who.phone.replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '').length !== 10) return err('Enter a 10-digit phone number');
  if (!$('c-age').checked) return err('Confirm that you are 21 or older');
  const ls = lines(), body = { key: orderKey, items: ls.map(l => ({ id: l.id, qty: l.qty })), ...who, over21: true, total: totals(ls).total };
  busy = true; e.submitter.disabled = true;
  try {
    if (how === 'card') {
      if (store.pay.demo) body.sourceId = 'demo';
      else {
        if (!cardForm) throw new Error('The card form is not ready yet');
        const r = await cardForm.tokenize({ amount: (totals(ls).total / 100).toFixed(2), currencyCode: 'USD', intent: 'CHARGE', customerInitiated: true, sellerKeyedIn: false, billingContact: { givenName: who.name } });
        if (r.status !== 'OK') throw new Error(r.errors?.[0]?.message || 'Check your card details');
        body.sourceId = r.token;
      }
    }
    const o = await call('POST', '/orders', body);
    mine = [o.token, ...mine.filter(t => t !== o.token)].slice(0, 20); mem.set('mine', mine);
    bag = {}; mem.set('bag', bag); orderKey = newKey(); store = await call('GET', '/store');
    location.hash = 'orders'; toast(`Order ${o.no} is in`);
  } catch (x) {
    // After a lost connection the same key is sent again, so the order cannot be placed or charged twice
    if (!x.offline) orderKey = newKey();
    if (x.status === 409 && /price/i.test(x.message)) { store = await call('GET', '/store').catch(() => store); busy = false; await draw(true); return err(x.message); }
    err(x.message); if (e.submitter) e.submitter.disabled = false;
  }
  busy = false;
}
const STEP = { new: 0, ready: 1, done: 2 };
async function ordersView() {
  const os = (await Promise.all(mine.map(t => call('GET', '/orders/' + t).catch(x => { if (x.status === 404) mine = mine.filter(y => y !== t); return null; })))).filter(Boolean);
  if (!os.length) return `<div class="wrap stackv" style="justify-items:center;text-align:center;padding-top:60px"><div style="width:180px">${SmokyArt.svg('papers', '#1A1A1A', '#FBD433')}</div><h1>No orders yet</h1><a class="btn" href="#menu">Start an order</a></div>`;
  const pay = { paid: 'Paid', check: 'We are confirming your payment. Please do not pay again.', processing: 'Payment processing', unpaid: 'Pay at the counter' };
  return `<div class="wrap stackv"><h1>Your orders</h1>${os.map(o => `<article class="ord"><div class="hd row between"><div><h2>Order ${o.no}</h2><span>${new Date(o.at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</span></div><b>${usd(o.total)}</b></div>
    <div class="stackv">${o.status === 'cancelled' ? '<p class="err">This order was cancelled</p>' : `<div class="steps">${['Received', 'Ready', 'Picked up'].map((s, i) => `<span class="${i <= STEP[o.status] ? 'on' : ''}">${s}</span>`).join('')}</div>`}
    <ul>${o.lines.map(l => `<li><span>${l.qty} × ${esc(l.name)}</span><span>${usd(l.price * l.qty)}</span></li>`).join('')}</ul>${o.status === 'cancelled' ? '' : `<p class="note">${pay[o.payment]}${o.restricted && o.status !== 'done' ? '. Bring a valid photo ID showing you are 21 or older.' : ''}</p>`}</div></article>`).join('')}</div>`;
}

/* ---------- admin screens ---------- */
const adminNav = at => `<div class="row between"><h1>Shop admin</h1><button class="link" data-act="logout">Sign out</button></div><nav class="adm" aria-label="Admin">${[['admin', 'Orders'], ['admin-products', 'Products'], ['admin-specials', 'Specials'], ['admin-square', 'Square'], ['admin-shop', 'Shop details']].map(([h, l]) => `<a href="#${h}" ${h === at ? 'aria-current="page"' : ''}>${l}</a>`).join('')}</nav>`;
const loginView = () => `<div class="wrap" style="max-width:460px"><form class="panel" id="login"><h1>Staff sign-in</h1>${LIVE ? '' : '<p class="note">Prototype: leave the password blank and sign in.</p>'}<label class="f">Password<input id="pw" type="password" autocomplete="current-password"></label><p class="err" id="l-err" role="alert"></p><button class="btn red wide">Sign in</button></form></div>`;

function adminOrders() {
  const act = admin.orders.filter(o => ['new', 'ready'].includes(o.status)), old = admin.orders.filter(o => !['new', 'ready'].includes(o.status));
  const b = (o, a, label, k = '') => `<button class="btn sm ${k}" data-act="${a}" data-id="${esc(o.id)}">${label}</button>`;
  const box = o => {
    const open = ['new', 'ready'].includes(o.status), needId = o.restricted && !o.idChecked;
    return `<article class="ord"><div class="hd row between"><div><h2>Order ${o.no}</h2><span>${esc(o.name)}, ${esc(o.phone.replace(/(\d{3})(\d{3})(\d{4})/, '($1) $2-$3'))}</span></div><div class="row"><span class="badge ${o.payment === 'paid' ? 'g' : 'r'}">${{ paid: 'Paid', unpaid: 'Not paid', check: 'Check in Square', processing: 'Processing' }[o.payment]}</span><span class="badge y">${{ new: 'New', ready: 'Ready', done: 'Picked up', cancelled: 'Cancelled' }[o.status]}</span></div></div>
    <div class="stackv"><ul>${o.lines.map(l => `<li><span>${l.qty} × ${esc(l.name)}</span><span>${usd(l.price * l.qty)}</span></li>`).join('')}<li><b>Total with tax</b><b>${usd(o.total)}</b></li></ul>
    ${open ? `${o.restricted ? `<label class="check"><input type="checkbox" data-act="idcheck" data-id="${esc(o.id)}" ${o.idChecked ? 'checked' : ''}><span>I checked a photo ID and the customer is 21 or older</span></label>` : ''}
    ${o.payment === 'check' ? '<p class="note">Square did not confirm this card payment. Look it up in your Square dashboard before taking money again.</p>' : ''}
    ${o.terminalId ? `<p class="note">Waiting for the customer to tap or dip on the Square Terminal.</p><div class="row">${b(o, 't-check', LIVE ? 'Check payment' : 'Simulate card tap')}${b(o, 't-cancel', 'Cancel payment', 'line')}</div>` : `<div class="row">
    ${o.status === 'new' ? b(o, 'ready', 'Mark ready') : ''}${o.payment !== 'paid' && !needId && sqr?.terminal && o.payment === 'unpaid' ? b(o, 't-charge', 'Charge on Square Terminal', 'red') : ''}${o.payment !== 'paid' && !needId ? b(o, 'paid', o.payment === 'check' ? 'Confirmed paid' : 'Paid at register', 'line') : ''}
    ${o.payment === 'paid' && !needId ? b(o, 'done', 'Handed over', 'red') : ''}${b(o, 'cancel', 'Cancel order', 'line')}</div>`}` : `<p class="soft">${o.payment === 'paid' ? `Paid by ${esc(o.method)}${o.status === 'cancelled' ? '. Refund it from your Square dashboard.' : ''}` : 'Not paid'}</p>`}</div></article>`;
  };
  return `<div class="stackv">${act.length ? act.map(box).join('') : '<div class="note"><h2>No open orders</h2><p>New orders show up here. This page refreshes by itself.</p></div>'}${old.length ? `<button class="link" data-act="old" style="justify-self:start">${showOld ? 'Hide' : 'Show'} past orders (${old.length})</button>${showOld ? old.slice(0, 100).map(box).join('') : ''}` : ''}</div>`;
}
const rows = () => {
  const q = adminFind.toLowerCase(), ps = admin.products.filter(p => (!adminCat || p.cat === adminCat) && p.name.toLowerCase().includes(q));
  return ps.map(p => `<div class="prow ${p.active ? '' : 'off'}"><div class="shot">${pic(p)}</div><div><h3>${esc(p.name)}</h3><span class="soft small">${usd(p.price)}, ${p.stock === null ? 'stock not tracked' : p.stock + ' in stock'}${p.active ? '' : ', hidden'}</span> ${p.restricted ? '<span class="badge">21+</span>' : ''}</div><a class="btn sm line" href="#admin-edit-${esc(p.id)}" aria-label="Edit ${esc(p.name)}">Edit</a></div>`).join('') || '<p class="wait">No products match.</p>';
};
const adminProducts = () => `<div class="stackv"><div class="row"><a class="btn red" href="#admin-new">Add a product</a><a class="btn line" href="#admin-import">Import a spreadsheet</a><a class="btn line" href="#admin-categories">Categories</a></div>
  <div class="form c2"><label class="f">Search<input id="af" type="search" value="${esc(adminFind)}"></label><label class="f">Category<select id="ac"><option value="">All (${admin.products.length})</option>${admin.categories.map(c => `<option value="${esc(c.id)}" ${c.id === adminCat ? 'selected' : ''}>${esc(c.name)} (${admin.products.filter(p => p.cat === c.id).length})</option>`).join('')}</select></label></div><div class="plist" id="rows">${rows()}</div></div>`;
function editView(id) {
  const p = id ? admin.products.find(x => x.id === id) : { name: '', cat: admin.categories[0]?.id, price: '', desc: '', art: 'cigar', c1: '#1A1A1A', c2: '#FBD433', stock: null, restricted: true, active: true, img: '' };
  if (!p) return '<h2>That product was deleted</h2><p><a class="link" href="#admin-products">Back to products</a></p>';
  photo = p.img;
  const ck = (i, on, l, s) => `<label class="check"><input type="checkbox" id="${i}" ${on ? 'checked' : ''}><span><b>${l}</b><br><span class="soft small">${s}</span></span></label>`;
  return `<a class="link" href="#admin-products">Back to products</a><form id="edit" data-id="${esc(id || '')}" class="two" novalidate><div class="form c2"><h2 class="full">${id ? 'Edit product' : 'Add a product'}</h2>
  <label class="f full">Name<input id="p-name" maxlength="80" value="${esc(p.name)}"></label>
  <label class="f">Price<input id="p-price" inputmode="decimal" placeholder="12.99" value="${p.price === '' ? '' : (p.price / 100).toFixed(2)}"></label>
  <label class="f">In stock<input id="p-stock" inputmode="numeric" placeholder="Blank if not tracked" value="${p.stock ?? ''}"></label>
  <label class="f full">Category<select id="p-cat">${admin.categories.map(c => `<option value="${esc(c.id)}" ${c.id === p.cat ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
  <label class="f full">Description<textarea id="p-desc" maxlength="400">${esc(p.desc)}</textarea></label>
  <div class="full">${ck('p-restricted', p.restricted, 'Age-restricted (21+)', 'Can only be paid in person, after an ID check. Leave on for tobacco, vapes and anything used to smoke.')}
  ${ck('p-nicotine', p.nicotine, 'Contains nicotine', 'Shows the nicotine warning on the product.')}${ck('p-featured', p.featured, 'Feature on the home page', 'Appears under Popular right now.')}${ck('p-active', p.active, 'Show in the shop', 'Turn off to hide it without deleting.')}</div></div>
  <div class="panel"><h3>Picture</h3><div class="shot" id="prev" style="aspect-ratio:1.3;background:var(--pale);border-radius:10px;overflow:hidden"></div>
  <label class="f">Upload a photo<input type="file" id="p-photo" accept="image/*"></label><button type="button" class="link" data-act="nophoto" id="nophoto" style="justify-self:start">Remove photo, use a drawing</button>
  <fieldset class="arts" id="arts"><legend class="small" style="padding-bottom:6px">Drawing</legend>${SmokyCore.ARTS.map(a => `<label title="${a}"><input type="radio" name="art" value="${a}" aria-label="${a}" ${a === p.art ? 'checked' : ''}><span>${SmokyArt.svg(a, p.c1, p.c2)}</span></label>`).join('')}</fieldset>
  <div class="form c2" id="cols"><label class="f">Main color<input type="color" id="p-c1" value="${esc(p.c1)}"></label><label class="f">Second color<input type="color" id="p-c2" value="${esc(p.c2)}"></label></div>
  <p class="err" id="e-err" role="alert"></p><button class="btn red wide">Save product</button>${id ? `<button type="button" class="btn line wide" data-act="del" data-id="${esc(id)}">Delete product</button>` : ''}</div></form>`;
}
function specialsAdmin() {
  const on = admin.products.filter(p => p.sale), live = p => SmokyCore.onSale(p) && p.active;
  const free = admin.categories.map(c => [c, admin.products.filter(p => p.cat === c.id)]).filter(x => x[1].length);
  return `<div class="two"><div><h2 style="margin-bottom:12px">On special</h2><div class="plist">${on.map(p => `<div class="prow ${live(p) ? '' : 'off'}"><div class="shot">${pic(p)}</div><div><h3>${esc(p.name)}</h3><span class="small"><b>${usd(p.sale)}</b> <s>${usd(p.price)}</s> <span class="soft">${live(p) ? (p.saleEnds ? 'Ends ' + until(p.saleEnds) : 'No end date') : p.active ? 'Ended' : 'Product is hidden'}</span></span></div><button class="btn sm line" data-act="endsale" data-id="${esc(p.id)}" aria-label="Remove special on ${esc(p.name)}">Remove</button></div>`).join('') || '<p class="wait">Nothing is on special.</p>'}</div></div>
  <form class="panel" id="special" novalidate><h3>Add or change a special</h3><label class="f">Product<select id="s-prod"><option value="">Choose a product</option>${free.map(([c, ps]) => `<optgroup label="${esc(c.name)}">${ps.map(p => `<option value="${esc(p.id)}">${esc(p.name)} (${usd(p.price)})</option>`).join('')}</optgroup>`).join('')}</select></label>
  <label class="f">Special price<input id="s-price" inputmode="decimal" placeholder="9.99"></label><label class="f">Last day<input id="s-end" type="date"><small>Leave blank to run until you remove it.</small></label>
  <p class="note small" id="s-warn" hidden>This product contains nicotine. Some cities, states and brand agreements limit discounts on these. Check before you post it.</p><p class="err" id="sp-err" role="alert"></p><button class="btn red">Save special</button></form></div>`;
}
const importView = () => `<a class="link" href="#admin-products">Back to products</a><div class="two"><form class="stackv" id="import"><h2>Import a spreadsheet</h2><p>Save your list from Excel or Google Sheets as a CSV file, then choose it here. A product with the same name and category is updated; anything else is added.</p>
  <label class="f">CSV file<input type="file" id="csvf" accept=".csv,text/csv"></label><label class="f">Or paste the rows<textarea id="csv" style="min-height:190px" spellcheck="false" placeholder="name,category,price"></textarea></label><p class="err" id="i-err" role="alert"></p><div id="i-out"></div>
  <div class="row"><button class="btn red">Import products</button><button type="button" class="btn line" data-act="sample">Fill in an example</button></div></form>
  <div class="panel"><h3>Columns</h3><dl class="sum" style="grid-template-columns:auto 1fr;gap:8px 16px">${[['name', 'Required'], ['category', 'Required. New ones are created'], ['price', 'Required, like 12.99'], ['description', 'Optional'], ['stock', 'Optional. Blank means not tracked'], ['age_restricted', 'yes or no. Blank means yes'], ['nicotine', 'yes or no'], ['featured', 'yes or no']].map(([a, b]) => `<dt><b>${a}</b></dt><dd style="text-align:left">${b}</dd>`).join('')}</dl></div></div>`;
const catsView = () => `<a class="link" href="#admin-products">Back to products</a><div class="two"><div><h2 style="margin-bottom:12px">Categories</h2><div class="plist">${admin.categories.map(c => { const n = admin.products.filter(p => p.cat === c.id).length; return `<div class="prow"><div class="shot">${SmokyArt.svg(c.art, '#1A1A1A', '#FBD433')}</div><div><h3>${esc(c.name)}</h3><span class="soft small">${n} product${n === 1 ? '' : 's'}</span></div>${n ? '' : `<button class="btn sm line" data-act="delcat" data-id="${esc(c.id)}">Delete</button>`}</div>`; }).join('')}</div></div>
  <form class="panel" id="newcat"><h3>Add a category</h3><label class="f">Name<input id="k-name" maxlength="30"></label><label class="f">Drawing<select id="k-art">${SmokyCore.ARTS.map(a => `<option>${a}</option>`).join('')}</select></label><p class="err" id="k-err" role="alert"></p><button class="btn red">Add category</button></form></div>`;
function squareView() {
  const s = sqr, how = `<div class="panel"><h3>How customers pay</h3><p><b>Items for everyone</b> such as drinks and snacks: by card in the app, or at the counter.</p><p><b>21+ items:</b> reserved in the app, then paid by tap or dip on your Square Terminal after you check ID. Square requires the card to be present for age-restricted products.</p></div>`;
  if (!s.connected) return `<div class="two"><div class="stackv"><h2>Connect Square</h2><p>Log in with your own Square account. You type your password on Square’s site, and this app never sees it.</p>
    ${!s.configured ? '<p class="note"><b>One setup step first.</b> Add SQUARE_APP_ID and SQUARE_APP_SECRET to the server settings. The README walks through it.</p>' : LIVE ? `<p><a class="btn red" href="/api/admin/square/connect">Log in with Square</a></p>${s.sandbox ? '<p class="note">Test mode: open your sandbox seller test account in the Square Developer Console first, then log in here.</p>' : ''}` : '<p><button class="btn red" data-act="sq-demo">Log in with Square (demo)</button></p><p class="note">The prototype pretends to connect so you can see the payment screens. The real login works once the app runs on a server.</p>'}<p class="err" id="s-err" role="alert"></p></div>${how}</div>`;
  return `<div class="two"><div class="stackv"><div class="row"><h2>Square is connected</h2>${s.sandbox ? '<span class="badge y">Test mode</span>' : ''}</div><p>${esc(s.merchant)}</p>
    <label class="f">Location<select id="s-loc" ${LIVE ? '' : 'disabled'}>${s.locations.map(l => `<option value="${esc(l.id)}" ${l.id === s.locationId ? 'selected' : ''}>${esc(l.name)}</option>`).join('')}</select></label>
    <div class="panel"><h3>Square Terminal</h3>${s.terminal ? '<p>Paired. Use “Charge on Square Terminal” on any open order.</p>' : s.pairing ? `<p>On the Terminal, sign out, choose <b>Use a device code</b> and enter:</p><p class="code">${esc(s.pairing)}</p><button class="btn" data-act="pair-check">I entered the code</button>` : '<p>Pair your Terminal to send order totals straight to it.</p><button class="btn" data-act="pair">Get a pairing code</button>'}</div>
    <p class="err" id="s-err" role="alert"></p><button class="btn line" data-act="sq-off" style="justify-self:start">Disconnect Square</button></div>${how}</div>`;
}
const shopView = () => { const s = admin.shop, f = (i, l, v, x = '') => `<label class="f">${l}<input id="${i}" value="${esc(v)}" ${x}></label>`; return `<form class="form c2" id="shop" style="max-width:760px"><h2 class="full">Shop details</h2>${f('h-name', 'Shop name', s.name)}${f('h-phone', 'Phone', s.phone)}${f('h-address', 'Address', s.address)}${f('h-hours', 'Hours', s.hours)}${f('h-tax', 'Sales tax %', s.taxRate, 'inputmode="decimal"')}<p class="err full" id="h-err" role="alert"></p><p class="full row"><button class="btn red">Save details</button>${LIVE ? '' : '<button type="button" class="btn line" data-act="reset">Reset the prototype</button>'}</p></form>`; };

async function adminView(h) {
  if (!LIVE && !demo.admin) return loginView();
  try { [admin, sqr] = await Promise.all([call('GET', '/admin/data'), call('GET', '/admin/square')]); }
  catch (e) { if (e.status === 401) return loginView(); throw e; }
  const at = h === 'admin' || h === 'admin-square' || h === 'admin-shop' || h === 'admin-specials' ? h : 'admin-products';
  const body = h === 'admin' ? adminOrders() : h === 'admin-square' ? squareView() : h === 'admin-shop' ? shopView() : h === 'admin-specials' ? specialsAdmin() : h === 'admin-new' ? editView() : h.startsWith('admin-edit-') ? editView(h.slice(11)) : h === 'admin-import' ? importView() : h === 'admin-categories' ? catsView() : adminProducts();
  return `<div class="wrap">${adminNav(at)}${body}</div>`;
}

/* ---------- drawing ---------- */
const route = () => { let h = ''; try { h = decodeURIComponent(location.hash.slice(1)); } catch { /* bad link */ } return /^(menu|specials|bag|orders|admin|(cat|item|admin)-[\w-]+)$/.test(h) ? h : 'home'; };
async function draw(keep) {
  const turn = ++drawn, h = route(), y = scrollY, foc = keep && document.activeElement?.id;
  clearTimeout(timer);
  let html;
  try {
    store ||= await call('GET', '/store');
    html = h === 'home' ? homeView() : h === 'menu' ? menuView() : h === 'specials' ? specialsView() : h.startsWith('cat-') ? menuView(h.slice(4)) : h.startsWith('item-') ? itemView(h.slice(5)) : h === 'bag' ? bagView() : h === 'orders' ? await ordersView() : await adminView(h);
  } catch (e) { html = `<div class="wrap stackv"><h1>The shop did not load</h1><p>${esc(e.message)}</p><p><button class="btn" data-act="retry">Try again</button></p></div>`; }
  if (turn !== drawn) return;
  $('view').innerHTML = html; chrome(); gate();
  if (keep) { scrollTo(0, y); if (foc) $(foc)?.focus({ preventScroll: true }); } else { scrollTo(0, 0); $('view').focus({ preventScroll: true }); }
  document.querySelector('.chips [aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  if (h === 'bag') mountCard();
  if ($('edit')) preview();
  if (LIVE && (h === 'admin' || h === 'orders') && admin !== undefined) timer = setTimeout(() => { if (!document.hidden && !busy) draw(true); else timer = setTimeout(() => draw(true), 8000); }, 8000);
}
function preview() {
  const a = document.querySelector('[name=art]:checked')?.value, c1 = $('p-c1').value, c2 = $('p-c2').value;
  $('prev').innerHTML = pic({ img: photo, art: a, c1, c2 });
  $('nophoto').hidden = !photo; $('arts').hidden = $('cols').hidden = !!photo;
  if (photo) { $('arts').style.display = $('cols').style.display = 'none'; } else { $('arts').style.display = $('cols').style.display = ''; }
}
/* Photos are shrunk in the browser before upload */
async function shrink(file) {
  const url = URL.createObjectURL(file);
  try {
    const im = new Image(); im.src = url; await im.decode();
    const k = Math.min(1, 720 / Math.max(im.width, im.height)), c = document.createElement('canvas');
    c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', .82);
  } catch { throw new Error('That photo could not be opened. Try a JPG or PNG.'); } finally { URL.revokeObjectURL(url); }
}

/* ---------- actions ---------- */
async function run(fn, errId) {
  if (busy) return;
  busy = true; if (errId && $(errId)) $(errId).textContent = '';
  try { await fn(); }
  catch (e) { if (e.status === 401 && route() !== 'admin') draw(); else if (errId && $(errId)) $(errId).textContent = e.message; else toast(e.message); }
  busy = false;
}
const orderAct = (id, path, body) => run(async () => { try { await call('POST', `/admin/orders/${id}${path}`, body); } finally { await draw(true); } });
const refreshStore = async () => { store = await call('GET', '/store'); };
function sure(b, label) {            // second tap confirms; no browser pop-ups
  if (b.dataset.sure) return true;
  const was = b.textContent; b.dataset.sure = 1; b.textContent = label;
  setTimeout(() => { if (b.isConnected) { delete b.dataset.sure; b.textContent = was; } }, 4000);
  return false;
}
const ACT = {
  'gate-yes'() { gate.ok = true; mem.set('over21', true); gate(); $('view').focus({ preventScroll: true }); },
  'gate-no'() { gate(true); }, 'gate-back'() { gate(); }, retry() { store = null; draw(); },
  add(b) { const id = b.dataset.id, n = b.classList.contains('add') ? 1 : +$('q').textContent; setBag(id, (bag[id] || 0) + n); toast(`${prod(id).name} added`); },
  'q-'() { $('q').textContent = Math.max(1, +$('q').textContent - 1); }, 'q+'() { $('q').textContent = Math.min(20, +$('q').textContent + 1); },
  less(b) { keepWho(); setBag(b.dataset.id, bag[b.dataset.id] - 1); draw(true); }, more(b) { keepWho(); setBag(b.dataset.id, bag[b.dataset.id] + 1); draw(true); },
  clear() { find = ''; if (route() === 'menu') draw(); },
  logout() { run(async () => { await call('POST', '/admin/logout', {}); admin = null; location.hash = 'home'; }); },
  old() { showOld = !showOld; draw(true); },
  idcheck(b) { orderAct(b.dataset.id, '', { idChecked: b.checked }); },
  ready(b) { orderAct(b.dataset.id, '', { status: 'ready' }); }, done(b) { orderAct(b.dataset.id, '', { status: 'done' }); },
  paid(b) { orderAct(b.dataset.id, '', { paid: true }); },
  cancel(b) { if (sure(b, 'Tap again to cancel')) orderAct(b.dataset.id, '', { status: 'cancelled' }); },
  't-charge'(b) { orderAct(b.dataset.id, '/terminal', {}); }, 't-check'(b) { orderAct(b.dataset.id, '/terminal-check', {}); }, 't-cancel'(b) { orderAct(b.dataset.id, '/terminal-cancel', {}); },
  nophoto() { photo = ''; $('p-photo').value = ''; preview(); },
  del(b) { if (sure(b, 'Tap again to delete')) run(async () => { await call('DELETE', '/admin/products/' + b.dataset.id); await refreshStore(); location.hash = 'admin-products'; toast('Product deleted'); }, 'e-err'); },
  endsale(b) { run(async () => { await call('POST', '/admin/specials', { id: b.dataset.id, sale: null }); await refreshStore(); await draw(true); }); },
  delcat(b) { run(async () => { await call('DELETE', '/admin/categories/' + b.dataset.id); await refreshStore(); await draw(true); }); },
  sample() { $('csv').value = 'name,category,price,description,stock,age_restricted,nicotine\nVanilla Tip Cigarillos,Cigars,6.99,"Sweet tip, pack of five",30,yes,yes\nGlass Cleaner 12 oz,Accessories,8.99,Cleans glass and metal,18,no,no\nPeach Iced Tea,Drinks and snacks,2.49,Cold bottle,40,no,no'; },
  'sq-demo'() { run(async () => { await call('POST', '/admin/square/demo', { on: true }); await refreshStore(); await draw(); }); },
  'sq-off'(b) { if (sure(b, 'Tap again to disconnect')) run(async () => { await call('POST', LIVE ? '/admin/square/disconnect' : '/admin/square/demo', { on: false }); await refreshStore(); await draw(); }, 's-err'); },
  pair() { run(async () => { await call('POST', '/admin/square/pair', {}); await draw(true); }, 's-err'); },
  'pair-check'() { run(async () => { const s = await call('POST', '/admin/square/pair-check', {}); if (!s.terminal) throw new Error('Not paired yet. Give the Terminal a few seconds and try again.'); await draw(true); }, 's-err'); },
  reset(b) { if (sure(b, 'Tap again to erase changes')) { for (const k of ['shop', 'bag', 'mine', 'demoSquare']) try { localStorage.removeItem('smoky.' + k); } catch { /* storage off */ } Object.assign(demo.state, smokySeed()); demo.square = false; bag = {}; mine = []; store = null; location.hash = 'home'; toast('Prototype reset'); } }
};
const keepWho = () => { if ($('c-name')) who = { name: $('c-name').value, phone: $('c-phone').value }; };

document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b && b.type !== 'checkbox') ACT[b.dataset.act]?.(b); });
document.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.act === 'idcheck') ACT.idcheck(t);
  if (t.id === 'ac') { adminCat = t.value; $('rows').innerHTML = rows(); }
  if (t.id === 's-prod') $('s-warn').hidden = !admin.products.find(p => p.id === t.value)?.nicotine;
  if (t.name === 'art') preview();
  if (t.id === 's-loc') run(async () => { await call('POST', '/admin/square/location', { id: t.value }); await refreshStore(); await draw(true); }, 's-err');
  if (t.id === 'p-photo' && t.files[0]) run(async () => { photo = await shrink(t.files[0]); preview(); }, 'e-err');
  if (t.id === 'csvf' && t.files[0]) t.files[0].text().then(x => { $('csv').value = x; });
});
document.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'find') { find = t.value; const h = route(); $('list').innerHTML = menuList(h.startsWith('cat-') ? h.slice(4) : ''); }
  if (t.id === 'af') { adminFind = t.value; $('rows').innerHTML = rows(); }
  if (t.id === 'p-c1' || t.id === 'p-c2') preview();
});
document.addEventListener('submit', e => {
  const f = e.target.id;
  if (f === 'checkout') return checkout(e);
  e.preventDefault();
  if (f === 'login') run(async () => { await call('POST', '/admin/login', { password: $('pw').value }); await draw(); }, 'l-err');
  if (f === 'edit') run(async () => {
    await call('POST', '/admin/products', { id: e.target.dataset.id || undefined, name: $('p-name').value, price: $('p-price').value, stock: $('p-stock').value.trim(), cat: $('p-cat').value, desc: $('p-desc').value, art: document.querySelector('[name=art]:checked').value, c1: $('p-c1').value, c2: $('p-c2').value, img: photo, restricted: $('p-restricted').checked, nicotine: $('p-nicotine').checked, featured: $('p-featured').checked, active: $('p-active').checked });
    await refreshStore(); location.hash = 'admin-products'; toast('Product saved');
  }, 'e-err');
  if (f === 'special') run(async () => {
    const d = $('s-end').value;           // the special runs through the end of that day, shop time
    await call('POST', '/admin/specials', { id: $('s-prod').value, sale: $('s-price').value, ends: d ? new Date(d + 'T23:59:59').getTime() : null });
    await refreshStore(); await draw(true); toast('Special saved');
  }, 'sp-err');
  if (f === 'import') run(async () => {
    const r = await call('POST', '/admin/import', { csv: $('csv').value }); await refreshStore();
    $('i-out').innerHTML = `<div class="note"><b>${r.added} added, ${r.updated} updated${r.errors.length ? `, ${r.errors.length} skipped` : ''}.</b>${r.errors.slice(0, 20).map(x => `<br>${esc(x)}`).join('')}<br><a href="#admin-products">See products</a></div>`;
  }, 'i-err');
  if (f === 'newcat') run(async () => { await call('POST', '/admin/categories', { name: $('k-name').value, art: $('k-art').value }); await refreshStore(); await draw(); }, 'k-err');
  if (f === 'shop') run(async () => { await call('POST', '/admin/shop', { name: $('h-name').value, phone: $('h-phone').value, address: $('h-address').value, hours: $('h-hours').value, taxRate: $('h-tax').value }); await refreshStore(); await draw(true); toast('Details saved'); }, 'h-err');
});
addEventListener('hashchange', () => { if (!/^(menu|cat-)/.test(route())) find = ''; draw(); });
draw();
}
