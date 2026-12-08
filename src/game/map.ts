export type Cell = { x: number; y: number }

export type Direction = 'N' | 'E' | 'S' | 'W'

export type GameMap = {
  size: number
  start: Cell
  direction: Direction
  rocks: Cell[]
  samples: Cell[]
}

const cell = (x: number, y: number): Cell => ({ x, y })

// docs/spec.md 4장
export const MAP: GameMap = {
  size: 10,
  start: cell(0, 0),
  direction: 'N',
  samples: [cell(0, 4), cell(3, 8), cell(7, 7), cell(8, 3), cell(6, 2)],
  rocks: [
    cell(4, 0), cell(2, 1), cell(3, 3), cell(5, 3), cell(4, 5),
    cell(9, 5), cell(2, 6), cell(5, 6), cell(8, 6), cell(6, 9),
  ],
}
