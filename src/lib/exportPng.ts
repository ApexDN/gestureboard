import type { PDFDocumentProxy } from 'pdfjs-dist'
import { drawStrokes } from '../canvas/renderer'
import type { Stroke } from '../canvas/strokeStore'
import type { Slide } from '../slides/types'

const WIDTH = 1920
const HEIGHT = 1080

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines = 4,
): number {
  const words = text.split(/\s+/)
  let line = ''
  let lines = 0
  let cursorY = y
  for (const word of words) {
    const test = line ? `${line} ${word}` : word
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, cursorY)
      line = word
      cursorY += lineHeight
      lines += 1
      if (lines >= maxLines) return cursorY
    } else {
      line = test
    }
  }
  if (line) {
    ctx.fillText(line, x, cursorY)
    cursorY += lineHeight
  }
  return cursorY
}

function drawDemoBackground(ctx: CanvasRenderingContext2D, slide: Extract<Slide, { kind: 'demo' }>): void {
  const gradient = ctx.createLinearGradient(0, 0, WIDTH, HEIGHT)
  gradient.addColorStop(0, '#06070d')
  gradient.addColorStop(1, '#0b0d1a')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, WIDTH, HEIGHT)

  ctx.strokeStyle = 'rgba(124, 92, 255, 0.09)'
  ctx.lineWidth = 1
  for (let x = 0; x < WIDTH; x += 72) {
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.lineTo(x, HEIGHT)
    ctx.stroke()
  }
  for (let y = 0; y < HEIGHT; y += 72) {
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(WIDTH, y)
    ctx.stroke()
  }

  const glow = ctx.createRadialGradient(260, 540, 0, 260, 540, 620)
  glow.addColorStop(0, `${slide.accent}55`)
  glow.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, WIDTH, HEIGHT)

  const left = 150
  let y = 400

  if (slide.eyebrow) {
    ctx.fillStyle = slide.accent
    ctx.font = '600 22px "JetBrains Mono", monospace'
    ctx.letterSpacing = '7px'
    ctx.fillText(slide.eyebrow.toUpperCase(), left, y)
    ctx.letterSpacing = '0px'
    y += 70
  }

  ctx.fillStyle = '#ffffff'
  ctx.font = '700 104px "Space Grotesk", sans-serif'
  y = wrapText(ctx, slide.title, left, y + 40, 1500, 112, 2) + 24

  if (slide.subtitle) {
    ctx.fillStyle = 'rgba(255,255,255,0.58)'
    ctx.font = '400 34px "Space Grotesk", sans-serif'
    y = wrapText(ctx, slide.subtitle, left, y + 20, 1320, 46, 3) + 20
  }

  if (slide.bullets) {
    ctx.font = '400 30px "Space Grotesk", sans-serif'
    for (const bullet of slide.bullets) {
      ctx.fillStyle = slide.accent
      ctx.beginPath()
      ctx.arc(left + 7, y - 9, 6, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = 'rgba(255,255,255,0.72)'
      ctx.fillText(bullet, left + 34, y)
      y += 54
    }
  }
}

async function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('Could not load slide image'))
    image.src = url
  })
}

function drawContained(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  sourceWidth: number,
  sourceHeight: number,
): void {
  const scale = Math.min(WIDTH / sourceWidth, HEIGHT / sourceHeight)
  const w = sourceWidth * scale
  const h = sourceHeight * scale
  ctx.fillStyle = '#06070d'
  ctx.fillRect(0, 0, WIDTH, HEIGHT)
  ctx.drawImage(source, (WIDTH - w) / 2, (HEIGHT - h) / 2, w, h)
}

export async function exportSlidePng(
  slide: Slide,
  pdfDoc: PDFDocumentProxy | null,
  strokes: Stroke[],
  slideNumber: number,
): Promise<void> {
  await document.fonts.ready

  const canvas = document.createElement('canvas')
  canvas.width = WIDTH
  canvas.height = HEIGHT
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  if (slide.kind === 'demo') {
    drawDemoBackground(ctx, slide)
  } else if (slide.kind === 'pdf' && pdfDoc) {
    const { renderPdfPage } = await import('./pdf')
    const pageCanvas = document.createElement('canvas')
    await renderPdfPage(pdfDoc, slide.page, pageCanvas, WIDTH)
    drawContained(ctx, pageCanvas, pageCanvas.width, pageCanvas.height)
  } else if (slide.kind === 'image') {
    const image = await loadImage(slide.url)
    drawContained(ctx, image, image.naturalWidth, image.naturalHeight)
  }

  drawStrokes(ctx, strokes, WIDTH, HEIGHT)

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
  if (!blob) return

  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `gestureboard-slide-${slideNumber}.png`
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 4000)
}
