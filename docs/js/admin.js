/* Manager dashboard: live tables & billing, orders, menu control, today's report, QR codes, demo tools. */
(async () => {
  const { $, $$, inr, esc, icon, emit, on, store, CFG } = EF;
  const menu = await EF.loadMenu();
  EF.archive.enable(); EF.loyLog.enable();   // keep every settled bill on this device for the owner's reports
  const main = $('#main'), modal = $('#modal');
  let view = store.get('ef-m-view', 'tables'), orderFilter = 'all', soundOn = store.get('ef-m-sound', true);
  const NAV = { tables: ['table', 'Live tables'], take: ['plus', 'Take order'], orders: ['bill', 'All orders'], menu: ['dish', 'Menu control'], report: ['chart', "Today's report"], qr: ['qr', 'Table QR codes'], settings: ['gear', 'Demo tools'] };
  const seenCalls = new Set(Object.keys(EF.state.calls));
  const seenOrders = new Set(Object.keys(EF.state.orders));

  EF.connBadge($('#conn'));
  const paintSound = () => { $('#sound').innerHTML = icon(soundOn ? 'sound' : 'mute'); $('#sound').classList.toggle('on', soundOn); };
  $('#sound').onclick = () => { soundOn = !soundOn; store.set('ef-m-sound', soundOn); EF.unlockSound(); paintSound(); };
  paintSound();
  setInterval(() => { $('#clock').textContent = new Date().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }); }, 1000);

  function nav() {
    const alerts = CFG.tables.filter(t => EF.tableView(EF.state, t.id).billAsked).length;
    $$('#nav button').forEach(b => {
      const [ic, label] = NAV[b.dataset.v];
      b.innerHTML = `${icon(ic)}${label}${b.dataset.v === 'tables' && alerts ? `<span class="badge">${alerts}</span>` : ''}`;
      b.classList.toggle('on', b.dataset.v === view);
    });
  }
  $('#nav').onclick = e => { const b = e.target.closest('button'); if (!b) return; view = b.dataset.v; store.set('ef-m-view', view); render(); };

  function render() {
    nav();
    main.onclick = main.onchange = main.oninput = null;
    ({ tables, take, orders, menu: menuView, report, qr, settings })[view]();
  }

  /* ---------- take an order (guest ordered with the manager / a waiter) ---------- */
  let takeTable = null;
  function take() { EFS.mount(main, { who: 'Manager', table: takeTable, onDone: tid => { takeTable = null; view = 'tables'; store.set('ef-m-view', view); render(); flash(tid); }, onBack: () => { takeTable = null; view = 'tables'; store.set('ef-m-view', view); render(); }, backLabel: 'Live tables' }); takeTable = null; }
  function openTake(tid) { closeModal(); takeTable = tid || null; view = 'take'; store.set('ef-m-view', view); render(); scrollTo({ top: 0 }); }
  function flash(tid) { const c = $(`.tcard[data-tid="${tid}"]`); if (c) { c.classList.add('flash'); setTimeout(() => c.classList.remove('flash'), 2400); } }

  /* ---------- live tables ---------- */
  function tables() {
    const S = EF.state;
    main.innerHTML = `<div class="lt-head"><div><h2>Live tables</h2><p class="sub">Every table updates live. Bill requests from guests flash red here.</p></div><button class="btn gold" data-take="">${icon('plus')} Take an order</button></div>
      <div class="tables">${CFG.tables.map(t => {
        const v = EF.tableView(S, t.id);
        const state = !v.busy ? '<span class="free">Free</span>' : v.billAsked ? '<span class="pill new">Bill requested</span>' : v.ready ? '<span class="pill ready">Food ready</span>' : v.cooking ? '<span class="pill accepted">Cooking</span>' : '<span class="pill served">Served</span>';
        return `<div class="tcard ${v.busy ? 'busy' : ''} ${v.billAsked ? 'alert' : ''}" data-tid="${t.id}">
          <div class="tt"><div><h3>${esc(t.name)}</h3><span class="area">${esc(t.area)}</span></div>${state}</div>
          <div class="amt">${v.busy ? inr(v.total) : '—'}</div>
          <div class="meta">${v.busy ? `${v.orders.length} order${v.orders.length > 1 ? 's' : ''} · since ${EF.clock(v.orders[0].ts)}${v.name ? ' · ' + esc(v.name) : ''}` : 'Waiting for guests'}</div>
          <div class="acts">${v.busy ? `<button class="btn ${v.billAsked ? 'gold' : 'line'} sm" data-bill="${t.id}">${icon('bill')} ${v.billAsked ? 'Prepare bill' : 'View bill'}</button><button class="btn leaf sm" data-take="${t.id}">${icon('plus')} Add items</button>` : `<button class="btn leaf sm" data-take="${t.id}">${icon('plus')} Take order</button><a class="btn line sm" href="./?t=${t.id}&k=${t.key}" target="_blank" rel="noopener">${icon('qr')} Guest menu</a>`}</div>
        </div>`;
      }).join('')}</div>`;
  }

  function billModal(tid) {
    const t = EF.table(tid), v = EF.tableView(EF.state, tid);
    if (!v.busy) return closeModal();
    const lines = {};
    v.orders.forEach(o => o.items.forEach(l => { const k = l.n + '|' + l.p + '|' + (l.o || ''); lines[k] = lines[k] || { ...l, q: 0 }; lines[k].q += l.q; }));
    const pts = v.phone ? Math.floor(v.total / CFG.pointsPer) : 0;
    const billTxt = `Elementa Farms · ${t.name}\n` + Object.values(lines).map(l => `${l.q} x ${l.n}${l.o ? ' (' + l.o + ')' : ''}: ₹${l.p * l.q}`).join('\n') + `\nItems: ₹${v.sub}\nGST 5%: ₹${v.tax}\nTotal: ₹${v.total}\n\nThank you for dining with us!`;
    const wa = v.phone ? `https://wa.me/91${v.phone.replace(/\D/g, '').slice(-10)}?text=${encodeURIComponent(billTxt)}` : '';
    modal.innerHTML = `<div class="modal"><div class="veil on" data-close></div><div class="mc">
      <button class="icon-btn" data-close style="position:absolute;right:16px;top:16px" aria-label="Close">${icon('close')}</button>
      <h2 style="font-size:28px">${esc(t.name)} bill</h2><p class="muted" style="margin:4px 0 14px">${esc(t.area)} · ${v.orders.length} order${v.orders.length > 1 ? 's' : ''}${v.name ? ' · ' + esc(v.name) : ''}${v.phone ? ' · ' + esc(v.phone) : ''}</p>
      ${Object.values(lines).map(l => `<div class="oline"><span>${l.q} × ${esc(l.n)}${l.o ? `<small>${esc(l.o)}</small>` : ''}</span><b>${inr(l.p * l.q)}</b></div>`).join('')}
      <div class="totals"><div><span>Items</span><span>${inr(v.sub)}</span></div><div><span>GST (5%)</span><span>${inr(v.tax)}</span></div><div class="grand"><span>Total</span><span>${inr(v.total)}</span></div></div>
      ${v.phone ? `<div class="perk">${icon('star')}<span>${pts} Elementa Rewards points will be added for ${esc(v.phone)}.</span></div>` : ''}
      <button class="btn line block" style="margin-top:14px" data-take="${tid}">${icon('plus')} Add more items to this bill</button>
      ${wa ? `<a class="btn leaf block" style="margin-top:10px" href="${wa}" target="_blank" rel="noopener">${icon('wa')} Send bill on WhatsApp</a>` : ''}
      <p class="opt-h" style="margin:18px 0 10px;font-size:12.5px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:var(--muted)">Mark as paid</p>
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px">${['Cash', 'UPI', 'Card'].map(m => `<button class="btn gold" data-pay="${m}">${m}</button>`).join('')}</div>
    </div></div>`;
    modal.onclick = e => {
      if (e.target.closest('[data-close]')) return closeModal();
      const tk = e.target.closest('[data-take]'); if (tk) return openTake(tid);
      const p = e.target.closest('[data-pay]');
      if (p) {
        emit('close', { table: tid, sid: v.sid, method: p.dataset.pay, phone: v.phone, points: pts });
        v.orders.filter(o => o.status !== 'served').forEach(o => emit('status', { oid: o.id, s: 'served' }));
        closeModal(); EF.toast(`${icon('check')} ${esc(t.name)} paid by ${p.dataset.pay} · ${inr(v.total)}`, 'ok');
      }
    };
  }
  function closeModal() { modal.innerHTML = ''; modal.onclick = null; }

  /* ---------- orders ---------- */
  function orders() {
    let list = Object.values(EF.state.orders).sort((a, b) => b.ts - a.ts);
    if (orderFilter === 'active') list = list.filter(o => !o.closed && o.status !== 'cancelled');
    if (orderFilter === 'paid') list = list.filter(o => o.closed);
    main.innerHTML = `<h2>All orders</h2><p class="sub">Every order placed today, from the table QR codes and from staff.</p>
      <div class="seg" id="of" style="margin-bottom:16px">${[['all', 'All'], ['active', 'Active'], ['paid', 'Paid']].map(([k, l]) => `<button data-f="${k}" class="${orderFilter === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      <div class="panel" style="overflow:auto"><table class="tlist"><thead><tr><th>#</th><th>Time</th><th>Table</th><th>Items</th><th>Total</th><th>Status</th></tr></thead><tbody>
      ${list.map(o => `<tr><td><b>#${o.no}</b></td><td>${EF.clock(o.ts)}</td><td>${esc(EF.table(o.table)?.name || '')}${o.by === 'staff' ? `<br><span class="src-tag">${icon('user')} Staff</span>` : ''}</td>
        <td>${o.items.map(l => `${l.q}× ${esc(l.n)}`).join(', ')}</td><td><b>${inr(o.total)}</b></td>
        <td>${o.closed ? '<span class="pill paid">Paid</span>' : `<span class="pill ${o.status}">${({ new: 'New', accepted: 'Cooking', ready: 'Ready', served: 'Served', cancelled: 'Rejected' })[o.status]}</span>`}</td></tr>`).join('') || '<tr><td colspan="6" class="muted" style="text-align:center;padding:30px">No orders yet. Scan a table QR to place one.</td></tr>'}
      </tbody></table></div>`;
    $$('#of button').forEach(b => b.onclick = () => { orderFilter = b.dataset.f; orders(); });
  }

  /* ---------- menu control ---------- */
  let mq = '', mcat = 'all';
  function menuView() {
    const items = EF.liveItems(EF.state);
    const nOut = items.filter(i => i.avail === false).length, nSp = items.filter(i => i.special).length;
    const opt = (v, label) => `<option value="${v}" ${mcat === v ? 'selected' : ''}>${esc(label)}</option>`;
    main.innerHTML = `<h2>Menu control</h2><p class="sub">Changes reach every guest's phone instantly. ${esc(menu.note)}</p>
      <div class="mtools"><label class="mfind">${icon('search')}<input type="search" id="mq" placeholder="Search ${items.length} dishes" value="${esc(mq)}" aria-label="Search dishes" autocomplete="off"></label>
        <select id="mcat" aria-label="Menu section">${opt('all', `All sections (${items.length})`)}${opt('out', `Sold out (${nOut})`)}${opt('special', `Today's special (${nSp})`)}${menu.categories.map(c => opt(c.id, `${c.name} (${items.filter(i => i.cat === c.id).length})`)).join('')}</select></div>
      <div id="mlist"></div>`;
    const row = i => `<div class="mrow"><span class="veg ${i.veg ? '' : 'non'}"></span>
          <div class="nm">${esc(i.name)}${i.mrp ? '<small>MRP</small>' : ''}${i.pick ? `<small>${i.pick.opts.length} styles</small>` : ''}</div>
          <input type="number" min="0" step="1" value="${i.price}" data-price="${i.id}" aria-label="Price of ${esc(i.name)}">
          <button class="sw2 c4 ${i.avail === false ? '' : 'on'}" data-avail="${i.id}"><i></i>${i.avail === false ? 'Sold out' : 'Available'}</button>
          <button class="sw2 sp c5 ${i.special ? 'on' : ''}" data-special="${i.id}"><i></i>Special</button></div>`;
    const paint = () => {
      const q = mq.toLowerCase();
      const show = i => (mcat === 'all' || (mcat === 'out' ? i.avail === false : mcat === 'special' ? i.special : i.cat === mcat)) && (!q || `${i.name} ${i.desc || ''}`.toLowerCase().includes(q));
      const groups = menu.categories.map(c => [c, items.filter(i => i.cat === c.id && show(i))]).filter(g => g[1].length);
      $('#mlist').innerHTML = groups.map(([c, list]) => `<div class="panel" style="margin-bottom:14px"><h3>${esc(c.name)} <small class="muted">${list.length}</small></h3>${list.map(row).join('')}</div>`).join('')
        || `<div class="panel"><p class="muted" style="margin:0">${mcat === 'out' ? 'Nothing is sold out.' : mcat === 'special' ? 'No special picked for today. Switch on "Special" next to a dish.' : 'No dish matches your search.'}</p></div>`;
    };
    paint();
    $('#mq').oninput = e => { mq = e.target.value.trim(); paint(); };
    $('#mcat').onchange = e => { mcat = e.target.value; paint(); };
    main.onchange = e => { const p = e.target.closest('[data-price]'); if (p && +p.value > 0) { emit('menu', { item: p.dataset.price, set: { price: Math.round(+p.value) } }); EF.toast(`${icon('check')} Price updated`, 'ok'); } };
    main.onclick = e => {
      const a = e.target.closest('[data-avail]'), s = e.target.closest('[data-special]');
      if (a) { const it = items.find(i => i.id === a.dataset.avail); emit('menu', { item: it.id, set: { avail: it.avail === false } }); }
      if (s) { const it = items.find(i => i.id === s.dataset.special); emit('menu', { item: it.id, set: { special: !it.special } }); }
    };
  }

  /* ---------- report ---------- */
  function report() {
    const S = EF.state;
    const os = Object.values(S.orders).filter(o => o.status !== 'cancelled');
    const paid = S.closes.reduce((s, c) => s + c.total, 0);
    const open = CFG.tables.reduce((s, t) => s + EF.tableView(S, t.id).total, 0);
    const itemsSold = os.reduce((s, o) => s + o.items.reduce((a, l) => a + l.q, 0), 0);
    const avg = S.closes.length ? paid / S.closes.length : 0;
    const counts = {}; os.forEach(o => o.items.forEach(l => { counts[l.n] = (counts[l.n] || 0) + l.q; }));
    const top = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 6);
    const hours = []; for (let h = 11; h <= 23; h++) hours.push([h, os.filter(o => new Date(o.ts).getHours() === h).length]);
    const hmax = Math.max(1, ...hours.map(h => h[1]));
    const pay = {}; S.closes.forEach(c => { pay[c.method] = (pay[c.method] || 0) + c.total; });
    const byTable = CFG.tables.map(t => [t.name, os.filter(o => o.table === t.id).reduce((s, o) => s + o.total, 0)]);
    const tmax = Math.max(1, ...byTable.map(x => x[1]));
    const points = S.closes.reduce((s, c) => s + (c.points || 0), 0);
    main.innerHTML = `<h2>Today's report</h2><p class="sub">${new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })} · from table QR orders</p>
      <div class="kpis">
        <div class="kpi"><small>Paid sales</small><b>${inr(paid)}</b><span>${S.closes.length} bills settled</span></div>
        <div class="kpi"><small>Open bills</small><b>${inr(open)}</b><span>tables still dining</span></div>
        <div class="kpi"><small>Orders</small><b>${os.length}</b><span>${itemsSold} items sold</span></div>
        <div class="kpi"><small>Average bill</small><b>${inr(avg)}</b><span>${points} loyalty points given</span></div>
      </div>
      <div class="grid2">
        <div class="panel"><h3>Orders by hour</h3><div class="hbars">${hours.map(([h, n]) => `<div><b>${n || ''}</b><i style="height:${(n / hmax) * 100}%"></i><span>${h > 12 ? h - 12 : h}${h >= 12 ? 'p' : 'a'}</span></div>`).join('')}</div></div>
        <div class="panel"><h3>Best sellers</h3><div class="rank">${top.map(([n, q], i) => `<div><i>${i + 1}</i><span>${esc(n)}</span><b>${q}</b><span class="bar2"><em style="width:${(q / top[0][1]) * 100}%"></em></span></div>`).join('') || '<p class="muted">No orders yet.</p>'}</div></div>
      </div>
      <div class="grid2">
        <div class="panel"><h3>Sales by table</h3><div class="rank">${byTable.map(([n, v], i) => `<div><i>${i + 1}</i><span>${esc(n)}</span><b>${inr(v)}</b><span class="bar2"><em style="width:${(v / tmax) * 100}%"></em></span></div>`).join('')}</div></div>
        <div class="panel"><h3>Payments</h3>${Object.keys(pay).length ? Object.entries(pay).map(([m, v]) => `<div class="oline"><span>${esc(m)}</span><b>${inr(v)}</b></div>`).join('') : '<p class="muted">No bills settled yet.</p>'}</div>
      </div>`;
  }

  /* ---------- QR ---------- */
  function qr() {
    const base = location.href.replace(/[^/]*$/, '');
    main.innerHTML = `<h2>Table QR codes</h2><p class="sub">Each table has its own code. Guests scan it with the phone camera (no app needed); it opens the Elementa page for that table, where <b>Order food</b> opens this table's menu (plus Google review, Instagram and booking). The general QR for reception and walls opens the same page with a view-only menu: <a href="https://links.elementafarms.com/cards.html" target="_blank" rel="noopener">links.elementafarms.com/cards.html</a>.</p>
      <p><a class="btn gold" href="tables.html" target="_blank" rel="noopener">${icon('qr')} Print all table tents</a></p>
      <div class="qrgrid">${CFG.tables.map(t => `<div class="qrcard"><img class="q" src="qr/table-${t.id}.svg" alt="QR code for ${esc(t.name)}"><b>${esc(t.name)}</b><span class="muted">${esc(t.area)}</span><br>
        <a class="btn line sm" href="${base}?t=${t.id}&k=${t.key}" target="_blank" rel="noopener">${icon('arrow')} Open menu</a>
        <a class="btn line sm" href="qr/table-${t.id}.png" download>Download</a></div>`).join('')}</div>`;
  }

  /* ---------- demo tools ---------- */
  function settings() {
    main.innerHTML = `<h2>Demo tools</h2><p class="sub">For showing the system. In the live version these become owner-only settings.</p>
      <div class="grid2"><div class="panel"><h3>Load a sample day</h3><p class="muted">Fills today's report with realistic orders and paid bills so the charts have something to show.</p><button class="btn gold" id="sample">${icon('chart')} Load sample day</button></div>
      <div class="panel"><h3>Start fresh</h3><p class="muted">Clears all orders, bills and menu changes on every connected screen.</p><button class="btn red" id="reset">${icon('refresh')} Reset demo</button></div></div>
      <div class="panel"><h3>Connection</h3><p class="muted" style="margin:0">Status: <span class="conn" id="conn2"></span><br>Orders travel between phones and screens through two message services at once, sealed so others cannot read them. If this says Offline, take orders by hand.</p></div>`;
    EF.connBadge($('#conn2'));
    $('#reset').onclick = () => { if (confirm('Clear all demo orders and bills on every screen?')) { emit('reset', {}); EF.toast(`${icon('refresh')} Demo reset`); } };
    $('#sample').onclick = loadSample;
  }

  function loadSample() {
    const now = Date.now(), d0 = new Date(); d0.setHours(12, 0, 0, 0);
    let start = d0.getTime(); if (now - start < 3 * 3600e3) start = now - 8 * 3600e3;
    const pick = a => a[Math.floor(Math.random() * a.length)];
    const pool = menu.items.filter(i => !['breads', 'cakes'].includes(i.cat) && !i.mrp);
    const sub = [], n = 14;
    // busier at lunch (1-3 pm) and dinner (7-10 pm), like a real day
    const peaks = [13.2, 13.8, 14.4, 19.4, 20.1, 20.6, 21.2];
    for (let k = 0; k < n; k++) {
      let ts = Math.round(start + (now - 25 * 60e3 - start) * Math.random());
      const day = new Date(now); day.setHours(0, 0, 0, 0);
      const cand = day.getTime() + (pick(peaks) + Math.random() * .5) * 3600e3;
      if (k % 3 !== 0 && cand > start && cand < now - 25 * 60e3) ts = Math.round(cand);
      const tid = (k % CFG.tables.length) + 1, sid = 'sample' + k, oid = 'osample' + k + now.toString(36);
      const lines = []; const cnt = 2 + Math.floor(Math.random() * 3);
      for (let j = 0; j < cnt; j++) { const it = pick(pool); if (!lines.find(l => l.i === it.id)) lines.push({ i: it.id, n: it.name, v: it.veg ? 1 : 0, q: 1 + Math.floor(Math.random() * 2), p: it.price, o: '' }); }
      const s = lines.reduce((a, l) => a + l.p * l.q, 0), tax = Math.round(s * .05);
      const phone = k % 3 === 0 ? '98XXXXX1' + k + '0' : '';
      sub.push({ id: 'x' + oid, ts, type: 'order', d: { id: oid, table: tid, area: EF.table(tid).area, sid, name: '', phone, note: '', items: lines, sub: s, tax, total: s + tax } });
      sub.push({ id: 'y' + oid, ts: ts + 9 * 60e3, type: 'status', d: { oid, s: 'served' } });
      sub.push({ id: 'z' + oid, ts: ts + 48 * 60e3, type: 'close', d: { table: tid, sid, method: pick(['Cash', 'UPI', 'UPI', 'Card']), phone, points: phone ? Math.floor((s + tax) / 100) : 0 } });
    }
    // relay messages are limited to ~4 KB, so send in small batches
    for (let i = 0; i < sub.length; i += 9) emit('bulk', { events: sub.slice(i, i + 9) });
    EF.toast(`${icon('chart')} Sample day loaded`, 'ok');
    view = 'report'; render();
  }

  /* ---------- live alerts ---------- */
  on((S, ev) => {
    if (ev.type === 'call' && !seenCalls.has(ev.id)) {
      seenCalls.add(ev.id);
      if (ev.d.kind === 'bill') { if (soundOn) EF.chime('bill'); EF.toast(`${icon('bill')} ${esc(EF.table(ev.d.table).name)} asked for the bill`); }
    }
    if (ev.type === 'order' && !seenOrders.has(ev.d.id)) { seenOrders.add(ev.d.id); if (ev.d.by !== 'staff') EF.toast(`${icon('chef')} New order from ${esc(EF.table(ev.d.table).name)}`); }
    if (modal.innerHTML) { const m = $('.mc h2', modal); const tid = m ? CFG.tables.find(t => m.textContent.startsWith(t.name + ' '))?.id : null; if (tid && EF.tableView(S, tid).busy) billModal(tid); else closeModal(); }
    if (view === 'take') nav();   // the order screen updates itself; re-rendering would lose what staff are typing
    else if (!(view === 'menu' && document.activeElement && document.activeElement.matches('input'))) render();
  });
  main.addEventListener('click', e => {
    if (view === 'take') return;
    const b = e.target.closest('[data-bill]'); if (b) billModal(+b.dataset.bill);
    const tk = e.target.closest('[data-take]'); if (tk) openTake(+tk.dataset.take || null);
  });
  setInterval(() => { if (view === 'tables') render(); }, 30000);

  EF.staffGate(render);
})();
