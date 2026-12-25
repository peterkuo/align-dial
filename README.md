# Align Dial

Live app: https://peterkuo.github.io/align-dial/  
Public directory: https://peterkuo.github.io/webApps/  
Current release: `v001 · Beta` · `by TaiOne`

**Align Dial** is a minimalist daily visual-precision calibration tool — sister flagship to `chroma-daily`. A damped lower vernier dial (inspired by a vintage camera lens ring) lets you make single-thumb adjustments without obscuring the geometric figure above.

## Features

- **5 deterministic daily challenges** (same daily seed worldwide):
  1. **Center Offset** — align the dot to the true geometric circle center (`px`).
  2. **Level Horizon** — rotate the horizon datum bar to true level (`°`).
  3. **Equal Spacing** — center the middle baton/dot between outer anchors (`px`).
  4. **Optical Kerning** — balance equal white-area optical spacing across pure SVG geometric letterforms (`px`).
  5. **Visual Balance** — slide the fulcrum triangle under two solid geometric masses to exact torque equilibrium (`px`).
- **Damped lens-ring dial** — drag with smooth inertia damping, toggle **0.25× Fine** mode (or hold `Shift`), use `‹` / `›` micro-nudge buttons, mouse wheel, or `←` / `→` keys.
- **Daily report & Swiss poster card** — exact signed errors, streak tracking, 30-day SVG precision curve, copyable summary, and downloadable `1080×1350` Swiss poster PNG.
- **Free Practice mode** — unlimited drills across all 5 categories without affecting your daily streak.
- **18 languages & offline-ready** — zero external runtime CDNs, Service Worker caching with separate browser vs installed update modes, and portable single-file `offline.html` (`Ctrl+S` / `⌘+S`).

## Install to Home Screen

- **iPhone / iPad (Safari):** Open the live URL, tap **Share** → **Add to Home Screen** → **Add**.
- **Android (Chrome):** Open the live URL, tap **⋮** → **Install** or **Add to Home screen**, and follow the prompts.

## Updates, Offline & Privacy

- **Browser:** checks for updates automatically when opened online.
- **Installed app:** updates only when you press **Check for updates and install** inside `?`.
- **Offline HTML (`Ctrl+S` / `⌘+S`):** fixed single-file copy that never auto-updates.
- **Privacy:** All daily records, 30-day trends, practice stats, and preferences stay strictly in your browser (`localStorage`). Zero accounts, zero uploads. The public GitHub Pages site counts anonymous online page views only via GoatCounter without URL parameters or user data.

## Development & Verification

```bash
node tools/icons.mjs
node tools/offline.mjs
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/preview.mjs
```

Licensed under the [MIT License](LICENSE). © 2026 TaiOne.
