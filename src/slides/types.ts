export interface DemoSlide {
  kind: 'demo'
  id: string
  eyebrow?: string
  title: string
  subtitle?: string
  bullets?: string[]
  accent: string
}

export interface PdfSlide {
  kind: 'pdf'
  id: string
  page: number
  pageCount: number
  title: string
}

export interface ImageSlide {
  kind: 'image'
  id: string
  title: string
  url: string
}

export type Slide = DemoSlide | PdfSlide | ImageSlide
