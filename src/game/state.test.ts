import { expect, test } from 'vitest'
import { MAP } from './map'
import { createState } from './state'

// visibleCells를 쓰지 않고 기대하는 칸을 직접 만든다
const cells = (xs: number[], ys: number[]) => expect.arrayContaining(xs.flatMap((x) => ys.map((y) => ({ x, y }))))

test('AC1.1 시작 상태를 두 번 만들면 같다', () => {
  expect(createState(MAP)).toEqual(createState(MAP))
})

test('AC1.2 바위, 샘플, 시작 위치는 겹치지 않는다', () => {
  const cells = [MAP.start, ...MAP.rocks, ...MAP.samples].map(({ x, y }) => `${x},${y}`)

  expect(new Set(cells).size).toBe(cells.length)
})

test('AC1.4 지도는 spec 4장의 배치와 같다', () => {
  const keys = (cells: { x: number; y: number }[]) => cells.map(({ x, y }) => `${x},${y}`)

  expect(MAP.size).toBe(10)
  expect(MAP.start).toEqual({ x: 0, y: 0 })
  expect(MAP.direction).toBe('N')
  expect(keys(MAP.samples)).toEqual(['0,4', '3,8', '7,7', '8,3', '6,2'])
  expect(keys(MAP.rocks)).toEqual(['4,0', '2,1', '3,3', '5,3', '4,5', '9,5', '2,6', '5,6', '8,6', '6,9'])
})

test('AC6.1 시작 상태는 지도의 시작 위치와 방향, fuel 100, 모든 샘플이다', () => {
  expect(createState(MAP)).toEqual({
    position: MAP.start,
    direction: MAP.direction,
    fuel: 100,
    samples: MAP.samples,
    revealed: cells([0, 1, 2], [0, 1, 2]),
  })
})

test('AC1.1 시작 상태를 만들어도 지도는 바뀌지 않고, 다시 만든 상태는 처음과 같다', () => {
  const mapBefore = structuredClone(MAP)
  const first = structuredClone(createState(MAP))

  expect(createState(MAP)).toEqual(first)
  expect(MAP).toEqual(mapBefore)
})

test('AC1.2 바위 10개, 샘플 5개, 시작 위치는 모두 10 x 10 지도 안의 정수 칸이다', () => {
  expect(MAP.rocks).toHaveLength(10)
  expect(MAP.samples).toHaveLength(5)
  for (const { x, y } of [MAP.start, ...MAP.rocks, ...MAP.samples]) {
    for (const value of [x, y]) {
      expect(Number.isInteger(value)).toBe(true)
      expect(value).toBeGreaterThanOrEqual(0)
      expect(value).toBeLessThanOrEqual(9)
    }
  }
})

test('AC6.1 시작 상태는 인자로 받은 지도에서 만들고 fuel은 100이다', () => {
  const map = { size: 10, start: { x: 7, y: 9 }, direction: 'W' as const, rocks: [], samples: [{ x: 1, y: 1 }] }

  expect(createState(map)).toEqual({
    position: { x: 7, y: 9 },
    direction: 'W',
    fuel: 100,
    samples: [{ x: 1, y: 1 }],
    revealed: cells([5, 6, 7, 8, 9], [7, 8, 9]),
  })
})

test('AC6.1 시작 상태를 직접 바꿔도 지도는 그대로다', () => {
  const before = structuredClone(MAP)
  const state = createState(MAP)

  state.position.x = 9
  state.samples[0].x = 9
  state.samples.pop()

  expect(MAP).toEqual(before)
})

test('AC6.1 시작 시야에는 위의 칸 말고 다른 칸이 없다', () => {
  expect(createState(MAP).revealed).toHaveLength(9)
})
