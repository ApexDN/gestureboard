import { useEffect, useRef } from 'react'
import type { PDFDocumentProxy } from 'pdfjs-dist'

interface PdfBackgroundProps {
  doc: PDFDocumentProxy
  page: number
}

export function PdfBackground({ doc, page }: PdfBackgroundProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    let cancelled = false
    const canvas = canvasRef.current
    if (!canvas) return

    void (async () => {
      try {
        const { renderPdfPage } = await import('../lib/pdf')
        const target = Math.min(2200, Math.max(1200, window.innerWidth * 1.6))
        await renderPdfPage(doc, page, canvas, target)
        if (cancelled) return
        canvas.style.opacity = '1'
      } catch (error) {
        console.error('[GestureBoard] PDF page render failed', error)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [doc, page])

  return (
    <div className="flex h-full w-full items-center justify-center p-[3vh]">
      <canvas
        ref={canvasRef}
        className="max-h-full max-w-full rounded-lg opacity-0 shadow-[0_30px_120px_rgba(0,0,0,0.6)] transition-opacity duration-300"
        style={{ objectFit: 'contain' }}
      />
    </div>
  )
}
