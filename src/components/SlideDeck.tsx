import type { PDFDocumentProxy } from 'pdfjs-dist'
import type { Slide } from '../slides/types'
import { PdfBackground } from './PdfBackground'

interface SlideDeckProps {
  slides: Slide[]
  index: number
  pdfDoc: PDFDocumentProxy | null
}

function DemoSlideView({ slide }: { slide: Extract<Slide, { kind: 'demo' }> }) {
  return (
    <div className="relative flex h-full w-full flex-col justify-center overflow-hidden px-[8vw]">
      <div
        className="pointer-events-none absolute -left-[10%] top-1/2 h-[70vh] w-[70vh] -translate-y-1/2 rounded-full opacity-[0.22] blur-[90px]"
        style={{ background: slide.accent }}
      />
      <div
        className="pointer-events-none absolute -right-[15%] -top-[20%] h-[50vh] w-[50vh] rounded-full opacity-[0.14] blur-[100px]"
        style={{ background: slide.accent }}
      />
      <div className="relative z-10 max-w-5xl animate-in">
        {slide.eyebrow && (
          <p
            className="mb-5 font-mono text-xs font-semibold uppercase tracking-[0.42em]"
            style={{ color: slide.accent }}
          >
            {slide.eyebrow}
          </p>
        )}
        <h1 className="text-[clamp(2.6rem,6.4vw,6.2rem)] font-bold leading-[0.98] tracking-[-0.04em] text-white">
          {slide.title}
        </h1>
        {slide.subtitle && (
          <p className="mt-7 max-w-3xl text-[clamp(1rem,1.5vw,1.45rem)] leading-relaxed text-white/55">
            {slide.subtitle}
          </p>
        )}
        {slide.bullets && (
          <ul className="mt-9 space-y-3.5">
            {slide.bullets.map((bullet) => (
              <li key={bullet} className="flex items-start gap-4 text-[clamp(0.95rem,1.35vw,1.3rem)] text-white/70">
                <span
                  className="mt-[0.55em] h-1.5 w-1.5 shrink-0 rounded-full"
                  style={{ background: slide.accent, boxShadow: `0 0 12px ${slide.accent}` }}
                />
                {bullet}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

export function SlideDeck({ slides, index, pdfDoc }: SlideDeckProps) {
  const slide = slides[index]
  if (!slide) return null

  return (
    <div className="absolute inset-0 z-10 overflow-hidden bg-[#06070d]">
      <div className="absolute inset-0 grid-bg opacity-60" />
      <div key={slide.id} className="relative h-full w-full animate-in">
        {slide.kind === 'demo' && <DemoSlideView slide={slide} />}
        {slide.kind === 'pdf' && pdfDoc && <PdfBackground doc={pdfDoc} page={slide.page} />}
        {slide.kind === 'image' && (
          <div className="flex h-full w-full items-center justify-center p-[3vh]">
            <img
              src={slide.url}
              alt={slide.title}
              className="max-h-full max-w-full rounded-lg object-contain shadow-[0_30px_120px_rgba(0,0,0,0.6)]"
            />
          </div>
        )}
      </div>
    </div>
  )
}
