import { expect, test } from 'vitest'
import { filledBlocks } from './hud'

test.each([
  [100, 12],
  [91, 11],
  [80, 10],
  [3, 1],
  [2, 1],
  [0, 0],
])('AC15.3 fuel %i의 채운 블록은 %i개', (fuel, blocks) => {
  expect(filledBlocks(fuel)).toBe(blocks)
})

// ceil(fuel x 12 / 100)의 값이 바뀌는 경계
test.each([
  [1, 1],
  [8, 1],
  [9, 2],
  [25, 3],
  [26, 4],
  [50, 6],
  [51, 7],
  [75, 9],
  [76, 10],
  [92, 12],
  [99, 12],
])('AC15.3 경계값 fuel %i의 채운 블록은 %i개', (fuel, blocks) => {
  expect(filledBlocks(fuel)).toBe(blocks)
})

test('AC15.3 fuel 0~100 전체에서 블록 수는 12 x fuel / 100을 덮는 가장 작은 정수다', () => {
  for (let fuel = 0; fuel <= 100; fuel++) {
    const blocks = filledBlocks(fuel)

    expect(Number.isInteger(blocks), `fuel ${fuel}`).toBe(true)
    expect(blocks * 100, `fuel ${fuel}`).toBeGreaterThanOrEqual(fuel * 12)
    expect((blocks - 1) * 100, `fuel ${fuel}`).toBeLessThan(fuel * 12)
  }
})
