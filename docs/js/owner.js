/* Owner area: separate login, three tabs.
   Sales: today / yesterday / week / month / custom with Excel export.
   Expenses: monthly costs and profit (js/owner-expenses.js). Leaf Club: loyalty members (js/owner-loyalty.js). */
(async () => {
  const { $, $$, inr, esc, icon, store, CFG } = EF;
  const menu = await EF.loadMenu();
  EF.archive.enable(); EF.loyLog.enable();
  const main = $('#main'), view = $('#view'), tabsEl = $('#otabs');
  const TABS = [['sales', 'Sales', 'chart'], ['expenses', 'Expenses', 'wallet'], ['loyalty', 'Leaf Club', 'leaf']];
  let tab = store.get('ef-o-tab', 'sales'); if (!TABS.some(t => t[0] === tab)) tab = 'sales';
  const catName = id => (menu.categories.find(c => c.id === id) || {}).name || '';
  const PAY = ['Cash', 'UPI', 'Card'];
  const PAYC = { Cash: '#7BAA58', UPI: '#9B7BD8', Card: '#E2B868' };
  let period = store.get('ef-o-period', 'today'), cFrom = '', cTo = '';

  EF.connBadge($('#conn'));
  $('#logout').innerHTML = `${icon('lock')} Sign out`;
  $('#logout').onclick = () => { sessionStorage.removeItem('ef-owner'); store.set('ef-owner-keep', null); location.reload(); };

  /* ---------- owner login (separate from the staff PIN) ---------- */
  async function sha256(s) {
    const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
    return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
  }
  function login(done) {
    if (sessionStorage.getItem('ef-owner') === CFG.owner.hash || store.get('ef-owner-keep') === CFG.owner.hash) return done();
    const box = document.createElement('div'); box.className = 'gate';
    box.innerHTML = `<form class="gate-card login-card" autocomplete="on"><img src="img/elementa-logo.png" alt="Elementa Farms">
      <h1>Owner login</h1><p class="muted" style="margin:0">Sales, expenses, Leaf Club and Excel exports. Staff can't open this area.</p>
      <label for="oid">Owner ID</label><input id="oid" name="username" autocomplete="username" required>
      <label for="opw">Password</label><input id="opw" name="password" type="password" autocomplete="current-password" required>
      <label class="keep"><input type="checkbox" id="okeep"> Keep me signed in on this device</label>
      <p class="err" id="oerr"></p>
      <button class="btn gold" type="submit" style="width:100%">Sign in ${icon('arrow')}</button></form>`;
    document.body.appendChild(box);
    $('#oid', box).focus();
    $('form', box).onsubmit = async e => {
      e.preventDefault();
      const h = await sha256(`${$('#oid', box).value.trim().toLowerCase()}:${$('#opw', box).value}`);
      if (h === CFG.owner.hash) {
        sessionStorage.setItem('ef-owner', h);
        if ($('#okeep', box).checked) store.set('ef-owner-keep', h);
        box.remove(); done();
      } else {
        $('#oerr', box).textContent = 'Owner ID or password is incorrect.';
        const c = $('.gate-card', box); c.classList.remove('shake'); void c.offsetWidth; c.classList.add('shake');
      }
    };
  }

  /* ---------- periods ---------- */
  const sod = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
  const fmtD = d => d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  function range() {
    const now = new Date(), t0 = sod(now);
    if (period === 'today') return [t0, now, 'Today'];
    if (period === 'yesterday') { const y = new Date(t0); y.setDate(y.getDate() - 1); return [y, new Date(t0.getTime() - 1), 'Yesterday']; }
    if (period === 'week') { const m = new Date(t0); m.setDate(m.getDate() - ((m.getDay() + 6) % 7)); return [m, now, 'This week']; }
    if (period === 'month') return [new Date(now.getFullYear(), now.getMonth(), 1), now, 'This month'];
    if (period === 'lastmonth') { const a = new Date(now.getFullYear(), now.getMonth() - 1, 1), z = new Date(now.getFullYear(), now.getMonth(), 1); return [a, new Date(z.getTime() - 1), a.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })]; }
    const f = cFrom ? new Date(cFrom + 'T00:00') : t0, to = cTo ? new Date(cTo + 'T23:59:59') : now;
    return [f, to, 'Custom range'];
  }

  /* ---------- numbers for a period ---------- */
  function compute(from, to) {
    const bills = EF.archive.all().filter(b => b.ts >= from.getTime() && b.ts <= to.getTime()).sort((a, b) => a.ts - b.ts);
    // friendly bill numbers: EF-DDMM-001 per day
    const perDay = {};
    bills.forEach(b => { const k = iso(new Date(b.ts)); perDay[k] = (perDay[k] || 0) + 1; b.no = `EF-${k.slice(8, 10)}${k.slice(5, 7)}-${String(perDay[k]).padStart(3, '0')}`; });
    const pay = { Cash: 0, UPI: 0, Card: 0 }; bills.forEach(b => { pay[b.method] = (pay[b.method] || 0) + b.total; });
    const total = bills.reduce((s, b) => s + b.total, 0), sub = bills.reduce((s, b) => s + b.sub, 0), tax = bills.reduce((s, b) => s + b.tax, 0);
    const items = {}; bills.forEach(b => b.items.forEach(l => { const k = l.n; items[k] = items[k] || { n: l.n, c: catName(l.c), q: 0, amt: 0 }; items[k].q += l.q; items[k].amt += l.q * l.p; }));
    const itemList = Object.values(items).sort((a, b) => b.amt - a.amt);
    const days = {}; bills.forEach(b => { const k = iso(new Date(b.ts)); days[k] = days[k] || { date: k, bills: 0, Cash: 0, UPI: 0, Card: 0, total: 0 }; days[k].bills++; days[k][b.method] += b.total; days[k].total += b.total; });
    return { bills, pay, total, sub, tax, items: itemList, days: Object.values(days), qty: itemList.reduce((s, i) => s + i.q, 0), points: bills.reduce((s, b) => s + (b.points || 0), 0) };
  }

  /* ---------- render ---------- */
  function render() {
    const [from, to, label] = range();
    const R = compute(from, to);
    const multi = (to - from) > 36 * 3600e3;
    // chart: days for multi-day periods, hours for one day
    let cols = [];
    if (multi) {
      for (let d = sod(from); d <= to; d.setDate(d.getDate() + 1)) {
        const k = iso(d), v = R.days.find(x => x.date === k) || { Cash: 0, UPI: 0, Card: 0, total: 0 };
        cols.push({ lab: d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }), ...v });
      }
      if (cols.length > 10) cols.forEach((c, i) => { if (i && !c.lab.startsWith('1 ')) c.lab = c.lab.split(' ')[0]; });
    } else {
      const hs = R.bills.map(b => new Date(b.ts).getHours());
      for (let h = Math.min(11, ...hs); h <= 23; h++) {
        const bs = R.bills.filter(b => new Date(b.ts).getHours() === h), v = { Cash: 0, UPI: 0, Card: 0, total: 0 };
        bs.forEach(b => { v[b.method] += b.total; v.total += b.total; });
        cols.push({ lab: `${h % 12 || 12}${h >= 12 ? 'pm' : 'am'}`, ...v });
      }
    }
    const cmax = Math.max(1, ...cols.map(c => c.total));
    const all = EF.archive.all(), since = all.length ? fmtD(new Date(all[0].ts)) : '';
    const hasSample = all.some(b => b.sample);
    view.dataset.tab = 'sales';
    view.innerHTML = `
      <div class="o-head">
        <div><h2>Sales <em>${esc(period === 'lastmonth' ? label : label.toLowerCase())}</em></h2><p>${fmtD(from)}${multi ? ' – ' + fmtD(to) : ''} · ${R.bills.length} bill${R.bills.length === 1 ? '' : 's'} settled</p></div>
        <div class="period">
          <div class="seg" id="per">${[['today', 'Today'], ['yesterday', 'Yesterday'], ['week', 'This week'], ['month', 'This month'], ['lastmonth', 'Last month'], ['custom', 'Custom']].map(([k, l]) => `<button data-p="${k}" class="${period === k ? 'on' : ''}">${l}</button>`).join('')}</div>
          <div class="custom ${period === 'custom' ? 'on' : ''}"><input type="date" id="cf" value="${cFrom || iso(from)}"><span>to</span><input type="date" id="ct" value="${cTo || iso(to)}"></div>
          <button class="btn gold" id="xls">${icon('bill')} Download Excel</button>
        </div>
      </div>
      <div class="hero-kpi">
        <div class="kpi big"><small>Total earned</small><b>${inr(R.total)}</b><span>${R.bills.length} bills · average ${inr(R.bills.length ? R.total / R.bills.length : 0)}</span></div>
        ${PAY.map(m => `<div class="kpi"><span class="ic ${m.toLowerCase()}">${icon(m === 'Cash' ? 'bill' : m === 'UPI' ? 'qr' : 'lock')}</span><small>${m}</small><b>${inr(R.pay[m] || 0)}</b><span>${R.total ? Math.round((R.pay[m] || 0) * 100 / R.total) : 0}% of sales</span></div>`).join('')}
      </div>
      <div class="kpis">
        <div class="kpi"><small>Items sold</small><b>${R.qty}</b><span>across ${R.items.length} dishes</span></div>
        <div class="kpi"><small>Food & drinks</small><b>${inr(R.sub)}</b><span>before GST</span></div>
        <div class="kpi"><small>GST collected</small><b>${inr(R.tax)}</b><span>5% on bills</span></div>
        <div class="kpi"><small>Reward points</small><b>${R.points}</b><span>given to members</span></div>
      </div>
      <div class="grid2 g-chart">
        <div class="panel"><h3>Earnings ${multi ? 'by day' : 'by hour'}</h3>
          <div class="stack">${cols.map((c, i) => `<div class="d" title="${esc(c.lab)}: ${inr(c.total)}"><div class="col" style="height:${(c.total / cmax) * 100}%">${PAY.map(m => `<i class="c-${m.toLowerCase()}" style="height:${c.total ? (c[m] / c.total) * 100 : 0}%"></i>`).join('')}</div><span class="${cols.length > 14 && i % 5 && i !== cols.length - 1 ? 'm' : ''}">${esc(c.lab)}</span></div>`).join('')}</div>
          <div class="legend">${PAY.map(m => `<span><i class="c-${m.toLowerCase()}"></i>${m}</span>`).join('')}</div></div>
        <div class="panel split"><h3>How guests paid</h3>${PAY.map(m => `<div><div class="row"><span>${m}</span><b>${inr(R.pay[m] || 0)}</b></div><div class="pbar"><i style="width:${R.total ? (R.pay[m] || 0) * 100 / R.total : 0}%;background:${PAYC[m]}"></i></div></div>`).join('')}
          <div class="row" style="display:flex;justify-content:space-between;border-top:1px dashed var(--line);padding-top:12px;font-weight:700;color:var(--ink)"><span>Total</span><span>${inr(R.total)}</span></div></div>
      </div>
      <div class="grid2">
        <div class="panel"><h3>What sold</h3>${R.items.length ? `<table class="tlist"><thead><tr><th>Dish</th><th>Qty</th><th style="text-align:right">Sales</th></tr></thead><tbody>${R.items.slice(0, 12).map(i => `<tr><td>${esc(i.n)}<br><small class="muted">${esc(i.c)}</small></td><td>${i.q}</td><td style="text-align:right"><b>${inr(i.amt)}</b></td></tr>`).join('')}</tbody></table>${R.items.length > 12 ? `<p class="muted" style="margin:10px 0 0;font-size:14px">+ ${R.items.length - 12} more dishes in the Excel file</p>` : ''}` : '<p class="muted">No sales in this period.</p>'}</div>
        <div class="panel"><h3>Latest bills</h3>${R.bills.length ? `<table class="tlist"><thead><tr><th>Bill</th><th>Table</th><th>Paid by</th><th style="text-align:right">Total</th></tr></thead><tbody>${R.bills.slice(-12).reverse().map(b => `<tr><td>${b.no}<br><small class="muted">${new Date(b.ts).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</small></td><td>${esc(EF.table(b.table)?.name || 'Table ' + b.table)}</td><td><span class="pill ${b.method === 'Cash' ? 'ready' : b.method === 'UPI' ? 'paid' : 'accepted'}">${b.method}</span></td><td style="text-align:right"><b>${inr(b.total)}</b></td></tr>`).join('')}</tbody></table>` : '<p class="muted">No bills in this period.</p>'}</div>
      </div>
      <div class="note-data">${icon('lock')}<span>${all.length} bills saved${since ? ` since ${since}` : ''}. In this demo, bills are saved on this device as the manager settles them. In the live version every bill is stored securely online, so you can open this page and export from any phone or laptop.</span></div>
      <div class="panel" style="margin-top:16px"><h3>Demo tools</h3><p class="muted" style="margin:0 0 12px">Fill last month and this month with sample sales to see weekly and monthly reports and Excel files.</p>
        <div style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn line" id="smp">${icon('chart')} Load sample sales</button>${hasSample ? `<button class="btn red" id="clr">${icon('refresh')} Remove sample data</button>` : ''}</div></div>`;
    $$('#per button').forEach(b => b.onclick = () => { period = b.dataset.p; store.set('ef-o-period', period); render(); });
    const cf = $('#cf'), ct = $('#ct');
    if (cf) { cf.onchange = () => { cFrom = cf.value; render(); }; ct.onchange = () => { cTo = ct.value; render(); }; }
    $('#xls').onclick = () => exportExcel(from, to, label);
    $('#smp').onclick = sampleMonth;
    const clr = $('#clr'); if (clr) clr.onclick = () => { if (confirm('Remove all sample sales? Real bills stay.')) { EF.archive.clearSample(); render(); } };
  }

  /* ---------- sample month (demo) ---------- */
  function sampleMonth() {
    const list = EF.archive.all().filter(b => !String(b.id).startsWith('smp-'));
    const pool = menu.items.filter(i => i.price < 1000 && !i.mrp), now = Date.now();   // whole cakes and big platters are rare
    const rnd = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.floor(Math.random() * a.length)];
    const first = new Date(new Date(now).getFullYear(), new Date(now).getMonth() - 1, 1);
    for (let day = sod(first), d = 0; day.getTime() <= now; day = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1), d++) {
      const wk = day.getDay(), weekend = wk === 0 || wk === 6;
      const n = Math.round((weekend ? 30 : 18) + rnd(-4, 7));
      for (let k = 0; k < n; k++) {
        const hour = Math.random() < .42 ? rnd(12.5, 15.5) : rnd(18.5, 23);
        const ts = day.getTime() + hour * 3600e3; if (ts > now - 30 * 60e3) continue;
        const lines = [], cnt = 2 + Math.floor(Math.random() * 4);
        for (let j = 0; j < cnt; j++) { const it = pick(pool); const ex = lines.find(l => l.i === it.id); if (ex) ex.q++; else lines.push({ i: it.id, n: it.name, p: it.price, q: 1 + (Math.random() < .3 ? 1 : 0), c: it.cat }); }
        const sub = lines.reduce((s, l) => s + l.p * l.q, 0), tax = Math.round(sub * menu.tax), r = Math.random();
        const method = r < .56 ? 'UPI' : r < .86 ? 'Cash' : 'Card', phone = Math.random() < .3 ? '9' + String(Math.floor(rnd(100000000, 999999999))) : '';
        const tb = 1 + Math.floor(Math.random() * CFG.tables.length);
        list.push({ id: `smp-${d}-${k}`, ts: Math.round(ts), table: tb, area: EF.table(tb).area, method, sub, tax, total: sub + tax, orders: 1 + (Math.random() < .3 ? 1 : 0), items: lines, phone, points: phone ? Math.floor((sub + tax) / CFG.pointsPer) : 0, sample: true });
      }
    }
    EF.archive.save(list);
    period = 'lastmonth'; store.set('ef-o-period', period);
    EF.toast(`${icon('chart')} Sample sales loaded for last month and this month`, 'ok');
    render();
  }

  /* ---------- Excel export (ExcelJS, loaded on first use) ---------- */
  function loadExcelJS() {
    if (window.ExcelJS) return Promise.resolve();
    return new Promise((ok, bad) => { const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js'; s.onload = ok; s.onerror = bad; document.head.appendChild(s); });
  }
  // Excel stores dates without a time zone: give it the Indian wall-clock time
  const xdate = ts => { const d = new Date(ts); return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds())); };

  async function exportExcel(from, to, label) {
    const btn = $('#xls'); btn.disabled = true; btn.innerHTML = `${icon('refresh')} Preparing…`;
    try { await loadExcelJS(); } catch (e) { EF.toast(`${icon('close')} Couldn't load the Excel tool. Check the internet and try again.`); btn.disabled = false; render(); return; }
    const R = compute(from, to);
    const wb = new ExcelJS.Workbook();
    wb.creator = 'Elementa Farms'; wb.created = new Date();
    const GOLD = 'FFF4E5C6', INK = 'FF211A16', MONEY = '"₹"#,##0', head = (ws, row) => {
      row.font = { bold: true, color: { argb: INK } }; row.alignment = { vertical: 'middle' }; row.height = 22;
      row.eachCell(c => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: GOLD } }; c.border = { bottom: { style: 'thin', color: { argb: 'FFD8B26D' } } }; });
      ws.views = [{ state: 'frozen', ySplit: row.number }];
    };
    const span = `${fmtD(from)}${(to - from) > 36 * 3600e3 ? ' to ' + fmtD(to) : ''}`;

    // 1. Summary
    const s = wb.addWorksheet('Summary', { properties: { tabColor: { argb: 'FFBC8C43' } } });
    s.columns = [{ width: 30 }, { width: 18 }, { width: 16 }, { width: 16 }, { width: 16 }, { width: 18 }];
    s.mergeCells('A1:F1'); s.getCell('A1').value = 'Elementa Farms · Sales report'; s.getCell('A1').font = { bold: true, size: 18, color: { argb: INK } };
    s.mergeCells('A2:F2'); s.getCell('A2').value = `${label}: ${span}`; s.getCell('A2').font = { size: 12, color: { argb: 'FF8A6224' } };
    s.mergeCells('A3:F3'); s.getCell('A3').value = `Generated ${new Date().toLocaleString('en-IN')} from table QR orders`; s.getCell('A3').font = { size: 10, color: { argb: 'FF887C73' } };
    const kv = [['Total earned', R.total, MONEY, true], ['Cash', R.pay.Cash || 0, MONEY], ['UPI', R.pay.UPI || 0, MONEY], ['Card', R.pay.Card || 0, MONEY],
      ['Number of bills', R.bills.length, '0'], ['Average bill', R.bills.length ? Math.round(R.total / R.bills.length) : 0, MONEY], ['Items sold', R.qty, '0'],
      ['Food & drinks (before GST)', R.sub, MONEY], ['GST collected', R.tax, MONEY], ['Reward points given', R.points, '0']];
    // expenses dated in this period (from the Expenses tab): profit rows + their own sheet
    const X = window.EFO_EXP ? EFO_EXP.between(from, to) : [], xTotal = X.reduce((a, x) => a + (+x.amount || 0), 0);
    if (X.length) [['Expenses in this period', xTotal, MONEY, true], [R.total - xTotal >= 0 ? 'Profit (sales − expenses)' : 'Loss (sales − expenses)', R.total - xTotal, MONEY, true]].forEach(row => kv.push(row));
    kv.forEach(([k, v, f, big], i) => {
      const r = s.getRow(5 + i); r.getCell(1).value = k; r.getCell(2).value = v; r.getCell(2).numFmt = f;
      r.getCell(1).font = { bold: !!big, color: { argb: INK } };
      r.getCell(2).font = { bold: true, size: big ? 14 : 11, color: { argb: !big ? INK : i === kv.length - 1 && X.length ? (v >= 0 ? 'FF4E7F33' : 'FFC4513F') : i === 0 ? 'FF4E7F33' : INK } };
      r.getCell(1).border = r.getCell(2).border = { bottom: { style: 'hair', color: { argb: 'FFECE2D3' } } };
    });
    const H = 5 + kv.length + 2;
    const dh = s.getRow(H); dh.values = ['Date', 'Bills', 'Cash', 'UPI', 'Card', 'Total']; head(s, dh); s.views = [];
    R.days.forEach((d, i) => { const r = s.getRow(H + 1 + i); r.values = [xdate(new Date(d.date + 'T00:00').getTime()), d.bills, d.Cash, d.UPI, d.Card, d.total]; r.getCell(1).numFmt = 'dd-mmm-yyyy (ddd)'; [3, 4, 5, 6].forEach(c => r.getCell(c).numFmt = MONEY); });
    const tr = s.getRow(H + 1 + R.days.length);
    tr.values = ['Total', R.bills.length, R.pay.Cash || 0, R.pay.UPI || 0, R.pay.Card || 0, R.total];
    tr.font = { bold: true }; [3, 4, 5, 6].forEach(c => tr.getCell(c).numFmt = MONEY);
    tr.eachCell(c => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE6EFDD' } }; });

    // 2. Bills
    const b = wb.addWorksheet('Bills');
    b.columns = [{ header: 'Date', width: 14 }, { header: 'Time', width: 10 }, { header: 'Bill no', width: 15 }, { header: 'Table', width: 10 }, { header: 'Area', width: 14 },
      { header: 'Items', width: 58 }, { header: 'Food & drinks', width: 14 }, { header: 'GST', width: 10 }, { header: 'Total', width: 12 }, { header: 'Paid by', width: 10 }, { header: 'Customer mobile', width: 16 }, { header: 'Points', width: 9 }];
    head(b, b.getRow(1));
    R.bills.forEach(x => {
      const r = b.addRow([xdate(x.ts), xdate(x.ts), x.no, EF.table(x.table)?.name || x.table, x.area || '', x.items.map(l => `${l.q} x ${l.n}`).join(', '), x.sub, x.tax, x.total, x.method, x.phone || '', x.points || 0]);
      r.getCell(1).numFmt = 'dd-mmm-yyyy'; r.getCell(2).numFmt = 'h:mm AM/PM'; [7, 8, 9].forEach(c => r.getCell(c).numFmt = MONEY);
    });
    const bt = b.addRow(['Total', '', `${R.bills.length} bills`, '', '', '', R.sub, R.tax, R.total, '', '', R.points]); bt.font = { bold: true }; [7, 8, 9].forEach(c => bt.getCell(c).numFmt = MONEY);
    b.autoFilter = { from: 'A1', to: 'L1' };

    // 3. Items sold
    const it = wb.addWorksheet('Items sold');
    it.columns = [{ header: 'Dish', width: 30 }, { header: 'Category', width: 18 }, { header: 'Qty sold', width: 11 }, { header: 'Sales', width: 14 }, { header: 'Share of sales', width: 15 }];
    head(it, it.getRow(1));
    R.items.forEach(x => { const r = it.addRow([x.n, x.c, x.q, x.amt, R.sub ? x.amt / R.sub : 0]); r.getCell(4).numFmt = MONEY; r.getCell(5).numFmt = '0.0%'; });
    const itt = it.addRow(['Total', '', R.qty, R.sub, 1]); itt.font = { bold: true }; itt.getCell(4).numFmt = MONEY; itt.getCell(5).numFmt = '0%';
    it.autoFilter = { from: 'A1', to: 'E1' };

    // 4. Payments by day
    const p = wb.addWorksheet('Payments');
    p.columns = [{ header: 'Date', width: 18 }, { header: 'Cash', width: 14 }, { header: 'UPI', width: 14 }, { header: 'Card', width: 14 }, { header: 'Total', width: 14 }, { header: 'Bills', width: 9 }];
    head(p, p.getRow(1));
    R.days.forEach(d => { const r = p.addRow([xdate(new Date(d.date + 'T00:00').getTime()), d.Cash, d.UPI, d.Card, d.total, d.bills]); r.getCell(1).numFmt = 'dd-mmm-yyyy (ddd)'; [2, 3, 4, 5].forEach(c => r.getCell(c).numFmt = MONEY); });
    const pt = p.addRow(['Total', R.pay.Cash || 0, R.pay.UPI || 0, R.pay.Card || 0, R.total, R.bills.length]); pt.font = { bold: true }; [2, 3, 4, 5].forEach(c => pt.getCell(c).numFmt = MONEY);

    // 5. Every order line
    const o = wb.addWorksheet('Order lines');
    o.columns = [{ header: 'Date', width: 14 }, { header: 'Time', width: 10 }, { header: 'Bill no', width: 15 }, { header: 'Table', width: 10 }, { header: 'Dish', width: 30 }, { header: 'Category', width: 18 },
      { header: 'Qty', width: 7 }, { header: 'Price', width: 10 }, { header: 'Amount', width: 12 }, { header: 'Paid by', width: 10 }];
    head(o, o.getRow(1));
    R.bills.forEach(x => x.items.forEach(l => { const r = o.addRow([xdate(x.ts), xdate(x.ts), x.no, EF.table(x.table)?.name || x.table, l.n, catName(l.c), l.q, l.p, l.q * l.p, x.method]); r.getCell(1).numFmt = 'dd-mmm-yyyy'; r.getCell(2).numFmt = 'h:mm AM/PM'; [8, 9].forEach(c => r.getCell(c).numFmt = MONEY); }));
    o.autoFilter = { from: 'A1', to: 'J1' };

    // 6. Expenses in the same period
    if (X.length) {
      const e = wb.addWorksheet('Expenses', { properties: { tabColor: { argb: 'FF4E7F33' } } });
      e.columns = [{ header: 'Date', width: 14 }, { header: 'Category', width: 24 }, { header: 'Expense', width: 36 }, { header: 'Paid by', width: 10 }, { header: 'Type', width: 11 }, { header: 'Note', width: 26 }, { header: 'Amount', width: 13 }];
      head(e, e.getRow(1));
      X.forEach(x => { const r = e.addRow([xdate(new Date(x.date + 'T00:00').getTime()), EFO_EXP.cat(x.cat).n, x.desc, x.method, x.kind === 'fixed' ? 'Monthly' : 'One-off', x.note || '', +x.amount]); r.getCell(1).numFmt = 'dd-mmm-yyyy'; r.getCell(7).numFmt = MONEY; });
      const et = e.addRow(['Total', '', `${X.length} entries`, '', '', '', xTotal]); et.font = { bold: true }; et.getCell(7).numFmt = MONEY;
      e.autoFilter = { from: 'A1', to: 'G1' };
    }

    await download(wb, `Elementa_Sales_${label.replace(/\s+/g, '_')}_${iso(from)}${(to - from) > 36 * 3600e3 ? '_to_' + iso(to) : ''}.xlsx`);
    EF.toast(`${icon('check')} Excel downloaded: ${R.bills.length} bill${R.bills.length === 1 ? '' : 's'}, ${inr(R.total)}`, 'ok');
    btn.disabled = false; btn.innerHTML = `${icon('bill')} Download Excel`;
  }

  async function download(wb, name) {
    const buf = await wb.xlsx.writeBuffer();
    const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  // shared with the Expenses and Leaf Club tabs
  window.EFO = { compute, loadExcelJS, download, xdate, fmtD, iso, sod };

  /* ---------- tabs ---------- */
  function show() {
    main.hidden = false;
    tabsEl.innerHTML = TABS.map(([k, l, i]) => `<button data-t="${k}" class="${tab === k ? 'on' : ''}" aria-current="${tab === k ? 'page' : 'false'}">${icon(i)}<span>${l}</span></button>`).join('');
    $$('#otabs button').forEach(b => b.onclick = () => { if (tab === b.dataset.t) return; tab = b.dataset.t; store.set('ef-o-tab', tab); show(); window.scrollTo({ top: 0 }); });
    view.style.animation = 'none'; void view.offsetWidth; view.style.animation = '';
    if (tab === 'expenses') EFO_EXP.render(view); else if (tab === 'loyalty') EFO_LOY.render(view); else render();
  }

  EF.on(() => {
    if (main.hidden || document.activeElement?.matches('input, select, textarea')) return;
    if (tab === 'sales') render(); else if (tab === 'loyalty') EFO_LOY.render(view);
  });
  login(show);
})();
