# Dot Matrix Clock

A lightweight Chrome/Brave (Manifest V3) extension that displays a persistent,
retro LED-style dot-matrix clock pinned to a corner of every page, plus a
matching mini badge on the toolbar icon.

## Install (unpacked)

1. Unzip this folder somewhere permanent (don't delete it after installing —
   Chrome loads the extension directly from these files).
2. Open `chrome://extensions` (or `brave://extensions`).
3. Turn on **Developer mode** (top-right toggle).
4. Click **Load unpacked** and select the `dot-matrix-clock` folder.
5. The dot-matrix clock will appear in the top-right corner of every open tab.
   Click the extension's toolbar icon to open settings.

## What's inside

- `manifest.json` — MV3 manifest.
- `background.js` — service worker; seeds default settings on install and
  keeps a simple `HH:MM` text badge on the toolbar icon in sync every minute
  (badges can only render plain text, so this is a secondary indicator — the
  real dot-matrix visual is the corner overlay).
- `content.js` / `content.css` — injected into every page; draws the
  dot-matrix clock to a `<canvas>` in a fixed-position corner overlay,
  ticking every second locally so it stays accurate without depending on the
  service worker.
- `dotfont.js` — shared 5×7 LED dot-matrix bitmap font (digits, colon, A/P/M),
  used by both the content script and the popup preview.
- `popup.html` / `popup.js` / `popup.css` — settings UI: searchable
  timezone list (built from `Intl.supportedValuesOf('timeZone')`), 12h/24h
  toggle, show/hide seconds, accent color (amber/green/cyan/red), and corner
  position — with a live dot-matrix preview.
- `icons/` — toolbar/store icons, dot-matrix styled.

## Settings persistence

All settings are stored in `chrome.storage.local` under the key
`dotClockSettings` and applied instantly to every open tab via
`chrome.storage.onChanged` — no reload needed, and they survive browser
restarts.

## Notes

- Timezone defaults to "System default" (your OS timezone) until you pick one.
- The corner overlay uses `position: fixed` with a very high `z-index` and
  `pointer-events: none`, so it never blocks clicks or interferes with page
  content.
- Because Manifest V3 service workers aren't guaranteed to stay alive,
  per-second ticking is handled by the content script (alive as long as the
  tab is open) rather than the background worker.
