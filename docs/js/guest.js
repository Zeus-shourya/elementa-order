/* Guest app: scan table QR -> browse menu -> customise -> order -> live status -> request bill -> thank you. */
(async () => {
  const { $, $$, inr, esc, uid, icon, store, emit, on, CFG } = EF;
  const app = $('#app'), sheet = $('#sheet'), veil = $('#veil');
  const qs = new URLSearchParams(location.search);
  const T = EF.table(qs.get('t'));

  if (!T || qs.get('k') !== T.key) {
    app.innerHTML = `<div class="badqr"><img src="img/elementa-logo.png" alt="Elementa Farms"><h1>Scan the QR on your table</h1>
      <p class="muted">This link isn't connected to a table. Please scan the QR code on your table to see the menu and order.</p></div>`;
    return;
  }

  const menu = await EF.loadMenu();
  const SPICE = ['Mild', 'Medium', 'Hot'];
  const catOf = id => menu.categories.find(c => c.id === id) || {};
  let sid = store.get(`ef-sid-${T.id}`) || null;
  let cart = store.get(`ef-cart-${T.id}`, []);
  let view = 'menu', vegOnly = false, query = '', lastStatus = {};
  const saveCart = () => store.set(`ef-cart-${T.id}`, cart);

  /* ---------- helpers ---------- */
  const items = () => EF.liveItems(EF.state);
  const itemById = id => items().find(i => i.id === id);
  const photo = (it, big) => it.img
    ? `<div class="ph"><img src="img/${it.img}" alt="${esc(it.name)}" loading="lazy" style="object-position:${it.imgPos || 'center'}"></div>`
    : `<div class="ph ${catOf(it.cat).tone || ''}">${icon(catOf(it.cat).icon || 'dish')}</div>`;
  const lineKey = l => [l.i, l.o.pick || '', l.o.spice || '', (l.o.add || []).join('+'), l.note || ''].join('|');
  const lineUnit = l => l.p + (l.o.addP || 0);
  const cartQty = id => cart.filter(l => l.i === id).reduce((s, l) => s + l.q, 0);
  const cartSub = () => cart.reduce((s, l) => s + lineUnit(l) * l.q, 0);
  const cartCount = () => cart.reduce((s, l) => s + l.q, 0);
  const myOrders = () => Object.values(EF.state.orders).filter(o => o.table === T.id && o.sid === sid).sort((a, b) => a.ts - b.ts);
  const myClose = () => { const os = myOrders(); if (!os.length || os.some(o => !o.closed)) return null; return EF.state.closes.filter(c => c.table === T.id).pop() || null; };
  const myCalls = () => Object.values(EF.state.calls).filter(c => c.table === T.id && c.sid === sid);

  /* ---------- render ---------- */
  function render() {
    $$('.cartbar, .statusbar').forEach(b => b.remove());
    document.body.classList.toggle('has-cart', cartCount() > 0 && view === 'menu');
    if (myClose() && view !== 'menu-new') return renderThanks();
    if (view === 'track') return renderTrack();
    renderMenu();
  }

  function head() {
    const n = myOrders().filter(o => !o.closed).length;
    return `<header class="g-top" id="gtop"><img src="img/elementa-logo.png" alt="Elementa Farms">
      <div style="display:flex;gap:8px;align-items:center">${n ? `<button class="btn line sm" data-go="track">${icon('bill')} My order</button>` : ''}
      <span class="g-table">${icon('table')} ${esc(T.name)}</span></div></header>`;
  }

  function renderMenu() {
    const all = items().filter(i => (!vegOnly || i.veg) && (!query || [i.name, i.desc, ...(i.tags || [])].join(' ').toLowerCase().includes(query)));
    const cats = menu.categories.filter(c => all.some(i => i.cat === c.id));
    const specials = all.filter(i => i.special && i.avail !== false);
    app.innerHTML = head() + `
      <div class="g-hero"><img src="img/${T.area === 'Terrace' ? 'courtyard-wide' : 'courtyard-dining'}.jpg" alt=""><div><small>${esc(T.area)} · ${esc(T.name)}</small><h1>What would you like today?</h1></div></div>
      <div class="g-tools"><label class="g-search">${icon('search')}<input type="search" placeholder="Search dishes" value="${esc(query)}" aria-label="Search the menu"></label>
        <button class="vegtoggle ${vegOnly ? 'on' : ''}" type="button" aria-pressed="${vegOnly}"><span class="veg"></span>Veg<span class="sw"></span></button></div>
      <nav class="g-cats" aria-label="Menu sections">${specials.length ? `<button data-cat="special">${icon('star')}Today's special</button>` : ''}${cats.map(c => `<button data-cat="${c.id}">${icon(c.icon)}${esc(c.name)}</button>`).join('')}</nav>
      ${specials.length ? section('special', "Today's special", specials) : ''}
      ${cats.map(c => section(c.id, c.name, all.filter(i => i.cat === c.id))).join('') || '<p class="empty">No dishes match your search.</p>'}
      <p class="muted" style="text-align:center;font-size:13px;margin:26px 16px 0">Prices in ₹. GST as applicable (5%) added at billing. Drinks marked MRP are charged at MRP.<br>Photos show each dish as commonly served · <a href="credits.html" style="color:inherit">Photo credits</a></p>`;
    bars();
    wireMenu();
  }

  function section(id, title, list) {
    return `<section class="g-sec" id="sec-${id}"><h2>${esc(title)} <small>${list.length}</small></h2>${list.map(itemRow).join('')}</section>`;
  }
  function itemRow(it) {
    const q = cartQty(it.id), out = it.avail === false;
    const base = menu.items.find(m => m.id === it.id);
    const priceTxt = (base && base.price !== it.price ? `<s>${inr(base.price)}</s>${inr(it.price)}` : inr(it.price)) + (it.mrp ? ' <small class="mrp">MRP</small>' : '');
    const ctl = out ? `<span class="sold">Sold out</span>`
      : q ? `<div class="stepper"><button data-dec="${it.id}" aria-label="Remove one">${icon('minus')}</button><b>${q}</b><button data-add="${it.id}" aria-label="Add one">${icon('plus')}</button></div>`
      : `<button class="addbtn" data-add="${it.id}">ADD ${icon('plus')}</button>`;
    return `<article class="item ${out ? 'out' : ''}"><div class="info" data-open="${it.id}">
        <div class="name"><span class="veg ${it.veg ? '' : 'non'}"></span>${esc(it.name)}</div>
        ${it.special ? '<span class="tag special">Today\'s special</span>' : (it.tags || []).map(t => `<span class="tag">${esc(t)}</span>`).join(' ')}
        <div class="price">${priceTxt}</div><p>${esc(it.desc)}</p></div>
        <div class="media"><div data-open="${it.id}">${photo(it)}</div>${ctl}</div></article>`;
  }

  function bars() {
    $$('.cartbar, .statusbar').forEach(b => b.remove());
    const active = myOrders().filter(o => !o.closed && o.status !== 'served');
    if (active.length && view === 'menu') {
      const o = active[active.length - 1];
      const b = document.createElement('button');
      b.className = 'statusbar'; b.dataset.go = 'track';
      b.innerHTML = `<span class="dot">${icon(o.status === 'ready' ? 'check' : 'chef')}</span><span style="flex:1"><b>Order #${o.no} · ${statusLabel(o.status)}</b><small>Tap to see your order</small></span>${icon('arrow')}`;
      document.body.appendChild(b);
    }
    if (cartCount() && view === 'menu') {
      const b = document.createElement('button');
      b.className = 'cartbar'; b.id = 'cartbar';
      b.innerHTML = `<span><small>${cartCount()} item${cartCount() > 1 ? 's' : ''} added</small><b>${inr(cartSub())}</b></span><span class="go">View order ${icon('arrow')}</span>`;
      b.onclick = openCart;
      document.body.appendChild(b);
    }
  }

  function wireMenu() {
    const inp = $('.g-search input');
    inp.oninput = () => { query = inp.value.trim().toLowerCase(); const pos = inp.selectionStart; renderMenu(); const ni = $('.g-search input'); ni.focus(); ni.setSelectionRange(pos, pos); };
    $('.vegtoggle').onclick = () => { vegOnly = !vegOnly; renderMenu(); };
    $$('.g-cats button').forEach(b => b.onclick = () => { const s = $('#sec-' + b.dataset.cat); if (s) scrollTo({ top: s.getBoundingClientRect().top + scrollY - 110, behavior: 'smooth' }); });
    const chips = $$('.g-cats button');
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (!e.isIntersecting) return;
      const id = e.target.id.replace('sec-', '');
      chips.forEach(c => c.classList.toggle('on', c.dataset.cat === id));
      const on = chips.find(c => c.dataset.cat === id); if (on) on.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
    }), { rootMargin: '-120px 0px -65% 0px' });
    $$('.g-sec').forEach(s => io.observe(s));
  }

  /* ---------- item sheet ---------- */
  function openSheet(html) { sheet.innerHTML = html; sheet.classList.add('on'); veil.classList.add('on'); sheet.scrollTop = 0; }
  function closeSheet() { sheet.classList.remove('on'); veil.classList.remove('on'); }
  veil.onclick = closeSheet;

  function openItem(id) {
    const it = itemById(id); if (!it || it.avail === false) return;
    const sel = { pick: it.pick ? it.pick.opts[0] : '', spice: it.spice ? 'Medium' : '', add: new Set(), note: '', q: 1 };
    const price = () => (it.price + [...sel.add].reduce((s, a) => s + (it.addons.find(x => x.id === a) || {}).price, 0)) * sel.q;
    openSheet(`<div class="grab"></div><button class="x" data-x aria-label="Close">${icon('close')}</button>
      <div class="pic">${photo(it, true)}</div>
      <div class="body"><h2><span class="veg ${it.veg ? '' : 'non'}"></span>${esc(it.name)}</h2>
        <p class="desc">${esc(it.desc)}</p><p style="margin:8px 0 0;font-weight:600;color:var(--ink)">${inr(it.price)}</p>
        ${it.pick ? `<div class="opt-h">${esc(it.pick.label || 'Choose one')}</div><div class="chips" data-pick>${it.pick.opts.map(s => `<button type="button" data-v="${esc(s)}" class="${s === sel.pick ? 'on' : ''}">${esc(s)}</button>`).join('')}</div>` : ''}
        ${it.spice ? `<div class="opt-h">Spice level</div><div class="chips" data-spice>${SPICE.map((s, i) => `<button type="button" data-v="${s}" class="${s === sel.spice ? 'on' : ''}">${s} <span class="f">${'🌶'.repeat(i + 1)}</span></button>`).join('')}</div>` : ''}
        ${(it.addons || []).length ? `<div class="opt-h">Add extra</div><div class="adds">${it.addons.map(a => `<label><input type="checkbox" value="${a.id}"><span>${esc(a.name)}</span><b>+${inr(a.price)}</b></label>`).join('')}</div>` : ''}
        <div class="opt-h">Note for the chef</div><textarea class="note" placeholder="e.g. less oil, no onion"></textarea>
      </div>
      <div class="sheet-foot"><div class="qty"><button type="button" data-q="-1" aria-label="Less">${icon('minus')}</button><b>1</b><button type="button" data-q="1" aria-label="More">${icon('plus')}</button></div>
        <button class="btn gold" data-addcart>Add · <span data-price>${inr(price())}</span></button></div>`);
    const paint = () => { $('[data-price]', sheet).textContent = inr(price()); $('.qty b', sheet).textContent = sel.q; };
    $$('[data-pick] button', sheet).forEach(b => b.onclick = () => { sel.pick = b.dataset.v; $$('[data-pick] button', sheet).forEach(x => x.classList.toggle('on', x === b)); });
    $$('[data-spice] button', sheet).forEach(b => b.onclick = () => { sel.spice = b.dataset.v; $$('[data-spice] button', sheet).forEach(x => x.classList.toggle('on', x === b)); });
    $$('.adds input', sheet).forEach(c => c.onchange = () => { c.checked ? sel.add.add(c.value) : sel.add.delete(c.value); paint(); });
    $$('[data-q]', sheet).forEach(b => b.onclick = () => { sel.q = Math.max(1, Math.min(20, sel.q + +b.dataset.q)); paint(); });
    $('[data-x]', sheet).onclick = closeSheet;
    $('[data-addcart]', sheet).onclick = () => {
      const adds = (it.addons || []).filter(a => sel.add.has(a.id));
      addLine({ i: it.id, n: it.name, v: it.veg, p: it.price, q: sel.q, o: { pick: sel.pick, spice: sel.spice, add: adds.map(a => a.name), addP: adds.reduce((s, a) => s + a.price, 0) }, note: $('.note', sheet).value.trim() });
      closeSheet();
    };
  }

  function addLine(l) {
    const k = lineKey(l), ex = cart.find(x => lineKey(x) === k);
    if (ex) ex.q += l.q; else cart.push(l);
    saveCart(); renderMenuKeepScroll();
    const cb = $('#cartbar'); if (cb) { cb.classList.remove('bump'); void cb.offsetWidth; cb.classList.add('bump'); }
    if (navigator.vibrate) navigator.vibrate(12);
  }
  function quickAdd(id) {
    const it = itemById(id); if (!it || it.avail === false) return;
    if ((it.addons || []).length || it.spice || it.pick) {
      const ex = [...cart].reverse().find(l => l.i === id);
      if (ex) { ex.q += 1; saveCart(); renderMenuKeepScroll(); return; }
      return openItem(id);
    }
    addLine({ i: it.id, n: it.name, v: it.veg, p: it.price, q: 1, o: { spice: '', add: [], addP: 0 }, note: '' });
  }
  function dec(id) {
    const ex = [...cart].reverse().find(l => l.i === id); if (!ex) return;
    ex.q -= 1; if (ex.q <= 0) cart = cart.filter(l => l !== ex);
    saveCart(); renderMenuKeepScroll();
  }
  function renderMenuKeepScroll() { const y = scrollY; render(); scrollTo(0, y); }

  /* ---------- cart + place order ---------- */
  function openCart() {
    const me = store.get('ef-guest', {});
    const sub = cartSub(), tax = Math.round(sub * menu.tax);
    openSheet(`<div class="grab"></div><button class="x" data-x aria-label="Close">${icon('close')}</button>
      <div class="body" style="padding-top:22px"><h2>Your order</h2><p class="muted" style="margin:4px 0 6px">${esc(T.name)} · ${esc(T.area)}</p>
      ${cart.map((l, idx) => `<div class="cart-line"><div><div class="n"><span class="veg ${l.v ? '' : 'non'}"></span>${esc(l.n)}</div>
          <small>${[l.o.pick, l.o.spice, ...(l.o.add || [])].filter(Boolean).map(esc).join(' · ')}${l.note ? ` · “${esc(l.note)}”` : ''}</small></div>
          <div class="r"><b>${inr(lineUnit(l) * l.q)}</b><div class="qty"><button data-cq="${idx}" data-d="-1" aria-label="Less">${icon('minus')}</button><b>${l.q}</b><button data-cq="${idx}" data-d="1" aria-label="More">${icon('plus')}</button></div></div></div>`).join('')}
      <div class="totals"><div><span>Item total</span><span>${inr(sub)}</span></div><div><span>GST (5%)</span><span>${inr(tax)}</span></div><div class="grand"><span>To pay</span><span>${inr(sub + tax)}</span></div></div>
      <div class="opt-h">Your details (optional)</div>
      <div class="two"><input class="field" data-f="name" placeholder="Name" value="${esc(me.name || '')}" autocomplete="name"><input class="field" data-f="phone" placeholder="Mobile" inputmode="tel" value="${esc(me.phone || '')}" autocomplete="tel"></div>
      <div class="perk">${icon('star')}<span>Add your mobile to earn <b>Elementa Rewards</b> points on this bill.</span></div>
      <div class="opt-h">Anything else for the kitchen?</div><textarea class="note" data-f="note" placeholder="e.g. serve starters first, a kid at the table"></textarea>
      </div>
      <div class="sheet-foot"><button class="btn gold" data-place style="flex:1">Send to kitchen · ${inr(sub + tax)} ${icon('arrow')}</button></div>`);
    $('[data-x]', sheet).onclick = closeSheet;
    $$('[data-cq]', sheet).forEach(b => b.onclick = () => {
      const l = cart[+b.dataset.cq]; l.q += +b.dataset.d; if (l.q <= 0) cart.splice(+b.dataset.cq, 1);
      saveCart(); if (!cart.length) { closeSheet(); render(); return; } openCart(); renderMenuKeepScroll();
    });
    $('[data-place]', sheet).onclick = placeOrder;
  }

  function placeOrder() {
    if (!cart.length) return;
    const btn = $('[data-place]', sheet); btn.disabled = true;
    const name = $('[data-f=name]', sheet).value.trim(), phone = $('[data-f=phone]', sheet).value.replace(/[^\d+ ]/g, '').trim(), note = $('[data-f=note]', sheet).value.trim();
    store.set('ef-guest', { name, phone });
    if (!sid || myClose()) { sid = uid('s'); store.set(`ef-sid-${T.id}`, sid); }
    const sub = cartSub(), tax = Math.round(sub * menu.tax);
    const oid = uid('o');
    emit('order', { id: oid, table: T.id, area: T.area, sid, name, phone, note,
      items: cart.map(l => ({ i: l.i, n: l.n, v: l.v ? 1 : 0, q: l.q, p: lineUnit(l), o: [l.o.pick, l.o.spice, ...(l.o.add || [])].filter(Boolean).join(', '), note: l.note })),
      sub, tax, total: sub + tax });
    wasUnsent = unsent();
    cart = []; saveCart(); closeSheet();
    view = 'track'; render(); scrollTo(0, 0);
    EF.toast(`${icon('arrow')} Sending to the kitchen…`);
  }

  /* ---------- tracking ---------- */
  const STEPS = [['new', 'Sent', 'arrow'], ['accepted', 'Cooking', 'chef'], ['ready', 'Ready', 'bell'], ['served', 'Served', 'check']];
  const statusLabel = s => ({ new: 'Sent to kitchen', accepted: 'Being cooked', ready: 'Ready, on its way', served: 'Served', cancelled: 'Cancelled' }[s] || s);
  const unsent = () => new Set(EF.waiting().filter(ev => ev.type === 'order').map(ev => ev.d.id));
  let wasUnsent = unsent();
  EF.onSent(() => {                                          // the order has really left this phone
    const now = unsent(), out = [...wasUnsent].some(id => !now.has(id)); wasUnsent = now;
    if (out) EF.toast(`${icon('check')} Order sent to the kitchen`, 'ok');
    if (view === 'track') render();
  });
  EF.guard('Your order has not reached the kitchen yet. Please tell our staff.');
  function renderTrack() {
    const held = unsent();
    const os = myOrders().filter(o => !o.closed);
    if (!os.length) { view = 'menu'; return renderMenu(); }
    const total = os.reduce((s, o) => s + o.total, 0);
    const billAsked = myCalls().some(c => c.kind === 'bill' && !c.ack);
    app.innerHTML = head() + `<div class="track">
      <button class="btn line sm" data-go="menu" style="margin:6px 0 14px">${icon('back')} Back to menu</button>
      ${os.slice().reverse().map(o => {
        const idx = STEPS.findIndex(s => s[0] === o.status);
        return `<div class="track-card"><div class="hd"><h2>Order #${o.no}${o.by === 'staff' ? ` <span class="src-tag">${icon('user')} Added by staff</span>` : ''}</h2><span>${EF.clock(o.ts)}</span></div>
          <div class="steps4">${STEPS.map((s, i) => `<div class="${i < idx ? 'done' : i === idx ? 'now' : ''}"><i>${icon(s[2])}</i>${!i && held.has(o.id) ? 'Sending' : s[1]}</div>`).join('')}</div>
          <div class="bar"><i style="width:${((idx + 1) / STEPS.length) * 100}%"></i></div>
          <p style="margin:0 0 10px;font-weight:600;color:var(--ink)">${held.has(o.id) ? 'Sending…' : statusLabel(o.status)}</p>
          ${o.items.map(l => `<div class="oline"><span>${l.q} × ${esc(l.n)}${l.o || l.note ? `<small>${esc([l.o, l.note].filter(Boolean).join(' · '))}</small>` : ''}</span><b>${inr(l.p * l.q)}</b></div>`).join('')}
        </div>`;
      }).join('')}
      <div class="totals"><div><span>Orders</span><span>${os.length}</span></div><div><span>Items</span><span>${inr(os.reduce((s, o) => s + o.sub, 0))}</span></div><div><span>GST (5%)</span><span>${inr(os.reduce((s, o) => s + o.tax, 0))}</span></div><div class="grand"><span>Bill so far</span><span>${inr(total)}</span></div></div>
      <div class="actions" style="margin-top:14px"><button class="btn line" data-go="menu">${icon('plus')} Order more</button>
        <button class="btn ${billAsked ? 'leaf' : 'dark'}" data-bill ${billAsked ? 'disabled' : ''}>${icon('bill')} ${billAsked ? 'Bill requested' : 'Request bill'}</button></div>
      ${billAsked ? '<p class="muted" style="text-align:center;margin:0">Our team is bringing your bill.</p>' : ''}
    </div>`;
  }

  function renderThanks() {
    const c = myClose();
    app.innerHTML = head() + `<div class="thanks"><div class="big">${icon('check')}</div>
      <h1 style="font-size:30px">Thank you for dining with us!</h1>
      <p class="muted">${inr(c.total)} paid${c.method ? ' by ' + esc(c.method) : ''} · ${esc(T.name)}</p>
      ${c.points ? `<div class="points">${icon('star')} You earned ${c.points} Elementa Rewards points</div>` : ''}
      <p style="margin:18px 0 8px">Enjoyed your meal? A quick review helps us a lot.</p>
      <div style="display:grid;gap:10px;max-width:320px;margin:0 auto">
        <a class="btn gold" href="https://search.google.com/local/writereview?placeid=ChIJb-w7JFqxDTkRboRWhQrH7JY" target="_blank" rel="noopener">${icon('star')} Review us on Google</a>
        <a class="btn line" href="https://www.instagram.com/elementafarms/" target="_blank" rel="noopener">Follow @elementafarms</a>
        <button class="btn line" data-new>Start a new order</button></div></div>`;
  }

  /* ---------- events ---------- */
  document.addEventListener('click', e => {
    const t = e.target.closest('[data-add],[data-dec],[data-open],[data-go],[data-bill],[data-new]'); if (!t) return;
    if (t.dataset.add) quickAdd(t.dataset.add);
    else if (t.dataset.dec) dec(t.dataset.dec);
    else if (t.dataset.open) openItem(t.dataset.open);
    else if (t.dataset.go) { view = t.dataset.go; render(); scrollTo(0, 0); }
    else if (t.hasAttribute('data-bill')) { emit('call', { table: T.id, sid, kind: 'bill' }); EF.toast(`${icon('bill')} Bill requested`, 'ok'); }
    else if (t.hasAttribute('data-new')) { sid = null; store.set(`ef-sid-${T.id}`, null); view = 'menu'; render(); scrollTo(0, 0); }
  });
  addEventListener('scroll', () => { const h = $('#gtop'); if (h) h.classList.toggle('scrolled', scrollY > 10); }, { passive: true });

  // live updates: status changes, menu changes, bill closed
  myOrders().forEach(o => { lastStatus[o.id] = o.status; });
  on((S, ev) => {
    if (ev.type === 'status') {
      const o = S.orders[ev.d.oid];
      if (o && o.sid === sid && lastStatus[o.id] !== o.status) {
        lastStatus[o.id] = o.status;
        if (navigator.vibrate) navigator.vibrate([60, 40, 60]);
        if (o.status === 'ready') EF.toast(`${icon('bell')} Order #${o.no} is ready and on its way!`, 'ok');
        else if (o.status === 'accepted') EF.toast(`${icon('chef')} The kitchen has started your order #${o.no}`);
      }
    }
    if (sheet.classList.contains('on') && ev.type !== 'menu') return; // don't redraw under an open sheet
    if (view === 'menu') renderMenuKeepScroll(); else render();
  });

  render();
})();
