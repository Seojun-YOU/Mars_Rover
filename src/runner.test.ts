import { expect, test } from 'vitest'
import { MAP, type GameMap } from './game/map'
import { missionStatus } from './game/mission'
import { createRunner, step, submit, type Runner } from './runner'
import { sceneObjects } from './scene/layout'

const map: GameMap = { size: 10, start: { x: 0, y: 0 }, direction: 'N', rocks: [], samples: [{ x: 5, y: 5 }] }
const typed = (input: string, runner: Runner = createRunner(map)) => ({ ...runner, input })
const summary = ({ game, queue }: Runner) => [game.direction, game.fuel, queue.join('')]

test('첫 명령은 바로 적용하고 나머지는 한 단계에 하나씩 순서대로 적용한다', () => {
  let runner = submit(map, typed('DDDD'))
  expect(summary(runner)).toEqual(['E', 99, 'DDD'])

  runner = step(map, runner)
  expect(summary(runner)).toEqual(['S', 98, 'DD'])
  runner = step(map, runner)
  expect(summary(runner)).toEqual(['W', 97, 'D'])
  runner = step(map, runner)
  expect(summary(runner)).toEqual(['N', 96, ''])
})

test('한 단계를 같은 값에 두 번 계산해도 결과가 같다 (StrictMode)', () => {
  const runner = submit(map, typed('DD'))

  expect(step(map, runner)).toEqual(step(map, runner))
  expect(summary(runner)).toEqual(['E', 99, 'D'])
})

test('유효한 명령열을 시작하면 입력창을 비우고 이전 오류를 지운다', () => {
  const rejected = submit(map, typed('X'))
  const started = submit(map, typed('d D', rejected))

  expect(started.error).toBeNull()
  expect(started.input).toBe('')
  expect(summary(started)).toEqual(['E', 99, 'D'])
})

test('AC3.2 거부하면 오류를 남기고 입력 내용과 게임 상태는 그대로다', () => {
  const before = typed('DDX')
  const runner = submit(map, before)

  expect(runner.error).toBe('W A D F만 입력할 수 있습니다')
  expect(runner.input).toBe('DDX')
  expect(runner.queue).toEqual([])
  expect(runner.game).toEqual(before.game)
})

test.each(['', '   '])('AC3.6 빈 입력(%j)은 아무것도 바꾸지 않는다', (input) => {
  const before = typed(input)

  expect(submit(map, before)).toEqual(before)
})

test('AC3.6 빈 입력은 이전 오류를 지우지 않는다', () => {
  const rejected = submit(map, typed('X'))

  expect(submit(map, typed(' ', rejected)).error).toBe(rejected.error)
})

const finish = (runner: Runner) => {
  while (runner.queue.length > 0) runner = step(map, runner)
  return runner
}

test('시작 값은 빈 입력, 대기 명령 없음, 오류 없음, fuel 100이다', () => {
  const runner = createRunner(map)

  expect([runner.input, runner.queue, runner.error, runner.game.fuel]).toEqual(['', [], null, 100])
})

test('명령이 하나면 바로 끝나 실행 중이 아니다', () => {
  expect(summary(submit(map, typed('A')))).toEqual(['W', 99, ''])
})

test('AC3.1 d D는 DD와 끝까지 실행한 결과가 같다', () => {
  expect(finish(submit(map, typed('d D')))).toEqual(finish(submit(map, typed('DD'))))
  expect(summary(finish(submit(map, typed('d D'))))).toEqual(['S', 98, ''])
})

test('AC4.2 DA를 실행하면 북향, 위치 그대로, fuel 98이다', () => {
  const runner = finish(submit(map, typed('DA')))

  expect(summary(runner)).toEqual(['N', 98, ''])
  expect(runner.game.position).toEqual({ x: 0, y: 0 })
})

test('섞인 명령열은 쓴 순서대로 하나씩 적용한다', () => {
  let runner = submit(map, typed('AADA'))
  const directions = [runner.game.direction]
  while (runner.queue.length > 0) {
    runner = step(map, runner)
    directions.push(runner.game.direction)
  }

  expect(directions).toEqual(['W', 'S', 'W', 'S'])
})

test.each(['X', 'DDX', 'B', 'L', 'R', 'S'])('AC3.2 진행한 뒤의 거부(%s)는 위치와 fuel을 유지한다', (input) => {
  const played = finish(submit(map, typed('DDD')))
  const rejected = submit(map, typed(input, played))

  expect(rejected.game).toEqual(played.game)
  expect(rejected.queue).toEqual([])
  expect(rejected.input).toBe(input)
  expect(rejected.error).not.toBeNull()
})

test('실행 중(입력창이 빈 상태)의 submit은 대기 명령을 바꾸지 않는다', () => {
  const running = submit(map, typed('DDD'))

  expect(submit(map, running)).toBe(running)
})

test('긴 명령열도 하나씩 모두 적용한다 (D 20개)', () => {
  expect(summary(finish(submit(map, typed('D'.repeat(20)))))).toEqual(['N', 80, ''])
})

test('AC3.3 첫 단계 뒤에 실패하면 남은 명령을 버리고 순번, 명령, 사유를 남긴다', () => {
  const runner = finish(submit(map, typed('a wDD')))

  expect(runner.error).toBe('2번째 명령 W 실패: 지도 밖')
  expect(summary(runner)).toEqual(['W', 99, ''])
  expect(runner.game.position).toEqual({ x: 0, y: 0 })
})

test('AC3.3 첫 명령이 실패해도 순번은 1이고 남은 명령을 버린다', () => {
  const rocky = { ...map, rocks: [{ x: 0, y: 1 }] }
  const runner = submit(rocky, { ...createRunner(rocky), input: 'WD' })

  expect(runner.error).toBe('1번째 명령 W 실패: 바위')
  expect(summary(runner)).toEqual(['N', 100, ''])
})

test('AC3.3 순번은 명령열마다 1부터 센다', () => {
  const played = finish(submit(map, typed('DDDD')))

  expect(finish(submit(map, typed('AW', played))).error).toBe('2번째 명령 W 실패: 지도 밖')
})

test('AC8.3 실패 사유는 다음 유효한 명령열을 실행하면 지워진다', () => {
  const failed = finish(submit(map, typed('AW')))
  const next = submit(map, typed('D', failed))

  expect(next.error).toBeNull()
  expect(summary(next)).toEqual(['N', 98, ''])
})

// 아래는 앱의 실제 지도 기준 (docs/tasks/task4.md, task5.md 브라우저 단계의 기대값)
const real = (input: string, runner: Runner = createRunner(MAP)) => {
  let next = submit(MAP, { ...runner, input })
  while (next.queue.length > 0) next = step(MAP, next)
  return next
}
const view = ({ game, error }: Runner) => [game.position.x, game.position.y, game.direction, game.fuel, error]
const drawn = (runner: Runner) => {
  const { rocks, samples } = sceneObjects(MAP, runner.game)
  const cells = (points: number[][]) => points.map(([x, , z]) => `${x},${0 - z}`).sort()
  return { rocks: cells(rocks), samples: cells(samples) }
}

test.each([
  ['W', 0, 1, 'N', 98],
  ['ww d', 0, 2, 'E', 95],
  ['WWDWW', 2, 2, 'E', 91],
  ['WDDW', 0, 0, 'S', 94],
] as const)('AC3.1, AC4.1, AC4.4, AC6.2 실제 지도에서 %s의 결과', (input, x, y, direction, fuel) => {
  expect(view(real(input))).toEqual([x, y, direction, fuel, null])
})

test('AC3.4 WWD는 (0,1), (0,2)를 차례로 거친다', () => {
  let runner = submit(MAP, { ...createRunner(MAP), input: 'WWD' })
  const seen = [view(runner)]
  while (runner.queue.length > 0) {
    runner = step(MAP, runner)
    seen.push(view(runner))
  }

  expect(seen).toEqual([
    [0, 1, 'N', 98, null],
    [0, 2, 'N', 96, null],
    [0, 2, 'E', 95, null],
  ])
})

test('AC7.2, AC7.3 전진해 드러난 바위와 샘플이 3D 그릴 대상에 나타난다', () => {
  expect(drawn(real('W'))).toEqual({ rocks: ['2,1'], samples: [] })
  expect(drawn(real('WW'))).toEqual({ rocks: ['2,1'], samples: ['0,4'] })
  expect(drawn(real('WWDWW'))).toEqual({ rocks: ['2,1', '3,3', '4,0'], samples: ['0,4'] })
})

test('AC3.3, AC4.3 WDWWD는 4번째 W가 바위에 막히고 D는 실행되지 않는다', () => {
  const runner = real('WDWWD')

  expect(view(runner)).toEqual([1, 1, 'E', 95, '4번째 명령 W 실패: 바위'])
  expect(runner.queue).toEqual([])
  expect(runner.input).toBe('')
  expect(drawn(runner).rocks).toContain('3,3')
})

test('AC3.3 순번은 줄바꿈과 탭을 포함한 공백을 지운 명령열 기준이다', () => {
  expect(real(' d \n\t a  a\r\n w d ').error).toBe('4번째 명령 W 실패: 지도 밖')
})

test('AC3.3 마지막 명령이 실패해도 순번과 사유를 남긴다', () => {
  expect(view(real('DDW'))).toEqual([0, 0, 'S', 98, '3번째 명령 W 실패: 지도 밖'])
})

test('AC8.3 실패 뒤의 다음 명령열은 첫 명령에서 오류를 지우고 끝까지 오류가 없다', () => {
  const failed = real('WDWWD')
  const next = submit(MAP, { ...failed, input: 'DD' })

  expect(next.error).toBeNull()
  expect(view(step(MAP, next))).toEqual([1, 1, 'W', 93, null])
})

test('AC8.3 빈 입력은 실패 사유를 지우지 않고, 다시 실패하면 새 순번과 사유로 바뀐다', () => {
  const failed = real('AW')

  expect(real('  ', failed).error).toBe('2번째 명령 W 실패: 지도 밖')
  expect(real('W', failed).error).toBe('1번째 명령 W 실패: 지도 밖')
})

test('AC3.2 거부한 입력은 W가 섞여 있어도 이동하거나 시야를 넓히지 않는다', () => {
  const before = createRunner(MAP)
  const rejected = submit(MAP, { ...before, input: 'WWX' })

  expect(rejected.game).toEqual(before.game)
  expect(rejected.queue).toEqual([])
})

test.each([
  ['WWWW', 0, 4, 'N', 92, null, 0],
  ['WWWWF', 0, 4, 'N', 89, null, 1],
  ['WWWWFF', 0, 4, 'N', 89, '6번째 명령 F 실패: 샘플 없음', 1],
  ['F', 0, 0, 'N', 100, '1번째 명령 F 실패: 샘플 없음', 0],
  ['WFW', 0, 1, 'N', 98, '2번째 명령 F 실패: 샘플 없음', 0],
  ['WWWWFWWWWDWWWF', 3, 8, 'E', 71, null, 2],
  ['WWWWFWWWWDWWWFWWWWDWFWWWWAWFDWDWWF', 6, 2, 'W', 32, null, 5],
] as const)('AC3.3, AC5.2, AC5.3, AC6.2 실제 지도에서 %s의 결과와 채집 수', (input, x, y, direction, fuel, error, count) => {
  const runner = real(input)

  expect(view(runner)).toEqual([x, y, direction, fuel, error])
  expect(MAP.samples.length - runner.game.samples.length).toBe(count)
})

test('AC5.2 실제 지도를 모두 채집하면 그릴 샘플이 없고 지도 원본의 샘플 5개는 그대로다 (AC1.1)', () => {
  const original = structuredClone(MAP.samples)
  const runner = real('WWWWFWWWWDWWWFWWWWDWFWWWWAWFDWDWWF')

  expect(runner.game.samples).toEqual([])
  expect(drawn(runner).samples).toEqual([])
  expect(MAP.samples).toEqual(original)
  expect(createRunner(MAP).game.samples).toHaveLength(5)
})

test('AC3.3 소문자 f의 실패는 남은 명령을 버리고 F로 순번과 사유를 남긴다', () => {
  const runner = real(' w f w ')

  expect(view(runner)).toEqual([0, 1, 'N', 98, '2번째 명령 F 실패: 샘플 없음'])
  expect(runner.queue).toEqual([])
})

// 여기부터 다시 시작(F06). 초기화는 createRunner로 새 값을 만드는 것이다
test('AC11.1 진행 중 상태를 초기화하면 시작 상태와 같다', () => {
  const played = { ...real('F', real('WWWWF')), input: 'WW' }
  expect(view(played)).toEqual([0, 4, 'N', 89, '1번째 명령 F 실패: 샘플 없음'])

  const reset = createRunner(MAP)

  expect(view(reset)).toEqual([0, 0, 'N', 100, null])
  expect([reset.input, reset.queue, reset.number]).toEqual(['', [], 0])
  expect(reset.game.samples).toEqual([{ x: 0, y: 4 }, { x: 3, y: 8 }, { x: 7, y: 7 }, { x: 8, y: 3 }, { x: 6, y: 2 }])
  const cells = reset.game.revealed.map(({ x, y }) => `${x},${y}`).sort()
  expect(cells).toEqual(['0,0', '0,1', '0,2', '1,0', '1,1', '1,2', '2,0', '2,1', '2,2'])
})

test('AC11.3 실행 중에 초기화하면 대기 명령이 비고, 이후 대기열을 진행해도 변화가 없다', () => {
  const running = submit(MAP, { ...createRunner(MAP), input: 'WWWW' })
  expect(running.queue).toHaveLength(3)

  const reset = createRunner(MAP)

  expect(reset.queue).toEqual([])
  expect(step(MAP, reset)).toEqual(createRunner(MAP))
})

test('AC11.1 전부 채집하고 거부 오류까지 난 뒤에도 초기화한 값은 처음 만든 값과 같다 (지도 원본 불변)', () => {
  const first = structuredClone(createRunner(MAP))
  const played = real('X', real('WWWWFWWWWDWWWFWWWWDWFWWWWAWFDWDWWF'))
  expect(played.game.samples).toEqual([])
  expect(played.error).not.toBeNull()

  expect(createRunner(MAP)).toEqual(first)
})

// 여기부터 임무 성공(F07의 성공 부분)
const CLEAR_RUN = 'WWWWFWWWWDWWWFWWWWDWFWWWWAWFDWDWWF' // spec.md 4장의 기준 명령열

function runAll(input: string) {
  let runner = submit(MAP, { ...createRunner(MAP), input })
  while (runner.queue.length > 0) runner = step(MAP, runner)
  return runner
}

test('AC1.3, AC9.1, AC9.3 마지막 샘플을 채집하면 남은 명령을 오류 없이 버린다', () => {
  const runner = runAll(`${CLEAR_RUN}WDD`)
  expect(missionStatus(runner.game)).toBe('success')
  expect(runner.game.samples).toHaveLength(0)
  expect(runner.game).toMatchObject({ position: { x: 6, y: 2 }, direction: 'W', fuel: 32 })
  expect(runner.error).toBeNull()
})

test('AC9.3 성공한 뒤의 명령열은 상태를 바꾸지 않는다', () => {
  const cleared = runAll(CLEAR_RUN)
  const after = submit(MAP, { ...cleared, input: 'W' })
  expect(after.game).toBe(cleared.game)
  expect(after.queue).toHaveLength(0)
})

// 여기부터 임무 실패(F07의 실패 부분)
test('AC9.2, AC9.3 fuel이 2 이하가 되면 남은 명령을 오류 없이 버린다', () => {
  const runner = runAll(`${'D'.repeat(98)}W`)
  expect(runner.game).toMatchObject({ position: { x: 0, y: 0 }, direction: 'S', fuel: 2 })
  expect(runner.error).toBeNull()
})

test('AC9.3 실패한 뒤의 명령열은 상태를 바꾸지 않는다', () => {
  const failed = runAll('D'.repeat(98))
  const after = submit(MAP, { ...failed, input: 'D' })
  expect(after.game).toBe(failed.game)
  expect(after.queue).toHaveLength(0)
})
