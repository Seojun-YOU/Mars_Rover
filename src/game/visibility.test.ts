import { expect, test } from 'vitest'
import { applyCommand } from './command'
import { MAP, type Cell } from './map'
import { createState } from './state'
import { visibleCells } from './visibility'

const keys = (cells: Cell[]) => cells.map(({ x, y }) => `${x},${y}`).sort()

test('AC7.1 시작 시 x, y가 모두 0~2인 칸만 공개된다', () => {
  expect(keys(createState(MAP).revealed)).toEqual([
    '0,0', '0,1', '0,2', '1,0', '1,1', '1,2', '2,0', '2,1', '2,2',
  ])
})

test('시야는 중심에서 x, y 차이가 각각 2 이하인 5 x 5 범위다', () => {
  const cells = visibleCells(MAP, { x: 5, y: 5 })

  expect(cells).toHaveLength(25)
  for (const { x, y } of cells) {
    expect(Math.abs(x - 5)).toBeLessThanOrEqual(2)
    expect(Math.abs(y - 5)).toBeLessThanOrEqual(2)
  }
})

test('시야는 지도 밖의 칸을 포함하지 않는다', () => {
  expect(keys(visibleCells(MAP, { x: 9, y: 9 }))).toEqual([
    '7,7', '7,8', '7,9', '8,7', '8,8', '8,9', '9,7', '9,8', '9,9',
  ])
})

test('시야는 모든 중심 칸에서 지도 안의 칸만, 빠짐과 중복 없이 포함한다', () => {
  const all = Array.from({ length: 100 }, (_, i) => ({ x: i % 10, y: Math.floor(i / 10) }))

  for (const center of all) {
    const expected = all.filter(({ x, y }) => Math.abs(x - center.x) <= 2 && Math.abs(y - center.y) <= 2)
    const actual = keys(visibleCells(MAP, center))

    expect(actual).toEqual(keys(expected))
    expect(new Set(actual).size).toBe(actual.length)
  }
})

test('바위 뒤의 칸도 공개한다 (가림 계산 없음)', () => {
  const walled = { ...MAP, rocks: [{ x: 0, y: 1 }, { x: 1, y: 0 }, { x: 1, y: 1 }] }

  expect(keys(createState(walled).revealed)).toEqual(keys(createState({ ...MAP, rocks: [] }).revealed))
})

test('지도가 시야보다 작으면 지도 안의 칸만 공개한다', () => {
  const tiny = { ...MAP, size: 1, rocks: [], samples: [] }

  expect(visibleCells(tiny, { x: 0, y: 0 })).toEqual([{ x: 0, y: 0 }])
})

test('AC7.2 W 한 번 후 y=3 줄의 x=0~2가 추가로 공개되고 기존 공개 칸은 유지된다', () => {
  const start = createState(MAP)
  const moved = applyCommand(MAP, start, 'W').state

  expect(keys(moved.revealed)).toEqual([...keys(start.revealed), '0,3', '1,3', '2,3'].sort())
})

test('AC7.2 공개는 누적되어 되돌아와도 지나온 곳이 유지되고 중복이 없다', () => {
  let state = createState(MAP)
  for (const command of ['W', 'D', 'D', 'W'] as const) state = applyCommand(MAP, state, command).state

  expect(keys(state.revealed)).toEqual(keys([...createState(MAP).revealed, { x: 0, y: 3 }, { x: 1, y: 3 }, { x: 2, y: 3 }]))
})

test.each([
  ['N', ['3,8', '4,8', '5,8', '6,8', '7,8']],
  ['E', ['8,3', '8,4', '8,5', '8,6', '8,7']],
  ['S', ['3,2', '4,2', '5,2', '6,2', '7,2']],
  ['W', ['2,3', '2,4', '2,5', '2,6', '2,7']],
] as const)('AC7.2 %s로 전진하면 그쪽의 새 줄 5칸만 추가로 공개된다', (direction, added) => {
  const open = { ...MAP, rocks: [], start: { x: 5, y: 5 }, direction }
  const start = createState(open)
  const moved = applyCommand(open, start, 'W').state

  expect(keys(moved.revealed)).toEqual([...keys(start.revealed), ...added].sort())
})

test('실패한 W는 새 칸을 공개하지 않는다 (바위, 지도 밖)', () => {
  const walled = { ...MAP, rocks: [{ x: 0, y: 1 }] }
  const blocked = createState(walled)
  const edge = { ...createState(MAP), direction: 'W' as const }

  expect(applyCommand(walled, blocked, 'W').state.revealed).toEqual(blocked.revealed)
  expect(applyCommand(MAP, edge, 'W').state.revealed).toEqual(edge.revealed)
})

test('실제 지도를 임의로 돌아다녀도 지도 안, 바위 밖이며 공개는 지나온 시야의 합집합이다', () => {
  let seed = 1
  const random = () => (seed = (seed * 48271) % 2147483647)
  let state = createState(MAP)
  const expected = new Set(keys(visibleCells(MAP, MAP.start)))
  let cost = 0

  for (let i = 0; i < 2000; i++) {
    const command = (['W', 'W', 'A', 'D'] as const)[random() % 4]
    const result = applyCommand(MAP, state, command)
    if (!result.failure) cost += command === 'W' ? 2 : 1
    state = result.state
    for (const key of keys(visibleCells(MAP, state.position))) expected.add(key)

    const { x, y } = state.position
    expect(x >= 0 && x < 10 && y >= 0 && y < 10).toBe(true)
    expect(MAP.rocks.some((rock) => rock.x === x && rock.y === y)).toBe(false)
  }

  expect(keys(state.revealed)).toEqual([...expected].sort())
  expect(state.fuel).toBe(100 - cost)
})
