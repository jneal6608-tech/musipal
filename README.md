# MusicPal

A practice gym for rapping, singing, producing and songwriting. **You make everything — MusicPal teaches, explains and measures.**

**Live app:** https://jneal6608-tech.github.io/musipal/

Open it in Chrome, then install it (Chrome menu ⋮ → *Cast, save and share* → *Install MusicPal*). After the first visit it works offline. Everything you record or save stays on your device.

## Project docs
- [`CLAUDE.md`](CLAUDE.md) — the rules (you are the only creative voice; no subjective grading)
- [`docs/VISION.md`](docs/VISION.md) and [`docs/ROADMAP.md`](docs/ROADMAP.md)
- [`docs/rooms/`](docs/rooms) — specs for each room

## For developers
Vite + React + TypeScript. Storage is IndexedDB (Dexie). Offline/installable via `vite-plugin-pwa`.

```bash
npm install
npm run dev      # local dev server
npm test         # unit tests (latency maths, vault, progress)
npm run build    # production build into dist/
```

Pushing to `main` runs `.github/workflows/deploy.yml`, which tests, builds and publishes to GitHub Pages.

### Where things live
```
src/
  app/        layout, navigation, home, room placeholders, offline/install
  rooms/      (filled in from M2 onward)
  shell/      shared systems: mic, latency, recorder, lessons, settings, vault, progress
  audio/      shared AudioContext, click sound, sample-accurate capture
  db/         database tables
  ui/         small shared components
public/worklets/  audio-thread code (raw mic capture)
```

Every timing measurement must go through `correctTime()` in `src/shell/latency/analysis.ts`, using the offset from `getLatencyOffsetMs()`.
