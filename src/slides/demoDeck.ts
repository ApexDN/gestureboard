import type { DemoSlide } from './types'

export const demoDeck: DemoSlide[] = [
  {
    kind: 'demo',
    id: 'demo-hero',
    eyebrow: 'GestureBoard',
    title: 'Draw in the air.',
    subtitle:
      'Your webcam becomes the input device. Hand tracking runs entirely in the browser - no uploads, no server, no stylus.',
    accent: '#7c5cff',
  },
  {
    kind: 'demo',
    id: 'demo-gestures',
    eyebrow: 'The vocabulary',
    title: 'Five gestures, zero hardware.',
    bullets: [
      'Point one finger - put ink on the slide',
      'Pinch - cycle the brush colour',
      'Open palm - erase',
      'Swipe with an open palm - change slide',
      'Two fingers - laser-pointer hover, no ink',
    ],
    accent: '#22d3ee',
  },
  {
    kind: 'demo',
    id: 'demo-tech',
    eyebrow: 'Under the hood',
    title: '21 keypoints at 60fps.',
    bullets: [
      'MediaPipe HandLandmarker, GPU delegate via WebAssembly',
      'One Euro filtering turns shaky landmarks into smooth ink',
      'Dual canvas: committed strokes never re-render',
      'Everything stays on this machine',
    ],
    accent: '#f472b6',
  },
  {
    kind: 'demo',
    id: 'demo-cta',
    eyebrow: 'Your turn',
    title: 'Try it now.',
    subtitle:
      'Use the arrow keys or swipe to move slides. Annotate this deck, then export the result as a PNG.',
    accent: '#34d399',
  },
]
