# Elementa Farms – QR table ordering (demo)

Built by Navera Marketing. Guests scan the QR on their table, order from their phone, the kitchen gets it instantly,
the manager settles the bill and adds loyalty points. Sample menu and 6 tables for the client demo.

Live demo: https://zeus-shourya.github.io/elementa-order/staff.html (staff PIN 2026)

| Screen | File | Who |
|---|---|---|
| Guest menu & ordering | `docs/index.html?t=N&k=KEY` (opened by the table QR) | guests |
| Kitchen display | `docs/kitchen.html` | kitchen tablet |
| Manager | `docs/admin.html` (live tables & billing, all orders, menu control, today's report, QR codes, demo tools) | counter / owner |
| Owner (separate login) | `docs/owner.html` (sales for today / yesterday / week / month / last month / custom, cash-UPI-card split, what sold, Excel export) | owner |
| Staff home | `docs/staff.html` | staff |
| Printable table tents | `docs/tables.html` → `Elementa_Table_QR_Codes.pdf`, `qr-cards/Table-N.png` | print |

No waiter app (by request): bill requests go to the Manager screen.

## Owner login & Excel export
- Demo login: Owner ID `owner`, password shared privately (separate from the staff PIN). Only the SHA-256 of
  `id:password` is stored, in `CFG.owner.hash`; change both together. Client-side check only, fine for the demo;
  production uses Firebase Auth.
- Excel (ExcelJS 4.4.0 from cdnjs, loaded on first export) has 5 sheets: Summary (totals + day-wise Cash/UPI/Card),
  Bills (one row per bill), Items sold, Payments (by day), Order lines (every dish on every bill).
- Bills are kept in a device archive (`localStorage` key `ef-archive`) on every Manager/Owner device as bills are
  settled, because the demo relay only keeps 12 h. "Reset demo" also clears real bills settled before the reset;
  the owner's "Load sample sales" (ids `smp-…`, last month + this month) stays until "Remove sample data".
- Production: bills are written to Firestore, so the owner can export from any device.

## How it works
Every action is an event (`order`, `status`, `call`, `close`, `menu`, `reset`, `bulk`). `docs/js/core.js` sends
events to a relay and rebuilds the same state on every device, so all screens agree. Same-browser tabs also sync
through BroadcastChannel, and events are kept in localStorage.

- **Demo relay:** public ntfy.sh topic (in `CFG.relay`), no account, history 12 h, ~4 KB per message. Placeholder
  data only; anyone with the topic name could read it.
- **Production:** swap the relay for Elementa's own Firebase (Firestore + Auth + Hosting) on
  `order.elementafarms.com`, staff login instead of the demo PIN, real menu/prices/photos.

## Edit
- Menu: `docs/data/menu.json` (sample). Tables, keys, PIN, relay: `CFG` in `docs/js/core.js`.
- QR codes: `py -P tools/make_qr.py` (reads tables from core.js; `BASE` = hosting URL), `--print` makes the PDF
  and card PNGs (needs the preview server on port 4491: launch.json `elementa-order`).
- Demo tools in Manager: "Load sample day" fills the report; "Reset demo" clears every screen.
- Demo tools in Owner: "Load sample sales" fills last month + this month; "Remove sample data" removes it.
