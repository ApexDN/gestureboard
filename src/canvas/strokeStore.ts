export type Tool = 'pen' | 'eraser'

export interface StrokePoint {
  x: number
  y: number
  /** 0..1 speed factor used to taper fast strokes. */
  v: number
}

export interface Stroke {
  id: string
  color: string
  /** Brush diameter as a fraction of the smaller canvas edge. */
  width: number
  tool: Tool
  points: StrokePoint[]
  slideId: string
}

let nextId = 1

/**
 * Strokes are kept as vectors, not pixels. That makes undo, per-slide notes and
 * the PNG export all trivial - we simply replay the list.
 */
export class StrokeStore {
  private strokes: Stroke[] = []
  private active: Stroke | null = null
  private version = 0

  get revision(): number {
    return this.version
  }

  get activeStroke(): Stroke | null {
    return this.active
  }

  begin(slideId: string, color: string, width: number, tool: Tool, x: number, y: number): Stroke {
    this.end()
    this.active = {
      id: `s${nextId++}`,
      color,
      width,
      tool,
      slideId,
      points: [{ x, y, v: 0 }],
    }
    return this.active
  }

  append(x: number, y: number, speed: number): void {
    const stroke = this.active
    if (!stroke) return
    const last = stroke.points[stroke.points.length - 1]
    // Ignore sub-pixel noise so the filter output does not create huge arrays.
    if (Math.hypot(x - last.x, y - last.y) < 0.0012) return
    stroke.points.push({ x, y, v: Math.min(1, speed) })
  }

  end(): Stroke | null {
    const stroke = this.active
    this.active = null
    if (!stroke || stroke.points.length < 2) {
      if (stroke) this.version += 1
      return null
    }
    this.strokes.push(stroke)
    this.version += 1
    return stroke
  }

  forSlide(slideId: string): Stroke[] {
    return this.strokes.filter((s) => s.slideId === slideId)
  }

  all(): Stroke[] {
    return this.strokes
  }

  countForSlide(slideId: string): number {
    return this.forSlide(slideId).length
  }

  undo(slideId: string): boolean {
    for (let i = this.strokes.length - 1; i >= 0; i -= 1) {
      if (this.strokes[i].slideId === slideId) {
        this.strokes.splice(i, 1)
        this.version += 1
        return true
      }
    }
    return false
  }

  clear(slideId: string): void {
    const before = this.strokes.length
    this.strokes = this.strokes.filter((s) => s.slideId !== slideId)
    if (this.strokes.length !== before) this.version += 1
  }

  clearAll(): void {
    if (!this.strokes.length) return
    this.strokes = []
    this.version += 1
  }
}
