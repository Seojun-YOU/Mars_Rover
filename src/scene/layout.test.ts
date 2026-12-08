import { PerspectiveCamera, Vector3 } from 'three'
import { expect, test } from 'vitest'
import { applyCommand } from '../game/command'
import { MAP, type Cell, type GameMap } from '../game/map'
import { createState, type GameState } from '../game/state'
import { HEADING, HOVER, axisLabels, fitCamera, hoverHeight, sceneObjects, toWorld } from './layout'

const testMap: GameMap = {
  size: 10,
  start: { x: 0, y: 0 },
  direction: 'N',
  rocks: [{ x: 1, y: 1 }, { x: 8, y: 8 }],
  samples: [{ x: 2, y: 0 }, { x: 9, y: 0 }],
}

test('AC2.3 격자 (x, y)는 three.js의 (x, 0, -y)다', () => {
  expect(toWorld({ x: 0, y: 0 })).toEqual([0, 0, 0])
  expect(toWorld({ x: 3, y: 7 })).toEqual([3, 0, -7])
})

test.each([
  ['N', { x: 0, y: 1 }],
  ['E', { x: 1, y: 0 }],
  ['S', { x: 0, y: -1 }],
  ['W', { x: -1, y: 0 }],
] as const)('AC2.3 %s의 회전값은 모델의 앞(-z)을 그 방향으로 돌린다', (direction, step: Cell) => {
  const front = new Vector3(0, 0, -1).applyAxisAngle(new Vector3(0, 1, 0), HEADING[direction])
  const [x, y, z] = toWorld(step)

  expect(front.x).toBeCloseTo(x)
  expect(front.y).toBeCloseTo(y)
  expect(front.z).toBeCloseTo(z)
})

test('AC2.3 rover는 게임 상태의 위치와 방향에 그린다', () => {
  const state: GameState = { ...createState(testMap), position: { x: 4, y: 6 }, direction: 'E' }

  expect(sceneObjects(testMap, state).rover).toEqual({ position: [4, 0, -6], rotation: HEADING.E })
})

test('AC7.3 공개되지 않은 칸의 바위와 샘플은 그릴 대상에 없다', () => {
  const { rocks, samples } = sceneObjects(testMap, createState(testMap))

  expect(rocks).toEqual([toWorld({ x: 1, y: 1 })])
  expect(samples).toEqual([toWorld({ x: 2, y: 0 })])
})

test('AC7.3 실제 지도의 시작 상태에서 보이는 것은 바위 (2,1)뿐이다', () => {
  const { rocks, samples } = sceneObjects(MAP, createState(MAP))

  expect(rocks).toEqual([[2, 0, -1]])
  expect(samples).toEqual([])
})

test('남아 있지 않은 샘플은 공개된 칸이어도 그리지 않는다', () => {
  const state: GameState = { ...createState(testMap), samples: [] }

  expect(sceneObjects(testMap, state).samples).toEqual([])
})

const unrevealedAtStart = Array.from({ length: 100 }, (_, i) => ({ x: i % 10, y: Math.floor(i / 10) }))
  .filter(({ x, y }) => x > 2 || y > 2)
  .map(toWorld)

test('AC7.1 먼지는 시작 시 공개한 9칸을 뺀 91칸에만 덮는다', () => {
  const { fog } = sceneObjects(MAP, createState(MAP))

  expect(fog).toHaveLength(91)
  expect(fog.map((point) => point.join(',')).sort()).toEqual(unrevealedAtStart.map((point) => point.join(',')).sort())
})

test('AC2.6, AC2.7 x 번호는 남쪽, y 번호는 서쪽 바깥, 북쪽 표시는 북쪽 바깥에 있다', () => {
  const labels = axisLabels(10)
  const south = labels.filter(({ position }) => position[2] > 0.5)
  const west = labels.filter(({ position }) => position[0] < -0.5)
  const north = labels.filter(({ position }) => position[2] < -9.5)
  const digits = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9']

  expect(labels).toHaveLength(21)
  expect(south.map(({ text }) => text)).toEqual(digits)
  expect(south.map(({ position }) => position[0])).toEqual(digits.map(Number))
  expect(west.map(({ text }) => text)).toEqual(digits)
  expect(west.map(({ position }) => 0 - position[2])).toEqual(digits.map(Number))
  expect(north.map(({ text }) => text)).toEqual(['▲ 북'])
})

// 카메라에 투영한 점의 화면 좌표(px)
function toScreen(camera: PerspectiveCamera, point: readonly [number, number, number], width = 1280, height = 720) {
  const { x, y } = new Vector3(...point).project(camera)
  return { x: ((x + 1) / 2) * width, y: ((1 - y) / 2) * height }
}

const mapPoints = [
  ...axisLabels(10).map(({ position }) => position),
  ...([[-0.5, 0, 0.5], [9.5, 0, 0.5], [-0.5, 0, -9.5], [9.5, 0, -9.5]] as const),
]

test.each([
  [1920, 1080],
  [2560, 1080],
  [1280, 900],
])('AC16.1 창이 %i x %i여도 가운데 1280x720 틀 안의 위치는 같다', (width, height) => {
  const make = () => {
    const camera = new PerspectiveCamera(50, 1280 / 720, 0.1, 200)
    camera.position.set(4, 12, 12)
    camera.lookAt(4, 0, -4)
    camera.updateMatrixWorld()
    fitCamera(camera, 1280, 720, [0, 70])
    return camera
  }
  const frame = make()
  const wide = make()
  fitCamera(wide, width, height)

  for (const point of mapPoints) {
    const expected = toScreen(frame, point)
    const actual = toScreen(wide, point, width, height)

    expect(actual.x - (width - 1280) / 2).toBeCloseTo(expected.x, 6)
    expect(actual.y - (height - 720) / 2).toBeCloseTo(expected.y, 6)
  }
})

test('AC2.9 부유 높이는 가운데에서 0.05칸 이하로 오르내리고 주기는 2~4초, 정지할 때는 가운데다', () => {
  const heights = Array.from({ length: 400 }, (_, i) => hoverHeight(i * 10))

  expect(HOVER.period).toBeGreaterThanOrEqual(2000)
  expect(HOVER.period).toBeLessThanOrEqual(4000)
  expect(Math.max(...heights) - HOVER.height).toBeLessThanOrEqual(0.05)
  expect(HOVER.height - Math.min(...heights)).toBeLessThanOrEqual(0.05)
  expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(0.04)
  expect(Math.min(...heights)).toBeGreaterThanOrEqual(0.25)
  expect(Math.max(...heights)).toBeLessThanOrEqual(0.5)
  expect(hoverHeight(HOVER.period + 123)).toBeCloseTo(hoverHeight(123))
  expect(hoverHeight(null)).toBe(HOVER.height)
})

const allCells = Array.from({ length: 100 }, (_, i) => ({ x: i % 10, y: Math.floor(i / 10) }))
const sortedKeys = (points: number[][]) => points.map((point) => point.join(',')).sort()

test('AC7.3 모든 칸에 바위와 샘플이 있어도 x, y가 0~2인 9칸의 것만 그린다', () => {
  const full: GameMap = { ...testMap, rocks: allCells, samples: allCells }
  const { rocks, samples } = sceneObjects(full, createState(full))
  const expected = sortedKeys(allCells.filter(({ x, y }) => x <= 2 && y <= 2).map(toWorld))

  expect(sortedKeys(rocks)).toEqual(expected)
  expect(sortedKeys(samples)).toEqual(expected)
})

test('AC7.3 공개된 칸이 없으면 바위와 샘플을 하나도 그리지 않고 모든 칸이 먼지다', () => {
  const { rocks, samples, fog } = sceneObjects(MAP, { ...createState(MAP), revealed: [] })

  expect(rocks).toEqual([])
  expect(samples).toEqual([])
  expect(fog).toHaveLength(100)
})

test('AC7.3 그릴 대상은 rover 주변이 아니라 공개된 칸 목록을 따른다 (누적 공개)', () => {
  const state: GameState = { ...createState(testMap), revealed: [{ x: 8, y: 8 }, { x: 9, y: 0 }] }
  const { rocks, samples } = sceneObjects(testMap, state)

  expect(rocks).toEqual([[8, 0, -8]])
  expect(samples).toEqual([[9, 0, 0]])
})

test.each(['N', 'E', 'S', 'W'] as const)('AC2.3 rover의 회전값은 상태의 방향 %s를 따른다', (direction) => {
  const state: GameState = { ...createState(testMap), position: { x: 9, y: 9 }, direction }

  expect(sceneObjects(testMap, state).rover).toEqual({ position: [9, 0, -9], rotation: HEADING[direction] })
})

test('그릴 대상을 계산해도 지도와 게임 상태는 바뀌지 않는다', () => {
  const state = createState(MAP)
  const before = structuredClone({ map: MAP, state })

  sceneObjects(MAP, state)

  expect({ map: MAP, state }).toEqual(before)
})

test('AC5.2 F로 채집한 샘플은 그릴 대상에 없고 다른 샘플은 남는다', () => {
  const map: GameMap = { ...testMap, samples: [{ x: 0, y: 0 }, { x: 2, y: 0 }] }
  const collected = applyCommand(map, createState(map), 'F').state

  expect(sceneObjects(map, collected).samples).toEqual([[2, 0, 0]])
})

test('shift를 한 번도 주지 않은 카메라는 틀의 가운데를 본다', () => {
  const camera = new PerspectiveCamera(50, 16 / 9)

  fitCamera(camera, 1280, 720)

  expect(camera.userData.shift).toEqual([0, 0])
  expect(camera.view).toMatchObject({ offsetX: -0, offsetY: -0 })
})
