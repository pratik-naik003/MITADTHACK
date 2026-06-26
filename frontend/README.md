# AI Smart Farming Frontend

Next.js 16 frontend for smart farming dashboards, irrigation automation, crop advisory, disease scan, voice assistant, and AI chat.

## Run locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

## Backend configuration

Set backend URL in `.env.local`:

```bash
NEXT_PUBLIC_BACKEND_URL=http://localhost:8000
```

## PWA support

This frontend is configured as an installable web app:

- `src/app/manifest.js` for web app manifest
- `public/sw.js` for service worker caching and offline fallback
- `src/app/offline/page.js` as offline screen
- `src/components/PwaInstallPrompt.js` for install/offline banner
- `src/components/MobileBottomNav.js` for app-style mobile navigation

## Build

```bash
npm run build
npm run start
```
