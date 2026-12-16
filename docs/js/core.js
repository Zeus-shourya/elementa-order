/* Elementa Farms QR ordering: shared engine for guest, kitchen and manager screens.
   Every action is an event. Events travel between devices through two public message brokers, sealed (until Elementa has its own server),
   between tabs of one browser through BroadcastChannel, and are kept in localStorage so a reload loses nothing.
   Each screen rebuilds the same state from the same events, so all devices agree. */
(() => {
  const CFG = {
    relays: ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'],
    channel: 'elementa-orders/14958f5e1d146460e3e6c239' + (/^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? '-test' : ''),   // a new name = an empty channel; this laptop's tests stay apart
    key: 'IPcxHGG7DZXJIuwO/KKn10cVlRLwai8uTtzdXgD2p7g=',   // seals every event, so others on those brokers cannot read it (this file is public, so it is not a secret from someone who looks here)
    fresh: '2026-12-07',   // change this date to wipe the orders/bills/cards stored on every device at its next load
    pin: '2026',                                            // demo staff PIN (kitchen + manager)
    owner: { id: 'owner', hash: '6368129b6d779a18598778ac249960457c95bb5b48bd33207ea0a996c686afaf' }, // sha256("id:password")
    pointsPer: 100,                                         // ₹100 = 1 loyalty point
    tables: [
      { id: 1, name: 'Table 1', area: 'Restaurant', key: 'lvhoum' },
      { id: 2, name: 'Table 2', area: 'Restaurant', key: 'dbv73b' },
      { id: 3, name: 'Table 3', area: 'Restaurant', key: 'ybixle' },
      { id: 4, name: 'Table 4', area: 'Restaurant', key: 'hk5scc' },
      { id: 5, name: 'Table 5', area: 'Terrace', key: '1u1vdk' },
      { id: 6, name: 'Table 6', area: 'Terrace', key: 'zvm8si' },
      { id: 7, name: 'Table 7', area: 'Restaurant', key: 'z5rwfg' },
      { id: 8, name: 'Table 8', area: 'Restaurant', key: 'raidkg' },
      { id: 9, name: 'Table 9', area: 'Restaurant', key: '4rjv96' },
      { id: 10, name: 'Table 10', area: 'Restaurant', key: 'dxeo5t' },
      { id: 11, name: 'Table 11', area: 'Terrace', key: '24vmt1' },
      { id: 12, name: 'Table 12', area: 'Terrace', key: 'h9g7b3' },
    ],
  };

  /* ---------- small helpers ---------- */
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const inr = n => '₹' + Math.round(n).toLocaleString('en-IN');
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const ago = ts => { const m = Math.floor((Date.now() - ts) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : `${Math.floor(m / 60)} h ${m % 60} min ago`; };
  const clock = ts => new Date(ts).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
  const store = {
    get(k, d = null) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } },
  };
  const table = id => CFG.tables.find(t => t.id === +id);

  /* ---------- fresh start: when CFG.fresh changes, every device drops its stored orders, bills, Leaf Club cards,
     carts and expenses on its next load. Screen settings (sound, last tab) and the owner's saved login stay. ---------- */
  const KEEP = ['ef-m-sound', 'ef-k-sound', 'ef-m-view', 'ef-o-tab', 'ef-o-period', 'ef-owner-keep', 'ef-dev'];
  if (store.get('ef-fresh') !== CFG.fresh) {
    try { Object.keys(localStorage).filter(k => k.startsWith('ef-') && !KEEP.includes(k)).forEach(k => localStorage.removeItem(k)); } catch (e) { /* private mode */ }
    store.set('ef-fresh', CFG.fresh);
  }

  /* ---------- icons ---------- */
  const P = {
    flame: '<path d="M12 21c4 0 7-2.8 7-7 0-3.6-2.6-6-4-8.5-.5 2.2-1.6 3.4-3 4 .3-2.8-.7-5.6-3-7.5-.2 3.9-4 6.4-4 11 0 4.2 3 8 7 8Z"/>',
    dish: '<path d="M3 17h18M5 17a7 7 0 0 1 14 0M12 8V6.5M10.5 6.5h3M4 20h16"/>',
    wheat: '<path d="M12 21V9M12 9c-2-1.5-2.5-4-1.5-6 2 .8 3 3.5 1.5 6Zm0 0c2-1.5 2.5-4 1.5-6-2 .8-3 3.5-1.5 6ZM12 14c-2.5 0-4.5-1.7-5-4 2.5-.3 4.6 1.4 5 4Zm0 0c2.5 0 4.5-1.7 5-4-2.5-.3-4.6 1.4-5 4ZM12 18.5c-2.5 0-4.5-1.7-5-4 2.5-.3 4.6 1.4 5 4Zm0 0c2.5 0 4.5-1.7 5-4-2.5-.3-4.6 1.4-5 4Z"/>',
    platter: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><path d="M9 9.5l1.5 1.5M14.5 13l1 1"/>',
    cup: '<path d="M4 9h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5Z"/><path d="M17 11h1.5a2.5 2.5 0 0 1 0 5H17M8 3c0 1.5 1 1.5 1 3M12 3c0 1.5 1 1.5 1 3"/>',
    pizza: '<path d="M12 3l9 16H3Z"/><path d="M5.5 15c4 1.4 9 1.4 13 0"/><circle cx="11" cy="11" r="1"/><circle cx="13.5" cy="15" r="1"/><circle cx="9.5" cy="15.2" r=".8"/>',
    cake: '<path d="M4 21h16M5 21v-7a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v7"/><path d="M5 16c1.5 1 3 1 4.5 0s3-1 4.5 0 3 1 4.5 0M12 12V9M12 6.5c.8 0 1.3-.6 1.3-1.3 0-1-1.3-2.2-1.3-2.2s-1.3 1.2-1.3 2.2c0 .7.5 1.3 1.3 1.3Z"/>',
    glass: '<path d="M6 3h12l-1.5 17a1 1 0 0 1-1 1h-7a1 1 0 0 1-1-1Z"/><path d="M6.6 9h10.8M14 3l2-2"/>',
    bell: '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15Z"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0"/>',
    bill: '<path d="M6 3h12v18l-2-1.4-2 1.4-2-1.4-2 1.4-2-1.4L6 21Z"/><path d="M9 8h6M9 12h6M9 16h3"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
    leaf: '<path d="M5 19c0-8 5-13 15-14-1 10-6 15-14 15"/><path d="M5 19l7-7"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    chef: '<path d="M7 14.5V20h10v-5.5M7 14.5A4 4 0 0 1 6.6 6.6 5 5 0 0 1 12 4a5 5 0 0 1 5.4 2.6A4 4 0 0 1 17 14.5Z"/><path d="M7 17h10"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c.8-4 4-6.5 8-6.5s7.2 2.5 8 6.5"/>',
    cart: '<path d="M3 4h2.5l2 11h10.5l2-8H6.5"/><circle cx="9" cy="19.5" r="1.4"/><circle cx="17" cy="19.5" r="1.4"/>',
    arrow: '<path d="M4 12h15M14 6.5l5.5 5.5-5.5 5.5"/>',
    back: '<path d="M20 12H5M10 17.5L4.5 12 10 6.5"/>',
    star: '<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.8Z"/>',
    spark: '<path fill="currentColor" stroke="none" d="M12 0c.6 6.2 1.9 9.9 5.4 11.2.9.3 2.2.6 6.6.8-4.4.2-5.7.5-6.6.8-3.5 1.3-4.8 5-5.4 11.2-.6-6.2-1.9-9.9-5.4-11.2C5.7 12.5 4.4 12.2 0 12c4.4-.2 5.7-.5 6.6-.8C10.1 9.9 11.4 6.2 12 0Z"/>',
    chart: '<path d="M4 20V4M4 20h16"/><path d="M7.5 15l3.5-4 3 2.5 5-6"/>',
    qr: '<rect x="3.5" y="3.5" width="6.5" height="6.5" rx="1.2"/><rect x="14" y="3.5" width="6.5" height="6.5" rx="1.2"/><rect x="3.5" y="14" width="6.5" height="6.5" rx="1.2"/><path d="M14 14h2.5v2.5H14zM18 18h2.5v2.5H18zM18 14h2.5M14 18v2.5"/>',
    sound: '<path d="M4 9h4l5-4v14l-5-4H4Z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>',
    mute: '<path d="M4 9h4l5-4v14l-5-4H4Z"/><path d="M17 9.5l5 5M22 9.5l-5 5"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h10"/>',
    table: '<path d="M3 9h18M5 9v11M19 9v11M7 9l1.5-4h7L17 9"/>',
    gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.5v2.6M12 18.9v2.6M4.6 4.6l1.8 1.8M17.6 17.6l1.8 1.8M2.5 12h2.6M18.9 12h2.6M4.6 19.4l1.8-1.8M17.6 6.4l1.8-1.8"/>',
    refresh: '<path d="M20 11a8 8 0 0 0-14.3-4.3L4 9M4 4v5h5M4 13a8 8 0 0 0 14.3 4.3L20 15M20 20v-5h-5"/>',
    lock: '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
    wa: '<path fill="currentColor" stroke="none" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.8-1.4.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.8 11.9 11.9 0 0 0 4.6 4c1.7.7 2.3.8 3.2.6a2.7 2.7 0 0 0 1.8-1.3 2.2 2.2 0 0 0 .2-1.3c-.1-.1-.3-.2-.5-.3Z"/>',
    fire: '<path d="M12 21c4 0 7-2.8 7-7 0-3.6-2.6-6-4-8.5-.5 2.2-1.6 3.4-3 4 .3-2.8-.7-5.6-3-7.5-.2 3.9-4 6.4-4 11 0 4.2 3 8 7 8Z"/>',
    gift: '<rect x="3.5" y="8.5" width="17" height="4" rx="1"/><path d="M5 12.5V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-7.5M12 8.5V21M12 8.5c-1.5-3.5-5.5-4.5-6-2s3 2 6 2Zm0 0c1.5-3.5 5.5-4.5 6-2s-3 2-6 2Z"/>',
    bolt: '<path d="M13 2.5L5 13.5h6l-1 8 8-11h-6Z"/>',
    home: '<path d="M3.5 11L12 4l8.5 7M6 9.5V20h12V9.5"/><path d="M10 20v-5h4v5"/>',
    wrench: '<path d="M14.5 6.5a4.5 4.5 0 0 0 5.6 5.6L13 19.2a2.3 2.3 0 0 1-3.2-3.2l7.1-7.1a4.5 4.5 0 0 1-2.4-2.4ZM14.5 6.5l2.5-2.5 3 3-2.5 2.5"/>',
    broom: '<path d="M14 4l6 6M17 7l-6.5 6.5M10.5 13.5c-2.5-1-5 0-6.5 3l-1.5 3.5 3.5-1.5c3-1.5 4-4 3-6.5Z"/>',
    mega: '<path d="M4 10v4a1 1 0 0 0 1 1h2l8 4.5V4.5L7 9H5a1 1 0 0 0-1 1ZM7 15l1.5 5M18.5 9a3.5 3.5 0 0 1 0 6"/>',
    wallet: '<path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H18v3.5"/><rect x="4" y="8" width="16.5" height="11.5" rx="2.5"/><path d="M15.5 13.75h2"/>',
    trash: '<path d="M4.5 7h15M10 11v6M14 11v6M6.5 7l1 13h9l1-13M9.5 7V4.5h5V7"/>',
    edit: '<path d="M15.5 4.5l4 4L9 19H5v-4Z"/><path d="M13 7l4 4"/>',
    cal: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    phone: '<path d="M6.5 3.5h3l1.5 4.5-2 1.5a11 11 0 0 0 5.5 5.5l1.5-2 4.5 1.5v3a2 2 0 0 1-2 2A16.5 16.5 0 0 1 4.5 5.5a2 2 0 0 1 2-2Z"/>',
    left: '<path d="M14.5 6l-6 6 6 6"/>',
    right: '<path d="M9.5 6l6 6-6 6"/>',
    heart: '<path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20Z"/>',
    // menu section icons
    shake: '<path d="M7 9h10l-1.3 11.1a1 1 0 0 1-1 .9H9.3a1 1 0 0 1-1-.9Z"/><path d="M6.5 9a5.5 4 0 0 1 11 0M13 5l1.5-3.5"/>',
    mocktail: '<path d="M4 4h16l-8 9Z"/><path d="M12 13v7.5M8 20.5h8"/><circle cx="18" cy="4.5" r="2.5"/>',
    bowl: '<path d="M3 11h18a9 8.5 0 0 1-18 0Z"/><path d="M8.5 21h7M9 3c0 1.6 1.4 1.6 1.4 3.2M13.5 3c0 1.6 1.4 1.6 1.4 3.2"/>',
    sandwich: '<path d="M4 9.5a3 3 0 0 1 1.5-5.6h13A3 3 0 0 1 20 9.5v1H4Z"/><path d="M3.5 13.8c1.5-1 3-1 4.5 0s3 1 4.5 0 3-1 4.5 0 2.5.6 3.5 0"/><path d="M4 16.8h16v1.4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2Z"/>',
    burger: '<path d="M4 10.5a8 6.5 0 0 1 16 0Z"/><path d="M3.5 14c1.5-1 3-1 4.5 0s3 1 4.5 0 3-1 4.5 0 2.5.6 3.5 0"/><path d="M4.5 17h15v1a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2Z"/><path d="M9.5 7.5h.01M12 6.5h.01M14.5 7.5h.01"/>',
    toast: '<path d="M6.5 20.5V11a3.6 3.6 0 0 1-1.7-6.6C6.2 3.4 9 3 12 3s5.8.4 7.2 1.4A3.6 3.6 0 0 1 17.5 11v9.5Z"/><rect x="9.6" y="11.6" width="4.8" height="3.8" rx="1"/>',
    samosa: '<path d="M12 3.5l9 16H3Z"/><path d="M12 3.5 9.5 19.5M8 14.5h.01M14 12h.01M15 16h.01"/>',
    pasta: '<path d="M3 12h18a9 8 0 0 1-18 0Z"/><path d="M6.5 12c1-2.2 3-2.2 4 0s3 2.2 4 0 2.5-1.6 3.5 0M9 9c1-1.6 2.5-1.6 3.5 0M17.5 3.5l-3.5 6"/>',
    waffle: '<rect x="4" y="4" width="16" height="16" rx="4.5"/><path d="M9.3 4v16M14.7 4v16M4 9.3h16M4 14.7h16"/>',
    dosa: '<ellipse cx="12" cy="16.5" rx="9.5" ry="3.5"/><path d="M5.5 16 17.6 6.6c1-.8 2.5.3 1.9 1.5L13.5 18.5"/><circle cx="18.5" cy="16.5" r="1.4"/>',
    egg: '<path d="M12 3c3.6 0 6.5 5.6 6.5 10.2a6.5 6.5 0 0 1-13 0C5.5 8.6 8.4 3 12 3Z"/><circle cx="12" cy="13.5" r="2.6"/>',
    roll: '<g transform="rotate(-35 12 12)"><rect x="2.5" y="8.5" width="19" height="7" rx="3.5"/><path d="M14.5 8.5v7M17 8.5v7"/></g>',
    momo: '<path d="M4 17.5c0-5.2 3.6-9.5 8-9.5s8 4.3 8 9.5Z"/><path d="M12 8c-.6 2-.6 4.5 0 6.5M9.2 9c-.2 2 .4 3.8 1.4 5.3M14.8 9c.2 2-.4 3.8-1.4 5.3M3 20.5h18"/>',
    noodles: '<path d="M3 12h18a9 8 0 0 1-18 0Z"/><path d="M8.5 12c-1-2.5 1-4.5 0-7M12.5 12c-1-2.5 1-4.5 0-7M15 9.5 21 3.5M17 10.5l4.5-4.5"/>',
    fish: '<path d="M2.5 12c3-5 9-6.5 14-2l4.5-3v10l-4.5-3c-5 4.5-11 3-14-2Z"/><path d="M7.5 11h.01"/>',
    sizzle: '<path d="M3 15.5h18a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 15.5Z"/><path d="M5 20h14M8 4c0 1.7 1.5 1.7 1.5 3.4S8 9.2 8 11M12 4c0 1.7 1.5 1.7 1.5 3.4S12 9.2 12 11M16 4c0 1.7 1.5 1.7 1.5 3.4S16 9.2 16 11"/>',
    skewer: '<path d="M3 21 21 3"/><circle cx="7.8" cy="16.2" r="2.6"/><circle cx="12" cy="12" r="2.6"/><circle cx="16.2" cy="7.8" r="2.6"/>',
    pot: '<path d="M4.5 9.5h15V17a3 3 0 0 1-3 3h-9a3 3 0 0 1-3-3Z"/><path d="M2.5 11h2M19.5 11h2M8 9.5c0-2 1.8-3.5 4-3.5s4 1.5 4 3.5M12 6V4"/>',
    rice: '<path d="M3 12h18a9 8 0 0 1-18 0Z"/><path d="M5 12a7 5.5 0 0 1 14 0"/><path d="M9 9h.01M12 8h.01M15 9.5h.01M10.5 11h.01M13.5 11h.01"/>',
    sweet: '<path d="M3 12h18a9 8 0 0 1-18 0Z"/><circle cx="9" cy="9.5" r="2.6"/><circle cx="15" cy="9.5" r="2.6"/>',
    icecream: '<path d="M6.5 11a5.5 5.5 0 0 1 11 0Z"/><path d="M7 11l5 10.5L17 11"/><path d="M9.3 14.5l5.2 1.6"/>',
  };
  const icon = (n, cls = '') => `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${P[n] || ''}</svg>`;

  /* ---------- menu ---------- */
  let MENU = null;
  async function loadMenu() {
    if (MENU) return MENU;
    const r = await fetch('data/menu.json', { cache: 'no-cache' });
    MENU = await r.json();
    return MENU;
  }
  // menu with live overrides from the manager (price, sold out, special)
  function liveItems(state) {
    return MENU.items.map(it => ({ ...it, ...(state.menu[it.id] || {}) }));
  }

  /* ---------- state ---------- */
  function emptyState() { return { orders: {}, calls: {}, closes: [], menu: {}, loy: [], count: 0, resetAt: 0 }; }
  function reduce(events) {
    let S = emptyState();
    // a 'bulk' event carries several events at once (sample data); expand and re-sort
    const flat = [];
    // (sample events are back-dated, so a reset is judged by when the bulk message itself was sent: "ots")
    events.forEach(ev => ev.type === 'bulk' ? (ev.d.events || []).forEach(x => flat.push({ ...x, app: 'ef', ots: ev.ts })) : flat.push(ev));
    flat.sort((a, b) => a.ts - b.ts || (a.id < b.id ? -1 : 1));
    const lastReset = flat.reduce((m, e) => e.type === 'reset' ? Math.max(m, e.ts) : m, 0);
    for (const ev of flat) {
      if ((ev.ots || ev.ts) < lastReset) continue;
      if (ev.type === 'reset') { S.resetAt = ev.ts; continue; }   // everything sent before the last reset was skipped above
      const d = ev.d || {};
      switch (ev.type) {
        case 'reset': S = emptyState(); S.resetAt = ev.ts; break;
        case 'order': {
          S.count += 1;
          S.orders[d.id] = { ...d, no: S.count, ts: ev.ts, status: 'new', times: { new: ev.ts }, closed: false };
          break;
        }
        case 'status': { const o = S.orders[d.oid]; if (o) { o.status = d.s; o.times[d.s] = ev.ts; } break; }
        case 'call': S.calls[ev.id] = { id: ev.id, table: d.table, sid: d.sid, kind: d.kind, ts: ev.ts, ack: null }; break;
        case 'ack': if (S.calls[d.cid]) S.calls[d.cid].ack = ev.ts; break;
        case 'close': {
          let total = 0, sub = 0, tax = 0, nOrders = 0, area = '';
          const lines = {};
          Object.values(S.orders).forEach(o => {
            if (o.table !== d.table || o.closed || o.status === 'cancelled') return;
            o.closed = ev.ts; total += o.total; sub += o.sub; tax += o.tax; nOrders += 1; area = o.area || area;
            o.items.forEach(l => { const k = l.i + '|' + l.p; lines[k] = lines[k] || { i: l.i, n: l.n, p: l.p, q: 0 }; lines[k].q += l.q; });
          });
          Object.values(S.calls).forEach(c => { if (c.table === d.table && !c.ack) c.ack = ev.ts; });
          S.closes.push({ id: ev.id, table: d.table, area, sid: d.sid, ts: ev.ts, method: d.method, total, sub, tax, orders: nOrders,
            items: Object.values(lines), phone: d.phone || '', points: d.points || 0, sample: String(d.sid || '').startsWith('sample') });
          break;
        }
        case 'menu': S.menu[d.item] = { ...(S.menu[d.item] || {}), ...d.set }; break;
        // Leaf Club loyalty: loy-join, loy-review, loy-stamp, loy-unlock, loy-redeem
        default: if (String(ev.type).startsWith('loy-')) S.loy.push({ ...d, id: ev.id, ts: ev.ts, type: ev.type });
      }
    }
    return S;
  }
  // per-table view: open (unpaid) orders, totals, pending calls
  function tableView(S, tid) {
    const orders = Object.values(S.orders).filter(o => o.table === tid && !o.closed && o.status !== 'cancelled').sort((a, b) => a.ts - b.ts);
    const calls = Object.values(S.calls).filter(c => c.table === tid && !c.ack);
    const sub = orders.reduce((s, o) => s + o.sub, 0), tax = orders.reduce((s, o) => s + o.tax, 0);
    const ready = orders.some(o => o.status === 'ready'), cooking = orders.some(o => ['new', 'accepted'].includes(o.status));
    const phone = (orders.find(o => o.phone) || {}).phone || '', name = (orders.find(o => o.name) || {}).name || '';
    return { orders, calls, sub, tax, total: sub + tax, ready, cooking, busy: orders.length > 0, billAsked: calls.some(c => c.kind === 'bill'), phone, name, sid: (orders[0] || calls[0] || {}).sid };
  }

  /* ---------- sync ---------- */
  const listeners = new Set();
  let events = store.get('ef-events', []);
  const seen = new Set(events.map(e => e.id));
  let state = reduce(events);
  let conn = 'connecting';
  const bc = 'BroadcastChannel' in window ? new BroadcastChannel('ef-order') : null;

  function add(ev, fromBc) {
    if (!ev || ev.app !== 'ef' || seen.has(ev.id)) return false;
    seen.add(ev.id); firstSeen.set(ev.id, Date.now());
    events.push(ev);
    events.sort((a, b) => a.ts - b.ts || (a.id < b.id ? -1 : 1));
    if (events.length > 800) events = events.slice(-800);
    store.set('ef-events', events);
    state = reduce(events);
    if (bc && !fromBc) bc.postMessage(ev);
    listeners.forEach(fn => fn(state, ev));
    return true;
  }
  if (bc) bc.onmessage = e => add(e.data, true);
  addEventListener('storage', e => { if (e.key === 'ef-events') { (store.get('ef-events', []) || []).forEach(ev => add(ev, true)); } });

  /* Events go out on two message brokers at once and are accepted from either, so one can fail. Each event is sealed with CFG.key, kept
     there for 12 h for screens that open later, and while it is new passed on by any connected device to the broker that missed it. */
  const HOLD = 12 * 3600e3, LATE = 45 * 60e3, PASS = 3 * 60e3;
  const guestPage = !!document.body && document.body.classList.contains('guest') || /\/(index\.html)?$/.test(location.pathname);
  const links = CFG.relays.map(url => ({ url, up: false, at: 0, has: new Set(), busy: new Set(), echo: new Map(), c: null }));
  const firstSeen = new Map(), sentFns = new Set();
  let outbox = store.get('ef-outbox', []).map(x => (typeof x === 'string' ? x : x && x.id)).filter(Boolean);   // ids of our own events no broker has yet
  const keyP = (async () => crypto.subtle.importKey('raw', Uint8Array.from(atob(CFG.key), c => c.charCodeAt(0)), 'AES-GCM', false, ['encrypt', 'decrypt']))();
  keyP.catch(() => {});                                      // only over https or localhost
  async function seal(ev) {
    const iv = crypto.getRandomValues(new Uint8Array(12)), box = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await keyP, new TextEncoder().encode(JSON.stringify(ev))));
    const out = new Uint8Array(12 + box.length); out.set(iv); out.set(box, 12); return out;
  }
  async function unseal(b) {
    const u = new Uint8Array(b);
    return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.slice(0, 12) }, await keyP, u.slice(12))));
  }
  function settle() {
    const left = outbox.filter(id => !links.some(l => l.has.has(id)));
    if (left.length !== outbox.length) { outbox = left; store.set('ef-outbox', outbox); sentFns.forEach(fn => fn()); }
  }
  async function push(l, ev) {
    if (!l.up || l.busy.has(ev.id)) return;
    l.busy.add(ev.id);
    const keep = outbox.includes(ev.id) ? HOLD : Math.min(HOLD, Math.max(60e3, HOLD - (Date.now() - ev.ts)));
    try {
      l.c.publish(`${CFG.channel}/${ev.id}`, await seal(ev), { qos: 1, retain: true, properties: { messageExpiryInterval: Math.round(keep / 1000) } },
        err => { l.busy.delete(ev.id); if (!err) { l.has.add(ev.id); settle(); } });
    } catch (e) { l.busy.delete(ev.id); }
  }
  // a guest's order or call that could not go out is not sent 45 minutes later: by then they have told the staff or left
  const tooLate = ev => guestPage && (ev.type === 'order' || ev.type === 'call') && Date.now() - ev.ts > LATE;
  function flush() {
    const t = Date.now();
    links.forEach(l => {
      if (!l.up) return;
      events.filter(ev => !l.has.has(ev.id) && (outbox.includes(ev.id) ? !tooLate(ev)
        : t - l.at > 6000 && t - ev.ts < PASS && t - (firstSeen.get(ev.id) || 0) > 4000 + Math.random() * 8000)).slice(0, 25).forEach(ev => push(l, ev));
    });
  }
  setInterval(flush, 4000);

  function emit(type, d = {}, ts = Date.now()) {
    const ev = { app: 'ef', v: 1, id: uid('e'), ts, type, d };
    outbox.push(ev.id); store.set('ef-outbox', outbox);
    add(ev);
    links.forEach(l => push(l, ev));
    return ev;
  }

  /* One of the brokers keeps very little for screens that open later, so a screen that has just joined also says what it has, and any
     other device sends what is missing. They wait a moment and skip whatever someone else has already sent. Staff screens ask again
     every 90 seconds, so nothing stays missing. */
  async function ask(l) {
    if (!l.up) return;
    const have = events.filter(ev => Date.now() - ev.ts < HOLD).map(ev => ev.id);
    try { l.c.publish(`${CFG.channel}/ask`, await seal({ app: 'ef-ask', id: uid('q'), have }), { qos: 1 }); } catch (e) {}
  }
  async function answer(l, q) {
    const have = new Set(q.have), asked = Date.now(), pause = ms => new Promise(r => setTimeout(r, ms));
    await pause(300 + Math.random() * 2200);
    for (const ev of events.filter(x => !have.has(x.id) && !outbox.includes(x.id) && asked - x.ts < HOLD)) {
      if (!l.up) return;
      if ((l.echo.get(ev.id) || 0) >= asked) continue;
      try { l.c.publish(`${CFG.channel}/${ev.id}`, await seal(ev), { qos: 1 }); } catch (e) { return; }
      await pause(40);
    }
  }

  if (/\/(kitchen|admin|owner|take)(\.html)?$/.test(location.pathname)) setInterval(() => links.forEach((l, i) => setTimeout(ask, i * 6000, l)), 90000);

  const connFns = new Set();
  function setConn(c) { if (conn !== c) { conn = c; connFns.forEach(fn => fn(c)); } }
  const showConn = () => setConn(links.some(l => l.up) ? 'live' : navigator.onLine ? 'connecting' : 'offline');
  function connect() {
    links.forEach(l => {
      if (l.c) return;
      const c = l.c = mqtt.connect(l.url, { protocolVersion: 5, clean: true, clientId: uid('ef'), keepalive: 30, reconnectPeriod: 4000, connectTimeout: 10000, resubscribe: false });
      c.on('connect', () => c.subscribe(`${CFG.channel}/+`, { qos: 1 }, err => { if (err) return; l.up = true; l.at = Date.now(); showConn(); flush(); setTimeout(ask, 2500, l); }));
      c.on('message', (topic, body) => { if (body.length) unseal(body).then(ev => {
        if (ev.app === 'ef-ask') return answer(l, ev);
        l.has.add(ev.id); l.echo.set(ev.id, Date.now()); add(ev); settle();
      }).catch(() => { /* not ours */ }); });
      c.on('close', () => { l.up = false; l.busy.clear(); showConn(); });
      c.on('error', () => {});
    });
  }
  const LIB = ['https://cdn.jsdelivr.net/npm/mqtt@5.10.4/dist/mqtt.min.js', 'https://unpkg.com/mqtt@5.10.4/dist/mqtt.min.js'];
  (function load(i) {
    const s = document.createElement('script');
    s.src = LIB[i % 2]; s.crossOrigin = 'anonymous'; s.integrity = 'sha384-Bi12oAdYr14AFkifhhBlMiJVpDvueq9uEXPV1B+vtGzvngGIdSIi/k4kDG+YDnyY';
    s.onload = connect; s.onerror = () => { s.remove(); setTimeout(() => load(i + 1), i ? 4000 : 0); };
    document.head.appendChild(s);
  })(0);
  const wake = () => links.forEach(l => { if (l.c && !l.up) l.c.reconnect(); });
  addEventListener('online', () => { showConn(); wake(); });
  addEventListener('offline', () => setConn('offline'));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
  setTimeout(() => { if (conn === 'connecting') setConn('offline'); }, 12000);

  /* what has not left this device yet, and a red bar that says so once it has taken 12 seconds */
  const waiting = () => events.filter(ev => outbox.includes(ev.id));
  function guard(text) {
    const bar = document.createElement('div'); bar.className = 'notsent'; bar.setAttribute('role', 'alert'); bar.hidden = true; bar.textContent = text; document.body.appendChild(bar);
    const look = () => { bar.hidden = !waiting().some(ev => ['order', 'call', 'status'].includes(ev.type) && Date.now() - ev.ts > 12000 && Date.now() - ev.ts < HOLD); };
    setInterval(look, 2000); sentFns.add(look); look();
  }

  /* ---------- bill archive (staff & owner devices only) ----------
     The brokers forget after 12 h, so every settled bill is also kept permanently on this device.
     (Production: Firebase keeps every bill online, so the owner can export from any device.) */
  const ARCH = 'ef-archive';
  const archive = {
    enabled: false,
    all() { return store.get(ARCH, []); },
    save(list) { list.sort((a, b) => a.ts - b.ts); store.set(ARCH, list); },
    capture() {
      if (!archive.enabled) return;
      let list = archive.all();
      // demo only: "Reset demo" also clears bills settled before the reset (the owner's sample month stays until removed)
      const before = list.length, live = new Set(state.closes.map(c => c.id));
      if (state.resetAt) list = list.filter(b => String(b.id).startsWith('smp-') || b.ts >= state.resetAt || live.has(b.id));
      if (list.length !== before) archive.save(list);
      if (!state.closes.length) return;
      const have = new Set(list.map(b => b.id));
      const cat = id => ((MENU && MENU.items.find(m => m.id === id)) || {}).cat || '';
      let added = 0;
      state.closes.forEach(c => {
        if (!c.id || have.has(c.id) || !c.total) return;
        list.push({ ...c, items: c.items.map(l => ({ ...l, c: cat(l.i) })) }); added++;
      });
      if (added) archive.save(list);
    },
    enable() { archive.enabled = true; archive.capture(); listeners.add(() => archive.capture()); },
    clearSample() { archive.save(archive.all().filter(b => !b.sample)); },
  };

  /* ---------- Leaf Club log (staff & owner devices): every loyalty event, kept like the bill archive ---------- */
  const LOY = 'ef-loy';
  const loyLog = {
    enabled: false,
    all() { return store.get(LOY, []); },
    save(list) { list.sort((a, b) => a.ts - b.ts); store.set(LOY, list); },
    capture() {
      if (!loyLog.enabled) return;
      let list = loyLog.all();
      const before = list.length, live = new Set(state.loy.map(e => e.id));
      if (state.resetAt) list = list.filter(e => e.sample || e.ts >= state.resetAt || live.has(e.id));
      const have = new Set(list.map(e => e.id));
      let added = 0;
      state.loy.forEach(e => { if (!have.has(e.id)) { list.push(e); added++; } });
      if (added || list.length !== before) loyLog.save(list);
    },
    enable() { loyLog.enabled = true; loyLog.capture(); listeners.add(() => loyLog.capture()); },
    clearSample() { loyLog.save(loyLog.all().filter(e => !e.sample)); },
  };

  /* ---------- sound (kitchen / manager) ---------- */
  let actx = null;
  function unlockSound() { try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); actx.resume(); } catch (e) {} }
  function chime(kind = 'order') {
    if (!actx) return;
    const notes = kind === 'order' ? [784, 1046.5, 1318.5] : [1046.5, 784];
    notes.forEach((f, i) => {
      const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime + i * .16;
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.35, t + .02); g.gain.exponentialRampToValueAtTime(.001, t + .6);
      o.connect(g).connect(actx.destination); o.start(t); o.stop(t + .65);
    });
  }

  /* ---------- UI bits ---------- */
  function toast(msg, kind = '') {
    let box = $('.toasts'); if (!box) { box = document.createElement('div'); box.className = 'toasts'; document.body.appendChild(box); }
    const t = document.createElement('div'); t.className = `toast ${kind}`; t.innerHTML = msg; box.appendChild(t);
    setTimeout(() => t.classList.add('out'), 3200); setTimeout(() => t.remove(), 3700);
  }
  function connBadge(el) {
    const paint = c => { el.className = `conn ${c}`; el.innerHTML = `<i></i>${c === 'live' ? 'Live' : c === 'connecting' ? 'Connecting…' : 'Offline: this device only'}`; };
    paint(conn); connFns.add(paint);
  }
  // staff screens: simple PIN gate (demo)
  function staffGate(onOk) {
    if (sessionStorage.getItem('ef-staff') === '1') { onOk(); return; }
    const box = document.createElement('div');
    box.className = 'gate';
    box.innerHTML = `<form class="gate-card"><img src="img/elementa-logo.png" alt="Elementa Farms"><h1>Staff access</h1><p>Enter the staff PIN to continue.</p>
      <input inputmode="numeric" maxlength="6" autocomplete="off" aria-label="Staff PIN" placeholder="• • • •"><button class="btn gold" type="submit">Unlock ${icon('arrow')}</button>
      <small>Demo PIN: <b>${CFG.pin}</b></small></form>`;
    document.body.appendChild(box);
    const inp = $('input', box); inp.focus();
    $('form', box).onsubmit = e => {
      e.preventDefault();
      if (inp.value.trim() === CFG.pin) { sessionStorage.setItem('ef-staff', '1'); unlockSound(); box.remove(); onOk(); }
      else { inp.value = ''; box.querySelector('.gate-card').classList.remove('shake'); void box.offsetWidth; box.querySelector('.gate-card').classList.add('shake'); }
    };
  }

  window.EF = { CFG, $, $$, inr, esc, uid, ago, clock, store, table, icon, loadMenu, liveItems, reduce, tableView,
    emit, waiting, guard, onSent: fn => sentFns.add(fn), on: fn => { listeners.add(fn); return () => listeners.delete(fn); }, get state() { return state; }, get conn() { return conn; },
    connBadge, toast, chime, unlockSound, staffGate, soundReady: () => !!actx && actx.state === 'running', archive, loyLog };
})();
