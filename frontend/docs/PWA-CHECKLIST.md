# PWA checklist (manual)

Always test the BUILT app: `npm run build && npm run preview` (http://localhost:4173).
The dev server has no service worker. Use a Chromium browser with DevTools > Application.

## 1. Icons

- [ ] `npm run icons` once, commit `public/*.png|svg`
- [ ] Application > Manifest: name, 3 icons, "Maskable" preview looks right (nothing cut off), no warnings

## 2. Installability

- [ ] Manifest panel > "Installability" has no errors
- [ ] Address bar shows the install button; Settings > "ติดตั้งแอป" works
- [ ] Installed app opens in its own window (standalone), no browser bar; splash uses the icon
- [ ] After install, the install banner and button no longer appear

## 3. Offline

- [ ] Open the app online, log in, visit Dashboard, Forecast, Reports
- [ ] DevTools > Network > Offline, reload: the app opens, pages show the saved data with the "บันทึกไว้ในเครื่อง" notice
- [ ] Add a transaction offline: it shows with "รอซิงค์"; go online: badge shows syncing, then clear
- [ ] Application > Cache Storage: only `workbox-precache-*`; NO entry containing `/api/`
- [ ] Settings > "แคชของแอป" says no API data in the cache

## 4. Update flow

- [ ] Build and preview; open the app. Change any visible text in the source, `npm run build` again
- [ ] Application > Service Workers > "Update": the banner "มีเวอร์ชันใหม่ของแอป" appears and the page does NOT reload by itself
- [ ] Type something in a form, press "ไว้ทีหลัง": the text is still there
- [ ] Press "อัปเดตตอนนี้": one reload, new text visible, pending offline changes still there

## 5. Background Sync (Chromium)

- [ ] Offline: add a transaction. Application > Service Workers shows tag `sync-outbox`
- [ ] Go online with the app open: it syncs without pressing anything
- [ ] With the app CLOSED nothing syncs until it is opened again (known limit)

## 6. iOS Safari (a real device)

- [ ] The Settings card shows the "เพิ่มไปยังหน้าจอโฮม" steps; follow them
- [ ] The home-screen icon is correct; the app opens full screen
- [ ] Offline works; there is no Background Sync, so sync happens when the app opens / comes back online

## 7. Storage

- [ ] Settings shows used/quota; "ขอให้เบราว์เซอร์เก็บข้อมูลถาวร" works or explains
- [ ] "ล้างแคชของแอป": app reloads, works online, and unsynced items are still listed (IndexedDB is untouched)
- [ ] NOT the same as "Clear site data" in the browser, which DOES delete IndexedDB (and pending changes)
