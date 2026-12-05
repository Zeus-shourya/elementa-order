/* Owner · Leaf Club: members, leaves collected, Google review taps, surprises unlocked and redeemed.
   Built from the loyalty events the guest cards send (kept on this device by EF.loyLog). */
window.EFO_LOY = (() => {
  const { $, $$, inr, esc, icon, toast } = EF;
  let V = null, q = '', L = null;
  const N = () => (L && L.stamps) || 6;
  fetch('data/loyalty.json', { cache: 'no-cache' }).then(r => r.json()).then(j => { L = j; if (V && V.isConnected && V.dataset.tab === 'loyalty') render(); }).catch(() => {});
  const fmtD = ts => new Date(ts).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  const when = ts => { const m = Math.floor((Date.now() - ts) / 60000); return m < 60 ? `${Math.max(1, m)} min ago` : m < 1440 ? `${Math.floor(m / 60)} h ago` : fmtD(ts); };
  const phoneFmt = p => p ? `${p.slice(0, 5)} ${p.slice(5)}` : '';

  // name for an event: its own, else the name later entered on the same phone (a new guest taps Google before typing their name)
  const whoOf = list => { const d = {}; list.forEach(e => { if (e.dev && e.name) d[e.dev] = e.name; }); return e => e.name || d[e.dev] || 'A guest'; };

  function members() {
    const M = {};
    const get = (p, name) => (M[p] = M[p] || { phone: p, name: name || '', joined: 0, leaves: 0, total: 0, visits: [], reviews: 0, unlocked: 0, redeemed: 0, pending: null, last: 0, sample: false });
    EF.loyLog.all().forEach(e => {
      if (!e.phone) return;
      const m = get(e.phone, e.name); if (e.name) m.name = e.name; m.sample = m.sample || !!e.sample;
      if (e.type === 'loy-join') m.joined = m.joined || e.ts;
      if (e.type === 'loy-stamp') { m.reviews += e.reviewed ? 1 : 0; m.leaves = e.n; m.total += 1; m.visits.push(e.ts); m.last = e.ts; m.joined = m.joined || e.ts; }
      if (e.type === 'loy-unlock') { m.unlocked += 1; m.pending = { reward: e.reward, code: e.code, ts: e.ts }; }
      if (e.type === 'loy-redeem') { m.redeemed += 1; m.pending = null; m.leaves = 0; }
    });
    return Object.values(M).sort((a, b) => b.last - a.last);
  }

  function render(view) {
    V = view || V; V.dataset.tab = 'loyalty';
    const ev = EF.loyLog.all(), mem = members(), n = N(), who = whoOf(ev);
    const m0 = new Date(); m0.setDate(1); m0.setHours(0, 0, 0, 0);
    const inMonth = t => ev.filter(e => e.type === t && e.ts >= m0.getTime()).length;
    const near = mem.filter(m => !m.pending && m.leaves >= n - 2 && m.leaves < n);
    const pend = mem.filter(m => m.pending);
    const shown = mem.filter(m => !q || m.name.toLowerCase().includes(q) || m.phone.includes(q));
    const dots = k => `<span class="dots">${Array.from({ length: n }, (_, i) => `<i class="${i < k ? 'on' : ''}"></i>`).join('')}</span>`;
    const wa = (m, text) => `https://wa.me/91${m.phone}?text=${encodeURIComponent(text)}`;
    const feed = [...ev].reverse().slice(0, 14);
    const feedTxt = e => ({ 'loy-join': [`joined the Leaf Club`, 'user'], 'loy-review': ['tapped "Rate us on Google"', 'star'], 'loy-stamp': [`collected leaf ${e.n} of ${n}`, 'leaf'], 'loy-unlock': [`unlocked: ${esc(e.reward || 'a surprise')}`, 'gift'], 'loy-redeem': [`redeemed ${esc(e.reward || 'a surprise')}`, 'check'] }[e.type] || ['', 'leaf']);
    const hasSample = ev.some(e => e.sample);
    V.innerHTML = `
      <div class="o-head"><div><h2>Leaf <em>Club</em></h2><p>Guests scan the Leaf Club QR, rate you on Google and collect a leaf. ${n} leaves unlock a surprise.</p></div>
        <div class="period"><a class="btn line" href="loyalty-qr.html" target="_blank" rel="noopener">${icon('qr')} Print Leaf Club QR</a><button class="btn gold" id="lxls">${icon('bill')} Download members</button></div></div>
      <div class="hero-kpi">
        <div class="kpi big loy"><small>Members</small><b>${mem.length}</b><span>${mem.filter(m => m.joined >= m0.getTime()).length} joined this month</span></div>
        <div class="kpi"><span class="ic cash">${icon('leaf')}</span><small>Leaves this month</small><b>${inMonth('loy-stamp')}</b><span>one per visit</span></div>
        <div class="kpi"><span class="ic card">${icon('star')}</span><small>Google review taps</small><b>${inMonth('loy-review')}</b><span>this month</span></div>
        <div class="kpi"><span class="ic upi">${icon('gift')}</span><small>Surprises</small><b>${ev.filter(e => e.type === 'loy-redeem').length}<span class="of"> / ${ev.filter(e => e.type === 'loy-unlock').length}</span></b><span>redeemed / unlocked</span></div>
      </div>
      <div class="grid2 top">
        <div class="panel"><h3>Almost there</h3><p class="muted" style="margin:0 0 10px;font-size:14px">${n - 2}–${n - 1} leaves: a friendly WhatsApp brings them back.</p>
          ${near.length ? `<div class="mlist">${near.slice(0, 8).map(m => `<div><span class="av">${esc((m.name || '?')[0])}</span><span class="fd">${esc(m.name)}<small>${phoneFmt(m.phone)} · last visit ${fmtD(m.last)}</small></span>${dots(m.leaves)}<a class="btn sm wa" href="${wa(m, `Hi ${m.name.split(' ')[0]}, you're just ${n - m.leaves} ${n - m.leaves === 1 ? 'leaf' : 'leaves'} away from your surprise at Elementa Farms! We'd love to see you again soon.`)}" target="_blank" rel="noopener">${icon('wa')} Invite</a></div>`).join('')}</div>` : '<p class="muted">No one is one or two leaves away yet.</p>'}
          ${pend.length ? `<h3 style="margin-top:18px">Surprises waiting</h3><div class="mlist">${pend.map(m => `<div><span class="av gold">${icon('gift')}</span><span class="fd">${esc(m.name)}<small>${esc(m.pending.reward)} · ${esc(m.pending.code)} · ${fmtD(m.pending.ts)}</small></span><a class="btn sm wa" href="${wa(m, `Hi ${m.name.split(' ')[0]}, your Leaf Club surprise (${m.pending.reward}) is waiting for you at Elementa Farms. Show code ${m.pending.code} on your next visit!`)}" target="_blank" rel="noopener">${icon('wa')} Remind</a></div>`).join('')}</div>` : ''}</div>
        <div class="panel"><h3>Latest activity</h3>${feed.length ? `<div class="feed">${feed.map(e => { const [t, i] = feedTxt(e); return `<div><span class="fi ${e.type}">${icon(i)}</span><span class="fd"><b>${esc(who(e))}</b> ${t}<small>${when(e.ts)}</small></span></div>`; }).join('')}</div>` : '<p class="muted">Nothing yet. Activity appears here as guests use the Leaf Club.</p>'}</div>
      </div>
      <div class="panel"><div class="lhead"><h3>Members</h3><input class="msearch" id="lq" placeholder="Search name or mobile" value="${esc(q)}"></div>
        ${shown.length ? `<div class="tscroll"><table class="tlist xl mtab"><thead><tr><th>Member</th><th>Leaves</th><th>Visits</th><th>Google taps</th><th>Surprises</th><th>Last visit</th></tr></thead>
          <tbody>${shown.slice(0, 60).map(m => `<tr><td><div class="ex"><span class="av">${esc((m.name || '?')[0])}</span><span class="fd">${esc(m.name)}<small>${phoneFmt(m.phone)}</small></span></div></td><td>${dots(m.leaves)} <small class="muted">${m.leaves}/${n}</small></td><td>${m.total}</td><td>${m.reviews}</td><td>${m.redeemed}${m.pending ? ` <span class="pill accepted">${icon('gift')} waiting</span>` : ''}</td><td class="nw">${m.last ? fmtD(m.last) : '—'}</td></tr>`).join('')}</tbody></table></div>${shown.length > 60 ? `<p class="muted" style="margin:10px 0 0;font-size:14px">+ ${shown.length - 60} more in the Excel file</p>` : ''}` : `<p class="muted">${mem.length ? 'No member matches your search.' : 'No members yet. Print the Leaf Club QR and place it on the tables and at the counter.'}</p>`}</div>
      <div class="grid2 top" style="margin-top:16px">
        <div class="panel"><h3>Surprises in the box</h3><p class="muted" style="margin:0 0 10px;font-size:14px">Picked at random when a guest collects ${n} leaves.</p>
          <div class="surlist">${((L && L.surprises) || []).map(s => `<div><span class="cic sm" style="background:#F4E5C6;color:#8A6224">${icon(s.icon || 'gift')}</span><span class="fd">${esc(s.t)}<small>${esc(s.d)}</small></span></div>`).join('')}</div></div>
        <div class="panel"><h3>Demo tools</h3><p class="muted" style="margin:0 0 12px">Fill the Leaf Club with sample members from the last six weeks. Try the guest card yourself on a phone.</p>
          <div style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn line" id="lsmp">${icon('user')} Load sample members</button>${hasSample ? `<button class="btn red" id="lclr">${icon('refresh')} Remove sample members</button>` : ''}<a class="btn line" href="loyalty.html?demo=1" target="_blank" rel="noopener">${icon('leaf')} Open guest card</a></div></div>
      </div>`;
    const lq = $('#lq'); lq.oninput = () => { q = lq.value.trim().toLowerCase(); const pos = lq.selectionStart; render(); const n2 = $('#lq'); n2.focus(); n2.setSelectionRange(pos, pos); };
    $('#lxls').onclick = exportExcel;
    $('#lsmp').onclick = sample;
    const clr = $('#lclr'); if (clr) clr.onclick = () => { if (confirm('Remove all sample members? Real members stay.')) { EF.loyLog.clearSample(); render(); } };
  }

  /* ---------- sample members (demo) ---------- */
  function sample() {
    const first = ['Aarav', 'Priya', 'Rohit', 'Simran', 'Karan', 'Neha', 'Vikram', 'Anjali', 'Sahil', 'Pooja', 'Arjun', 'Ritika', 'Manish', 'Kavya', 'Deepak', 'Isha', 'Gaurav', 'Meera', 'Nikhil', 'Tanvi', 'Harsh', 'Sneha', 'Varun', 'Nisha', 'Rahul', 'Shreya'];
    const last = ['Sharma', 'Malik', 'Dahiya', 'Gupta', 'Kadian', 'Yadav', 'Verma', 'Hooda', 'Bansal', 'Chauhan', 'Rathee', 'Goel', 'Singh', 'Jain'];
    const S = (L && L.surprises) || [{ t: 'A dessert on the house' }];
    const list = EF.loyLog.all().filter(e => !e.sample), now = Date.now(), n = N();
    const code = () => 'EF-' + Array.from({ length: 4 }, () => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 31)]).join('');
    let k = 0;
    const add = (type, ts, d) => list.push({ ...d, type, ts: Math.round(ts), id: `smp-loy-${k++}`, sample: true });
    for (let i = 0; i < 34; i++) {
      const name = `${first[i % first.length]} ${last[(i * 5) % last.length]}`, phone = String(9 * 1e9 + Math.floor(Math.random() * 999999999)).slice(0, 10);
      const loyal = i < 7;  // a few regulars who complete their card
      let t = loyal ? now - (42 + Math.random() * 6) * 864e5 : now - (40 - Math.random() * 6) * 864e5 + Math.random() * 30 * 864e5;
      const visits = loyal ? 6 + Math.floor(Math.random() * 4) : 1 + Math.floor(Math.random() * 5);
      let leaves = 0, cycle = 1, total = 0;
      for (let v = 0; v < visits && t < now - 3600e3; v++) {
        const hour = new Date(t); hour.setHours(13 + Math.floor(Math.random() * 9), Math.floor(Math.random() * 60)); t = hour.getTime();
        if (t > now) break;
        if (v === 0) add('loy-join', t - 12e4, { phone, name });
        const reviewed = v === 0 ? Math.random() < .8 : Math.random() < .15;
        if (reviewed) add('loy-review', t - 9e4, { phone, name });
        leaves += 1; total += 1;
        add('loy-stamp', t, { phone, name, n: leaves, cycle, total, reviewed });
        if (leaves >= n) {
          const s = S[Math.floor(Math.random() * S.length)], c = code();
          add('loy-unlock', t + 6e4, { phone, name, reward: s.t, code: c, cycle });
          if (Math.random() < .75) { add('loy-redeem', t + 9e5, { phone, name, reward: s.t, code: c, cycle }); leaves = 0; cycle += 1; } else break;
        }
        t += (loyal ? 3 + Math.random() * 3 : 3 + Math.random() * 9) * 864e5;
      }
    }
    EF.loyLog.save(list);
    toast(`${icon('user')} Sample Leaf Club members loaded`, 'ok');
    render();
  }

  /* ---------- Excel ---------- */
  async function exportExcel() {
    const btn = $('#lxls'); btn.disabled = true;
    try { await EFO.loadExcelJS(); } catch (e) { toast(`${icon('close')} Couldn't load the Excel tool. Check the internet and try again.`); btn.disabled = false; return; }
    const mem = members(), n = N(), wb = new ExcelJS.Workbook(); wb.creator = 'Elementa Farms';
    const head = row => { row.font = { bold: true }; row.height = 22; row.eachCell(c => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF4E5C6' } }; }); };
    const xd = ts => { const d = new Date(ts); return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes())); };
    const m = wb.addWorksheet('Members', { properties: { tabColor: { argb: 'FF4E7F33' } } });
    m.columns = [{ header: 'Name', width: 22 }, { header: 'Mobile', width: 14 }, { header: 'Joined', width: 13 }, { header: `Leaves now (of ${n})`, width: 16 }, { header: 'Visits', width: 9 }, { header: 'Google review taps', width: 18 }, { header: 'Surprises unlocked', width: 18 }, { header: 'Surprises redeemed', width: 18 }, { header: 'Waiting surprise', width: 26 }, { header: 'Last visit', width: 13 }];
    head(m.getRow(1)); m.views = [{ state: 'frozen', ySplit: 1 }];
    mem.forEach(x => { const r = m.addRow([x.name, x.phone, x.joined ? xd(x.joined) : '', x.leaves, x.total, x.reviews, x.unlocked, x.redeemed, x.pending ? `${x.pending.reward} (${x.pending.code})` : '', x.last ? xd(x.last) : '']); r.getCell(3).numFmt = 'dd-mmm-yyyy'; r.getCell(10).numFmt = 'dd-mmm-yyyy'; });
    m.autoFilter = { from: 'A1', to: 'J1' };
    const a = wb.addWorksheet('Activity');
    a.columns = [{ header: 'Date & time', width: 20 }, { header: 'Name', width: 22 }, { header: 'Mobile', width: 14 }, { header: 'What happened', width: 40 }, { header: 'Code', width: 10 }];
    head(a.getRow(1));
    const what = e => ({ 'loy-join': 'Joined the Leaf Club', 'loy-review': 'Tapped "Rate us on Google"', 'loy-stamp': `Collected leaf ${e.n} of ${n}`, 'loy-unlock': `Unlocked: ${e.reward}`, 'loy-redeem': `Redeemed: ${e.reward}` }[e.type] || e.type);
    const all = EF.loyLog.all(), w = whoOf(all), ph = {}; all.forEach(e => { if (e.dev && e.phone) ph[e.dev] = e.phone; });
    all.forEach(e => { const r = a.addRow([xd(e.ts), w(e) === 'A guest' ? '' : w(e), e.phone || ph[e.dev] || '', what(e), e.code || '']); r.getCell(1).numFmt = 'dd-mmm-yyyy h:mm AM/PM'; });
    await EFO.download(wb, `Elementa_Leaf_Club_Members_${new Date().toISOString().slice(0, 10)}.xlsx`);
    toast(`${icon('check')} Excel downloaded: ${mem.length} members`, 'ok');
    btn.disabled = false;
  }

  return { render };
})();
