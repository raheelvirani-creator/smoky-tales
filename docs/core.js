/* Smoky Tales: shop rules shared by the server and the browser demo.
   Everything that decides prices, stock, age rules and orders lives here. */
(function (root) {
  'use strict';

  class Fail extends Error {
    constructor(message, status = 400) { super(message); this.status = status; }
  }

  const id = (n = 8) => [...globalThis.crypto.getRandomValues(new Uint8Array(n))]
    .map(b => b.toString(16).padStart(2, '0')).join('');
  const text = (v, max) => String(v ?? '').trim().slice(0, max);
  const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
  const cents = v => {
    const s = String(v ?? '').replace(/[$,\s]/g, '');
    if (!/^\d{1,6}(\.\d{1,2})?$/.test(s)) throw new Fail('Enter a price like 12.99');
    return Math.round(parseFloat(s) * 100);
  };
  const isImage = v => /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v) || /^img\/[\w.-]+$/.test(v);
  const isColor = v => /^#[0-9a-f]{6}$/i.test(v);
  const ARTS = ['cigar', 'hookah', 'vape', 'pipe', 'papers', 'lighter', 'grinder', 'can', 'chips', 'tin', 'bottle', 'box'];
  /* A special counts only while it is below the normal price and has not ended */
  const onSale = p => p.sale > 0 && p.sale < p.price && (!p.saleEnds || p.saleEnds > Date.now());
  const priceOf = p => onSale(p) ? p.sale : p.price;

  /* Rows of a CSV file, with quoted cells handled */
  function parseCsv(src) {
    const rows = [[]]; let cell = '', q = false;
    src = String(src).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
    for (let i = 0; i < src.length; i++) {
      const c = src[i];
      if (q) {
        if (c === '"' && src[i + 1] === '"') { cell += '"'; i++; }
        else if (c === '"') q = false;
        else cell += c;
      } else if (c === '"') q = true;
      else if (c === ',') { rows.at(-1).push(cell); cell = ''; }
      else if (c === '\n') { rows.at(-1).push(cell); cell = ''; rows.push([]); }
      else cell += c;
    }
    rows.at(-1).push(cell);
    return rows.filter(r => r.some(x => x.trim()));
  }

  function createCore(state, save = () => {}) {
    const product = pid => state.products.find(p => p.id === pid);
    const order = oid => {
      const o = state.orders.find(x => x.id === oid);
      if (!o) throw new Fail('Order not found', 404);
      return o;
    };
    const restock = o => o.lines.forEach(l => {
      const p = product(l.id);
      if (p && p.stock !== null) p.stock += l.qty;
    });

    function quote(items) {
      if (!Array.isArray(items) || !items.length) throw new Fail('Your bag is empty');
      if (items.length > 50) throw new Fail('That is too many different items for one order');
      const want = new Map();
      for (const it of items) {
        const qty = Number(it?.qty);
        if (!Number.isInteger(qty) || qty < 1 || qty > 20) throw new Fail('Choose between 1 and 20 of each item');
        want.set(it.id, (want.get(it.id) || 0) + qty);
      }
      const lines = [];
      let subtotal = 0, restricted = false;
      for (const [pid, qty] of want) {
        const p = product(pid);
        if (!p || !p.active) throw new Fail('An item in your bag is no longer available. Remove it and try again.');
        if (p.stock !== null && p.stock < qty) {
          throw new Fail(p.stock ? `Only ${p.stock} left of ${p.name}` : `${p.name} is sold out`);
        }
        lines.push({ id: p.id, name: p.name, price: priceOf(p), qty });
        subtotal += priceOf(p) * qty;
        restricted = restricted || p.restricted;
      }
      const tax = Math.round(subtotal * state.shop.taxRate / 100);
      return { lines, subtotal, tax, total: subtotal + tax, restricted };
    }

    /* pay=true means a card will be charged online. Age-restricted items never can be. */
    function placeOrder(b, pay) {
      const key = text(b.key, 64);
      if (key.length < 8) throw new Fail('Missing order key');
      const seen = state.orders.find(o => o.key === key);
      if (seen) return { order: seen, repeat: true };
      if (b.over21 !== true) throw new Fail('You must confirm you are 21 or older', 403);
      const name = text(b.name, 60), phone = String(b.phone ?? '').replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
      if (!name) throw new Fail('Enter a name for the order');
      if (phone.length !== 10) throw new Fail('Enter a 10-digit phone number');
      const q = quote(b.items);
      if (b.total !== undefined && b.total !== q.total) throw new Fail('A price in your bag has changed. Check the new total and try again.', 409);
      if (pay && q.restricted) throw new Fail('Orders with 21+ items are paid at the counter, with ID', 403);
      q.lines.forEach(l => { const p = product(l.id); if (p.stock !== null) p.stock -= l.qty; });
      const o = {
        id: id(), token: id(16), key, no: state.nextNo++, at: Date.now(), name, phone, ...q,
        status: 'new', payment: pay ? 'processing' : 'unpaid', method: '', idChecked: false
      };
      state.orders.unshift(o);
      save();
      return { order: o, repeat: false };
    }

    function dropOrder(o) {            // used when a card is declined
      restock(o);
      state.orders = state.orders.filter(x => x !== o);
      save();
    }

    const publicOrder = o => ({
      token: o.token, no: o.no, at: o.at, name: o.name, lines: o.lines, subtotal: o.subtotal, tax: o.tax,
      total: o.total, restricted: o.restricted, status: o.status, payment: o.payment
    });
    const publicStore = () => ({
      shop: state.shop, categories: state.categories,
      products: state.products.filter(p => p.active).map(p => ({ ...p, sale: onSale(p) ? p.sale : null }))
    });

    function cleanProduct(b, old) {
      const name = text(b.name, 80);
      if (!name) throw new Fail('Enter a product name');
      if (!state.categories.some(c => c.id === b.cat)) throw new Fail('Pick a category');
      const stock = b.stock === '' || b.stock === null || b.stock === undefined ? null : Number(b.stock);
      if (stock !== null && (!Number.isInteger(stock) || stock < 0 || stock > 99999)) throw new Fail('Stock must be a whole number, or blank');
      const img = b.img ? String(b.img) : '';
      if (img && !isImage(img)) throw new Fail('That photo could not be used. Try a JPG or PNG.');
      return {
        id: old?.id || slug(name) + '-' + id(3), name, cat: b.cat, price: cents(b.price), desc: text(b.desc, 400),
        art: ARTS.includes(b.art) ? b.art : 'tin', c1: isColor(b.c1) ? b.c1 : '#1A1A1A', c2: isColor(b.c2) ? b.c2 : '#FBD433',
        img, stock, restricted: b.restricted !== false, nicotine: !!b.nicotine, featured: !!b.featured, active: b.active !== false,
        sale: old?.sale ?? null, saleEnds: old?.saleEnds ?? null
      };
    }

    function saveProduct(b) {
      const old = b.id ? product(b.id) : null;
      if (b.id && !old) throw new Fail('That product was deleted', 404);
      const p = cleanProduct(b, old);
      if (old) Object.assign(old, p); else state.products.unshift(p);
      save();
      return p;
    }

    /* Put a product on special, or take it off when sale is null */
    function setSpecial(b) {
      const p = product(b.id);
      if (!p) throw new Fail('Pick a product');
      if (b.sale === null) { p.sale = p.saleEnds = null; save(); return p; }
      const sale = cents(b.sale), ends = b.ends ? Number(b.ends) : null;
      if (sale < 1 || sale >= p.price) throw new Fail(`The special must be less than the normal price of $${(p.price / 100).toFixed(2)}`);
      if (ends !== null && !(ends > Date.now())) throw new Fail('Pick an end date that has not passed');
      p.sale = sale; p.saleEnds = ends; save();
      return p;
    }

    function addCategory(name, art) {
      name = text(name, 30);
      const cid = slug(name);
      if (!cid) throw new Fail('Enter a category name');
      const old = state.categories.find(c => c.id === cid || c.name.toLowerCase() === name.toLowerCase());
      if (old) return old;
      const c = { id: cid, name, art: ARTS.includes(art) ? art : 'tin' };
      state.categories.push(c);
      return c;
    }

    /* Columns: name, category, price, description, stock, age_restricted, nicotine, featured */
    function importCsv(src) {
      const [head, ...rows] = parseCsv(src);
      if (!head) throw new Fail('That file is empty');
      const cols = head.map(h => h.trim().toLowerCase().replace(/\s+/g, '_'));
      for (const need of ['name', 'category', 'price']) {
        if (!cols.includes(need)) throw new Fail(`The file needs a "${need}" column`);
      }
      if (rows.length > 2000) throw new Fail('Import up to 2,000 products at a time');
      const yes = v => /^(y|yes|true|1)$/i.test(v), no = v => /^(n|no|false|0)$/i.test(v);
      let added = 0, updated = 0; const errors = [];
      rows.forEach((r, i) => {
        const g = k => (r[cols.indexOf(k)] ?? '').trim();
        const has = k => cols.includes(k) && g(k) !== '';
        try {
          cents(g('price'));
          if (!g('name')) throw new Fail('Name is blank');
          const cat = addCategory(g('category'), 'tin');
          const old = state.products.find(p => p.cat === cat.id && p.name.toLowerCase() === g('name').toLowerCase());
          const b = {
            art: cat.art, c1: '#1A1A1A', c2: '#FBD433', ...old, id: old?.id,
            name: g('name'), cat: cat.id, price: g('price'),
            desc: has('description') ? g('description') : old?.desc,
            stock: has('stock') ? g('stock') : old?.stock ?? null,
            restricted: has('age_restricted') ? !no(g('age_restricted')) : old?.restricted ?? true,
            nicotine: has('nicotine') ? yes(g('nicotine')) : old?.nicotine,
            featured: has('featured') ? yes(g('featured')) : old?.featured
          };
          const p = cleanProduct(b, old);
          if (old) { Object.assign(old, p); updated++; } else { state.products.push(p); added++; }
        } catch (e) { errors.push(`Row ${i + 2}: ${e.message}`); }
      });
      save();
      return { added, updated, errors };
    }

    function updateOrder(oid, b) {
      const o = order(oid);
      if (o.status === 'cancelled') throw new Fail('That order was cancelled');
      if (typeof b.idChecked === 'boolean') o.idChecked = b.idChecked;
      if (b.paid === true) {
        if (o.terminalId) throw new Fail('A Terminal payment is still open for this order');
        if (o.payment === 'paid') throw new Fail('Already paid');
        if (o.restricted && !o.idChecked) throw new Fail('Check ID before taking payment');
        o.payment = 'paid'; o.method = 'counter';
      }
      if (b.status) {
        if (!['new', 'ready', 'done', 'cancelled'].includes(b.status)) throw new Fail('Unknown status');
        if (o.status === 'done') throw new Fail('That order is already picked up');
        if (b.status === 'done') {
          if (o.restricted && !o.idChecked) throw new Fail('Check ID before handing over the order');
          if (o.payment !== 'paid') throw new Fail('Take payment before handing over the order');
        }
        if (b.status === 'cancelled') {
          if (o.terminalId) throw new Fail('Cancel the Terminal payment first');
          restock(o);
        }
        o.status = b.status;
      }
      save();
      return o;
    }

    function saveShop(b) {
      const rate = Number(b.taxRate);
      if (!(rate >= 0 && rate <= 25)) throw new Fail('Tax rate must be between 0 and 25');
      Object.assign(state.shop, {
        name: text(b.name, 40) || 'Smoky Tales', address: text(b.address, 120), phone: text(b.phone, 30),
        hours: text(b.hours, 120), taxRate: rate
      });
      save();
      return state.shop;
    }

    /* One small router, used by the server and by the browser demo */
    function handle(method, path, b = {}) {
      const [, a, c, d] = path.split('/');
      const at = `${method} ${a}${c ? '/' + (a === 'admin' ? c : ':id') : ''}${d ? '/:id' : ''}`;
      switch (at) {
        case 'GET store': return publicStore();
        case 'GET orders/:id': {
          const o = state.orders.find(x => x.token === c);
          if (!o) throw new Fail('Order not found', 404);
          return publicOrder(o);
        }
        case 'POST orders': return publicOrder(placeOrder(b, false).order);
        case 'GET admin/data': return state;
        case 'POST admin/products': return saveProduct(b);
        case 'DELETE admin/products/:id':
          state.products = state.products.filter(p => p.id !== d); save(); return {};
        case 'POST admin/specials': return setSpecial(b);
        case 'POST admin/categories': { const k = addCategory(b.name, b.art); save(); return k; }
        case 'DELETE admin/categories/:id':
          if (state.products.some(p => p.cat === d)) throw new Fail('Move or delete the products in this category first');
          state.categories = state.categories.filter(k => k.id !== d); save(); return {};
        case 'POST admin/import': return importCsv(b.csv);
        case 'POST admin/shop': return saveShop(b);
        case 'POST admin/orders/:id': return updateOrder(d, b);
      }
      throw new Fail('Not found', 404);
    }

    return { handle, placeOrder, dropOrder, publicOrder, order, quote, save };
  }

  const api = { createCore, Fail, ARTS, parseCsv, onSale };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SmokyCore = api;
})(typeof self !== 'undefined' ? self : this);
