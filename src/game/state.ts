import type { Cell, Direction, GameMap } from './map'
import { visibleCells } from './visibility'

export type GameState = {
  position: Cell
  direction: Direction
  fuel: number
  samples: Cell[] // 남은 샘플
  revealed: Cell[] // 공개된 칸
}

export function createState(map: GameMap): GameState {
  return {
    position: { ...map.start },
    direction: map.direction,
    fuel: 100,
    samples: map.samples.map((sample) => ({ ...sample })),
    revealed: visibleCells(map, map.start),
  }
}
