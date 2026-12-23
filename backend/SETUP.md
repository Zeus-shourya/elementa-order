# Leaf Club → Google Sheet

The sheet lives in Elementa's own Google account. Guests' cards, the manager screen and the owner screen send every
loyalty action (and every paid bill with a mobile number) to it through `docs/js/club-sheet.js`.

1. In that account make a blank sheet, **Extensions > Apps Script**, paste all of `leaf-club-sheet.gs`, save.
2. Choose **setup**, press **Run**, allow access. Three tabs appear: Members, Activity, Reward points.
3. **Deploy > New deployment > Web app**: Execute as **Me**, who has access **Anyone**. Copy the `/exec` address.
4. Put it in `docs/js/club-sheet.js` (`URL_`), raise its `?v=` in loyalty.html, owner.html and admin.html, publish.

After changing the script: **Deploy > Manage deployments > Edit > New version**, so the address stays the same.

- The address only takes rows in. It never returns members' data. Keep the sheet itself private.
- Don't rename the tabs or move columns. The **Notes (yours)** column in Members is never overwritten.
- Repeats are stopped by the Ref column, so don't clear it.
- On localhost nothing is sent unless `localStorage['club-sheet-test']` holds a test address.
