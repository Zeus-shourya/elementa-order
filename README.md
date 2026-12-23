# Elementa Farms – QR table ordering (demo)

Built by Navera Marketing. Guests scan the QR on their table, order from their phone, the kitchen gets it instantly,
the manager settles the bill and adds loyalty points. Elementa's real Dining In menu (360 dishes) and 12 tables (1-10 Restaurant, 11-12 Terrace).

Live: https://order.elementafarms.com/staff.html (staff PIN 2026). Custom domain via docs/CNAME.

Table QR codes (since 2026-12-07) open the Elementa links page for that table, `https://links.elementafarms.com/?t=N&k=KEY`
(LINKS in tools/make_qr.py; repo Zeus-shourya/elementa-links): its **Order food** card opens `index.html?t=N&k=KEY` here,
next to Google review / Instagram / booking. The links page's general QR (no table, placeable anywhere) shows
`menu.html` instead: the same menu, view only, nothing can be ordered. No printed code points straight here any more.

| Screen | File | Who |
|---|---|---|
| Guest menu & ordering | `docs/index.html?t=N&k=KEY` (table QR → links page → Order food) | guests |
| View-only menu | `docs/menu.html` + `js/menu-view.js` (general QR → links page → See our menu; no cart, sends nothing) | anyone |
| Kitchen display | `docs/kitchen.html` | kitchen tablet |
| Manager | `docs/admin.html` (live tables & billing, **Take order**, all orders, menu control, today's report, QR codes, demo tools) | counter / owner |
| Take an order (staff) | `docs/take.html` (phone page, staff PIN) and the Manager's "Take order" tab | manager / waiter |
| Owner (separate login) | `docs/owner.html`: tabs **Sales** (today / week / month / custom, cash-UPI-card, Excel), **Expenses** (monthly costs, salaries, profit, Excel), **Leaf Club** (members, Excel) | owner |
| Leaf Club (guest loyalty) | `docs/loyalty.html` (opened by the Leaf Club QR; `?demo=1` adds a demo bar) | guests |
| Staff home | `docs/staff.html` | staff |
| Printable table tents | `docs/tables.html` → `Elementa_Table_QR_Codes.pdf`, `qr-cards/Table-N.png` | print |
| Printable Leaf Club QR | `docs/loyalty-qr.html` → `Elementa_Leaf_Club_QR.pdf`, `qr-cards/Leaf-Club-*.png` (A4 poster + A6 table cards) | print |

No waiter app (by request): bill requests go to the Manager screen.

## Take an order (staff)
For guests who order by talking to the manager or a waiter instead of scanning. Pick the table, add dishes (search,
categories, tap the name for spice / extras / note), optional guest name + mobile (for reward points), then
**Send to kitchen** (kitchen ticket tagged "Staff order") or **Already served** (skips the kitchen, straight on the
bill). It is an ordinary `order` event with `by: 'staff'`, joined to the table's open bill (same `sid`), so the bill,
the guest's phone, reports and the owner's Excel all include it. Code: `docs/js/staff-order.js` + `css/staff-order.css`.

## Leaf Club (loyalty)
- Guest scans the Leaf Club QR → step 1 "Rate us on Google" (opens `reviewUrl`; "Already reviewed? Skip" link,
  because a person can review only once) → step 2 name + mobile → one leaf on a golden vine card.
  6 leaves unlock a random surprise (weighted list) with a code; staff open the gift on the guest's phone and
  mark it redeemed with the staff PIN. One leaf per mobile number per day.
- Settings: `docs/data/loyalty.json` (name, 6 stamps, 30-day validity, surprises, `reviewUrl`).
  **Replace `reviewUrl` with the Google Business Profile "Ask for reviews" link before going live.**
- Google policy: Google doesn't allow rewarding reviews (risk: reviews removed). Here the leaf is for the visit,
  step 1 can be skipped and the app can't see whether a review was written. To be safer, drop "Rate us on Google"
  from the poster steps or make step 1 optional in the copy.
- Demo: the card lives in the guest's `localStorage` (`ef-card`); every step is also sent as an event
  (`loy-join`, `loy-review`, `loy-stamp`, `loy-unlock`, `loy-redeem`), which Manager/Owner devices keep in
  `ef-loy`. Production: cards stored online by mobile number (Firestore).

- **Google Sheet:** every loyalty action and every paid bill with a mobile number is also saved in the private Sheet
  "Elementa Leaf Club Data" in Elementa's Google account (Members, Activity, Reward points). Sender:
  `docs/js/club-sheet.js`; script and setup: `backend/`. Samples, `?demo=1` and localhost are never sent.

## Owner login, expenses & Excel
- Demo login: Owner ID `owner`, password shared privately (separate from the staff PIN). Only the SHA-256 of
  `id:password` is stored, in `CFG.owner.hash`; change both together. Client-side check only, fine for the demo;
  production uses Firebase Auth.
- Sales Excel (ExcelJS 4.4.0 from cdnjs, loaded on first export): Summary, Bills, Items sold, Payments,
  Order lines, plus Expenses + profit rows when expenses fall in the period.
- Expenses (`docs/js/owner-expenses.js`, `localStorage` key `ef-expenses`): 12 categories; one-off entries plus
  monthly fixed costs (salaries, rent…) that repeat every month until stopped. Editing a fixed cost applies from
  the month shown onwards. Excel: Summary (sales, expenses, profit, by category), Expenses, Last 12 months.
- Leaf Club tab (`docs/js/owner-loyalty.js`): members, leaves this month, Google taps, surprises, "Almost there"
  WhatsApp invites, search, Excel (Members + Activity).
- Bills are kept in a device archive (`ef-archive`) on every Manager/Owner device as bills are settled, because
  the message brokers only keep 12 h. "Reset demo" also clears real bills/loyalty events from before the reset;
  sample data (sales, expenses, members) stays until its "Remove sample" button.
- Production: bills, expenses and cards are written to Firestore, so the owner can open them from any device.

## How it works
Every action is an event (`order`, `status`, `call`, `close`, `menu`, `reset`, `bulk`, `loy-*`). `docs/js/core.js`
sends events to a relay and rebuilds the same state on every device, so all screens agree. Same-browser tabs also
sync through BroadcastChannel, and events are kept in localStorage.

- **Relay (since 2026-12-16):** two public MQTT brokers at once, EMQX and HiveMQ (`CFG.relays`), on the topic `CFG.channel`.
  Until then it was a ntfy.sh topic; ntfy.sh began refusing messages from web pages (403, code 40399 "blocked") that evening.
  - Each event is one message, sealed with AES-GCM (`CFG.key`) so others on those brokers cannot read names or orders. The key is
    in this public file, so it does not stop someone who looks here. Stored for 12 h; a screen that opens later gets them, and also
    asks the other devices what it missed (EMQX keeps very little). Staff screens ask again every 90 seconds.
  - Either broker can fail: events are accepted from both, and any connected device passes on what one of them missed.
  - Nothing is shown as sent until a broker has it. After 12 s a red bar tells the guest to tell the staff (staff screens: to tell the
    kitchen). It keeps trying; a guest's order or call still unsent after 45 minutes is not sent any more.
  - On localhost the channel gets `-test` at the end, so tests never reach the real kitchen.
  - These brokers are free, meant for testing, and promise nothing. Good enough for now, not for good.
- **Production:** swap the relay for Elementa's own Firebase (Firestore + Auth + Hosting) on
  `order.elementafarms.com`, staff login instead of the demo PIN, real menu/prices/photos.

## Menu
`docs/data/menu.json` holds Elementa's **Dining In** menu, typed in from the client's PDF (Dec 2026): 31 sections,
360 dishes, all 353 printed prices checked against the PDF. How it was mapped:
- Each section of the printed menu is a category (veg and non-veg pizza / pasta are one section each; the green/red
  dot is per dish). Category fields: `id`, `name`, `icon` (from `core.js`), optional `tone` (`c1` green, `c2` terracotta,
  `c3` lilac, none = gold) for the picture tile.
- Item fields: `id`, `cat`, `name`, `desc`, `price` (₹, before GST), `veg`, optional `tags`, `spice: true` (guest picks
  Mild / Medium / Hot), `addons`, `mrp: true`, and `pick: { label, opts }`: one style to choose at the same price, for
  printed lines such as "Chilli Paneer (Dry / Semi sauce / In sauce)" or "Paneer Tikka / Ajwaini / Chatpatta". The
  choice travels with the order line to the kitchen and the bill.
- Two prices on one printed line were split into two dishes: Plain / Butter Roti (50/60), Plain / Butter Naan (85/95),
  and Clear, Manchow and Hot & Sour soup (250/310), read as **Veg 250 / Chicken 310** (the soup section shows both
  veg and non-veg marks). Confirm with the client.
- "On MRP" drinks (cans, Red Bull, Monster, water…) carry placeholder MRPs; the manager sets the real ones in Menu control.
- Dish photos (Dec 2026): every dish has `img: "menu/<id>.webp"` (800×600 WebP in `docs/img/menu/`). They are
  free-licence photos (CC0, CC BY, CC BY-SA, public domain) from Wikimedia Commons and Openverse, each checked by
  eye and by its title against the dish name (never a meat photo on a veg dish), then cropped to 4:3 and given one
  Elementa grade: levelled exposure, warm golden light, cream highlights, soft forest-green shadows, gentle vignette.
  Attribution for every photo is on `docs/credits.html` (linked from the menu footer); keep it when photos change.
  66 dishes use the closest available photo rather than the exact dish (for example tofu for some paneer
  starters); swap in the client's own photos when they arrive: same file name, or remove `img` to show the icon tile.

## Edit
- Menu: `docs/data/menu.json` (see above); prices, sold out and today's special can also be changed live from
  Manager → Menu control. Tables, keys, PIN, brokers: `CFG` in `docs/js/core.js`.
- QR codes: `py -P tools/make_qr.py` (reads tables from core.js; `BASE` = hosting URL), `--print` makes the table
  and Leaf Club PDFs and card PNGs (needs the preview server on port 4491: launch.json `elementa-order`).
- Demo tools in Manager: "Load sample day" fills the report; "Reset demo" clears every screen.
- **Fresh start (wipe everything):** in `docs/js/core.js` give `CFG.channel` a new name (an empty channel) and set
  `CFG.fresh` to today's date, then push. On its next load every device deletes its stored orders, bills archive,
  Leaf Club log and cards, carts, guest details and expenses (sound/tab settings and the owner's saved login stay).
  Last done 2026-12-07 to clear the test orders before going live; screens that were already open must be reloaded.
- Demo tools in Owner: "Load sample sales / expenses / members" on each tab; matching "Remove sample" buttons.
