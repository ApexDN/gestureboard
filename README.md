# GestureBoard

**Draw in the air. Present without touching anything.**

GestureBoard turns your webcam into an input device: point a finger to draw on a live
slide deck, pinch to change colour, hold up an open palm to erase and swipe to change
slides. A real-time hand-tracking model runs entirely in the browser — no server, no
uploads, no stylus.

<br />

> 21 hand keypoints, 60fps, GPU-accelerated WebAssembly.

## Gestures

| Gesture | Hand pose | Action |
| --- | --- | --- |
| **Draw** | ☝️ index finger up | Draws a stroke that follows your fingertip |
| **Colour** | 🤏 pinch thumb + index | Cycles the brush colour |
| **Erase** | 🖐 open palm | Erases with a wide palm cursor |
| **Slides** | 👋 fast palm swipe | Previous / next slide |
| **Laser** | ✌️ two fingers up | Red pointer with no ink |

Every gesture is debounced with hysteresis, dwell timers or cooldowns so camera noise
cannot trigger it accidentally.

## Run it

```bash
npm install
npm run dev
```

Open the local URL, click **Enable camera & start**, and hold your hand about an arm's
length from the webcam. Camera access requires `localhost` or HTTPS.

```bash
npm run build      # typecheck + production build
npm run preview    # serve the production build
npm run lint       # oxlint
npm run test:gestures   # 10 synthetic-landmark tests, no webcam needed
```

Prefer Chrome or Edge. Webcam + WebGL delegates are flakiest in Safari.

## How it works

```
webcam ──► <video> (mirrored, CSS only)
              │
              ▼
   MediaPipe HandLandmarker.detectForVideo()   GPU delegate, VIDEO mode
              │  21 landmarks / hand
              ▼
   GestureClassifier ── DRAW | HOVER | PINCH | ERASE | SWIPE
              │
              ▼
   One Euro filter ──► layered canvas renderer
              │
              ├─ committed canvas  (each stroke painted once)
              ├─ live canvas       (current stroke, skeleton, cursor)
              └─ DOM slide deck    (behind the ink)
```

### Details that make it feel good

- **One Euro filtering.** Light smoothing when the hand is still, almost none when it
  moves fast — silky at rest without the rubber-band lag of a fixed lerp.
- **Layered canvases.** Finished strokes are rasterised once onto a committed canvas,
  so a 500-stroke slide never re-renders. Only the live stroke and cursor redraw.
- **Cover-crop mapping.** Landmarks are mapped through the same `object-fit: cover`
  math as the video, so ink stays glued to the fingertip at the screen edges.
- **Rotation-tolerant poses.** Finger extension is measured as distance from the
  wrist, not 2D Y, so a tilted or sideways hand still classifies correctly.
- **React stays out of the loop.** Tracking frames live in refs; the HUD is throttled
  to ~8 Hz. Nothing re-renders at 60fps except pixels.
- **Palm-size-normalised pinch.** The pinch threshold scales with hand size, so it
  works whether you stand close to or far from the camera.

## Features

- Live annotation over a built-in demo deck
- Import a **PDF** (rendered with pdf.js) or drop in **slide images**
- Per-slide notes — flip back and your annotations are still there
- Undo / clear per slide, plus keyboard shortcuts (`←`, `→`, `Space`, `⌘Z`)
- **Export the current slide + annotations as a PNG**
- Mouse/trackpad drawing fallback when the camera is off or unavailable
- Completely offline after the first load: model, WASM and worker are self-hosted

## Privacy

The camera stream never leaves the machine. Inference runs in your browser via
WebAssembly/WebGL, and there is no backend or analytics in the app. The app ships its
own copy of the MediaPipe model and WASM runtime under `public/`, and fonts are
self-hosted, so there are no requests to third parties.

The bundled MediaPipe runtime contains an optional anonymous-usage logger that would
POST to Google. The **production build** (and `npm run preview`) adds a
`Content-Security-Policy` that allows `connect-src 'self'` only, so that ping — and
any other outbound request — is blocked by the browser itself. The dev server omits
the CSP because Vite's hot reload needs inline scripts and websockets.

## Project layout

```
src/
├─ vision/          # MediaPipe lifecycle, gesture classifier, One Euro filter
├─ canvas/          # stroke model + neon renderer
├─ components/      # AirCanvas, SlideDeck, HudOverlay, Landing
├─ lib/             # PDF, PNG export, palette
└─ slides/          # built-in demo deck
scripts/            # synthetic-landmark gesture self-test
public/models       # hand_landmarker.task (self-hosted)
public/wasm         # MediaPipe runtime (self-hosted)
```

## License

MIT
