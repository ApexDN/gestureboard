import { useRef } from 'react'
import type { ReactNode } from 'react'
import type { Gesture } from '../vision/gestureClassifier'
import { BRUSHES, PALETTE } from '../lib/palette'

const GESTURE_INFO: Record<Gesture, { label: string; hint: string; icon: string }> = {
  NONE: { label: 'Show your hand', hint: 'Raise a hand into frame', icon: '🖐' },
  DRAW: { label: 'Drawing', hint: 'Index finger up', icon: '✏️' },
  HOVER: { label: 'Laser', hint: 'Two fingers up', icon: '🔴' },
  PINCH: { label: 'Colour', hint: 'Pinch thumb + index', icon: '🎨' },
  ERASE: { label: 'Erasing', hint: 'Open palm', icon: '🧽' },
  SWIPE: { label: 'Slide change', hint: 'Swipe your palm', icon: '↔️' },
}

interface HudOverlayProps {
  tracking: boolean
  starting: boolean
  error: string | null
  gesture: Gesture
  fps: number
  delegate: 'GPU' | 'CPU'
  color: string
  onColor: (color: string) => void
  brushWidth: number
  onBrushWidth: (width: number) => void
  slideIndex: number
  slideCount: number
  onPrev: () => void
  onNext: () => void
  onUndo: () => void
  onClear: () => void
  onExport: () => void
  onStart: () => void
  onStop: () => void
  onPdf: (file: File) => void
  onImage: (file: File) => void
  strokeCount: number
  exporting: boolean
  deckIsDemo: boolean
}

function IconButton({
  label,
  onClick,
  disabled,
  children,
  danger,
}: {
  label: string
  onClick: () => void
  disabled?: boolean
  children: ReactNode
  danger?: boolean
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className={`grid h-11 w-11 place-items-center rounded-xl border text-white/70 transition-all duration-150 ${
        danger
          ? 'border-red-400/20 bg-red-500/10 hover:border-red-400/50 hover:bg-red-500/20 hover:text-red-200'
          : 'border-white/10 bg-white/[0.04] hover:border-white/25 hover:bg-white/10 hover:text-white'
      } disabled:opacity-30 disabled:hover:border-white/10 disabled:hover:bg-white/[0.04]`}
    >
      {children}
    </button>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="font-mono text-[9px] uppercase tracking-[0.22em] text-white/35">{label}</span>
      <span className="font-mono text-xs font-medium text-white/80">{value}</span>
    </div>
  )
}

export function HudOverlay({
  tracking,
  starting,
  error,
  gesture,
  fps,
  delegate,
  color,
  onColor,
  brushWidth,
  onBrushWidth,
  slideIndex,
  slideCount,
  onPrev,
  onNext,
  onUndo,
  onClear,
  onExport,
  onStart,
  onStop,
  onPdf,
  onImage,
  strokeCount,
  exporting,
  deckIsDemo,
}: HudOverlayProps) {
  const pdfInput = useRef<HTMLInputElement>(null)
  const imageInput = useRef<HTMLInputElement>(null)
  const info = GESTURE_INFO[gesture]

  return (
    <div className="pointer-events-none absolute inset-0 z-30 flex flex-col justify-between p-4 md:p-6">
      {/* ---- top bar ---- */}
      <header className="flex items-start justify-between gap-4">
        <div className="pointer-events-auto glass flex items-center gap-4 rounded-2xl px-4 py-3">
          <div className="relative grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-[#7c5cff] to-[#22d3ee] shadow-[0_0_24px_rgba(124,92,255,0.5)]">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="#06070d" strokeWidth={2.2}>
              <path d="M8 13V6.5a1.5 1.5 0 0 1 3 0V12" strokeLinecap="round" />
              <path d="M11 11.5V5.5a1.5 1.5 0 0 1 3 0V12" strokeLinecap="round" />
              <path d="M14 11.5V7a1.5 1.5 0 0 1 3 0v6.5a6 6 0 0 1-6 6h-.5A6.5 6.5 0 0 1 4 13v-2a1.5 1.5 0 0 1 3 0v1.5" strokeLinecap="round" />
            </svg>
          </div>
          <div>
            <p className="text-sm font-semibold leading-none tracking-tight">
              Gesture<span className="text-[#a78bfa]">Board</span>
            </p>
            <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.2em] text-white/35">
              Touchless canvas
            </p>
          </div>
          <div className="ml-2 h-8 w-px bg-white/10" />
          <div className="flex items-center gap-2">
            <span
              className={`h-2 w-2 rounded-full ${
                tracking
                  ? 'bg-emerald-400 shadow-[0_0_10px_#34d399]'
                  : starting
                    ? 'bg-amber-300 shadow-[0_0_10px_#fbbf24]'
                    : 'bg-white/25'
              }`}
            />
            <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-white/55">
              {tracking ? `${delegate} · ${Math.round(fps)} fps` : starting ? 'Starting' : 'Camera off'}
            </span>
          </div>
        </div>

        <div className="pointer-events-auto glass hidden items-center gap-5 rounded-2xl px-5 py-3 sm:flex">
          <Stat label="Slide" value={`${slideIndex + 1} / ${slideCount}`} />
          <div className="h-8 w-px bg-white/10" />
          <Stat label="Strokes" value={String(strokeCount)} />
          <div className="h-8 w-px bg-white/10" />
          <Stat label="Motion" value={tracking ? 'Live' : 'Idle'} />
        </div>
      </header>

      {/* ---- middle: gesture badge ---- */}
      <div className="flex items-end justify-between gap-4">
        <div className="pointer-events-none flex flex-col gap-2">
          <div
            className="glass animate-in flex items-center gap-3 rounded-2xl px-4 py-3"
            key={info.label}
          >
            <span className="text-xl leading-none">{info.icon}</span>
            <div>
              <p className="text-xs font-semibold text-white/90">{info.label}</p>
              <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-white/35">{info.hint}</p>
            </div>
          </div>
          {error && (
            <div className="max-w-xs rounded-xl border border-red-400/30 bg-red-500/10 px-3 py-2 text-[11px] leading-snug text-red-200">
              {error}
            </div>
          )}
        </div>

        <div className="pointer-events-auto flex items-center gap-2 sm:hidden">
          <button
            type="button"
            onClick={onPrev}
            className="grid h-11 w-11 place-items-center rounded-xl border border-white/10 bg-white/[0.04] text-white/70"
          >
            ←
          </button>
          <button
            type="button"
            onClick={onNext}
            className="grid h-11 w-11 place-items-center rounded-xl border border-white/10 bg-white/[0.04] text-white/70"
          >
            →
          </button>
        </div>
      </div>

      {/* ---- bottom: tools ---- */}
      <footer className="flex items-end justify-between gap-4">
        <div className="pointer-events-auto flex flex-col gap-2">
          <div className="glass flex items-center gap-1.5 rounded-2xl p-2">
            {PALETTE.map((swatch) => (
              <button
                key={swatch}
                type="button"
                aria-label={`Colour ${swatch}`}
                onClick={() => onColor(swatch)}
                className={`relative h-8 w-8 rounded-lg transition-transform duration-150 hover:scale-110 ${
                  color === swatch ? 'scale-110' : ''
                }`}
                style={{
                  background: swatch,
                  boxShadow:
                    color === swatch
                      ? `0 0 0 2px #06070d, 0 0 0 4px ${swatch}, 0 0 18px ${swatch}`
                      : `0 0 12px ${swatch}44`,
                }}
              />
            ))}
            <div className="mx-1 h-8 w-px bg-white/10" />
            {BRUSHES.map((brush) => (
              <button
                key={brush.label}
                type="button"
                onClick={() => onBrushWidth(brush.value)}
                title={brush.label}
                className={`grid h-8 w-8 place-items-center rounded-lg border transition-colors ${
                  brushWidth === brush.value
                    ? 'border-[#a78bfa]/60 bg-[#7c5cff]/25 text-white'
                    : 'border-white/10 bg-white/[0.03] text-white/50 hover:text-white'
                }`}
              >
                <span
                  className="block rounded-full bg-current"
                  style={{ width: 3 + brush.value * 380, height: 3 + brush.value * 380 }}
                />
              </button>
            ))}
          </div>

          <div className="glass flex items-center gap-1.5 rounded-2xl p-2">
            <IconButton label="Undo" onClick={onUndo} disabled={!strokeCount}>
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2}>
                <path d="M9 14 4 9l5-5" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M4 9h10a6 6 0 0 1 0 12h-3" strokeLinecap="round" />
              </svg>
            </IconButton>
            <IconButton label="Clear slide" onClick={onClear} disabled={!strokeCount} danger>
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2}>
                <path d="M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </IconButton>
            <div className="mx-0.5 h-8 w-px bg-white/10" />
            <IconButton label="Open a PDF" onClick={() => pdfInput.current?.click()}>
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2}>
                <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" strokeLinejoin="round" />
                <path d="M14 3v5h5M9 13h6M9 17h4" strokeLinecap="round" />
              </svg>
            </IconButton>
            <IconButton label="Add slide image" onClick={() => imageInput.current?.click()}>
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2}>
                <rect x="3" y="4" width="18" height="16" rx="2" />
                <circle cx="8.5" cy="9.5" r="1.5" />
                <path d="m4 17 5-5 4 4 3-3 4 4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </IconButton>
            <IconButton label="Export slide as PNG" onClick={onExport} disabled={exporting}>
              {exporting ? (
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
              ) : (
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2}>
                  <path d="M12 3v12m0 0 4-4m-4 4-4-4" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" strokeLinecap="round" />
                </svg>
              )}
            </IconButton>
            {tracking ? (
              <IconButton label="Stop camera" onClick={onStop}>
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2}>
                  <rect x="3" y="6" width="13" height="12" rx="2" />
                  <path d="m16 10 5-3v10l-5-3" strokeLinejoin="round" />
                  <path d="m3 3 18 18" strokeLinecap="round" />
                </svg>
              </IconButton>
            ) : (
              <IconButton label="Start camera" onClick={onStart} disabled={starting}>
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2}>
                  <rect x="3" y="6" width="13" height="12" rx="2" />
                  <path d="m16 10 5-3v10l-5-3" strokeLinejoin="round" />
                </svg>
              </IconButton>
            )}
          </div>
          <p className="hidden max-w-md font-mono text-[9px] leading-relaxed tracking-wide text-white/25 md:block">
            Space / → next slide · ← previous · drag to draw with a mouse ·{' '}
            {deckIsDemo ? 'built-in demo deck' : 'uploaded deck'} · nothing leaves this machine
          </p>
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={onPrev}
            aria-label="Previous slide"
            className="glass hidden h-12 w-12 place-items-center rounded-xl text-white/60 transition-colors hover:text-white sm:grid"
          >
            ←
          </button>
          <button
            type="button"
            onClick={onNext}
            aria-label="Next slide"
            className="glass hidden h-12 w-12 place-items-center rounded-xl text-white/60 transition-colors hover:text-white sm:grid"
          >
            →
          </button>
        </div>
      </footer>

      <input
        ref={pdfInput}
        type="file"
        accept="application/pdf"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0]
          if (file) onPdf(file)
          event.target.value = ''
        }}
      />
      <input
        ref={imageInput}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(event) => {
          const files = Array.from(event.target.files ?? [])
          for (const file of files) onImage(file)
          event.target.value = ''
        }}
      />
    </div>
  )
}
