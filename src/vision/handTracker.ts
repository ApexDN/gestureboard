import type { HandLandmarker, NormalizedLandmark } from '@mediapipe/tasks-vision'

export interface TrackerFrame {
  landmarks: NormalizedLandmark[] | null
  handednessScore: number
  timestamp: number
  fps: number
}

export type FrameHandler = (frame: TrackerFrame) => void

const WASM_PATH = '/wasm'
const MODEL_PATH = '/models/hand_landmarker.task'

/**
 * Owns the webcam stream and the MediaPipe HandLandmarker.
 *
 * Two traps handled here:
 *  - `detectForVideo` throws on non-monotonic timestamps, so every timestamp is
 *    forced to be strictly increasing.
 *  - The model download + camera can finish after `stop()` was called (React
 *    StrictMode double-mounts in dev), so every async step checks a generation
 *    counter and bails out cleanly.
 */
export class HandTracker {
  private landmarker: HandLandmarker | null = null
  private video: HTMLVideoElement | null = null
  private stream: MediaStream | null = null
  private onFrame: FrameHandler | null = null
  private onError: ((message: string) => void) | null = null
  private raf = 0
  private generation = 0
  private lastVideoTime = -1
  private lastTimestamp = 0
  private lastFrameAt = 0
  private fps = 0
  private running = false
  private delegate: 'GPU' | 'CPU' = 'GPU'

  get isRunning(): boolean {
    return this.running
  }

  get activeDelegate(): 'GPU' | 'CPU' {
    return this.delegate
  }

  async start(
    video: HTMLVideoElement,
    onFrame: FrameHandler,
    onError?: (message: string) => void,
  ): Promise<void> {
    this.stop()
    const generation = ++this.generation
    this.video = video
    this.onFrame = onFrame
    this.onError = onError ?? null

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 1280 },
          height: { ideal: 720 },
          frameRate: { ideal: 60, max: 60 },
        },
        audio: false,
      })
      if (generation !== this.generation) {
        stream.getTracks().forEach((t) => t.stop())
        return
      }
      this.stream = stream
      video.srcObject = stream
      video.muted = true
      video.playsInline = true
      await video.play()
      if (generation !== this.generation) return

      this.landmarker = await this.createLandmarker(generation)
      if (!this.landmarker || generation !== this.generation) return

      this.running = true
      this.lastVideoTime = -1
      this.lastTimestamp = 0
      this.loop(generation)
    } catch (error) {
      if (generation !== this.generation) return
      this.stop()
      const message =
        error instanceof Error && error.name === 'NotAllowedError'
          ? 'Camera permission was denied. Enable it in your browser settings and try again.'
          : error instanceof Error && error.name === 'NotFoundError'
            ? 'No webcam found. Plug one in, then reload.'
            : `Could not start hand tracking: ${
                error instanceof Error ? error.message : String(error)
              }`
      this.onError?.(message)
    }
  }

  private async createLandmarker(generation: number): Promise<HandLandmarker | null> {
    // Loaded on demand so the landing screen paints instantly.
    const { FilesetResolver, HandLandmarker } = await import('@mediapipe/tasks-vision')
    if (generation !== this.generation) return null
    const vision = await FilesetResolver.forVisionTasks(WASM_PATH)
    if (generation !== this.generation) return null

    const build = (delegate: 'GPU' | 'CPU') =>
      HandLandmarker.createFromOptions(vision, {
        baseOptions: { modelAssetPath: MODEL_PATH, delegate },
        runningMode: 'VIDEO',
        numHands: 1,
        minHandDetectionConfidence: 0.5,
        minHandPresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
      })

    try {
      const landmarker = await build('GPU')
      this.delegate = 'GPU'
      return landmarker
    } catch {
      // Some GPUs / Safari versions reject the WebGL delegate. CPU still works.
      const landmarker = await build('CPU')
      this.delegate = 'CPU'
      return landmarker
    }
  }

  private loop = (generation: number): void => {
    if (generation !== this.generation || !this.running) return

    const video = this.video
    const landmarker = this.landmarker
    if (!video || !landmarker) return

    if (video.readyState >= 2 && video.currentTime !== this.lastVideoTime) {
      this.lastVideoTime = video.currentTime
      const now = performance.now()
      const timestamp = Math.max(now, this.lastTimestamp + 1)
      this.lastTimestamp = timestamp

      try {
        const result = landmarker.detectForVideo(video, timestamp)
        const landmarks = result.landmarks?.[0] ?? null
        const score = result.handedness?.[0]?.[0]?.score ?? 0

        const delta = this.lastFrameAt ? now - this.lastFrameAt : 0
        this.lastFrameAt = now
        if (delta > 0) {
          const instant = 1000 / delta
          this.fps = this.fps ? this.fps * 0.9 + instant * 0.1 : instant
        }

        this.onFrame?.({ landmarks, handednessScore: score, timestamp: now, fps: this.fps })
      } catch (error) {
        // A single bad frame should never kill the loop.
        console.warn('[GestureBoard] detection frame skipped', error)
      }
    }

    this.raf = requestAnimationFrame(() => this.loop(generation))
  }

  stop(): void {
    this.generation += 1
    this.running = false
    if (this.raf) cancelAnimationFrame(this.raf)
    this.raf = 0
    this.stream?.getTracks().forEach((track) => track.stop())
    this.stream = null
    this.landmarker?.close()
    this.landmarker = null
    if (this.video) {
      this.video.srcObject = null
      this.video = null
    }
    this.lastFrameAt = 0
    this.fps = 0
  }
}
