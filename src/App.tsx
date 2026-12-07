import { useCallback, useEffect, useRef, useState } from 'react'
import { AirCanvas } from './components/AirCanvas'
import { HudOverlay } from './components/HudOverlay'
import { PALETTE } from './lib/palette'
import { Landing } from './components/Landing'
import { SlideDeck } from './components/SlideDeck'
import { StrokeStore } from './canvas/strokeStore'
import { exportSlidePng } from './lib/exportPng'
import { demoDeck } from './slides/demoDeck'
import type { Slide } from './slides/types'
import type { FramePacket } from './types'
import { GestureClassifier } from './vision/gestureClassifier'
import { HandTracker } from './vision/handTracker'
import type { TrackerFrame } from './vision/handTracker'
import { PointFilter } from './vision/oneEuro'
import type { PDFDocumentProxy } from 'pdfjs-dist'

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))

export default function App() {
  const videoRef = useRef<HTMLVideoElement>(null)
  const frameRef = useRef<FramePacket | null>(null)

  const [tracker] = useState(() => new HandTracker())
  const [classifier] = useState(() => new GestureClassifier())
  const [filter] = useState(() => new PointFilter(1.1, 0.022))
  const [store] = useState(() => new StrokeStore())

  const [entered, setEntered] = useState(false)
  const [starting, setStarting] = useState(false)
  const [tracking, setTracking] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [gesture, setGesture] = useState<FramePacket['gesture']>('NONE')
  const [fps, setFps] = useState(0)
  const [delegate, setDelegate] = useState<'GPU' | 'CPU'>('GPU')

  const [color, setColor] = useState(PALETTE[0])
  const [brushWidth, setBrushWidth] = useState(0.008)

  const [slides, setSlides] = useState<Slide[]>(demoDeck)
  const [slideIndex, setSlideIndex] = useState(0)
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null)
  const [revision, setRevision] = useState(0)
  const [strokeCount, setStrokeCount] = useState(0)
  const [exporting, setExporting] = useState(false)

  const slidesRef = useRef(slides)
  const slideIndexRef = useRef(slideIndex)
  const colorIndexRef = useRef(0)
  const lastHudRef = useRef(0)

  useEffect(() => {
    slidesRef.current = slides
  }, [slides])

  useEffect(() => {
    slideIndexRef.current = slideIndex
  }, [slideIndex])

  const currentSlide = slides[slideIndex]
  const slideId = currentSlide?.id ?? 'none'

  const goToSlide = useCallback((target: number) => {
    const count = slidesRef.current.length
    setSlideIndex((current) => {
      const next = clamp(target, 0, Math.max(0, count - 1))
      return next === current ? current : next
    })
    filter.reset()
  }, [filter])

  const stepSlide = useCallback(
    (delta: number) => {
      goToSlide(slideIndexRef.current + delta)
    },
    [goToSlide],
  )

  const cycleColor = useCallback(() => {
    const next = (colorIndexRef.current + 1) % PALETTE.length
    colorIndexRef.current = next
    setColor(PALETTE[next])
  }, [])

  const handleColor = useCallback((value: string) => {
    const index = PALETTE.indexOf(value)
    if (index >= 0) colorIndexRef.current = index
    setColor(value)
  }, [])

  const refreshStrokes = useCallback(() => {
    setStrokeCount(store.countForSlide(slidesRef.current[slideIndexRef.current]?.id ?? 'none'))
  }, [store])

  const handleFrame = useCallback(
    (frame: TrackerFrame) => {
      const classification = classifier.classify(frame.landmarks, frame.timestamp, frame.handednessScore)
      let point = classification.point
      if (point && classification.gesture !== 'NONE' && classification.gesture !== 'SWIPE') {
        point = filter.filter(point.x, point.y, frame.timestamp)
      } else {
        filter.reset()
      }

      const video = videoRef.current
      frameRef.current = {
        gesture: classification.gesture,
        point,
        landmarks: frame.landmarks,
        scale: classification.scale,
        confidence: classification.confidence,
        fps: frame.fps,
        timestamp: frame.timestamp,
        videoWidth: video?.videoWidth ?? 0,
        videoHeight: video?.videoHeight ?? 0,
      }

      if (classification.pinchJustStarted) cycleColor()
      if (classification.swipeDir !== 0) stepSlide(classification.swipeDir < 0 ? 1 : -1)

      if (frame.timestamp - lastHudRef.current > 120) {
        lastHudRef.current = frame.timestamp
        setGesture(classification.gesture)
        setFps(frame.fps)
      }
    },
    [classifier, cycleColor, filter, stepSlide],
  )

  const startCamera = useCallback(async () => {
    const video = videoRef.current
    if (!video) return
    setEntered(true)
    setStarting(true)
    setError(null)
    await tracker.start(video, handleFrame, (message) => setError(message))
    setStarting(false)
    setTracking(tracker.isRunning)
    setDelegate(tracker.activeDelegate)
    if (!tracker.isRunning) frameRef.current = null
  }, [handleFrame, tracker])

  const stopCamera = useCallback(() => {
    tracker.stop()
    frameRef.current = null
    setTracking(false)
    setGesture('NONE')
    setFps(0)
  }, [tracker])

  useEffect(() => {
    return () => tracker.stop()
  }, [tracker])

  // Keep per-slide stroke counts in sync.
  useEffect(() => {
    refreshStrokes()
  }, [slideIndex, revision, refreshStrokes])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return
      if (event.key === 'ArrowRight' || event.key === ' ' || event.key === 'PageDown') {
        event.preventDefault()
        stepSlide(1)
      } else if (event.key === 'ArrowLeft' || event.key === 'PageUp') {
        event.preventDefault()
        stepSlide(-1)
      } else if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z') {
        event.preventDefault()
        const id = slidesRef.current[slideIndexRef.current]?.id
        if (id) store.undo(id)
        setRevision((r) => r + 1)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [stepSlide, store])

  const handleUndo = useCallback(() => {
    const id = slidesRef.current[slideIndexRef.current]?.id
    if (id) store.undo(id)
    setRevision((r) => r + 1)
  }, [store])

  const handleClear = useCallback(() => {
    const id = slidesRef.current[slideIndexRef.current]?.id
    if (id) store.clear(id)
    setRevision((r) => r + 1)
  }, [store])

  const handleExport = useCallback(async () => {
    const slide = slidesRef.current[slideIndexRef.current]
    if (!slide) return
    setExporting(true)
    try {
      await exportSlidePng(slide, pdfDoc, store.forSlide(slide.id), slideIndexRef.current + 1)
    } catch (exportError) {
      setError(exportError instanceof Error ? exportError.message : 'Export failed')
    } finally {
      setExporting(false)
    }
  }, [pdfDoc, store])

  const handlePdf = useCallback(
    async (file: File) => {
      try {
        const { openPdf } = await import('./lib/pdf')
        const doc = await openPdf(file)
        const prefix = `pdf-${Date.now()}`
        const pages: Slide[] = Array.from({ length: doc.numPages }, (_, i) => ({
          kind: 'pdf' as const,
          id: `${prefix}-${i + 1}`,
          page: i + 1,
          pageCount: doc.numPages,
          title: file.name,
        }))
        store.clearAll()
        setPdfDoc(doc)
        setSlides(pages)
        setSlideIndex(0)
        setRevision((r) => r + 1)
        setError(null)
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Could not read that PDF')
      }
    },
    [store],
  )

  const handleImage = useCallback(
    (file: File) => {
      const slide: Slide = {
        kind: 'image',
        id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        title: file.name,
        url: URL.createObjectURL(file),
      }
      const nextIndex = slidesRef.current.length
      setSlides([...slidesRef.current, slide])
      setSlideIndex(nextIndex)
    },
    [],
  )

  return (
    <main className="relative h-full w-full overflow-hidden bg-[#06070d] text-white">
      <SlideDeck slides={slides} index={slideIndex} pdfDoc={pdfDoc} />

      <AirCanvas
        videoRef={videoRef}
        frameRef={frameRef}
        store={store}
        slideId={slideId}
        color={color}
        brushWidth={brushWidth}
        revision={revision}
        drawingEnabled={tracking}
        onStrokeCommitted={refreshStrokes}
      />

      {entered && (
        <HudOverlay
          tracking={tracking}
          starting={starting}
          error={error}
          gesture={gesture}
          fps={fps}
          delegate={delegate}
          color={color}
          onColor={handleColor}
          brushWidth={brushWidth}
          onBrushWidth={setBrushWidth}
          slideIndex={slideIndex}
          slideCount={slides.length}
          onPrev={() => stepSlide(-1)}
          onNext={() => stepSlide(1)}
          onUndo={handleUndo}
          onClear={handleClear}
          onExport={handleExport}
          onStart={startCamera}
          onStop={stopCamera}
          onPdf={handlePdf}
          onImage={handleImage}
          strokeCount={strokeCount}
          exporting={exporting}
          deckIsDemo={slides === demoDeck}
        />
      )}

      {!entered && <Landing onStart={startCamera} starting={starting} error={error} />}
    </main>
  )
}
