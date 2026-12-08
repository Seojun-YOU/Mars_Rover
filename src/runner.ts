// 입력창, 대기 명령, 오류를 다루는 순수 함수. 타이머는 GameScreen에 있다
import { applyCommand } from './game/command'
import { parseInput, type Command } from './game/input'
import type { GameMap } from './game/map'
import { missionStatus } from './game/mission'
import { createState, type GameState } from './game/state'

export type Runner = {
  game: GameState
  input: string
  queue: Command[] // 대기 명령. 비어 있지 않으면 실행 중
  number: number // 마지막으로 시도한 명령의 순번 (1부터)
  error: string | null
}

export function createRunner(map: GameMap): Runner {
  return { game: createState(map), input: '', queue: [], number: 0, error: null }
}

// 대기 명령 하나를 적용한다. 실패하면 남은 명령을 버린다
export function step(map: GameMap, runner: Runner): Runner {
  if (runner.queue.length === 0) return runner // 초기화로 비워진 대기열은 아무것도 바꾸지 않는다
  const [command, ...queue] = runner.queue
  const number = runner.number + 1
  const { state: game, failure } = applyCommand(map, runner.game, command)
  if (failure) return { ...runner, queue: [], number, error: `${number}번째 명령 ${command} 실패: ${failure}` }
  // 임무가 성공하거나 실패하면 남은 명령을 버린다
  return { ...runner, game, queue: missionStatus(game) === 'playing' ? queue : [], number }
}

export function submit(map: GameMap, runner: Runner): Runner {
  const queue = parseInput(runner.input)
  if (!queue) return { ...runner, error: 'W A D F만 입력할 수 있습니다' }
  if (queue.length === 0 || missionStatus(runner.game) !== 'playing') return runner // 종료한 뒤에는 실행하지 않는다
  return step(map, { ...runner, input: '', queue, number: 0, error: null }) // 첫 명령은 즉시
}
