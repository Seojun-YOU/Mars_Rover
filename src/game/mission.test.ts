import { expect, test } from 'vitest'
import { MAP } from './map'
import { missionStatus } from './mission'
import { createState } from './state'

const state = (fuel: number, samples = MAP.samples) => ({ ...createState(MAP), fuel, samples })

test.each([100, 3])('AC9.2 샘플이 남고 fuel이 %i면 진행 중이다', (fuel) => {
  expect(missionStatus(state(fuel))).toBe('playing')
})

test.each([2, 0])('AC9.2 샘플이 남고 fuel이 %i면 실패다', (fuel) => {
  expect(missionStatus(state(fuel))).toBe('failed')
})

test.each([32, 0])('AC9.1 남은 샘플이 없으면 fuel이 %i여도 성공이다', (fuel) => {
  expect(missionStatus(state(fuel, []))).toBe('success')
})
