/* Take an order (staff). For guests who order by talking to the manager or a waiter instead of scanning:
   pick the table, add the dishes, then send them to the kitchen, or put them straight on the bill if they were
   already served (drinks from the counter, packed sweets…). The order joins the table's open bill, so the kitchen,
   the guest's phone, the bill and every report stay in step. Used by the Manager screen and take.html (phones). */
window.EFS = (() => {
  const { $, $$, inr, esc, icon, emit, uid, CFG, toast } = EF;
  const SPICE = ['Mild', 'Medium', 'Hot'];
  let host = null, root = null, opts = {}, menu = null, optFor = null;
  const S = { tid: null, cart: [], cat: 'all', q: '', fire: 'kitchen', name: '', phone: '', note: '', sent: null };
  const unit = l => l.p + (l.addP || 0);
  const subTotal = () => S.cart.reduce((s, l) => s + unit(l) * l.q, 0);
  const count = () => S.cart.reduce((s, l) => s + l.q, 0);
  const keyOf = l => [l.i, l.pick || '', l.spice || '', (l.add || []).join('+'), l.note || ''].join('|');
  const live = () => EF.liveItems(EF.state);
  const T = () => S.tid ? EF.table(S.tid) : null;

  async function mount(el, o = {}) {
    menu = await EF.loadMenu();
    host = el; opts = o;
    if (o.table) { if (S.tid !== o.table) { S.cart = []; S.name = ''; S.phone = ''; S.note = ''; } S.tid = o.table; prefill(); }
    S.sent = null;
    host.innerHTML = `<div class="so ${o.page ? 'page' : ''}">
      <div class="so-head"><div><small>${icon('bill')} Take an order</small><h2 id="so-title"></h2><p class="muted">For guests who order with you instead of scanning the QR. It joins the table's bill and the kitchen gets it live.</p></div>
        ${o.onBack ? `<button class="btn line sm" id="so-back">${icon('back')} ${esc(o.backLabel || 'Back')}</button>` : ''}</div>
      <div class="so-step"><span>1</span>Pick the table</div>
      <div class="so-tables" id="so-tables"></div>
      <div class="so-body">
        <section class="so-menu" aria-label="Menu">
          <div class="so-step"><span>2</span>Add what they ordered</div>
          <div class="so-search">${icon('search')}<input id="so-q" type="search" placeholder="Search dishes, e.g. paneer" autocomplete="off" value="${esc(S.q)}"></div>
          <div class="so-cats" id="so-cats"></div>
          <div class="so-list" id="so-list"></div>
        </section>
        <aside class="so-cart" id="so-cart" aria-label="Order"></aside>
      </div>
      <div class="so-bar" id="so-bar"></div>
      <div id="so-opt"></div>
    </div>`;
    root = host.firstElementChild;
    const q = $('#so-q', host);
    q.oninput = () => { S.q = q.value.trim().toLowerCase(); list(); };
    const back = $('#so-back', host); if (back) back.onclick = () => o.onBack();
    host.onclick = click;
    host.oninput = e => { if (!alive()) return; const f = e.target.dataset.f; if (f) { S[f] = f === 'phone' ? e.target.value.replace(/[^\d]/g, '').slice(0, 10) : e.target.value; if (f === 'phone') e.target.value = S.phone; } };
    refresh();
  }

  // a table that is already dining: reuse its guest name / mobile for the bill and reward points
  function prefill() {
    if (!S.tid) return;
    const v = EF.tableView(EF.state, S.tid);
    if (v.busy) { if (!S.name) S.name = v.name || ''; if (!S.phone) S.phone = (v.phone || '').replace(/\D/g, '').slice(-10); }
  }

  const alive = () => root && root.isConnected;
  function refresh() { if (!alive()) return; title(); tables(); cats(); list(); cart(); }
  function title() {
    const t = T(); $('#so-title', host).innerHTML = t ? `Order for <em>${esc(t.name)}</em>` : 'Which <em>table</em>?';
  }

  function tables() {
    $('#so-tables', host).innerHTML = CFG.tables.map(t => {
      const v = EF.tableView(EF.state, t.id);
      const st = !v.busy ? '<span class="st free">Free</span>' : v.billAsked ? `<span class="st bill">Bill asked · ${inr(v.total)}</span>` : `<span class="st busy">Dining · ${inr(v.total)}</span>`;
      return `<button type="button" class="so-t ${S.tid === t.id ? 'on' : ''}" data-t="${t.id}" aria-pressed="${S.tid === t.id}"><b>${esc(t.name)}</b><small>${esc(t.area)}</small>${st}</button>`;
    }).join('');
  }

  function cats() {
    const c = [{ id: 'all', name: 'All' }, ...menu.categories];
    $('#so-cats', host).innerHTML = c.map(x => `<button type="button" data-cat="${x.id}" class="${S.cat === x.id ? 'on' : ''}">${x.icon ? icon(x.icon) : ''}${esc(x.name)}</button>`).join('');
  }

  function list() {
    const all = live().filter(i => (S.cat === 'all' || i.cat === S.cat) && (!S.q || [i.name, i.desc || '', ...(i.tags || [])].join(' ').toLowerCase().includes(S.q)));
    const qtyOf = id => S.cart.filter(l => l.i === id).reduce((s, l) => s + l.q, 0);
    const row = i => {
      const q = qtyOf(i.id), out = i.avail === false, more = i.pick || i.spice || (i.addons || []).length;
      return `<div class="so-row ${out ? 'out' : ''} ${q ? 'in' : ''}">
        <span class="veg ${i.veg ? '' : 'non'}"></span>
        <button type="button" class="nm" data-opt="${i.id}" ${out ? 'disabled' : ''}><b>${esc(i.name)}</b><small>${inr(i.price)}${i.mrp ? ' MRP' : ''}${i.special ? ' · <em>Special</em>' : ''}${i.pick && !out ? ` · ${i.pick.opts.length} styles` : more && !out ? ' · options' : ''}${out ? ' · <em class="so">Sold out</em>' : ''}</small></button>
        ${out ? '' : q ? `<div class="qty sm"><button type="button" data-minus="${i.id}" aria-label="One less ${esc(i.name)}">${icon('minus')}</button><b>${q}</b><button type="button" data-plus="${i.id}" aria-label="One more ${esc(i.name)}">${icon('plus')}</button></div>`
          : `<button type="button" class="add" data-plus="${i.id}" aria-label="Add ${esc(i.name)}">${icon('plus')}</button>`}
      </div>`;
    };
    const groups = S.cat === 'all' && !S.q ? menu.categories.map(c => [c.name, all.filter(i => i.cat === c.id)]) : [['', all]];
    $('#so-list', host).innerHTML = all.length ? groups.filter(g => g[1].length).map(([h, its]) => `${h ? `<h4>${esc(h)}</h4>` : ''}${its.map(row).join('')}`).join('')
      : `<p class="muted so-empty">No dish matches "${esc(S.q)}".</p>`;
  }

  function cart() {
    const t = T(), v = t ? EF.tableView(EF.state, t.id) : null, sub = subTotal(), tax = Math.round(sub * menu.tax), n = count();
    $('#so-cart', host).innerHTML = `<div class="so-step"><span>3</span>Send it</div>
      <h3>${t ? esc(t.name) : 'No table picked'}${t ? `<small>${esc(t.area)}</small>` : ''}</h3>
      ${v && v.busy ? `<div class="so-open">${icon('bill')}<span>Already on this bill: <b>${inr(v.total)}</b> from ${v.orders.length} order${v.orders.length > 1 ? 's' : ''}. These items will be added to it.</span></div>` : t ? `<div class="so-open free">${icon('table')}<span>${esc(t.name)} is free. This starts a new bill.</span></div>` : ''}
      ${S.cart.length ? `<div class="so-lines">${S.cart.map((l, k) => `<div class="so-line"><div><b>${esc(l.n)}</b>${l.pick || l.spice || (l.add || []).length || l.note ? `<small>${esc([l.pick, l.spice, ...(l.add || [])].filter(Boolean).join(', '))}${l.note ? ` · “${esc(l.note)}”` : ''}</small>` : ''}<span>${inr(unit(l) * l.q)}</span></div>
          <div class="qty sm"><button type="button" data-lminus="${k}" aria-label="One less">${icon(l.q > 1 ? 'minus' : 'trash')}</button><b>${l.q}</b><button type="button" data-lplus="${k}" aria-label="One more">${icon('plus')}</button></div></div>`).join('')}</div>
        <div class="totals"><div><span>Items (${n})</span><span>${inr(sub)}</span></div><div><span>GST (${Math.round(menu.tax * 100)}%)</span><span>${inr(tax)}</span></div><div class="grand"><span>This order</span><span>${inr(sub + tax)}</span></div></div>`
        : `<div class="so-none">${icon('dish')}<p>Tap <b>+</b> next to a dish to add it. Tap the dish name for its style, spice level or a note.</p></div>`}
      <div class="so-fields">
        <div class="two"><div><label for="so-n">Guest name <i>optional</i></label><input id="so-n" data-f="name" value="${esc(S.name)}" placeholder="e.g. Rohit" autocomplete="off"></div>
          <div><label for="so-p">Mobile <i>for points</i></label><input id="so-p" data-f="phone" inputmode="numeric" value="${esc(S.phone)}" placeholder="10 digits" autocomplete="off"></div></div>
        <label for="so-k">Note for the kitchen <i>optional</i></label><input id="so-k" data-f="note" value="${esc(S.note)}" placeholder="e.g. serve starters first">
      </div>
      <div class="so-fire seg" role="radiogroup" aria-label="Where it goes">
        <button type="button" data-fire="kitchen" class="${S.fire === 'kitchen' ? 'on' : ''}" role="radio" aria-checked="${S.fire === 'kitchen'}">${icon('chef')} Send to kitchen</button>
        <button type="button" data-fire="served" class="${S.fire === 'served' ? 'on' : ''}" role="radio" aria-checked="${S.fire === 'served'}">${icon('check')} Already served</button>
      </div>
      <p class="so-hint">${S.fire === 'kitchen' ? 'The kitchen gets it with a chime, marked as a staff order.' : 'Skips the kitchen: for drinks or items already handed over. It goes straight on the bill.'}</p>
      <p class="so-err" id="so-err"></p>
      <button type="button" class="btn gold block so-send" data-send ${n ? '' : 'disabled'}>${icon(S.fire === 'kitchen' ? 'chef' : 'bill')} ${!t ? 'Pick a table first' : !n ? 'Add items first' : S.fire === 'kitchen' ? `Send to kitchen · ${inr(sub + tax)}` : `Add to ${esc(t.name)} bill · ${inr(sub + tax)}`}</button>
      ${S.cart.length ? '<button type="button" class="so-clear" data-clear>Clear this order</button>' : ''}`;
    $('#so-bar', host).innerHTML = n ? `<span><b>${n} item${n > 1 ? 's' : ''}</b> · ${inr(sub + tax)}${t ? ` · ${esc(t.name)}` : ''}</span><button type="button" class="btn gold sm" data-review>Review & send ${icon('arrow')}</button>` : '';
    $('#so-bar', host).classList.toggle('on', !!n);
  }

  function add(it, o = {}) {
    const l = { i: it.id, n: it.name, v: it.veg ? 1 : 0, p: it.price, q: o.q || 1, pick: o.pick ?? (it.pick ? it.pick.opts[0] : ''), spice: o.spice ?? (it.spice ? 'Medium' : ''), add: o.add || [], addP: o.addP || 0, note: o.note || '' };
    const same = S.cart.find(x => keyOf(x) === keyOf(l));
    if (same) same.q += l.q; else S.cart.push(l);
    list(); cart();
  }

  function options(it) {
    optFor = { it, pick: it.pick ? it.pick.opts[0] : '', spice: it.spice ? 'Medium' : '', add: new Set(), q: 1 };
    const box = $('#so-opt', host);
    const price = () => (it.price + [...optFor.add].reduce((s, a) => s + ((it.addons || []).find(x => x.id === a) || {}).price, 0)) * optFor.q;
    box.innerHTML = `<div class="so-veil" data-ox></div><div class="so-sheet" role="dialog" aria-label="${esc(it.name)} options">
      <button type="button" class="icon-btn so-x" data-ox aria-label="Close">${icon('close')}</button>
      <h3><span class="veg ${it.veg ? '' : 'non'}"></span>${esc(it.name)}</h3><p class="muted">${esc(it.desc || '')}</p>
      ${it.pick ? `<div class="oh">${esc(it.pick.label || 'Choose one')}</div><div class="chips" data-opick>${it.pick.opts.map(s => `<button type="button" data-v="${esc(s)}" class="${s === optFor.pick ? 'on' : ''}">${esc(s)}</button>`).join('')}</div>` : ''}
      ${it.spice ? `<div class="oh">Spice level</div><div class="chips" data-ospice>${SPICE.map(s => `<button type="button" data-v="${s}" class="${s === optFor.spice ? 'on' : ''}">${s}</button>`).join('')}</div>` : ''}
      ${(it.addons || []).length ? `<div class="oh">Extras</div><div class="chips" data-oadd>${it.addons.map(a => `<button type="button" data-v="${a.id}">${esc(a.name)} <small>+${inr(a.price)}</small></button>`).join('')}</div>` : ''}
      <div class="oh">Note</div><input class="field" id="so-on" placeholder="e.g. less oil, no onion" maxlength="80">
      <div class="so-orow"><div class="qty"><button type="button" data-oq="-1" aria-label="One less">${icon('minus')}</button><b id="so-oq">1</b><button type="button" data-oq="1" aria-label="One more">${icon('plus')}</button></div>
        <button type="button" class="btn gold" data-oadd-go>Add · <span id="so-op">${inr(price())}</span></button></div></div>`;
    box.classList.add('on');
    box.onclick = e => {
      e.stopPropagation();
      if (e.target.closest('[data-ox]')) return closeOpt();
      const pk = e.target.closest('[data-opick] button'); if (pk) { optFor.pick = pk.dataset.v; $$('[data-opick] button', box).forEach(b => b.classList.toggle('on', b === pk)); }
      const sp = e.target.closest('[data-ospice] button'); if (sp) { optFor.spice = sp.dataset.v; $$('[data-ospice] button', box).forEach(b => b.classList.toggle('on', b === sp)); }
      const ad = e.target.closest('[data-oadd] button'); if (ad) { optFor.add.has(ad.dataset.v) ? optFor.add.delete(ad.dataset.v) : optFor.add.add(ad.dataset.v); ad.classList.toggle('on'); }
      const q = e.target.closest('[data-oq]'); if (q) { optFor.q = Math.max(1, optFor.q + +q.dataset.oq); $('#so-oq', box).textContent = optFor.q; }
      $('#so-op', box).textContent = inr(price());
      if (e.target.closest('[data-oadd-go]')) {
        const adds = (it.addons || []).filter(a => optFor.add.has(a.id));
        add(it, { q: optFor.q, pick: optFor.pick, spice: optFor.spice, add: adds.map(a => a.name), addP: adds.reduce((s, a) => s + a.price, 0), note: $('#so-on', box).value.trim() });
        toast(`${icon('check')} ${optFor.q} × ${esc(it.name)} added`, 'ok'); closeOpt();
      }
    };
  }
  function closeOpt() { const box = $('#so-opt', host); if (box) { box.classList.remove('on'); box.innerHTML = ''; } optFor = null; }

  function click(e) {
    const b = e.target.closest('button'); if (!alive() || !b || !root.contains(b) || b.closest('#so-opt')) return;
    const d = b.dataset, find = id => live().find(i => i.id === id);
    if (d.t) { const id = +d.t; if (S.tid !== id) { S.tid = id; S.name = ''; S.phone = ''; prefill(); } title(); tables(); cart(); $('.so-menu', host).scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    if (d.cat) { S.cat = d.cat; cats(); list(); return; }
    if (d.plus) {
      const it = find(d.plus); if (!it || it.avail === false) return;
      // a dish with styles (Dry / Semi sauce / In sauce…) needs one picked first; after that + repeats the last line
      if (it.pick) { const k = S.cart.map(l => l.i).lastIndexOf(it.id); if (k > -1) { S.cart[k].q += 1; list(); cart(); } else options(it); return; }
      add(it); return;
    }
    if (d.minus) { const k = S.cart.map(l => l.i).lastIndexOf(d.minus); if (k > -1) { S.cart[k].q -= 1; if (!S.cart[k].q) S.cart.splice(k, 1); } list(); cart(); return; }
    if (d.opt) { const it = find(d.opt); if (!it) return; if (it.pick || it.spice || (it.addons || []).length) options(it); else add(it); return; }
    if (d.lplus) { S.cart[+d.lplus].q += 1; list(); cart(); return; }
    if (d.lminus) { const l = S.cart[+d.lminus]; l.q -= 1; if (!l.q) S.cart.splice(+d.lminus, 1); list(); cart(); return; }
    if (d.fire) { S.fire = d.fire; cart(); return; }
    if ('clear' in d) { if (confirm('Clear the items in this order?')) { S.cart = []; list(); cart(); } return; }
    if ('review' in d) { $('#so-cart', host).scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    if ('send' in d) send();
  }

  function send() {
    const err = $('#so-err', host), t = T();
    if (!t) { err.textContent = 'Pick the table first.'; $('#so-tables', host).scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
    if (!S.cart.length) { err.textContent = 'Add at least one dish.'; return; }
    if (S.phone && !/^[6-9]\d{9}$/.test(S.phone)) { err.textContent = 'Check the mobile number (10 digits), or leave it empty.'; $('#so-p', host).focus(); return; }
    const soldOut = S.cart.filter(l => (live().find(i => i.id === l.i) || {}).avail === false);
    if (soldOut.length) { err.textContent = `${soldOut.map(l => l.n).join(', ')} just went out of stock. Remove ${soldOut.length > 1 ? 'them' : 'it'} to continue.`; return; }
    const v = EF.tableView(EF.state, t.id), sid = v.busy && v.sid ? v.sid : uid('s');
    const sub = subTotal(), tax = Math.round(sub * menu.tax), oid = uid('o');
    emit('order', { id: oid, table: t.id, area: t.area, sid, name: S.name.trim(), phone: S.phone, note: S.note.trim(), by: 'staff', staff: opts.who || 'Staff',
      items: S.cart.map(l => ({ i: l.i, n: l.n, v: l.v, q: l.q, p: unit(l), o: [l.pick, l.spice, ...(l.add || [])].filter(Boolean).join(', '), note: l.note })),
      sub, tax, total: sub + tax });
    if (S.fire === 'served') emit('status', { oid, s: 'served' });
    const msg = S.fire === 'kitchen' ? `${icon('chef')} Sent to the kitchen · ${esc(t.name)} · ${inr(sub + tax)}` : `${icon('bill')} Added to ${esc(t.name)} bill · ${inr(sub + tax)}`;
    S.sent = { t: t.name, total: sub + tax, n: count(), fire: S.fire };
    S.cart = []; S.note = ''; S.fire = 'kitchen';
    toast(msg, 'ok');
    if (opts.onDone) opts.onDone(t.id); else { refresh(); banner(); scrollTo({ top: 0, behavior: 'smooth' }); }
  }

  function banner() {
    const s = S.sent; if (!s) return;
    const el = document.createElement('div'); el.className = 'so-done';
    el.innerHTML = `${icon('check')}<span><b>${s.fire === 'kitchen' ? 'Sent to the kitchen' : 'Added to the bill'}</b>${s.n} item${s.n > 1 ? 's' : ''} for ${esc(s.t)} · ${inr(s.total)}</span>`;
    $('.so-head', host).after(el); setTimeout(() => el.remove(), 6000);
  }

  // live: table status, sold-out dishes and the open bill update while staff take the order
  EF.on(() => { if (alive()) { tables(); list(); const f = document.activeElement; if (!(f && $('#so-cart', host).contains(f))) cart(); } });
  addEventListener('keydown', e => { if (e.key === 'Escape' && optFor) closeOpt(); });

  return { mount, get table() { return S.tid; } };
})();
