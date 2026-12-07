/* View-only menu (opened from links.elementafarms.com "See our menu"): the same menu, photos, search and veg filter
   as the table menu, but nothing can be added or ordered. Live sold-out / price changes from the manager still show. */
(async () => {
  const { $, $$, inr, esc, icon, on } = EF;
  const app = $('#app'), sheet = $('#sheet'), veil = $('#veil');
  const menu = await EF.loadMenu();
  const catOf = id => menu.categories.find(c => c.id === id) || {};
  let vegOnly = false, query = '';

  const items = () => EF.liveItems(EF.state);
  const photo = it => it.img
    ? `<div class="ph"><img src="img/${it.img}" alt="${esc(it.name)}" loading="lazy" style="object-position:${it.imgPos || 'center'}"></div>`
    : `<div class="ph ${catOf(it.cat).tone || ''}">${icon(catOf(it.cat).icon || 'dish')}</div>`;
  const priceTxt = it => {
    const base = menu.items.find(m => m.id === it.id);
    return (base && base.price !== it.price ? `<s>${inr(base.price)}</s>${inr(it.price)}` : inr(it.price)) + (it.mrp ? ' <small class="mrp">MRP</small>' : '');
  };

  function render() {
    const all = items().filter(i => (!vegOnly || i.veg) && (!query || [i.name, i.desc, ...(i.tags || [])].join(' ').toLowerCase().includes(query)));
    const cats = menu.categories.filter(c => all.some(i => i.cat === c.id));
    const specials = all.filter(i => i.special && i.avail !== false);
    app.innerHTML = `<header class="g-top" id="gtop"><a href="https://links.elementafarms.com/" aria-label="Back to Elementa Farms"><img src="img/elementa-logo.png" alt="Elementa Farms"></a>
        <span class="g-table">${icon('dish')} Menu</span></header>
      <div class="g-hero"><img src="img/terrace.jpg" alt=""><div><small>Elementa Farms · Dining In</small><h1>Our menu</h1></div></div>
      <p class="view-note">${icon('leaf')}<span>Browse the full menu with photos and prices. To order, please ask our team at your table.</span></p>
      <div class="g-tools"><label class="g-search">${icon('search')}<input type="search" placeholder="Search dishes" value="${esc(query)}" aria-label="Search the menu"></label>
        <button class="vegtoggle ${vegOnly ? 'on' : ''}" type="button" aria-pressed="${vegOnly}"><span class="veg"></span>Veg<span class="sw"></span></button></div>
      <nav class="g-cats" aria-label="Menu sections">${specials.length ? `<button data-cat="special">${icon('star')}Today's special</button>` : ''}${cats.map(c => `<button data-cat="${c.id}">${icon(c.icon)}${esc(c.name)}</button>`).join('')}</nav>
      ${specials.length ? section('special', "Today's special", specials) : ''}
      ${cats.map(c => section(c.id, c.name, all.filter(i => i.cat === c.id))).join('') || '<p class="empty">No dishes match your search.</p>'}
      <p class="muted" style="text-align:center;font-size:13px;margin:26px 16px 30px">Prices in ₹. GST as applicable (5%) added at billing. Drinks marked MRP are charged at MRP.<br>Photos show each dish as commonly served · <a href="credits.html" style="color:inherit">Photo credits</a></p>`;
    wire();
  }

  function section(id, title, list) {
    return `<section class="g-sec" id="sec-${id}"><h2>${esc(title)} <small>${list.length}</small></h2>${list.map(row).join('')}</section>`;
  }
  function row(it) {
    const out = it.avail === false;
    return `<article class="item ${out ? 'out' : ''}" data-open="${it.id}"><div class="info">
        <div class="name"><span class="veg ${it.veg ? '' : 'non'}"></span>${esc(it.name)}</div>
        ${it.special ? '<span class="tag special">Today\'s special</span>' : (it.tags || []).map(t => `<span class="tag">${esc(t)}</span>`).join(' ')}
        <div class="price">${priceTxt(it)}</div><p>${esc(it.desc)}</p></div>
        <div class="media">${photo(it)}${out ? '<span class="sold">Sold out</span>' : ''}</div></article>`;
  }

  function wire() {
    const inp = $('.g-search input');
    inp.oninput = () => { query = inp.value.trim().toLowerCase(); const pos = inp.selectionStart; render(); const ni = $('.g-search input'); ni.focus(); ni.setSelectionRange(pos, pos); };
    $('.vegtoggle').onclick = () => { vegOnly = !vegOnly; render(); };
    $$('.g-cats button').forEach(b => b.onclick = () => { const s = $('#sec-' + b.dataset.cat); if (s) scrollTo({ top: s.getBoundingClientRect().top + scrollY - 110, behavior: 'smooth' }); });
    const chips = $$('.g-cats button');
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (!e.isIntersecting) return;
      const id = e.target.id.replace('sec-', '');
      chips.forEach(c => c.classList.toggle('on', c.dataset.cat === id));
      const cur = chips.find(c => c.dataset.cat === id); if (cur) cur.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
    }), { rootMargin: '-120px 0px -65% 0px' });
    $$('.g-sec').forEach(s => io.observe(s));
  }

  /* dish details: bigger photo, description, choices; no add button */
  function openItem(id) {
    const it = items().find(i => i.id === id); if (!it) return;
    sheet.innerHTML = `<div class="grab"></div><button class="x" data-x aria-label="Close">${icon('close')}</button>
      <div class="pic">${photo(it)}</div>
      <div class="body"><h2><span class="veg ${it.veg ? '' : 'non'}"></span>${esc(it.name)}</h2>
        <p class="desc">${esc(it.desc)}</p><p class="view-price">${priceTxt(it)}${it.avail === false ? ' <span class="view-sold">Sold out today</span>' : ''}</p>
        ${it.pick ? `<div class="opt-h">${esc(it.pick.label || 'Choose one')}</div><div class="chips">${it.pick.opts.map(s => `<span class="chip">${esc(s)}</span>`).join('')}</div>` : ''}
        ${it.spice ? '<div class="opt-h">Spice level</div><div class="chips"><span class="chip">Mild</span><span class="chip">Medium</span><span class="chip">Hot</span></div>' : ''}
        ${(it.addons || []).length ? `<div class="opt-h">Extras</div><div class="chips">${it.addons.map(a => `<span class="chip">${esc(a.name)} +${inr(a.price)}</span>`).join('')}</div>` : ''}
        <p class="view-note in">${icon('leaf')}<span>To order, please ask our team at your table.</span></p>
      </div>`;
    sheet.classList.add('on'); veil.classList.add('on'); sheet.scrollTop = 0;
  }
  const closeSheet = () => { sheet.classList.remove('on'); veil.classList.remove('on'); };
  veil.onclick = closeSheet;
  document.addEventListener('click', e => {
    if (e.target.closest('[data-x]')) return closeSheet();
    const t = e.target.closest('[data-open]'); if (t) openItem(t.dataset.open);
  });
  addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });
  addEventListener('scroll', () => { const h = $('#gtop'); if (h) h.classList.toggle('scrolled', scrollY > 10); }, { passive: true });

  // live menu changes (sold out, price, today's special) from the manager screen
  on((S, ev) => { if (ev.type === 'menu' || ev.type === 'reset') { if (sheet.classList.contains('on')) return; const y = scrollY; render(); scrollTo(0, y); } });
  render();
})();
