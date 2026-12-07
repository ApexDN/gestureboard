import type { NormalizedLandmark } from '@mediapipe/tasks-vision'
import type { Gesture, Point } from './vision/gestureClassifier'

export interface FramePacket {
  gesture: Gesture
  point: Point | null
  landmarks: NormalizedLandmark[] | null
  scale: number
  confidence: number
  fps: number
  timestamp: number
  videoWidth: number
  videoHeight: number
}
