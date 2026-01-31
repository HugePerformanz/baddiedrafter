# BADDIE Draft (8 teams) — two pages

## Pages
- index.html — Host (controls Start/Undo/End, Import/Export, Reset)
- captain.html — Captain View (view-only: browse players, no picks)

## Sync (IMPORTANT)
This version syncs via browser tabs/windows using BroadcastChannel + localStorage.
So it works best when everyone opens pages on the same PC / same browser.

If you need captains to pick from different devices over the internet, we can add online sync (WebSocket / Firebase / small server).

## Compact player cards
Cards show only: Nick, Main role, Rank.
Use Details to view full fields.

## Import CSV
Host page → Import CSV
Header must be:
discord_name, main_role_raw, off_role_raw, peak_elo_raw, lol_acc, main_role_char, off_role_char


## Rank icons
- Put rank strings in CSV as: iron, bronze, silver, gold, platinum, emerald, diamond, master, gm/grandmaster/gmt, challenger
- Icons are in `assets/ranks/*.svg` (placeholders). You can replace SVGs with real PNG/SVG later keeping the same filenames.
- Click a rank icon to filter the pool by that rank (click again to clear).


## Online / multi-device mode (Firebase Firestore)
This build includes `firebase-sync.js` and uses Firestore to sync state across devices.

### Links
- Host: `index.html?room=YOUR_ROOM&hostKey=YOUR_SECRET`
- Viewers: `captain.html?room=YOUR_ROOM`

Only Host (with hostKey) can Start/Import/Pick/Undo/End/Reset.
Viewers can only browse and see picks live.

### Deploy
Upload this folder to Netlify / Vercel / GitHub Pages (static hosting).
Then share the Viewer link to captains.


### Sync note
- The player pool is published immediately after Import, so viewers see the updated pool without needing a pick.
