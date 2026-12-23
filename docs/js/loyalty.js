/* Elementa Leaf Club (guest). Scan the Leaf Club QR on a visit:
   step 1 opens Elementa's Google reviews, step 2 collects one leaf on the card. Six leaves unlock a surprise,
   which staff mark as redeemed with their PIN on the guest's phone. One leaf per number per day.
   Demo: the card lives on the guest's phone; every action is also sent as an event so the owner sees members.
   (Production: cards are stored online by mobile number.) Add ?demo=1 for the demo helper bar. */
(async () => {
  const { $, $$, esc, icon, store, toast, CFG } = EF;
  const cardEl = $('#card'), stepsEl = $('#steps'), fx = $('#fx');
  const L = await fetch('data/loyalty.json', { cache: 'no-cache' }).then(r => r.json());
  const N = L.stamps || 6;
  const demo = new URLSearchParams(location.search).has('demo');
  // every action also goes to Elementa's Google Sheet (js/club-sheet.js); demo ones are marked so they never do
  const emit = (type, d) => { const ev = EF.emit(type, demo ? { ...d, demo: true } : d); EFSheet.add([{ ...ev.d, id: ev.id, ts: ev.ts, type }]); return ev; };
  const CARD = 'ef-card', FLOW = 'ef-loy-flow';
  const pad = n => String(n).padStart(2, '0');
  const dayOf = ts => { const d = new Date(ts); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const today = () => dayOf(Date.now());
  const fmtDate = ts => new Date(ts).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  const fmtDay = ts => new Date(ts).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
  const G = '<svg class="gl" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.6-.4-3.9z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.9z"/></svg>';
  // the Google button: logo disc · label · gold arrow
  const gBtn = (id, sub = 'Opens the Google review box') => `<a class="btn gbtn" id="${id}" href="${esc(L.reviewUrl)}" target="_blank" rel="noopener"><span class="gi">${G}</span><span class="gt">Rate us on Google<small>${sub}</small></span><span class="ga">${icon('arrow')}</span></a>`;

  // a random id for this phone, so an early Google tap can be matched to the name entered a moment later
  const DEV = store.get('ef-dev', null) || (() => { const d = Math.random().toString(36).slice(2, 10); store.set('ef-dev', d); return d; })();
  let card = store.get(CARD, null);
  let justRedeemed = null;
  const saveCard = () => { if (card) card.updated = Date.now(); store.set(CARD, card); };
  const flow = () => { const f = store.get(FLOW, {}) || {}; return f.day === today() ? f : {}; };
  const setFlow = o => store.set(FLOW, { ...flow(), ...o, day: today() });
  const count = () => card ? card.leaves.length : 0;
  const gotToday = () => !!card && card.leaves.some(l => dayOf(l.ts) === today());
  $('#valid').textContent = L.validDays || 30;

  /* ---------- background leaves ---------- */
  const leafSvg = '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M5 19c0-8 5-13 15-14-1 10-6 15-14 15Z"/></svg>';
  for (let k = 0; k < 11; k++) {
    const s = document.createElement('span'); s.innerHTML = leafSvg;
    s.style.left = Math.random() * 100 + '%';
    s.style.animationDuration = 13 + Math.random() * 13 + 's';
    s.style.animationDelay = -Math.random() * 20 + 's';
    const sz = 11 + Math.random() * 15; s.style.width = s.style.height = sz + 'px';
    $('.lc-leaves').appendChild(s);
  }

  /* ---------- the card: a golden vine that grows one leaf per visit ---------- */
  const PATH = 'M10 112 C 52 70, 88 138, 128 100 S 200 44, 240 86 S 300 128, 322 74';
  const LEAF = 'M0 0 C 9 -16, 29 -19, 45 0 C 29 19, 9 16, 0 0 Z';
  const AT = [.07, .23, .39, .55, .71, .86];
  let shownN = 0;
  function renderCard(freshIdx = -1, first = false) {
    const n = count(), ready = !!(card && card.pending) || n >= N;
    const left = N - n;
    const msg = ready ? 'Surprise unlocked!' : n === 0 ? 'Your first leaf is waiting' : `${left} more ${left === 1 ? 'leaf' : 'leaves'} to your surprise`;
    const giftIc = icon('gift').replace('<svg class="i ', '<svg x="-10" y="-10" width="20" height="20" class="');
    cardEl.innerHTML = `<div class="hd"><div class="brand"><small>ELEMENTA FARMS</small><b>Leaf <em>Club</em></b></div>
        <div class="count"><b id="cnt">${n}</b><span>/${N}</span><small>leaves</small></div></div>
      <svg class="vine ${first ? '' : 'instant'}" viewBox="0 0 360 150" role="img" aria-label="${n} of ${N} leaves collected">
        <defs>
          <linearGradient id="lcGold" x1="0" x2="1"><stop offset="0" stop-color="#B9873F"/><stop offset=".5" stop-color="#F4D899"/><stop offset="1" stop-color="#C8964A"/></linearGradient>
          <linearGradient id="lcGoldF" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFE7B5"/><stop offset="1" stop-color="#C8964A"/></linearGradient>
          <linearGradient id="lcLeaf" x1="0" x2="1"><stop offset="0" stop-color="#5E9C45"/><stop offset=".65" stop-color="#9ED36A"/><stop offset="1" stop-color="#E2BE7C"/></linearGradient>
        </defs>
        <path class="stem" d="${PATH}"/><g id="tw"></g><g id="lv"></g>
        <g class="gift ${ready ? 'ready' : ''}" transform="translate(338 58)">${ready ? '<circle class="halo" r="17"/>' : ''}<g class="g"><circle r="16"/>${giftIc}</g></g>
      </svg>
      <div class="ft"><div class="who"><small>${card ? 'Member' : 'Your card'}</small><b>${card ? esc(card.name) : 'Starts with your first leaf'}</b></div><div class="msg">${msg}</div></div>
      <div class="bar"><i id="bar"></i></div>`;
    const path = $('.stem', cardEl), len = path.getTotalLength();
    path.style.setProperty('--len', Math.ceil(len));
    const pt = t => path.getPointAtLength(Math.max(0, Math.min(len, len * t)));
    const ang = t => { const a = pt(t), b = pt(t + .01); return Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI; };
    $('#tw', cardEl).innerHTML = [.16, .48, .8].map((t, k) => { const p = pt(t); return `<path class="tw" transform="translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${(ang(t) + (k % 2 ? 70 : -110)).toFixed(0)})" d="M0 0 c 5 -9, 15 -8, 13 0 c -1 5, -7 5, -6 0"/>`; }).join('');
    $('#lv', cardEl).innerHTML = AT.slice(0, N).map((t, i) => {
      const p = pt(t), a = ang(t) + (i % 2 ? 62 : -62), got = i < n;
      const d = i === freshIdx ? .05 : first ? 1.1 + i * .18 : 0;
      return `<g transform="translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${a.toFixed(0)})"><path class="${got ? 'got' : 'slot'}${i === freshIdx ? ' fresh' : ''}" d="${LEAF}" style="--d:${d}s"/>${got ? `<path class="rib" d="M4 0 L39 0" style="--d:${d}s"/>` : ''}</g>
        <g transform="translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})" data-node="${i}"><circle class="node ${got ? 'on' : ''}" r="8" style="--d:${first ? .9 + i * .12 : 0}s"/><text class="num ${got ? 'on' : ''}" y="3" style="--d:${first ? .9 + i * .12 : 0}s">${i + 1}</text></g>`;
    }).join('');
    const bar = $('#bar', cardEl);
    bar.style.width = (shownN / N * 100) + '%';
    requestAnimationFrame(() => requestAnimationFrame(() => { bar.style.width = (n / N * 100) + '%'; }));
    shownN = n;
    renderChip();
  }
  function renderChip() { $('#chip').innerHTML = `${icon('leaf')} ${card ? `${count()} / ${N} leaves` : 'Leaf Club'}`; }

  /* ---------- effects ---------- */
  function sparkle(x, y, n = 12) {
    for (let k = 0; k < n; k++) {
      const s = document.createElement('i'); s.className = 'spark'; s.innerHTML = icon('spark');
      const a = Math.random() * Math.PI * 2, r = 40 + Math.random() * 60;
      s.style.left = x - 7 + 'px'; s.style.top = y - 7 + 'px';
      s.style.setProperty('--x', Math.cos(a) * r + 'px'); s.style.setProperty('--y', Math.sin(a) * r + 'px');
      fx.appendChild(s); setTimeout(() => s.remove(), 950);
    }
  }
  function confetti(n = 90) {
    const colors = ['#BC8C43', '#E2BE7C', '#FFE7B5', '#4E7F33', '#7BAA58', '#9ED36A', '#F4E5C6'];
    for (let k = 0; k < n; k++) {
      const c = document.createElement('i'); c.className = 'confetti';
      c.style.left = Math.random() * 100 + '%'; c.style.background = colors[k % colors.length];
      c.style.animationDelay = Math.random() * .5 + 's'; c.style.animationDuration = 1.8 + Math.random() * 1.6 + 's';
      c.style.setProperty('--x', (Math.random() * 200 - 100) + 'px'); c.style.setProperty('--r', (Math.random() * 900 - 450) + 'deg');
      if (k % 3 === 0) { c.style.borderRadius = '50%'; c.style.width = c.style.height = '9px'; }
      fx.appendChild(c); setTimeout(() => c.remove(), 4200);
    }
  }
  const center = el => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
  function flyLeaf(fromEl, toIdx, done) {
    const node = $(`[data-node="${toIdx}"]`, cardEl);
    if (!fromEl || !node) return done();
    const a = center(fromEl), b = center(node);
    const f = document.createElement('i'); f.className = 'flyleaf'; f.innerHTML = leafSvg;
    f.style.left = a.x - 23 + 'px'; f.style.top = a.y - 23 + 'px';
    f.style.setProperty('--x', b.x - a.x + 'px'); f.style.setProperty('--y', b.y - a.y + 'px');
    fx.appendChild(f);
    setTimeout(() => { f.remove(); done(); }, 980);
  }

  /* ---------- steps ---------- */
  function renderSteps() {
    if (justRedeemed) return renderRedeemed();
    if (card && card.pending) return card.pending.opened ? renderReward() : renderGift();
    if (gotToday() && !demo) return renderDone();
    const f = flow(), s1 = !!f.review;
    const stars = [0, 1, 2, 3, 4].map(i => icon('star').replace('<svg ', `<svg style="--i:${i}" `)).join('');
    stepsEl.innerHTML = `
      <div class="step ${s1 ? 'done' : 'active'}" id="s1">
        <div class="sh"><span class="no">${s1 ? icon('check') : '1'}</span><h2><small>Step 1 of 2</small>Rate your visit on Google</h2></div>
        ${s1 ? `<p>${f.review === 'clicked' ? 'Thank you for rating us on Google!' : 'Thank you for having reviewed us before.'}</p>` : `
        <div class="rv" aria-hidden="true">
          <div class="rv-top"><span class="rv-g">${G}</span><span class="rv-name"><b>Elementa Farms</b><small>Murthal Road, Sonipat</small></span><span class="rv-tag">${icon('star')} Review</span></div>
          <div class="stars">${stars}</div>
          <div class="rv-lines"><i></i><i></i><i></i></div>
        </div>
        <p>Loved your visit? Tell other guests about it. It takes a minute and means a lot to our team.</p>
        ${gBtn('google')}
        <button class="skip" id="skip" type="button">Already reviewed us? <u>Skip to your leaf</u></button>`}
      </div>
      <div class="step ${s1 ? 'active' : 'locked'}" id="s2">
        <div class="sh"><span class="no">2</span><h2><small>Step 2 of 2</small>Collect today's leaf</h2></div>
        ${f.back ? `<div class="welcome">${icon('heart')} Welcome back! Your leaf is ready.</div>` : ''}
        ${card ? `<p>Leaf ${Math.min(count() + 1, N)} of ${N} for <b>${esc(card.name)}</b>.</p>` : `<p>New to the Leaf Club? Add your name and mobile so your leaves are saved to your card. Elementa Farms keeps them, with your visits, for the Leaf Club.</p>
          <div class="fields"><label for="nm">Your name</label><input id="nm" autocomplete="name" placeholder="e.g. Priya Sharma" ${s1 ? '' : 'disabled'}>
          <label for="mb">Mobile number</label><div class="tel"><span>+91</span><input id="mb" inputmode="numeric" maxlength="10" autocomplete="tel-national" placeholder="98765 43210" ${s1 ? '' : 'disabled'}></div></div>`}
        <p class="err" id="err"></p>
        <button class="btn gold collect ${s1 ? 'ready' : ''}" id="collect" type="button" ${s1 ? '' : 'disabled'}>${icon('leaf')} Collect my leaf</button>
      </div>`;
    const g = $('#google');
    if (g) g.onclick = () => {
      setFlow({ review: 'clicked', at: Date.now() });
      emit('loy-review', { phone: card ? card.phone : '', name: card ? card.name : '', dev: DEV });
      setTimeout(renderSteps, 700);
    };
    const sk = $('#skip'); if (sk) sk.onclick = () => { setFlow({ review: 'skip' }); renderSteps(); $('#s2').scrollIntoView({ behavior: 'smooth', block: 'center' }); };
    $('#collect').onclick = collect;
  }

  function collect() {
    const err = $('#err'), btn = $('#collect');
    let phone = card && card.phone, name = card && card.name;
    if (!card) {
      name = $('#nm').value.trim().replace(/\s+/g, ' '); phone = $('#mb').value.replace(/\D/g, '');
      if (name.length < 2) { err.textContent = 'Please add your name.'; $('#nm').focus(); return; }
      if (!/^[6-9]\d{9}$/.test(phone)) { err.textContent = 'Please enter a 10-digit mobile number.'; $('#mb').focus(); return; }
    }
    if (!demo && EF.state.loy.some(e => e.type === 'loy-stamp' && e.phone === phone && dayOf(e.ts) === today())) {
      err.textContent = 'This number has already collected a leaf today. See you on your next visit!'; return;
    }
    btn.disabled = true;
    const f = flow(), isNew = !card;
    if (isNew) {
      card = { v: 1, phone, name, created: Date.now(), cycle: 1, leaves: [], total: 0, pending: null, redeemed: [] };
      emit('loy-join', { phone, name, dev: DEV });
      renderCard(); // show the member's name on the card before the leaf lands
    }
    card.leaves.push({ ts: Date.now(), reviewed: f.review === 'clicked' });
    card.total += 1; saveCard();
    const n = count();
    emit('loy-stamp', { phone, name, n, cycle: card.cycle, total: card.total, reviewed: f.review === 'clicked', dev: DEV });
    setFlow({ review: '', back: false });
    cardEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => flyLeaf(btn, n - 1, () => {
      renderCard(n - 1);
      const node = $(`[data-node="${n - 1}"]`, cardEl);
      setTimeout(() => { if (node) { const c = center(node); sparkle(c.x, c.y); } const cnt = $('#cnt'); cnt.classList.add('bump'); }, 380);
      toast(`${icon('leaf')} Leaf ${n} of ${N} collected${isNew ? `. Welcome to the Leaf Club, ${esc(name.split(' ')[0])}!` : '!'}`, 'ok');
      if (n >= N) setTimeout(unlock, 1900);
      else { renderSteps(); renderHist(); }
    }), 520);
  }

  function renderDone() {
    const f = flow(), n = count();
    stepsEl.innerHTML = `<div class="panel-lc"><div class="badge">${icon('leaf')}</div>
      <h2>Today's leaf is on your card</h2>
      <p>You have <b>${n} of ${N}</b> leaves. Come back on your next visit for leaf ${Math.min(n + 1, N)}. ${N - n === 1 ? 'Just one more to your surprise!' : ''}</p>
      ${f.review === 'clicked' ? '' : gBtn('g2', 'Tell guests about your visit')}</div>`;
    const g2 = $('#g2'); if (g2) g2.onclick = () => { setFlow({ review: 'clicked', back: true }); emit('loy-review', { phone: card.phone, name: card.name }); setTimeout(renderSteps, 700); };
  }

  /* ---------- surprise ---------- */
  function pick() {
    const list = L.surprises || [], tot = list.reduce((s, x) => s + (x.w || 1), 0);
    let r = Math.random() * tot;
    for (const x of list) { r -= x.w || 1; if (r <= 0) return x; }
    return list[0];
  }
  const code = () => 'EF-' + Array.from({ length: 4 }, () => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 31)]).join('');
  function unlock() {
    const s = pick(), now = Date.now();
    card.pending = { t: s.t, d: s.d, icon: s.icon, code: code(), ts: now, until: now + (L.validDays || 30) * 864e5, opened: false };
    saveCard();
    emit('loy-unlock', { phone: card.phone, name: card.name, reward: s.t, code: card.pending.code, cycle: card.cycle });
    renderCard(); renderSteps(); renderHist();
    stepsEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    confetti(70);
  }
  function renderGift() {
    stepsEl.innerHTML = `<div class="surprise"><div class="rays"></div>
      <span class="lc-chip">${icon('leaf')} ${N} of ${N} leaves</span>
      <h2 style="margin-top:12px">You've unlocked a <em>surprise</em></h2>
      <p>Our kitchen has picked something special for you.</p>
      <button class="giftbox" id="gift" type="button" aria-label="Open your surprise">
        <span class="body"><span class="rib"></span></span><span class="glow"></span>
        <span class="lid"><span class="rib"></span><span class="bow"></span></span>
      </button>
      <div class="tapme">${icon('gift')} Tap the box to open</div></div>`;
    $('#gift').onclick = e => {
      const b = e.currentTarget; if (b.classList.contains('open')) return;
      b.classList.add('open'); const c = center(b); sparkle(c.x, c.y - 20, 18); confetti(120);
      setTimeout(() => { card.pending.opened = true; saveCard(); renderReward(); }, 1000);
    };
  }
  function renderReward() {
    const p = card.pending;
    stepsEl.innerHTML = `<div class="surprise"><div class="rays"></div>
      <h2>Your <em>surprise</em></h2>
      <div class="ticket" style="margin-top:18px"><div class="ic">${icon(p.icon || 'gift')}</div><small>Leaf Club reward</small>
        <h3>${esc(p.t)}</h3><p>${esc(p.d)}</p>
        <div class="code">${esc(p.code)}</div>
        <div class="till">For ${esc(card.name)} · valid till ${fmtDate(p.until)}</div>
        <button class="btn dark" id="redeem" type="button">${icon('lock')} Staff: mark as redeemed</button></div>
      <p style="margin-top:16px">Show this screen to our staff to enjoy your surprise.</p></div>`;
    $('#redeem').onclick = staffRedeem;
  }
  function staffRedeem() {
    const m = $('#modal');
    m.innerHTML = `<div class="lc-modal"><form><h2>Staff only</h2><p>Enter the staff PIN to redeem <b>${esc(card.pending.code)}</b>.</p>
      <input inputmode="numeric" maxlength="6" autocomplete="off" aria-label="Staff PIN" placeholder="• • • •">
      <div class="row"><button class="btn line" type="button" id="mx">Cancel</button><button class="btn leaf" type="submit">Redeem</button></div>
      ${demo ? `<p style="margin-top:12px;font-size:13px">Demo PIN: <b>${CFG.pin}</b></p>` : ''}</form></div>`;
    const inp = $('input', m); inp.focus();
    $('#mx').onclick = () => { m.innerHTML = ''; };
    $('form', m).onsubmit = e => {
      e.preventDefault();
      if (inp.value.trim() !== CFG.pin) { inp.value = ''; const fm = $('form', m); fm.classList.remove('shake'); void fm.offsetWidth; fm.classList.add('shake'); return; }
      const p = card.pending;
      emit('loy-redeem', { phone: card.phone, name: card.name, code: p.code, reward: p.t, cycle: card.cycle });
      card.redeemed.push({ code: p.code, t: p.t, ts: Date.now() });
      card.pending = null; card.cycle += 1; card.leaves = []; saveCard();
      justRedeemed = p; m.innerHTML = '';
      shownN = 0; renderCard(-1, true); renderSteps(); renderHist();
      confetti(60);
    };
  }
  function renderRedeemed() {
    const p = justRedeemed;
    stepsEl.innerHTML = `<div class="panel-lc"><div class="badge">${icon('check')}</div>
      <h2>Enjoy your surprise!</h2><p style="font-weight:600;color:var(--ink);margin-top:4px">${esc(p.t)}</p>
      <div class="redeemed-stamp">REDEEMED</div>
      <p style="margin-top:14px">Your new Leaf Club card starts on your next visit. Thank you for coming back to Elementa Farms.</p></div>`;
  }

  /* ---------- how it works, surprises, history ---------- */
  function renderHow() {
    $('#how').innerHTML = `<h2>How the Leaf Club works</h2>
      <div class="how3"><div style="--i:0"><i>${icon('qr')}</i><b>Scan</b>the Leaf Club QR on every visit</div>
        <div style="--i:1"><i>${icon('star')}</i><b>Rate us</b>on Google, then collect a leaf</div>
        <div style="--i:2"><i>${icon('gift')}</i><b>${N} leaves</b>unlock a surprise from our kitchen</div></div>
      <div class="sur">${(L.surprises || []).map((s, i) => `<div style="--i:${i}">${icon(s.icon || 'gift')}<br>${esc(s.t)}</div>`).join('')}<div class="q" style="--i:${(L.surprises || []).length}"><b>?</b>Which one will you get?</div></div>`;
  }
  function renderHist() {
    const el = $('#hist');
    if (!card) { el.innerHTML = ''; return; }
    const rows = [...card.leaves.map((l, i) => ({ ts: l.ts, h: `<b>Leaf ${i + 1}</b>`, s: l.reviewed ? `${icon('star')} Rated on Google` : `${icon('leaf')} Visit` })),
      ...card.redeemed.map(r => ({ ts: r.ts, h: `<b>${esc(r.t)}</b>`, s: `${icon('gift')} Redeemed` }))].sort((a, b) => b.ts - a.ts).slice(0, 10);
    el.innerHTML = rows.length ? `<h2>Your visits</h2><div class="hist">${rows.map(r => `<div><span style="color:var(--ink)">${fmtDay(r.ts)}</span>${r.h}<span>${r.s}</span></div>`).join('')}</div>` : '';
  }

  /* ---------- demo reset: "Reset demo" on the manager screen clears cards too ---------- */
  function checkReset(st) {
    if (card && st.resetAt && st.resetAt > (card.updated || card.created)) {
      card = null; store.set(CARD, null); store.set(FLOW, {}); justRedeemed = null; shownN = 0;
      renderCard(-1, true); renderSteps(); renderHist();
    }
  }
  EF.on(st => checkReset(st));

  /* ---------- coming back from Google ---------- */
  function welcomeBack() {
    const f = flow();
    if (f.review === 'clicked' && !f.back) {
      setFlow({ back: true }); renderSteps();
      const s2 = $('#s2'); if (s2) setTimeout(() => s2.scrollIntoView({ behavior: 'smooth', block: 'center' }), 200);
      toast(`${icon('heart')} Thank you for rating us! Collect your leaf below.`, 'ok');
    }
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') welcomeBack(); });

  /* ---------- demo helper ---------- */
  if (demo) {
    const bar = document.createElement('div'); bar.className = 'lc-demo';
    bar.innerHTML = `<b>DEMO</b><button id="d5">Fill to ${N - 1} leaves</button><button id="dr">Reset my card</button>`;
    document.body.appendChild(bar);
    $('#d5').onclick = () => {
      if (!card) card = { v: 1, phone: '9000000000', name: 'Demo Guest', created: Date.now(), cycle: 1, leaves: [], total: 0, pending: null, redeemed: [] };
      const now = Date.now(); card.pending = null; justRedeemed = null;
      card.leaves = Array.from({ length: N - 1 }, (_, i) => ({ ts: now - (N - 1 - i) * 6 * 864e5, reviewed: i === 0 }));
      card.demo = true; card.total = Math.max(card.total, N - 1); saveCard(); store.set(FLOW, {});
      shownN = 0; renderCard(-1, true); renderSteps(); renderHist();
    };
    $('#dr').onclick = () => { card = null; justRedeemed = null; store.set(CARD, null); store.set(FLOW, {}); shownN = 0; renderCard(-1, true); renderSteps(); renderHist(); };
  }

  renderCard(-1, true); renderSteps(); renderHow(); renderHist();
  checkReset(EF.state);
  if (!demo) EFSheet.card(card);
  welcomeBack();
})();
