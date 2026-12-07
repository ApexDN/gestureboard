/**
 * Synthetic-landmark self test for the gesture classifier.
 *
 * No webcam or model needed: we build a fake 21-point hand and assert the
 * classifier turns it into the right gesture. Run with `npm run test:gestures`.
 */
import { GestureClassifier } from './.tmp/gestureClassifier.js'

const P = (x, y) => ({ x, y, z: 0 })

function hand({ index = false, middle = false, ring = false, pinky = false, thumb = false, shiftX = 0, thumbToIndex = false }) {
  const dx = shiftX
  const lm = new Array(21)
  lm[0] = P(0.5 + dx, 0.9)
  lm[1] = P(0.42 + dx, 0.86)
  lm[2] = P(0.36 + dx, 0.82)
  lm[3] = P(0.32 + dx, 0.78)
  lm[4] = thumb ? P(0.24 + dx, 0.73) : P(0.4 + dx, 0.84)

  const setFinger = (i, extended, mcp, pip) => {
    lm[i] = P(mcp[0] + dx, mcp[1])
    lm[i + 1] = P(pip[0] + dx, pip[1])
    lm[i + 2] = P(pip[0] + dx, pip[1] - 0.06)
    lm[i + 3] = extended ? P(pip[0] + dx, pip[1] - 0.14) : P(mcp[0] + dx, mcp[1] - 0.04)
  }
  setFinger(5, index, [0.47, 0.76], [0.46, 0.64])
  setFinger(9, middle, [0.5, 0.75], [0.5, 0.62])
  setFinger(13, ring, [0.54, 0.76], [0.55, 0.65])
  setFinger(17, pinky, [0.58, 0.78], [0.6, 0.69])

  if (thumbToIndex) lm[4] = P(lm[8].x, lm[8].y)
  return lm
}

const palm = (extra = {}) => hand({ index: true, middle: true, ring: true, pinky: true, thumb: true, ...extra })
const point = () => hand({ index: true, thumb: false })

const results = []
const ok = (name, pass, extra = '') => {
  results.push(pass)
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${extra ? `  (${extra})` : ''}`)
}

// Pointing one finger draws, and the x axis is mirrored for the user.
{
  const c = new GestureClassifier()
  const r = c.classify(point(), 1000)
  ok('index only => DRAW', r.gesture === 'DRAW', r.gesture)
  ok('point is mirrored', r.point && Math.abs(r.point.x - 0.54) < 0.02)
}

// Open palm erases, but only after a few confirmation frames.
{
  const c = new GestureClassifier()
  c.classify(palm(), 2000)
  const r = c.classify(palm(), 2016)
  ok('palm needs 3 frames', r.gesture !== 'ERASE', r.gesture)
  ok('open palm => ERASE', c.classify(palm(), 2032).gesture === 'ERASE')
}

// A fast palm sweep changes slide, and mirrored right maps to "next".
{
  const c = new GestureClassifier()
  for (let i = 0; i < 3; i += 1) c.classify(palm(), 3000 + i * 16)
  let dir = 0
  for (let i = 1; i <= 6; i += 1) {
    const r = c.classify(palm({ shiftX: -i * 0.04 }), 3048 + i * 30)
    if (r.swipeDir !== 0) dir = r.swipeDir
  }
  ok('palm swipe fires', dir !== 0, `dir=${dir}`)
  ok('screen-right swipe => next', dir === -1, `dir=${dir}`)
}

// Pinch is debounced, fires exactly once, and never on a single noisy frame.
{
  const c = new GestureClassifier()
  const pinch = hand({ index: true, thumb: true, thumbToIndex: true })
  const first = c.classify(pinch, 4000)
  ok('pinch waits for dwell', !first.pinchJustStarted && first.gesture !== 'PINCH', first.gesture)
  const second = c.classify(pinch, 4160)
  ok('pinch => PINCH after dwell', second.gesture === 'PINCH' && second.pinchJustStarted)
  ok('pinch does not re-fire', !c.classify(pinch, 4320).pinchJustStarted)
}

ok('no hand => NONE', new GestureClassifier().classify(null, 5000).gesture === 'NONE')

const passed = results.filter(Boolean).length
console.log(`\n${passed}/${results.length} passed`)
if (passed !== results.length) process.exit(1)
