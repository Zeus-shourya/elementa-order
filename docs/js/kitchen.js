/* Kitchen display: New -> Cooking -> Ready -> Served. Chime + flash on every new order. */
(() => {
  const { $, $$, esc, icon, emit, on, store } = EF;
  const kds = $('#kds');
  let filter = 'all', soundOn = store.get('ef-k-sound', true), started = false;
  const ticked = store.get('ef-k-ticked', {});          // items struck through, per order (this device)
  const known = new Set(Object.keys(EF.state.orders)); // orders already on screen when we opened
  const fresh = new Set();

  EF.connBadge($('#conn'));
  const paintSound = () => { $('#sound').innerHTML = icon(soundOn ? 'sound' : 'mute'); $('#sound').classList.toggle('on', soundOn); };
  $('#sound').onclick = () => { soundOn = !soundOn; store.set('ef-k-sound', soundOn); EF.unlockSound(); paintSound(); if (soundOn) EF.chime(); };
  paintSound();
  setInterval(() => { $('#clock').textContent = new Date().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }); }, 1000);
  $$('#filter button').forEach(b => b.onclick = () => { filter = b.dataset.f; $$('#filter button').forEach(x => x.classList.toggle('on', x === b)); render(); });

  const mins = ts => Math.floor((Date.now() - ts) / 60000);
  function ticket(o) {
    const m = mins(o.times[o.status] && o.status !== 'new' ? o.times.new : o.ts);
    const late = m >= 20 ? 'late' : m >= 10 ? 'warn' : '';
    const t = ticked[o.id] || [];
    const act = o.status === 'new'
      ? `<button class="btn gold" data-s="accepted" data-o="${o.id}">${icon('chef')} Accept &amp; cook</button><button class="btn red sm" data-s="cancelled" data-o="${o.id}" aria-label="Reject order">${icon('close')}</button>`
      : o.status === 'accepted'
        ? `<button class="btn leaf" data-s="ready" data-o="${o.id}">${icon('bell')} Mark ready</button>`
        : `<button class="btn dark" data-s="served" data-o="${o.id}">${icon('check')} Served</button>`;
    return `<article class="ticket ${fresh.has(o.id) ? 'fresh' : ''}">
      <div class="th"><div><b>${esc(EF.table(o.table)?.name || 'Table ' + o.table)}</b><small>#${o.no} · ${esc(o.area || '')} · ${EF.clock(o.ts)}</small>${o.by === 'staff' ? `<span class="src-tag">${icon('user')} Staff order</span>` : ''}</div><span class="timer ${late}">${m} min</span></div>
      <ul>${o.items.map((l, i) => `<li class="${t.includes(i) ? 'done' : ''}" data-tick="${o.id}:${i}"><span class="q">${l.q}×</span><span class="it">${esc(l.n)}${l.o ? `<small>${esc(l.o)}</small>` : ''}${l.note ? `<em>“${esc(l.note)}”</em>` : ''}</span><span class="veg ${l.v ? '' : 'non'}"></span></li>`).join('')}</ul>
      ${o.note ? `<div class="tn">${icon('bell')} ${esc(o.note)}</div>` : ''}
      <div class="tf">${act}</div></article>`;
  }

  function render() {
    const list = Object.values(EF.state.orders).filter(o => !o.closed || o.status !== 'served').filter(o => filter === 'all' || o.area === filter);
    const col = (cls, title, st) => {
      const os = list.filter(o => o.status === st).sort((a, b) => a.ts - b.ts);
      return `<section class="col ${cls}"><h2>${title} <b>${os.length}</b></h2><div class="list">${os.map(ticket).join('') || `<div class="none">${st === 'new' ? 'No new orders. New orders appear here with a chime.' : st === 'accepted' ? 'Nothing cooking right now.' : 'Nothing waiting to be served.'}</div>`}</div></section>`;
    };
    kds.innerHTML = col('new', 'New', 'new') + col('cook', 'Cooking', 'accepted') + col('ready', 'Ready', 'ready');
    const n = list.filter(o => o.status === 'new').length;
    document.title = (n ? `(${n}) ` : '') + 'Kitchen display · Elementa Farms';
  }

  kds.addEventListener('click', e => {
    const b = e.target.closest('[data-s]');
    if (b) {
      const o = EF.state.orders[b.dataset.o];
      if (b.dataset.s === 'cancelled' && !confirm(`Reject order #${o.no} for ${EF.table(o.table).name}?`)) return;
      emit('status', { oid: b.dataset.o, s: b.dataset.s });
      fresh.delete(b.dataset.o);
      return;
    }
    const li = e.target.closest('[data-tick]');
    if (li) {
      const [oid, i] = li.dataset.tick.split(':'); const arr = ticked[oid] = ticked[oid] || [];
      const k = arr.indexOf(+i); k >= 0 ? arr.splice(k, 1) : arr.push(+i);
      store.set('ef-k-ticked', ticked); li.classList.toggle('done');
    }
  });

  on((S, ev) => {
    if (ev.type === 'order' && !known.has(ev.d.id)) {
      known.add(ev.d.id); fresh.add(ev.d.id);
      if (soundOn) { EF.chime('order'); setTimeout(() => EF.chime('order'), 1400); }
      setTimeout(() => { fresh.delete(ev.d.id); }, 12000);
    }
    render();
  });
  setInterval(render, 30000);

  function start() {
    started = true;
    render();
    // sound needs one tap on this device before the browser allows it
    if (!EF.soundReady() && sessionStorage.getItem('ef-k-armed') !== '1') {
      const box = document.createElement('div'); box.className = 'gate';
      box.innerHTML = `<div class="gate-card"><img src="img/elementa-logo.png" alt=""><h1>Kitchen display</h1><p>Tap start so new orders can play a sound on this screen.</p><button class="btn gold" type="button">Start kitchen display ${icon('arrow')}</button></div>`;
      document.body.appendChild(box);
      $('button', box).onclick = () => { EF.unlockSound(); EF.chime(); sessionStorage.setItem('ef-k-armed', '1'); box.remove(); try { document.documentElement.requestFullscreen?.(); } catch (e) {} };
    } else { addEventListener('pointerdown', () => EF.unlockSound(), { once: true }); }
  }
  EF.staffGate(start);
})();
