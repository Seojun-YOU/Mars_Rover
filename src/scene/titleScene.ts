// 타이틀 화면의 배경: 큰 행성이 걸린 하늘 아래의 지표와 떠 있는 rover
import { Color, Fog, PerspectiveCamera, Scene, Vector3 } from 'three'
import {
  HAZE,
  addLights,
  axis,
  createDecorRocks,
  createSky,
  createTerrain,
  fbm,
  hash,
  smoothstep,
  type Boulder,
} from './environment'
import { FRAME, fitCamera } from './layout'
import { createRover } from './rover'
import { createStage } from './stage'

const HORIZON = 450 // 틀 기준 y (px). 설명과 버튼 아래다
const ROVER = { x: -1.45, z: -5.4 }

function height(x: number, z: number) {
  const far = -z
  const flat = smoothstep(0.7, 2.2, Math.hypot(x - ROVER.x, z - ROVER.z)) // rover 아래는 평평하다
  const ripple = (fbm(x * 0.55, z * 0.55) - 0.5) * 0.35 * flat
  const hills = smoothstep(8, 28, far) * (fbm(x * 0.1 + 3, z * 0.1) - 0.46) * 4
  const valley = 0.45 + 0.55 * smoothstep(5, 28, Math.abs(x)) // 가운데는 낮은 골짜기
  const mountains = smoothstep(32, 62, far) * smoothstep(0.35, 0.75, fbm(x * 0.07 + 9, z * 0.07)) * 7 * valley
  return ripple + hills + mountains
}

const soil = new Color('#A4512F')
const dark = new Color('#612E23')
const pale = new Color('#C67A4B')

function color(x: number, z: number) {
  return soil
    .clone()
    .lerp(dark, smoothstep(0.45, 0.72, fbm(x * 0.3, z * 0.3 + 20)))
    .lerp(pale, smoothstep(0.52, 0.78, fbm(x * 0.35 + 40, z * 0.9)) * 0.6)
    .multiplyScalar(0.88 + 0.24 * fbm(x * 1.7, z * 1.7))
}

function boulders() {
  // 앞쪽의 눈에 띄는 바위
  const found: Boulder[] = [
    { x: 2.7, y: 0.1, z: -4.3, size: 0.42 },
    { x: 4.4, y: 0.25, z: -6.8, size: 0.75 },
    { x: -5.2, y: 0.25, z: -8.5, size: 0.8 },
  ]
  for (let i = 0; i < 700; i++) {
    const big = i % 10 === 0
    const x = (hash(i, 1) - 0.5) * (big ? 56 : 26)
    const z = big ? -9 - hash(i, 2) * 34 : -1.8 - hash(i, 2) ** 1.5 * 22
    const size = big ? 0.2 + hash(i, 3) ** 2 * 0.9 : 0.025 + hash(i, 4) ** 3 * 0.16
    if (Math.hypot(x - ROVER.x, z - ROVER.z) > 1.1) found.push({ x, y: height(x, z) + size * 0.15, z, size })
  }
  return found
}

// WebGL을 초기화할 수 없으면 예외를 던진다
export function createTitleScene(container: HTMLElement) {
  const scene = new Scene()
  scene.fog = new Fog(HAZE, 12, 88)
  // 수평을 보는 카메라의 중심을 지평선 높이로 내린다
  const camera = new PerspectiveCamera(40, FRAME.width / FRAME.height, 0.1, 200)
  camera.position.set(0, 1.2, 0)
  camera.updateMatrixWorld()
  fitCamera(camera, FRAME.width, FRAME.height, [0, HORIZON - FRAME.height / 2])

  const rover = createRover({ scale: [1.14, 1.14, 1.14], shadow: [0.87, 0.98], shadowOffset: 0.13 })
  rover.place([ROVER.x, 0, ROVER.z], -2.2) // 앞이 오른쪽 앞을 향한다
  rover.object.scale.setScalar(1.4)
  const stage = createStage(container, scene, camera, createSky(HORIZON, new Vector3(1226, 188, 228)), rover.hover)

  addLights(scene, [0, 0, -12], [-10, 5, 3], 18)
  scene.add(
    createTerrain(axis(-75, 75, -12, 12, 0.2, 1.3), axis(-95, 4, -15, 1, 0.2, 1.3), height, color),
    ...createDecorRocks(boulders()),
    rover.object,
  )
  stage.refresh()

  return { dispose: stage.dispose }
}
