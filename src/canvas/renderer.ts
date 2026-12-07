import type { NormalizedLandmark } from '@mediapipe/tasks-vision'
import type { Gesture, Point } from '../vision/gestureClassifier'
import type { Stroke } from './strokeStore'

/** MediaPipe hand topology, used for the tracking skeleton. */
export const HAND_CONNECTIONS: ReadonlyArray<readonly [number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
]

/**
 * Reproduces the `object-fit: cover` crop so landmark coordinates land on the
 * same pixel as the fingertip in the video. Skipping this is the classic bug
 * where the ink slowly drifts away from the finger towards the edges.
 */
export function coverMap(
  point: Point,
  videoWidth: number,
  videoHeight: number,
  width: number,
  height: number,
): Point {
  if (!videoWidth || !videoHeight) {
    return { x: point.x * width, y: point.y * height }
  }
  const scale = Math.max(width / videoWidth, height / videoHeight)
  const drawWidth = videoWidth * scale
  const drawHeight = videoHeight * scale
  const offsetX = (width - drawWidth) / 2
  const offsetY = (height - drawHeight) / 2
  return {
    x: offsetX + point.x * drawWidth,
    y: offsetY + point.y * drawHeight,
  }
}

function tracePath(ctx: CanvasRenderingContext2D, points: Array<{ x: number; y: number }>, w: number, h: number): void {
  if (points.length === 0) return
  ctx.beginPath()
  ctx.moveTo(points[0].x * w, points[0].y * h)
  if (points.length === 1) {
    ctx.lineTo(points[0].x * w + 0.01, points[0].y * h)
    return
  }
  for (let i = 1; i < points.length - 1; i += 1) {
    const current = points[i]
    const next = points[i + 1]
    const midX = ((current.x + next.x) / 2) * w
    const midY = ((current.y + next.y) / 2) * h
    ctx.quadraticCurveTo(current.x * w, current.y * h, midX, midY)
  }
  const last = points[points.length - 1]
  ctx.lineTo(last.x * w, last.y * h)
}

export function drawStroke(
  ctx: CanvasRenderingContext2D,
  stroke: Stroke,
  width: number,
  height: number,
  options: { glow?: boolean } = {},
): void {
  const unit = Math.min(width, height)
  const baseWidth = Math.max(1.5, stroke.width * unit)

  if (stroke.tool === 'eraser') {
    ctx.save()
    ctx.globalCompositeOperation = 'destination-out'
    ctx.strokeStyle = 'rgba(0,0,0,1)'
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.lineWidth = baseWidth
    tracePath(ctx, stroke.points, width, height)
    ctx.stroke()
    ctx.restore()
    return
  }

  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.strokeStyle = stroke.color

  if (options.glow !== false) {
    // Soft halo underneath the hard core gives the neon look.
    ctx.globalAlpha = 0.35
    ctx.shadowColor = stroke.color
    ctx.shadowBlur = baseWidth * 2.4
    ctx.lineWidth = baseWidth * 1.15
    tracePath(ctx, stroke.points, width, height)
    ctx.stroke()
    ctx.globalAlpha = 1
    ctx.shadowBlur = 0
  }

  ctx.lineWidth = baseWidth
  tracePath(ctx, stroke.points, width, height)
  ctx.stroke()

  // Bright inner filament.
  ctx.globalAlpha = 0.85
  ctx.strokeStyle = '#ffffff'
  ctx.lineWidth = Math.max(0.75, baseWidth * 0.28)
  tracePath(ctx, stroke.points, width, height)
  ctx.stroke()
  ctx.restore()
}

export function drawStrokes(
  ctx: CanvasRenderingContext2D,
  strokes: Stroke[],
  width: number,
  height: number,
): void {
  for (const stroke of strokes) drawStroke(ctx, stroke, width, height)
}

export function drawSkeleton(
  ctx: CanvasRenderingContext2D,
  landmarks: NormalizedLandmark[],
  videoWidth: number,
  videoHeight: number,
  width: number,
  height: number,
): void {
  const mapped = landmarks.map((lm) =>
    coverMap({ x: 1 - lm.x, y: lm.y }, videoWidth, videoHeight, width, height),
  )

  ctx.save()
  ctx.lineCap = 'round'
  ctx.strokeStyle = 'rgba(124, 92, 255, 0.55)'
  ctx.lineWidth = 2
  ctx.beginPath()
  for (const [a, b] of HAND_CONNECTIONS) {
    ctx.moveTo(mapped[a].x, mapped[a].y)
    ctx.lineTo(mapped[b].x, mapped[b].y)
  }
  ctx.stroke()

  for (let i = 0; i < mapped.length; i += 1) {
    const isTip = i === 4 || i === 8 || i === 12 || i === 16 || i === 20
    ctx.beginPath()
    ctx.arc(mapped[i].x, mapped[i].y, isTip ? 4.5 : 2.5, 0, Math.PI * 2)
    ctx.fillStyle = isTip ? '#22d3ee' : 'rgba(232, 234, 246, 0.85)'
    ctx.shadowColor = isTip ? '#22d3ee' : 'transparent'
    ctx.shadowBlur = isTip ? 12 : 0
    ctx.fill()
  }
  ctx.restore()
}

export function drawCursor(
  ctx: CanvasRenderingContext2D,
  gesture: Gesture,
  x: number,
  y: number,
  color: string,
  brushWidthPx: number,
  time: number,
): void {
  if (gesture === 'NONE') return

  ctx.save()

  if (gesture === 'DRAW' || gesture === 'PINCH') {
    const radius = gesture === 'PINCH' ? 10 : Math.max(4, brushWidthPx / 2)
    ctx.beginPath()
    ctx.arc(x, y, radius, 0, Math.PI * 2)
    ctx.strokeStyle = gesture === 'PINCH' ? '#ffffff' : color
    ctx.lineWidth = 2
    ctx.shadowColor = color
    ctx.shadowBlur = 18
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(x, y, 2.2, 0, Math.PI * 2)
    ctx.fillStyle = '#ffffff'
    ctx.fill()
  } else if (gesture === 'HOVER') {
    const pulse = 18 + Math.sin(time / 220) * 3
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, pulse)
    gradient.addColorStop(0, 'rgba(248, 113, 113, 0.95)')
    gradient.addColorStop(0.4, 'rgba(239, 68, 68, 0.45)')
    gradient.addColorStop(1, 'rgba(239, 68, 68, 0)')
    ctx.fillStyle = gradient
    ctx.beginPath()
    ctx.arc(x, y, pulse, 0, Math.PI * 2)
    ctx.fill()
  } else if (gesture === 'ERASE') {
    const radius = Math.max(26, brushWidthPx / 2)
    ctx.beginPath()
    ctx.arc(x, y, radius, 0, Math.PI * 2)
    ctx.fillStyle = 'rgba(34, 211, 238, 0.1)'
    ctx.fill()
    ctx.setLineDash([7, 7])
    ctx.lineWidth = 2
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.9)'
    ctx.stroke()
  } else if (gesture === 'SWIPE') {
    ctx.beginPath()
    ctx.arc(x, y, 16, 0, Math.PI * 2)
    ctx.strokeStyle = '#a78bfa'
    ctx.lineWidth = 2
    ctx.setLineDash([4, 6])
    ctx.stroke()
  }

  ctx.restore()
}
