/**
 * One Euro filter.
 *
 * Heavy smoothing when the finger is still (removes webcam jitter), almost no
 * smoothing when it moves quickly (no rubber-band lag). A plain lerp cannot do
 * both at once, which is why it feels worse during fast strokes.
 */
export class OneEuroFilter {
  private minCutoff: number
  private beta: number
  private dCutoff: number
  private x: number | null = null
  private dx = 0
  private lastTime: number | null = null

  constructor(minCutoff = 1.0, beta = 0.02, dCutoff = 1.0) {
    this.minCutoff = minCutoff
    this.beta = beta
    this.dCutoff = dCutoff
  }

  private alpha(cutoff: number, dt: number): number {
    const tau = 1 / (2 * Math.PI * cutoff)
    return 1 / (1 + tau / dt)
  }

  reset(): void {
    this.x = null
    this.dx = 0
    this.lastTime = null
  }

  filter(value: number, timestampMs: number): number {
    if (this.x === null || this.lastTime === null) {
      this.x = value
      this.lastTime = timestampMs
      return value
    }

    let dt = (timestampMs - this.lastTime) / 1000
    if (!(dt > 0) || dt > 0.5) dt = 1 / 60

    const rawDerivative = (value - this.x) / dt
    const aD = this.alpha(this.dCutoff, dt)
    this.dx = aD * rawDerivative + (1 - aD) * this.dx

    const cutoff = this.minCutoff + this.beta * Math.abs(this.dx)
    const a = this.alpha(cutoff, dt)
    this.x = a * value + (1 - a) * this.x
    this.lastTime = timestampMs
    return this.x
  }
}

/** A pair of filters with one shared timestamp. */
export class PointFilter {
  private fx: OneEuroFilter
  private fy: OneEuroFilter

  constructor(minCutoff = 1.0, beta = 0.02) {
    this.fx = new OneEuroFilter(minCutoff, beta)
    this.fy = new OneEuroFilter(minCutoff, beta)
  }

  reset(): void {
    this.fx.reset()
    this.fy.reset()
  }

  filter(x: number, y: number, timestampMs: number): { x: number; y: number } {
    return {
      x: this.fx.filter(x, timestampMs),
      y: this.fy.filter(y, timestampMs),
    }
  }
}
