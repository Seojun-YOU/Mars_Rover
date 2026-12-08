import { expect, test } from 'vitest'
import { applyCommand } from './command'
import type { GameMap } from './map'
import { createState } from './state'

const map: GameMap = { size: 10, start: { x: 0, y: 0 }, direction: 'N', rocks: [], samples: [{ x: 5, y: 5 }] }
const start = createState(map)

test('AC4.2 D 후 동향, 이어서 A 후 북향이며 위치는 그대로다', () => {
  const right = applyCommand(map, start, 'D').state
  const left = applyCommand(map, right, 'A').state

  expect(right.direction).toBe('E')
  expect(left.direction).toBe('N')
  expect(right.position).toEqual({ x: 0, y: 0 })
  expect(left.position).toEqual({ x: 0, y: 0 })
})

test.each([
  ['D', ['E', 'S', 'W', 'N']],
  ['A', ['W', 'S', 'E', 'N']],
] as const)('AC4.2 %s를 네 번 실행하면 90도씩 한 바퀴 돈다', (command, directions) => {
  let state = start
  for (const direction of directions) {
    state = applyCommand(map, state, command).state
    expect(state.direction).toBe(direction)
  }
})

test.each(['A', 'D'] as const)('AC6.2 %s는 fuel을 1 소비하고 실패하지 않는다', (command) => {
  const result = applyCommand(map, start, command)

  expect(result.state.fuel).toBe(99)
  expect(result.failure).toBeUndefined()
})

test('명령을 적용해도 이전 상태는 바뀌지 않는다', () => {
  const before = structuredClone(start)

  applyCommand(map, start, 'D')

  expect(start).toEqual(before)
})

test.each([
  ['N', 'D', 'E'],
  ['E', 'D', 'S'],
  ['S', 'D', 'W'],
  ['W', 'D', 'N'],
  ['N', 'A', 'W'],
  ['W', 'A', 'S'],
  ['S', 'A', 'E'],
  ['E', 'A', 'N'],
] as const)('AC4.2, AC6.2 %s에서 %s는 %s가 되고 방향과 fuel만 바뀐다', (from, command, to) => {
  const before = { ...start, position: { x: 9, y: 9 }, direction: from, fuel: 57 }

  expect(applyCommand(map, before, command).state).toEqual({ ...before, direction: to, fuel: 56 })
})

test.each([3, 1])('회전은 실패 사유가 없다: fuel %i에서도 1만 소비한다 (spec 3.2)', (fuel) => {
  const result = applyCommand(map, { ...start, fuel }, 'A')

  expect(result.state.fuel).toBe(fuel - 1)
  expect(result.failure).toBeUndefined()
})

test('AC4.1, AC6.2 W는 바라보는 북쪽으로 1칸 전진하고 fuel을 2 소비한다', () => {
  const result = applyCommand(map, start, 'W')

  expect(result.state.position).toEqual({ x: 0, y: 1 })
  expect(result.state.direction).toBe('N')
  expect(result.state.fuel).toBe(98)
  expect(result.failure).toBeUndefined()
})

test.each([
  ['N', { x: 5, y: 6 }],
  ['E', { x: 6, y: 5 }],
  ['S', { x: 5, y: 4 }],
  ['W', { x: 4, y: 5 }],
] as const)('AC4.1 %s를 바라보고 W를 실행하면 그 방향의 칸으로 간다', (direction, position) => {
  const result = applyCommand(map, { ...start, position: { x: 5, y: 5 }, direction }, 'W')

  expect(result.state.position).toEqual(position)
  expect(result.state.direction).toBe(direction)
})

test('AC4.4, AC6.2 WDDW는 (0,0) 남향, fuel 94다', () => {
  let state = start
  for (const command of ['W', 'D', 'D', 'W'] as const) state = applyCommand(map, state, command).state

  expect([state.position, state.direction, state.fuel]).toEqual([{ x: 0, y: 0 }, 'S', 94])
})

test.each([
  ['N', { x: 3, y: 9 }],
  ['E', { x: 9, y: 3 }],
  ['S', { x: 3, y: 0 }],
  ['W', { x: 0, y: 3 }],
] as const)('AC4.3, AC6.3 %s쪽 지도 밖으로의 W는 실패하고 상태가 그대로다', (direction, position) => {
  const before = { ...start, position, direction }
  const result = applyCommand(map, before, 'W')

  expect(result.failure).toBe('지도 밖')
  expect(result.state).toEqual(before)
})

test('AC4.3, AC6.3 바위 칸으로의 W는 실패하고 상태가 그대로다', () => {
  const rocky = { ...map, rocks: [{ x: 0, y: 1 }] }
  const result = applyCommand(rocky, createState(rocky), 'W')

  expect(result.failure).toBe('바위')
  expect(result.state).toEqual(createState(rocky))
})

test('샘플이 있는 칸은 지나갈 수 있고 도착만으로는 채집되지 않는다 (R5)', () => {
  const sampled = { ...map, samples: [{ x: 0, y: 1 }] }
  const result = applyCommand(sampled, createState(sampled), 'W')

  expect(result.state.position).toEqual({ x: 0, y: 1 })
  expect(result.state.samples).toEqual([{ x: 0, y: 1 }])
})

test.each([
  ['N', { x: 5, y: 6 }],
  ['E', { x: 6, y: 5 }],
  ['S', { x: 5, y: 4 }],
  ['W', { x: 4, y: 5 }],
] as const)('AC4.3, AC6.3 %s쪽 바위로의 W는 실패하고 상태가 그대로다', (direction, rock) => {
  const rocky = { ...map, rocks: [rock] }
  const before = { ...createState(rocky), position: { x: 5, y: 5 }, direction }
  const copy = structuredClone(before)
  const result = applyCommand(rocky, before, 'W')

  expect(result.failure).toBe('바위')
  expect(result.state).toEqual(copy)
})

test('AC4.3 x, y가 뒤바뀐 칸이나 좌표 하나만 같은 칸의 바위는 길을 막지 않는다', () => {
  const rocky = { ...map, rocks: [{ x: 3, y: 2 }, { x: 2, y: 4 }, { x: 1, y: 3 }] }
  const result = applyCommand(rocky, { ...createState(rocky), position: { x: 2, y: 2 } }, 'W')

  expect(result.failure).toBeUndefined()
  expect(result.state.position).toEqual({ x: 2, y: 3 })
})

test('AC4.3 지도 밖의 경계는 지도 크기를 따른다 (3 x 3)', () => {
  const small = { ...map, size: 3, samples: [] }
  const inside = applyCommand(small, { ...createState(small), position: { x: 0, y: 1 } }, 'W')
  const outside = applyCommand(small, inside.state, 'W')

  expect(inside.state.position).toEqual({ x: 0, y: 2 })
  expect(outside.failure).toBe('지도 밖')
  expect(outside.state).toEqual(inside.state)
})

test.each([3, 2])('AC6.2, AC6.3 fuel %i에서 W는 성공하면 2를 쓰고 실패하면 쓰지 않는다 (spec 3.5)', (fuel) => {
  expect(applyCommand(map, { ...start, fuel }, 'W').state.fuel).toBe(fuel - 2)
  expect(applyCommand(map, { ...start, direction: 'S', fuel }, 'W').state.fuel).toBe(fuel)
})

test('W를 적용해도 이전 상태와 지도는 바뀌지 않는다', () => {
  const before = structuredClone({ map, start })

  applyCommand(map, start, 'W')

  expect({ map, start }).toEqual(before)
})

// 채집 (F05)
const ore: GameMap = { ...map, samples: [{ x: 0, y: 1 }, { x: 5, y: 5 }] }
const onSample = { ...createState(ore), position: { x: 0, y: 1 }, direction: 'E' as const, fuel: 92 }

test('AC5.1 샘플 칸에 도착하고, 돌고, 지나가는 것만으로는 채집되지 않는다', () => {
  let state = createState(ore)
  for (const command of ['W', 'D', 'A', 'W'] as const) {
    state = applyCommand(ore, state, command).state
    expect(state.samples).toEqual(ore.samples)
  }
  expect(state.position).toEqual({ x: 0, y: 2 })
})

test('AC5.2, AC6.2 샘플 칸의 F는 그 샘플만 없애고 fuel을 3 소비한다', () => {
  const result = applyCommand(ore, onSample, 'F')

  expect(result.failure).toBeUndefined()
  expect(result.state).toEqual({ ...onSample, samples: [{ x: 5, y: 5 }], fuel: 89 })
  expect(ore.samples.length - result.state.samples.length).toBe(1) // 채집 수
})

test('AC5.3, AC6.3 이미 채집한 칸의 F는 실패하고 상태가 그대로다', () => {
  const collected = applyCommand(ore, onSample, 'F').state
  const result = applyCommand(ore, collected, 'F')

  expect(result.failure).toBe('샘플 없음')
  expect(result.state).toEqual(collected)
})

test.each([
  { x: 0, y: 0 },
  { x: 1, y: 0 }, // 샘플 (0,1)과 x, y가 뒤바뀐 칸
  { x: 0, y: 5 }, // 두 샘플과 좌표 하나씩만 같은 칸
])('AC5.3, AC6.3 샘플이 없는 칸 ($x,$y)의 F는 실패하고 상태가 그대로다', (position) => {
  const before = { ...createState(ore), position }
  const result = applyCommand(ore, before, 'F')

  expect(result.failure).toBe('샘플 없음')
  expect(result.state).toEqual(before)
})

test('F를 적용해도 이전 상태와 지도는 바뀌지 않는다', () => {
  const before = structuredClone({ ore, onSample })

  applyCommand(ore, onSample, 'F')

  expect({ ore, onSample }).toEqual(before)
})

test.each(['W', 'A', 'D', 'F'] as const)('AC6.4 %s는 성공하든 실패하든 fuel을 늘리지 않는다', (command) => {
  const blocked = { ...createState(ore), direction: 'S' as const }
  for (const before of [createState(ore), onSample, blocked]) {
    expect(applyCommand(ore, before, command).state.fuel).toBeLessThanOrEqual(before.fuel)
  }
})

test.each(['N', 'E', 'S', 'W'] as const)('AC5.2 F는 방향 %s와 관계없이 현재 칸의 샘플을 채집하고 방향을 바꾸지 않는다', (direction) => {
  const result = applyCommand(ore, { ...onSample, direction }, 'F')

  expect(result.failure).toBeUndefined()
  expect(result.state).toEqual({ ...onSample, direction, samples: [{ x: 5, y: 5 }], fuel: 89 })
})

test.each([
  ['N', { x: 5, y: 4 }],
  ['E', { x: 4, y: 5 }],
  ['S', { x: 5, y: 6 }],
  ['W', { x: 6, y: 5 }],
  ['N', { x: 4, y: 4 }],
] as const)('AC5.3 %s를 바라볼 때 인접 칸의 샘플은 F로 채집되지 않는다', (direction, position) => {
  const before = { ...createState(ore), position, direction }
  const result = applyCommand(ore, before, 'F')

  expect(result.failure).toBe('샘플 없음')
  expect(result.state).toEqual(before)
})

test('AC6.2 fuel 3에서의 F는 성공해 0이 된다 (경계값, AC9.1)', () => {
  const result = applyCommand(ore, { ...onSample, fuel: 3 }, 'F')

  expect(result.failure).toBeUndefined()
  expect(result.state.fuel).toBe(0)
  expect(result.state.samples).toEqual([{ x: 5, y: 5 }])
})

test('AC6.3 fuel 3에서 샘플이 없는 칸의 F는 fuel을 쓰지 않는다', () => {
  const result = applyCommand(ore, { ...createState(ore), fuel: 3 }, 'F')

  expect(result.failure).toBe('샘플 없음')
  expect(result.state.fuel).toBe(3)
})

test('AC5.3 남은 샘플이 없으면 F는 실패하고 fuel이 그대로다', () => {
  const before = { ...onSample, samples: [] }
  const result = applyCommand(ore, before, 'F')

  expect(result.failure).toBe('샘플 없음')
  expect(result.state).toEqual(before)
})

test('AC5.3 채집한 칸을 떠났다 돌아와도 샘플은 다시 생기지 않는다', () => {
  let state = applyCommand(ore, onSample, 'F').state
  for (const command of ['W', 'A', 'A', 'W'] as const) state = applyCommand(ore, state, command).state
  const result = applyCommand(ore, state, 'F')

  expect(state.position).toEqual(onSample.position)
  expect(result.failure).toBe('샘플 없음')
  expect(result.state.samples).toEqual([{ x: 5, y: 5 }])
})
