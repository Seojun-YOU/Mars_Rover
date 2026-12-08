import type { Command } from './input'
import type { Cell, Direction, GameMap } from './map'
import type { GameState } from './state'
import { revealCells } from './visibility'

export type CommandResult = { state: GameState; failure?: string }

const CLOCKWISE: Direction[] = ['N', 'E', 'S', 'W']

const AHEAD: Record<Direction, Cell> = { N: { x: 0, y: 1 }, E: { x: 1, y: 0 }, S: { x: 0, y: -1 }, W: { x: -1, y: 0 } }

function moveForward(map: GameMap, state: GameState): CommandResult {
  const x = state.position.x + AHEAD[state.direction].x
  const y = state.position.y + AHEAD[state.direction].y
  if (x < 0 || x >= map.size || y < 0 || y >= map.size) return { state, failure: '지도 밖' }
  if (map.rocks.some((rock) => rock.x === x && rock.y === y)) return { state, failure: '바위' }

  const position = { x, y }
  const revealed = revealCells(map, state.revealed, position)
  return { state: { ...state, position, revealed, fuel: state.fuel - 2 } }
}

function collect(state: GameState): CommandResult {
  const { x, y } = state.position
  const samples = state.samples.filter((sample) => sample.x !== x || sample.y !== y)
  if (samples.length === state.samples.length) return { state, failure: '샘플 없음' }
  return { state: { ...state, samples, fuel: state.fuel - 3 } }
}

// 명령 1개를 적용한 새 상태를 돌려준다. 실패하면 상태는 그대로다
export function applyCommand(map: GameMap, state: GameState, command: Command): CommandResult {
  if (command === 'W') return moveForward(map, state)
  if (command === 'F') return collect(state)

  const turn = command === 'D' ? 1 : 3
  const direction = CLOCKWISE[(CLOCKWISE.indexOf(state.direction) + turn) % 4]
  return { state: { ...state, direction, fuel: state.fuel - 1 } }
}
