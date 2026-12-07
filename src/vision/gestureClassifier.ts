import type { NormalizedLandmark } from '@mediapipe/tasks-vision'

export type Gesture = 'NONE' | 'DRAW' | 'HOVER' | 'PINCH' | 'ERASE' | 'SWIPE'

export interface Point {
  x: number
  y: number
}

export interface Classification {
  gesture: Gesture
  /** Mirrored, normalised screen-space point (0..1). Null when no hand. */
  point: Point | null
  /** Approximate hand size, used for brush sizing. */
  scale: number
  confidence: number
  swipeDir: -1 | 0 | 1
  pinchJustStarted: boolean
}

/** Enter/exit thresholds are different so a pinch cannot flicker on the edge. */
const PINCH_ENTER = 0.3
const PINCH_EXIT = 0.45
const PINCH_DWELL_MS = 140
const PALM_CONFIRM_FRAMES = 3
const SWIPE_DISTANCE = 0.16
const SWIPE_WINDOW_MS = 380
const SWIPE_COOLDOWN_MS = 650

const TIP = { thumb: 4, index: 8, middle: 12, ring: 16, pinky: 20 } as const
const PIP = { index: 6, middle: 10, ring: 14, pinky: 18 } as const
const WRIST = 0
const MIDDLE_MCP = 9
const PALM_POINTS = [0, 5, 9, 13, 17]

function distance(a: NormalizedLandmark, b: NormalizedLandmark): number {
  const dz = (a.z ?? 0) - (b.z ?? 0)
  return Math.hypot(a.x - b.x, a.y - b.y, dz * 0.5)
}

/**
 * This is rotation-tolerant compared with `tip.y < pip.y`: a hand entering
 * from the side of the frame or tilted on its axis still reads correctly.
 */
function fingerExtended(
  landmarks: NormalizedLandmark[],
  tip: number,
  pip: number,
  wrist: NormalizedLandmark,
  margin = 1.12,
): boolean {
  return distance(landmarks[tip], wrist) > distance(landmarks[pip], wrist) * margin
}

function averagePoint(landmarks: NormalizedLandmark[], indices: number[]): Point {
  let x = 0
  let y = 0
  for (const i of indices) {
    x += landmarks[i].x
    y += landmarks[i].y
  }
  return { x: x / indices.length, y: y / indices.length }
}

interface SwipeSample {
  x: number
  t: number
}

/**
 * Turns 21 landmarks into a single, debounced gesture. All state lives in the
 * instance - the tracker calls `classify` once per video frame.
 */
export class GestureClassifier {
  private pinching = false
  private pinchSince = 0
  private pinchFired = false
  private palmFrames = 0
  private swipeSamples: SwipeSample[] = []
  private lastSwipeAt = -Infinity

  reset(): void {
    this.pinching = false
    this.pinchSince = 0
    this.pinchFired = false
    this.palmFrames = 0
    this.swipeSamples = []
    this.lastSwipeAt = -Infinity
  }

  classify(
    landmarks: NormalizedLandmark[] | null,
    now: number,
    confidence = 1,
  ): Classification {
    const empty: Classification = {
      gesture: 'NONE',
      point: null,
      scale: 0,
      confidence: 0,
      swipeDir: 0,
      pinchJustStarted: false,
    }
    if (!landmarks || landmarks.length < 21) {
      this.reset()
      return empty
    }

    const wrist = landmarks[WRIST]
    const handScale = Math.max(distance(wrist, landmarks[MIDDLE_MCP]), 1e-4)
    const pinchRatio = distance(landmarks[TIP.thumb], landmarks[TIP.index]) / handScale

    // --- Pinch (hysteresis + dwell) -----------------------------------------
    const pinchNow =
      this.pinching ? pinchRatio < PINCH_EXIT : pinchRatio < PINCH_ENTER
    let pinchJustStarted = false
    if (pinchNow && !this.pinching) {
      // New pinch: arm it and wait out the dwell so a one-frame false positive
      // cannot cycle the palette.
      this.pinchSince = now
      this.pinchFired = false
    }
    if (pinchNow && !this.pinchFired && now - this.pinchSince >= PINCH_DWELL_MS) {
      this.pinchFired = true
      pinchJustStarted = true
    }
    this.pinching = pinchNow
    const pinchConfirmed = pinchNow && this.pinchFired

    // --- Finger poses --------------------------------------------------------
    const index = fingerExtended(landmarks, TIP.index, PIP.index, wrist)
    const middle = fingerExtended(landmarks, TIP.middle, PIP.middle, wrist)
    const ring = fingerExtended(landmarks, TIP.ring, PIP.ring, wrist)
    const pinky = fingerExtended(landmarks, TIP.pinky, PIP.pinky, wrist)
    const thumb =
      distance(landmarks[TIP.thumb], landmarks[17]) >
      distance(landmarks[3], landmarks[17]) * 1.12

    const openPalm = index && middle && ring && pinky && thumb
    this.palmFrames = openPalm ? this.palmFrames + 1 : 0
    const palmConfirmed = this.palmFrames >= PALM_CONFIRM_FRAMES

    // --- Swipe: horizontal velocity of the palm centre over a short window ---
    let swipeDir: -1 | 0 | 1 = 0
    if (palmConfirmed) {
      const palm = averagePoint(landmarks, PALM_POINTS)
      this.swipeSamples.push({ x: palm.x, t: now })
      this.swipeSamples = this.swipeSamples.filter((s) => now - s.t <= SWIPE_WINDOW_MS)
      if (this.swipeSamples.length >= 3) {
        const first = this.swipeSamples[0]
        const last = this.swipeSamples[this.swipeSamples.length - 1]
        const dx = last.x - first.x
        const dt = last.t - first.t
        if (
          Math.abs(dx) > SWIPE_DISTANCE &&
          dt > 0 &&
          dt < SWIPE_WINDOW_MS &&
          now - this.lastSwipeAt > SWIPE_COOLDOWN_MS
        ) {
          swipeDir = dx > 0 ? 1 : -1
          this.lastSwipeAt = now
          this.swipeSamples = []
        }
      }
    } else {
      this.swipeSamples = []
    }

    // --- Pick the cursor point, then mirror for a natural mirror-like feel ---
    let raw: Point
    let gesture: Gesture
    if (swipeDir !== 0) {
      gesture = 'SWIPE'
      raw = averagePoint(landmarks, PALM_POINTS)
    } else if (pinchConfirmed) {
      gesture = 'PINCH'
      raw = {
        x: (landmarks[TIP.thumb].x + landmarks[TIP.index].x) / 2,
        y: (landmarks[TIP.thumb].y + landmarks[TIP.index].y) / 2,
      }
    } else if (palmConfirmed) {
      gesture = 'ERASE'
      raw = averagePoint(landmarks, PALM_POINTS)
    } else if (index && middle && !ring && !pinky) {
      gesture = 'HOVER'
      raw = {
        x: (landmarks[TIP.index].x + landmarks[TIP.middle].x) / 2,
        y: (landmarks[TIP.index].y + landmarks[TIP.middle].y) / 2,
      }
    } else if (index && !middle && !ring && !pinky) {
      gesture = 'DRAW'
      raw = { x: landmarks[TIP.index].x, y: landmarks[TIP.index].y }
    } else {
      gesture = 'NONE'
      raw = { x: landmarks[TIP.index].x, y: landmarks[TIP.index].y }
    }

    return {
      gesture,
      point: { x: 1 - raw.x, y: raw.y },
      scale: handScale,
      confidence,
      swipeDir,
      pinchJustStarted,
    }
  }
}
