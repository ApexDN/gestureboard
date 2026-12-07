import { useCallback, useEffect, useRef } from 'react'
import type { PointerEvent as ReactPointerEvent, RefObject } from 'react'
import type { StrokeStore } from '../canvas/strokeStore'
import {
  coverMap,
  drawCursor,
  drawSkeleton,
  drawStroke,
  drawStrokes,
} from '../canvas/renderer'
import type { FramePacket } from '../types'
import type { Gesture } from '../vision/gestureClassifier'

interface AirCanvasProps {
  videoRef: RefObject<HTMLVideoElement | null>
  frameRef: RefObject<FramePacket | null>
  store: StrokeStore
  slideId: string
  color: string
  brushWidth: number
  revision: number
  drawingEnabled: boolean
  onStrokeCommitted: () => void
}

const MAX_LIVE_POINTS = 1800
const ERASER_FACTOR = 5.2

interface Size {
  width: number
  height: number
  dpr: number
}

export function AirCanvas({
  videoRef,
  frameRef,
  store,
  slideId,
  color,
  brushWidth,
  revision,
  drawingEnabled,
  onStrokeCommitted,
}: AirCanvasProps) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const committedRef = useRef<HTMLCanvasElement>(null)
  const liveRef = useRef<HTMLCanvasElement>(null)
  const sizeRef = useRef<Size>({ width: 0, height: 0, dpr: 1 })
  const ctxRef = useRef<{ committed: CanvasRenderingContext2D; live: CanvasRenderingContext2D } | null>(null)
  const lastEraseRef = useRef<{ x: number; y: number } | null>(null)
  const lastPointerRef = useRef<{ x: number; y: number; t: number } | null>(null)
  const mouseRef = useRef<{ active: boolean; x: number; y: number } | null>(null)
  const propsRef = useRef({ slideId, color, brushWidth, drawingEnabled, onStrokeCommitted })
  useEffect(() => {
    propsRef.current = { slideId, color, brushWidth, drawingEnabled, onStrokeCommitted }
  })

  const setupContext = useCallback(() => {
    const wrap = wrapRef.current
    const committed = committedRef.current
    const live = liveRef.current
    if (!wrap || !committed || !live) return
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const width = wrap.clientWidth
    const height = wrap.clientHeight
    if (!width || !height) return

    for (const canvas of [committed, live]) {
      canvas.width = Math.floor(width * dpr)
      canvas.height = Math.floor(height * dpr)
      canvas.style.width = `${width}px`
      canvas.style.height = `${height}px`
    }

    const committedCtx = committed.getContext('2d')
    const liveCtx = live.getContext('2d')
    if (!committedCtx || !liveCtx) return
    committedCtx.setTransform(dpr, 0, 0, dpr, 0, 0)
    liveCtx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctxRef.current = { committed: committedCtx, live: liveCtx }
    sizeRef.current = { width, height, dpr }

    // Resizing clears the backing store, so replay the committed strokes.
    drawStrokes(committedCtx, store.forSlide(propsRef.current.slideId), width, height)
  }, [store])

  // Resize handling
  useEffect(() => {
    setupContext()
    const wrap = wrapRef.current
    if (!wrap) return
    const observer = new ResizeObserver(() => setupContext())
    observer.observe(wrap)
    return () => observer.disconnect()
  }, [setupContext])

  // Repaint committed strokes whenever the slide, the brush or undo changes.
  useEffect(() => {
    const ctx = ctxRef.current?.committed
    const { width, height } = sizeRef.current
    if (!ctx) return
    ctx.clearRect(0, 0, width, height)
    drawStrokes(ctx, store.forSlide(slideId), width, height)
  }, [slideId, revision, store, setupContext])

  const commitActiveStroke = useCallback(() => {
    const active = store.activeStroke
    if (!active) return
    store.end()
    lastEraseRef.current = null
    propsRef.current.onStrokeCommitted()
  }, [store])

  const eraseSegment = useCallback(
    (from: { x: number; y: number }, to: { x: number; y: number }, diameterPx: number) => {
      const ctx = ctxRef.current?.committed
      if (!ctx) return
      ctx.save()
      ctx.globalCompositeOperation = 'destination-out'
      ctx.strokeStyle = 'rgba(0,0,0,1)'
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      ctx.lineWidth = diameterPx
      ctx.beginPath()
      ctx.moveTo(from.x, from.y)
      ctx.lineTo(to.x, to.y)
      ctx.stroke()
      ctx.restore()
    },
    [],
  )

  // The render loop: reads the latest tracking frame without re-rendering React.
  useEffect(() => {
    let raf = 0

    const loop = () => {
      const { width, height } = sizeRef.current
      const contexts = ctxRef.current
      if (!width || !height || !contexts) {
        raf = requestAnimationFrame(loop)
        return
      }

      const { live } = contexts
      live.clearRect(0, 0, width, height)

      const frame = frameRef.current
      const props = propsRef.current
      const unit = Math.min(width, height)
      const penPx = Math.max(2, props.brushWidth * unit)
      const eraserPx = Math.max(52, penPx * ERASER_FACTOR)
      const now = performance.now()

      let gesture: Gesture = 'NONE'
      let mapped: { x: number; y: number } | null = null
      if (frame && props.drawingEnabled) {
        gesture = frame.gesture
        if (frame.point) {
          mapped = coverMap(frame.point, frame.videoWidth, frame.videoHeight, width, height)
        }
      }

      const wantsPen = gesture === 'DRAW'
      const wantsErase = gesture === 'ERASE'
      const mouse = mouseRef.current

      if (!mouse?.active) {
        const active = store.activeStroke
        if (active) {
          const wantedTool = wantsPen ? 'pen' : wantsErase ? 'eraser' : null
          if (!wantedTool || !mapped || active.tool !== wantedTool) commitActiveStroke()
        }

        if (mapped && (wantsPen || wantsErase)) {
          const nx = mapped.x / width
          const ny = mapped.y / height
          const liveStroke = store.activeStroke

          if (!liveStroke) {
            const widthNormalized = wantsErase ? eraserPx / unit : props.brushWidth
            store.begin(props.slideId, props.color, widthNormalized, wantsErase ? 'eraser' : 'pen', nx, ny)
            lastEraseRef.current = mapped
          } else {
            const last = liveStroke.points[liveStroke.points.length - 1]
            const dt = Math.max(1, now - (lastPointerRef.current?.t ?? now))
            const speed = Math.hypot(nx - last.x, ny - last.y) / dt
            store.append(nx, ny, speed * 4000)

            if (wantsErase && lastEraseRef.current) {
              eraseSegment(lastEraseRef.current, mapped, eraserPx)
              lastEraseRef.current = mapped
            }

            if (liveStroke.points.length > MAX_LIVE_POINTS && wantsPen) {
              commitActiveStroke()
            }
          }
          lastPointerRef.current = { x: nx, y: ny, t: now }
        } else {
          lastPointerRef.current = null
        }
      }

      // Live overlay: current pen stroke, skeleton, cursor.
      const drawing = store.activeStroke
      if (drawing && drawing.tool === 'pen') {
        drawStroke(live, drawing, width, height)
      }
      if (frame?.landmarks) {
        drawSkeleton(live, frame.landmarks, frame.videoWidth, frame.videoHeight, width, height)
      }
      if (mouse?.active) {
        drawCursor(live, 'DRAW', mouse.x, mouse.y, props.color, penPx, now)
      } else if (mapped) {
        drawCursor(
          live,
          gesture,
          mapped.x,
          mapped.y,
          props.color,
          gesture === 'ERASE' ? eraserPx : penPx,
          now,
        )
      }

      raf = requestAnimationFrame(loop)
    }

    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [commitActiveStroke, eraseSegment, frameRef, store])

  // Finish any in-flight stroke when the slide changes.
  useEffect(() => {
    return () => commitActiveStroke()
  }, [slideId, commitActiveStroke])

  // Mouse / trackpad fallback - always available, camera or not.
  const pointerPos = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect()
    const { width, height } = sizeRef.current
    return {
      x: ((event.clientX - rect.left) / rect.width) * width,
      y: ((event.clientY - rect.top) / rect.height) * height,
    }
  }

  const handlePointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (event.button !== 0) return
    const p = pointerPos(event)
    event.currentTarget.setPointerCapture(event.pointerId)
    commitActiveStroke()
    mouseRef.current = { active: true, x: p.x, y: p.y }
    store.begin(
      slideId,
      color,
      brushWidth,
      'pen',
      p.x / sizeRef.current.width,
      p.y / sizeRef.current.height,
    )
  }

  const handlePointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const mouse = mouseRef.current
    if (!mouse?.active) return
    const p = pointerPos(event)
    mouse.x = p.x
    mouse.y = p.y
    store.append(p.x / sizeRef.current.width, p.y / sizeRef.current.height, 0.2)
  }

  const handlePointerUp = () => {
    mouseRef.current = null
    if (!store.activeStroke) return
    const ctx = ctxRef.current?.committed
    const { width, height } = sizeRef.current
    store.end()
    if (ctx) {
      ctx.clearRect(0, 0, width, height)
      drawStrokes(ctx, store.forSlide(slideId), width, height)
    }
    onStrokeCommitted()
  }

  return (
    <div ref={wrapRef} className="absolute inset-0 z-20">
      <video
        ref={videoRef}
        className="absolute inset-0 h-full w-full -scale-x-100 object-cover opacity-[0.42]"
        playsInline
        muted
      />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#06070d]/70 via-transparent to-[#06070d]/80" />
      <canvas
        ref={committedRef}
        className="pointer-events-none absolute inset-0 z-10"
      />
      <canvas
        ref={liveRef}
        className="absolute inset-0 z-20 touch-none"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
      />
    </div>
  )
}
