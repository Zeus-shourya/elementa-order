/* Leaf Club → Google Sheet. Every loyalty action, and every paid bill with a mobile number, is copied to Elementa's private
   Google Sheet (backend/leaf-club-sheet.gs). The sheet only takes rows in: nothing can be read back through this address.
   Guest card: sends its own actions. Manager and owner screens: also send whatever they hold, in case a guest's phone lost its connection.
   Anything not confirmed is kept on the device and tried again. Samples and ?demo=1 are never sent. */
window.EFSheet = (() => {
  const { store } = EF;
  const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  const URL_ = local ? store.get('club-sheet-test', '') : 'https://script.google.com/macros/s/AKfycbzDmB5kgApwGbaa4DZmghgc0qaQZqfGzeuyS0KyYHUlS6tRhU9zk9Es0Z7IF1moNaY1/exec';   // this laptop's tests stay out of the real sheet
  const OUT = 'ef-sheet-out', SENT = 'ef-sheet-sent';
  const real = e => e && e.id && !e.sample && !e.demo && !String(e.id).startsWith('smp-') && String(e.phone || '') !== '9000000000';
  const queue = () => store.get(OUT, []);
  let busy = false, wait = 0;

  function add(list) {
    if (!URL_) return;
    const q = queue(), sent = new Set(store.get(SENT, [])), have = new Set(q.map(e => e.id));
    const fresh = list.filter(e => real(e) && !sent.has(e.id) && !have.has(e.id));
    if (fresh.length) store.set(OUT, q.concat(fresh));
    send();
  }
  async function send() {
    const part = queue().slice(0, 50);
    if (busy || !URL_ || !part.length || Date.now() < wait) return;
    busy = true;
    let ok = false;
    try {
      const body = JSON.stringify({ events: part });
      const r = await fetch(URL_, { method: 'POST', body, keepalive: body.length < 60000, headers: { 'Content-Type': 'text/plain;charset=utf-8' } }).then(x => x.json());
      if (r.ok) {
        const done = new Set(r.done); ok = true;
        store.set(SENT, [...new Set([...store.get(SENT, []), ...done])]);
        store.set(OUT, queue().filter(e => !done.has(e.id)));
      }
    } catch (e) { /* no connection: tried again below */ }
    busy = false;
    if (ok) { wait = 0; if (queue().length) send(); } else wait = Date.now() + 15000;
  }
  setInterval(send, 10000);
  addEventListener('online', () => { wait = 0; send(); });
  send();

  /* manager and owner screens: everything they have on record */
  function watch() {
    let t = 0;
    const look = () => {
      const S = EF.state, bills = new Map();
      EF.archive.all().forEach(b => bills.set(b.id, b)); S.closes.forEach(b => bills.set(b.id, b));
      const nameOf = p => (Object.values(S.orders).find(o => o.phone === p && o.name) || {}).name || '';
      add([...EF.loyLog.all(), ...[...bills.values()].filter(b => b.phone && b.total).map(b => ({ id: b.id, ts: b.ts, type: 'bill', phone: b.phone, name: nameOf(b.phone),
        table: (EF.table(b.table) || {}).name || String(b.table), total: b.total, method: b.method, points: b.points, sample: b.sample }))]);
    };
    const soon = () => { clearTimeout(t); t = setTimeout(look, 3000); };
    EF.on(soon); soon();
  }

  /* guest card: a card started before the sheet existed is copied over once */
  function card(c) {
    if (!c || c.demo) return;
    const base = { phone: c.phone, name: c.name }, id = k => `card-${c.phone}-${k}`;
    add([{ ...base, id: id('join'), ts: c.created, type: 'loy-join' },
      ...c.leaves.map((l, i) => ({ ...base, id: id(`${c.cycle}-${i + 1}`), ts: l.ts, type: 'loy-stamp', n: i + 1, cycle: c.cycle, total: c.total - c.leaves.length + i + 1 })),
      ...(c.redeemed || []).flatMap(r => ['loy-unlock', 'loy-redeem'].map(type => ({ ...base, id: id(`${type}-${r.code}`), ts: r.ts, type, reward: r.t, code: r.code }))),
      ...(c.pending ? [{ ...base, id: id(`loy-unlock-${c.pending.code}`), ts: c.pending.ts, type: 'loy-unlock', reward: c.pending.t, code: c.pending.code, cycle: c.cycle }] : [])]);
  }
  return { add, watch, card, get waiting() { return queue().length; } };
})();
