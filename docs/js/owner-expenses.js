/* Owner · monthly expenses. Salaries, bills and supplies month by month, profit against the month's sales,
   monthly fixed costs (salaries, rent…) that repeat automatically, and an Excel export.
   Demo: kept on this device (localStorage 'ef-expenses'). Production: stored online with the bills. */
window.EFO_EXP = (() => {
  const { $, $$, inr, esc, icon, store, toast } = EF;
  const KEY = 'ef-expenses';
  const CATS = [
    { id: 'salary', n: 'Staff salaries', c: '#4E7F33', i: 'user' },
    { id: 'rent', n: 'Rent & lease', c: '#8A6224', i: 'home' },
    { id: 'power', n: 'Electricity & water', c: '#D99A22', i: 'bolt' },
    { id: 'gas', n: 'Gas & fuel', c: '#C4513F', i: 'flame' },
    { id: 'veg', n: 'Vegetables & groceries', c: '#6E9F48', i: 'wheat' },
    { id: 'meat', n: 'Meat, dairy & bakery', c: '#A9583F', i: 'dish' },
    { id: 'bev', n: 'Beverages & café', c: '#8B68C9', i: 'cup' },
    { id: 'repair', n: 'Maintenance & repairs', c: '#5E7C8A', i: 'wrench' },
    { id: 'house', n: 'Housekeeping & laundry', c: '#3F948A', i: 'broom' },
    { id: 'mkt', n: 'Marketing', c: '#BC8C43', i: 'mega' },
    { id: 'tax', n: 'Taxes, licences & fees', c: '#7D7068', i: 'bill' },
    { id: 'other', n: 'Other', c: '#A8998A', i: 'plus' },
  ];
  const METHODS = ['Cash', 'UPI', 'Bank', 'Card'];
  const cat = id => CATS.find(c => c.id === id) || CATS[CATS.length - 1];
  const pad = n => String(n).padStart(2, '0');
  const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const ymOf = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
  const nowYm = () => ymOf(new Date());
  const addYm = (ym, k) => { const [y, m] = ym.split('-').map(Number); return ymOf(new Date(y, m - 1 + k, 1)); };
  const ymLabel = ym => { const [y, m] = ym.split('-').map(Number); return new Date(y, m - 1, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }); };
  const short = ym => { const [y, m] = ym.split('-').map(Number); return new Date(y, m - 1, 1).toLocaleDateString('en-IN', { month: 'short' }); };
  const daysIn = ym => { const [y, m] = ym.split('-').map(Number); return new Date(y, m, 0).getDate(); };
  const range = ym => { const [y, m] = ym.split('-').map(Number); return [new Date(y, m - 1, 1), new Date(new Date(y, m, 1).getTime() - 1)]; };
  const dmy = s => new Date(s + 'T00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  const ordinal = n => n + (n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th');
  const inrK = n => n >= 1e5 ? '₹' + (n / 1e5).toFixed(n >= 1e6 ? 0 : 1) + 'L' : n >= 1e3 ? '₹' + Math.round(n / 1e3) + 'k' : inr(n);
  const sum = a => a.reduce((s, x) => s + (+x.amount || 0), 0);
  const uid = () => 'x' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const db = () => { const d = store.get(KEY, null) || {}; return { items: d.items || [], fixed: d.fixed || [] }; };
  const save = d => store.set(KEY, d);

  // every expense line in a month: one-off entries + monthly fixed costs active that month
  function lines(ym, d = db()) {
    const one = d.items.filter(x => x.date.slice(0, 7) === ym).map(x => ({ ...x, kind: 'one' }));
    const fx = d.fixed.filter(f => f.from <= ym && (!f.until || f.until >= ym))
      .map(f => ({ ...f, kind: 'fixed', fid: f.id, id: f.id + '@' + ym, date: `${ym}-${pad(Math.min(f.day || 1, daysIn(ym)))}` }));
    return [...fx, ...one].sort((a, b) => a.date.localeCompare(b.date) || (a.kind === 'fixed' ? -1 : 1));
  }
  // every line dated between two dates (used by the sales export too)
  function between(from, to) {
    const d = db(), out = [];
    for (let ym = ymOf(from), end = ymOf(to); ym <= end; ym = addYm(ym, 1)) out.push(...lines(ym, d));
    const a = iso(from), b = iso(to);
    return out.filter(x => x.date >= a && x.date <= b);
  }

  let V = null, ym = nowYm(), filter = 'all', editing = null, fcat = 'salary', fmethod = 'Bank';

  function form() {
    const e = editing, c = e ? e.cat : fcat, m = e ? e.method : fmethod;
    const defDate = e ? e.date : ym === nowYm() ? iso(new Date()) : `${ym}-01`;
    const rep = e ? e.kind === 'fixed' : (c === 'salary' || c === 'rent');
    return `<h3>${e ? 'Edit expense' : 'Add an expense'}</h3>
      <form id="xf" class="xf" autocomplete="off">
        <label>Category</label>
        <div class="catpick">${CATS.map(k => `<button type="button" data-k="${k.id}" class="${c === k.id ? 'on' : ''}" style="--c:${k.c}">${icon(k.i)}<span>${k.n}</span></button>`).join('')}</div>
        <div class="two"><div><label for="xd">What was it for?</label><input id="xd" maxlength="80" placeholder="${c === 'salary' ? 'e.g. Head chef' : 'e.g. LPG cylinders (6)'}" value="${e ? esc(e.desc) : ''}"></div>
          <div><label for="xa">Amount (₹)</label><input id="xa" inputmode="numeric" placeholder="0" value="${e ? e.amount : ''}"></div></div>
        <div class="two"><div><label for="xdt">${rep ? 'Paid on (day of month)' : 'Date'}</label><input id="xdt" type="date" value="${defDate}" min="${ym}-01" max="${ym}-${pad(daysIn(ym))}"></div>
          <div><label>Paid by</label><div class="seg" id="xm">${METHODS.map(x => `<button type="button" data-m="${x}" class="${m === x ? 'on' : ''}">${x}</button>`).join('')}</div></div></div>
        <label for="xn">Note (optional)</label><input id="xn" maxlength="120" placeholder="Vendor, bill number…" value="${e ? esc(e.note || '') : ''}">
        <label class="rep"><input type="checkbox" id="xr" ${rep ? 'checked' : ''} ${e ? 'disabled' : ''}><span>Repeat every month<small>Salaries, rent and other fixed costs are added to every month automatically.</small></span></label>
        ${e && e.kind === 'fixed' ? `<p class="hint">${icon('cal')} Changes apply from ${ymLabel(ym)} onwards. Earlier months keep the old amount.</p>` : ''}
        <p class="xerr" id="xerr"></p>
        <div class="frow"><button class="btn gold" type="submit">${icon(e ? 'check' : 'plus')} ${e ? 'Save changes' : 'Add expense'}</button>${e ? '<button class="btn line" type="button" id="xcancel">Cancel</button>' : ''}</div>
      </form>`;
  }

  function render(view) {
    V = view || V;
    const d = db(), L = lines(ym, d), total = sum(L), [from, to] = range(ym);
    const S = EFO.compute(from, to), profit = S.total - total;
    const byCat = CATS.map(c => ({ ...c, amt: sum(L.filter(x => x.cat === c.id)), cnt: L.filter(x => x.cat === c.id).length })).filter(c => c.amt > 0).sort((a, b) => b.amt - a.amt);
    const sal = (byCat.find(c => c.id === 'salary') || {}).amt || 0;
    const fixedNow = L.filter(x => x.kind === 'fixed');
    const months = [-5, -4, -3, -2, -1, 0].map(k => addYm(ym, k)).map(m => { const [f, t] = range(m); return { m, s: EFO.compute(f, t).total, e: sum(lines(m, d)) }; });
    const tmax = Math.max(1, ...months.flatMap(x => [x.s, x.e]));
    if (filter !== 'all' && !L.some(x => x.cat === filter)) filter = 'all';
    const shown = filter === 'all' ? L : L.filter(x => x.cat === filter);
    const isCur = ym === nowYm(), hasSample = d.items.some(x => x.sample) || d.fixed.some(x => x.sample);
    const ci = (c, sm) => `<span class="cic${sm ? ' sm' : ''}" style="background:${c.c}1F;color:${c.c}">${icon(c.i)}</span>`;
    V.innerHTML = `
      <div class="o-head"><div><h2>Expenses <em>${ymLabel(ym)}</em></h2><p>${L.length} ${L.length === 1 ? 'entry' : 'entries'} · salaries, bills and supplies for the month</p></div>
        <div class="period"><div class="mnav"><button id="mprev" aria-label="Previous month">${icon('left')}</button><span>${ymLabel(ym)}</span><button id="mnext" aria-label="Next month" ${isCur ? 'disabled' : ''}>${icon('right')}</button></div>
          <button class="btn gold" id="exls">${icon('bill')} Download Excel</button></div></div>
      <div class="hero-kpi">
        <div class="kpi big exp"><small>Total expenses</small><b>${inr(total)}</b><span>${L.length} entries · ${fixedNow.length} monthly fixed</span></div>
        <div class="kpi"><span class="ic upi">${icon('chart')}</span><small>Sales</small><b>${inr(S.total)}</b><span>${S.bills.length} bills settled</span></div>
        <div class="kpi"><span class="ic ${profit >= 0 ? 'cash' : 'loss'}">${icon(profit >= 0 ? 'arrow' : 'minus')}</span><small>${profit >= 0 ? 'Profit' : 'Loss'}</small><b class="${profit >= 0 ? 'pos' : 'neg'}">${profit < 0 ? '−' : ''}${inr(Math.abs(profit))}</b><span>sales minus expenses</span></div>
        <div class="kpi"><span class="ic card">${icon('user')}</span><small>Staff salaries</small><b>${inr(sal)}</b><span>${total ? Math.round(sal * 100 / total) : 0}% of expenses</span></div>
      </div>
      <div class="grid2 g-exp">
        <div class="panel" id="addp">${form()}</div>
        <div class="panel"><h3>Where the money went</h3>${byCat.length ? `<div class="cats">${byCat.map(c => `<div class="crow">${ci(c)}<div class="cm"><div class="row"><span>${c.n}<small> · ${c.cnt}</small></span><b>${inr(c.amt)}</b></div><div class="pbar"><i style="width:${c.amt * 100 / byCat[0].amt}%;background:${c.c}"></i></div></div><small class="pc">${Math.round(c.amt * 100 / total)}%</small></div>`).join('')}</div>` : '<p class="muted">No expenses yet this month. Add the first one here.</p>'}</div>
      </div>
      <div class="grid2 top">
        <div class="panel"><h3>Sales and expenses · last 6 months</h3>
          <div class="trend">${months.map(x => `<div class="tm ${x.m === ym ? 'cur' : ''}"><small class="${x.s - x.e >= 0 ? 'pos' : 'neg'}">${x.s || x.e ? (x.s - x.e >= 0 ? '+' : '−') + inrK(Math.abs(x.s - x.e)) : ''}</small><div class="tb"><i class="s" style="height:${x.s * 100 / tmax}%" title="Sales ${inr(x.s)}"></i><i class="e" style="height:${x.e * 100 / tmax}%" title="Expenses ${inr(x.e)}"></i></div><span>${short(x.m)}</span></div>`).join('')}</div>
          <div class="legend"><span><i style="background:#7BAA58"></i>Sales</span><span><i style="background:#C99A49"></i>Expenses</span><span>+/− profit or loss</span></div></div>
        <div class="panel"><h3>Monthly fixed costs</h3><p class="muted" style="margin:0 0 8px;font-size:14px">Added to every month automatically.</p>
          ${fixedNow.length ? `<div class="fixed">${fixedNow.map(f => `<div>${ci(cat(f.cat), 1)}<span class="fd">${esc(f.desc)}<small>${cat(f.cat).n} · on the ${ordinal(f.day || 1)}</small></span><b>${inr(f.amount)}</b></div>`).join('')}<div class="ftot"><span>Total fixed costs</span><b>${inr(sum(fixedNow))}</b></div></div>` : '<p class="muted">None yet. Tick "Repeat every month" when adding a salary or rent.</p>'}</div>
      </div>
      <div class="panel"><div class="lhead"><h3>All expenses · ${ymLabel(ym)}</h3>
          <div class="chips" id="chips">${[['all', 'All'], ...byCat.map(c => [c.id, c.n])].map(([k, l]) => `<button data-c="${k}" class="${filter === k ? 'on' : ''}">${esc(l)}</button>`).join('')}</div></div>
        ${shown.length ? `<div class="tscroll"><table class="tlist xl xtab"><thead><tr><th>Date</th><th>Expense</th><th>Paid by</th><th style="text-align:right">Amount</th><th></th></tr></thead>
          <tbody>${shown.map(x => `<tr><td class="nw">${dmy(x.date)}</td><td><div class="ex">${ci(cat(x.cat), 1)}<span class="fd">${esc(x.desc)}<small>${cat(x.cat).n}${x.kind === 'fixed' ? ' · <em>Monthly</em>' : ''}${x.note ? ' · ' + esc(x.note) : ''}<span class="pm"> · ${esc(x.method)}</span></small></span></div></td><td>${esc(x.method)}</td><td style="text-align:right" class="nw"><b>${inr(x.amount)}</b></td><td class="act"><button data-ed="${x.id}" aria-label="Edit ${esc(x.desc)}" title="Edit">${icon('edit')}</button><button data-del="${x.id}" aria-label="Delete ${esc(x.desc)}" title="${x.kind === 'fixed' ? 'Stop from this month' : 'Delete'}">${icon('trash')}</button></td></tr>`).join('')}</tbody>
          <tfoot><tr><td colspan="3">Total${filter !== 'all' ? ' · ' + esc(cat(filter).n) : ''}</td><td style="text-align:right" class="nw">${inr(sum(shown))}</td><td></td></tr></tfoot></table></div>` : '<p class="muted">No expenses to show.</p>'}</div>
      <div class="note-data">${icon('lock')}<span>Expenses are private to the owner login. In this demo they are saved on this device; in the live version they are stored securely online with the bills, so you can open them from any phone or laptop.</span></div>
      <div class="panel" style="margin-top:16px"><h3>Demo tools</h3><p class="muted" style="margin:0 0 12px">Fill last month and this month with sample expenses for a restaurant and café of Elementa's size. Load sample sales on the Sales tab to see profit.</p>
        <div style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn line" id="xsmp">${icon('wallet')} Load sample expenses</button>${hasSample ? `<button class="btn red" id="xclr">${icon('refresh')} Remove sample expenses</button>` : ''}</div></div>`;
    wire(L);
  }

  function wire(L) {
    $('#mprev').onclick = () => { ym = addYm(ym, -1); editing = null; render(); };
    $('#mnext').onclick = () => { if (ym < nowYm()) { ym = addYm(ym, 1); editing = null; render(); } };
    $('#exls').onclick = () => exportExcel(ym);
    $$('#chips button').forEach(b => b.onclick = () => { filter = b.dataset.c; render(); });
    $$('.catpick button').forEach(b => b.onclick = () => {
      $$('.catpick button').forEach(x => x.classList.toggle('on', x === b));
      if (editing) editing.cat = b.dataset.k; else fcat = b.dataset.k;
      $('#xd').placeholder = b.dataset.k === 'salary' ? 'e.g. Head chef' : 'e.g. LPG cylinders (6)';
      if (!editing) $('#xr').checked = ['salary', 'rent'].includes(b.dataset.k);
    });
    $$('#xm button').forEach(b => b.onclick = () => { $$('#xm button').forEach(x => x.classList.toggle('on', x === b)); if (editing) editing.method = b.dataset.m; else fmethod = b.dataset.m; });
    $('#xa').oninput = e => { e.target.value = e.target.value.replace(/[^\d]/g, ''); };
    const cancel = $('#xcancel'); if (cancel) cancel.onclick = () => { editing = null; render(); };
    $('#xf').onsubmit = e => { e.preventDefault(); submit(); };
    $$('[data-ed]').forEach(b => b.onclick = () => { editing = { ...L.find(x => x.id === b.dataset.ed) }; render(); $('#addp').scrollIntoView({ behavior: 'smooth', block: 'start' }); });
    $$('[data-del]').forEach(b => b.onclick = () => remove(L.find(x => x.id === b.dataset.del)));
    $('#xsmp').onclick = sample;
    const clr = $('#xclr'); if (clr) clr.onclick = () => { if (confirm('Remove all sample expenses? Your own entries stay.')) { const d = db(); d.items = d.items.filter(x => !x.sample); d.fixed = d.fixed.filter(x => !x.sample); save(d); render(); } };
  }

  function submit() {
    const err = $('#xerr'), desc = $('#xd').value.trim().replace(/\s+/g, ' '), amount = parseInt($('#xa').value, 10), date = $('#xdt').value;
    const note = $('#xn').value.trim(), repeat = $('#xr').checked;
    const c = editing ? editing.cat : fcat, method = editing ? editing.method : fmethod;
    if (!desc) { err.textContent = 'Add what the expense was for.'; $('#xd').focus(); return; }
    if (!(amount > 0)) { err.textContent = 'Enter the amount in rupees.'; $('#xa').focus(); return; }
    if (!date || date.slice(0, 7) !== ym) { err.textContent = `Pick a date in ${ymLabel(ym)}.`; return; }
    const d = db(), day = +date.slice(8, 10);
    if (editing && editing.kind === 'fixed') {
      const t = d.fixed.find(f => f.id === editing.fid);
      if (t) {
        const upd = { cat: c, desc, amount, method, note, day };
        if (t.from === ym) Object.assign(t, upd);
        else { const oldUntil = t.until || null; t.until = addYm(ym, -1); d.fixed.push({ ...t, ...upd, id: uid(), from: ym, until: oldUntil }); }
      }
    } else if (editing) {
      const x = d.items.find(i => i.id === editing.id);
      if (x) Object.assign(x, { cat: c, desc, amount, method, note, date });
    } else if (repeat) d.fixed.push({ id: uid(), cat: c, desc, amount, method, note, day, from: ym, until: null });
    else d.items.push({ id: uid(), date, cat: c, desc, amount, method, note });
    save(d);
    toast(`${icon('check')} ${editing ? 'Saved' : 'Added'}: ${esc(desc)} · ${inr(amount)}${repeat && !editing ? ' every month' : ''}`, 'ok');
    editing = null; render();
  }

  function remove(x) {
    if (!x) return;
    const d = db();
    if (x.kind === 'fixed') {
      if (!confirm(`Stop "${x.desc}" (${inr(x.amount)} a month) from ${ymLabel(ym)}? Earlier months keep it.`)) return;
      const t = d.fixed.find(f => f.id === x.fid);
      if (t) { if (t.from >= ym) d.fixed = d.fixed.filter(f => f !== t); else t.until = addYm(ym, -1); }
    } else {
      if (!confirm(`Delete "${x.desc}" (${inr(x.amount)})?`)) return;
      d.items = d.items.filter(i => i.id !== x.id);
    }
    save(d); if (editing && (editing.id === x.id)) editing = null; render();
  }

  /* ---------- sample expenses (demo) ---------- */
  function sample() {
    const d = db(); d.items = d.items.filter(x => !x.sample); d.fixed = d.fixed.filter(x => !x.sample);
    const cur = nowYm(), last = addYm(cur, -1), today = new Date().getDate();
    const F = [['salary', 'Head chef', 45000], ['salary', 'Tandoor chef', 28000], ['salary', 'Cooks (2)', 44000], ['salary', 'Restaurant manager', 35000],
      ['salary', 'Service staff (4)', 60000], ['salary', 'Café barista', 18000], ['salary', 'Housekeeping staff (3)', 36000], ['salary', 'Security guards (2)', 26000],
      ['mkt', 'Navera Marketing · monthly plan', 20000, 5, 'UPI'], ['other', 'Internet, phones & billing software', 4200, 8, 'UPI']];
    F.forEach(([c, desc, amount, day, method]) => d.fixed.push({ id: uid(), cat: c, desc, amount, method: method || 'Bank', note: '', day: day || 1, from: last, until: null, sample: true }));
    const vary = n => Math.round(n * (.88 + Math.random() * .24) / 10) * 10;
    const O = [[10, 'power', 'Electricity bill (UHBVN)', 82000, 'Bank'], [12, 'power', 'Water tanker & RO service', 6000, 'Cash'],
      [3, 'gas', 'LPG cylinders (6)', 11400, 'Cash'], [13, 'gas', 'LPG cylinders (6)', 11400, 'Cash'], [23, 'gas', 'LPG cylinders (6)', 11400, 'Cash'], [16, 'gas', 'Generator diesel', 9000, 'Cash'],
      [2, 'veg', 'Vegetables & fruits (mandi)', 24000, 'Cash'], [9, 'veg', 'Vegetables & fruits (mandi)', 24000, 'Cash'], [16, 'veg', 'Vegetables & fruits (mandi)', 24000, 'Cash'], [23, 'veg', 'Vegetables & fruits (mandi)', 24000, 'Cash'],
      [4, 'veg', 'Groceries, rice & spices', 18000, 'UPI'], [19, 'veg', 'Groceries, rice & spices', 18000, 'UPI'],
      [3, 'meat', 'Chicken & mutton', 16000, 'UPI'], [10, 'meat', 'Chicken & mutton', 16000, 'UPI'], [17, 'meat', 'Chicken & mutton', 16000, 'UPI'], [24, 'meat', 'Chicken & mutton', 16000, 'UPI'],
      [5, 'meat', 'Milk, paneer & curd', 19000, 'UPI'], [20, 'meat', 'Milk, paneer & curd', 19000, 'UPI'], [8, 'meat', 'Breads & bakery', 4000, 'Cash'], [22, 'meat', 'Breads & bakery', 4000, 'Cash'],
      [6, 'bev', 'Soft drinks & mixers', 12000, 'UPI'], [14, 'bev', 'Coffee beans & tea', 8500, 'UPI'],
      [11, 'repair', 'AC servicing', 7500, 'UPI'], [21, 'repair', 'Plumbing repair', 2800, 'Cash'],
      [7, 'house', 'Laundry: linen & uniforms', 11000, 'UPI'], [15, 'house', 'Cleaning supplies', 5400, 'Cash'],
      [27, 'tax', 'Bank & card machine charges', 1300, 'Bank']];
    [last, cur].forEach(m => O.forEach(([day, c, desc, amount, method]) => {
      if (m === cur && day > today) return;
      d.items.push({ id: uid(), date: `${m}-${pad(Math.min(day, daysIn(m)))}`, cat: c, desc, amount: vary(amount), method, note: '', sample: true });
    }));
    d.items.push({ id: uid(), date: `${last}-18`, cat: 'tax', desc: 'Trade licence renewal', amount: 7500, method: 'Bank', note: 'Municipal Corporation', sample: true });
    save(d); ym = last; filter = 'all'; editing = null;
    toast(`${icon('wallet')} Sample expenses loaded for ${ymLabel(last)} and ${ymLabel(cur)}`, 'ok');
    render();
  }

  /* ---------- Excel ---------- */
  async function exportExcel(m) {
    const btn = $('#exls'); btn.disabled = true; btn.innerHTML = `${icon('refresh')} Preparing…`;
    try { await EFO.loadExcelJS(); } catch (e) { toast(`${icon('close')} Couldn't load the Excel tool. Check the internet and try again.`); btn.disabled = false; btn.innerHTML = `${icon('bill')} Download Excel`; return; }
    const d = db(), L = lines(m, d), total = sum(L), [from, to] = range(m), S = EFO.compute(from, to), profit = S.total - total;
    const wb = new ExcelJS.Workbook(); wb.creator = 'Elementa Farms'; wb.created = new Date();
    const MONEY = '"₹"#,##0', INK = 'FF211A16', head = row => { row.font = { bold: true, color: { argb: INK } }; row.height = 22; row.eachCell(c => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF4E5C6' } }; c.border = { bottom: { style: 'thin', color: { argb: 'FFD8B26D' } } }; }); };
    const s = wb.addWorksheet('Summary', { properties: { tabColor: { argb: 'FF4E7F33' } } });
    s.columns = [{ width: 34 }, { width: 16 }, { width: 12 }, { width: 14 }];
    s.mergeCells('A1:D1'); s.getCell('A1').value = 'Elementa Farms · Expenses & profit'; s.getCell('A1').font = { bold: true, size: 18, color: { argb: INK } };
    s.mergeCells('A2:D2'); s.getCell('A2').value = ymLabel(m); s.getCell('A2').font = { size: 12, color: { argb: 'FF8A6224' } };
    s.mergeCells('A3:D3'); s.getCell('A3').value = `Generated ${new Date().toLocaleString('en-IN')}`; s.getCell('A3').font = { size: 10, color: { argb: 'FF887C73' } };
    [['Sales (all bills)', S.total, true], ['  Cash', S.pay.Cash || 0], ['  UPI', S.pay.UPI || 0], ['  Card', S.pay.Card || 0], ['Total expenses', total, true],
      [profit >= 0 ? 'Profit (sales − expenses)' : 'Loss (sales − expenses)', profit, true], ['Staff salaries', sum(L.filter(x => x.cat === 'salary'))], ['Monthly fixed costs', sum(L.filter(x => x.kind === 'fixed'))]]
      .forEach(([k, v, big], i) => { const r = s.getRow(5 + i); r.getCell(1).value = k; r.getCell(2).value = v; r.getCell(2).numFmt = MONEY; r.getCell(1).font = { bold: !!big }; r.getCell(2).font = { bold: true, size: big ? 13 : 11, color: { argb: i === 5 ? (profit >= 0 ? 'FF4E7F33' : 'FFC4513F') : INK } }; });
    const ch = s.getRow(14); ch.values = ['Category', 'Amount', 'Entries', 'Share']; head(ch);
    const byCat = CATS.map(c => ({ n: c.n, amt: sum(L.filter(x => x.cat === c.id)), cnt: L.filter(x => x.cat === c.id).length })).filter(c => c.amt).sort((a, b) => b.amt - a.amt);
    byCat.forEach((c, i) => { const r = s.getRow(15 + i); r.values = [c.n, c.amt, c.cnt, total ? c.amt / total : 0]; r.getCell(2).numFmt = MONEY; r.getCell(4).numFmt = '0.0%'; });
    const ct = s.getRow(15 + byCat.length); ct.values = ['Total', total, L.length, 1]; ct.font = { bold: true }; ct.getCell(2).numFmt = MONEY; ct.getCell(4).numFmt = '0%';
    const e = wb.addWorksheet('Expenses');
    e.columns = [{ header: 'Date', width: 14 }, { header: 'Category', width: 24 }, { header: 'Expense', width: 36 }, { header: 'Paid by', width: 10 }, { header: 'Type', width: 11 }, { header: 'Note', width: 26 }, { header: 'Amount', width: 13 }];
    head(e.getRow(1)); e.views = [{ state: 'frozen', ySplit: 1 }];
    L.forEach(x => { const r = e.addRow([new Date(Date.UTC(...x.date.split('-').map((v, i) => i === 1 ? +v - 1 : +v))), cat(x.cat).n, x.desc, x.method, x.kind === 'fixed' ? 'Monthly' : 'One-off', x.note || '', x.amount]); r.getCell(1).numFmt = 'dd-mmm-yyyy'; r.getCell(7).numFmt = MONEY; });
    const et = e.addRow(['Total', '', `${L.length} entries`, '', '', '', total]); et.font = { bold: true }; et.getCell(7).numFmt = MONEY;
    e.autoFilter = { from: 'A1', to: 'G1' };
    const y = wb.addWorksheet('Last 12 months');
    y.columns = [{ header: 'Month', width: 18 }, { header: 'Sales', width: 14 }, { header: 'Expenses', width: 14 }, { header: 'Profit / loss', width: 14 }];
    head(y.getRow(1));
    for (let k = -11; k <= 0; k++) { const mm = addYm(m, k), [f, t] = range(mm), sv = EFO.compute(f, t).total, ev = sum(lines(mm, d)); if (!sv && !ev) continue; const r = y.addRow([ymLabel(mm), sv, ev, sv - ev]); [2, 3, 4].forEach(c => r.getCell(c).numFmt = MONEY); }
    await EFO.download(wb, `Elementa_Expenses_${ymLabel(m).replace(/\s+/g, '_')}.xlsx`);
    toast(`${icon('check')} Excel downloaded: ${L.length} expenses, ${inr(total)}`, 'ok');
    btn.disabled = false; btn.innerHTML = `${icon('bill')} Download Excel`;
  }

  return { render, between, cat, CATS };
})();
