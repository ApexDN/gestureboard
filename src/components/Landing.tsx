interface LandingProps {
  onStart: () => void
  starting: boolean
  error: string | null
}

const GESTURES = [
  { icon: '☝️', name: 'Draw', detail: 'Index finger up' },
  { icon: '🤏', name: 'Colour', detail: 'Pinch thumb + index' },
  { icon: '🖐', name: 'Erase', detail: 'Open palm' },
  { icon: '👋', name: 'Slides', detail: 'Swipe open palm' },
  { icon: '✌️', name: 'Laser', detail: 'Two fingers up' },
]

export function Landing({ onStart, starting, error }: LandingProps) {
  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center overflow-y-auto bg-[#06070d] p-6">
      <div className="pointer-events-none absolute inset-0 grid-bg opacity-70" />
      <div className="pointer-events-none absolute left-1/2 top-1/3 h-[60vh] w-[60vh] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#7c5cff] opacity-[0.16] blur-[130px]" />
      <div className="pointer-events-none absolute right-[12%] bottom-[8%] h-[36vh] w-[36vh] rounded-full bg-[#22d3ee] opacity-[0.12] blur-[120px]" />

      <div className="relative z-10 w-full max-w-3xl py-10 text-center">
        <div className="mx-auto mb-7 flex w-fit items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-4 py-1.5">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
          <span className="font-mono text-[10px] uppercase tracking-[0.28em] text-white/50">
            Runs locally · 100% in-browser
          </span>
        </div>

        <h1 className="text-balance text-[clamp(3rem,9vw,6.5rem)] font-bold leading-[0.92] tracking-[-0.05em]">
          Draw in the{' '}
          <span className="bg-gradient-to-r from-[#a78bfa] via-[#22d3ee] to-[#f472b6] bg-clip-text text-transparent">
            air
          </span>
          .
        </h1>

        <p className="mx-auto mt-6 max-w-xl text-pretty text-base leading-relaxed text-white/50">
          Your webcam becomes a pen. Real-time hand tracking, a live slide deck and an
          air-drawing canvas — no stylus, no plugin, no uploads.
        </p>

        <div className="mt-9 flex flex-col items-center gap-3">
          <button
            type="button"
            onClick={onStart}
            disabled={starting}
            className="group relative inline-flex items-center gap-3 overflow-hidden rounded-2xl bg-gradient-to-r from-[#7c5cff] to-[#22d3ee] px-8 py-4 text-base font-semibold text-[#06070d] shadow-[0_10px_50px_rgba(124,92,255,0.45)] transition-transform duration-200 hover:scale-[1.02] disabled:opacity-60"
          >
            {starting ? (
              <>
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#06070d]/30 border-t-[#06070d]" />
                Warming up the model…
              </>
            ) : (
              <>
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2.2}>
                  <rect x="3" y="6" width="13" height="12" rx="2" />
                  <path d="m16 10 5-3v10l-5-3" strokeLinejoin="round" />
                </svg>
                Enable camera &amp; start
              </>
            )}
          </button>
          <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-white/30">
            No mouse needed — but you can always drag to draw
          </p>
        </div>

        {error && (
          <div className="mx-auto mt-6 max-w-lg rounded-2xl border border-red-400/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">
            {error}
          </div>
        )}

        <div className="mt-12 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
          {GESTURES.map((gesture) => (
            <div
              key={gesture.name}
              className="glass flex flex-col items-center gap-1.5 rounded-2xl px-3 py-4"
            >
              <span className="text-2xl">{gesture.icon}</span>
              <span className="text-xs font-semibold text-white/85">{gesture.name}</span>
              <span className="text-center font-mono text-[9px] leading-tight tracking-wide text-white/35">
                {gesture.detail}
              </span>
            </div>
          ))}
        </div>

        <p className="mx-auto mt-8 max-w-lg font-mono text-[10px] leading-relaxed tracking-wide text-white/25">
          Frames are processed on-device by MediaPipe. Nothing is recorded, stored or sent
          anywhere. Best in Chrome or Edge with decent front lighting.
        </p>
      </div>
    </div>
  )
}
