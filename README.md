# GymLog

A personal, local-first gym tracker. Bodyweight trend, program-based workout
logging with per-exercise progress charts, and JSON export/import backups.
No accounts, no server — all data lives in your browser (IndexedDB). Installable
as a PWA ("Add to Home Screen").

Plain static HTML/CSS/JS, no build step. Chart.js is vendored in `lib/`.

## Run locally

```sh
python3 -m http.server 8000
# open http://localhost:8000
```

(Needs http://, not file://, because of the service worker + IndexedDB.)

## Deploy (GitHub Pages)

Push to GitHub, then **Settings → Pages → Source: Deploy from a branch →
`main` / `root`**. Served at `https://<user>.github.io/<repo>/`. All asset
paths are relative, so it works correctly under that subpath.

## Backups

Browser storage is wiped if you clear site data. Use **Data → Export** to save
a JSON backup, and **Import** to restore it (replaces current data).
