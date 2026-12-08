import type { Cell, GameMap } from './map'

const RADIUS = 2

// center에서 x, y 차이가 각각 2 이하인 지도 안의 칸 (docs/spec.md 3.7)
export function visibleCells(map: GameMap, center: Cell): Cell[] {
  const cells: Cell[] = []
  for (let x = center.x - RADIUS; x <= center.x + RADIUS; x++) {
    for (let y = center.y - RADIUS; y <= center.y + RADIUS; y++) {
      if (x >= 0 && x < map.size && y >= 0 && y < map.size) cells.push({ x, y })
    }
  }
  return cells
}

// 이미 공개한 칸에 center 주변의 새 칸을 더한다 (공개는 누적)
export function revealCells(map: GameMap, revealed: Cell[], center: Cell): Cell[] {
  const added = visibleCells(map, center).filter((cell) => !revealed.some(({ x, y }) => x === cell.x && y === cell.y))
  return [...revealed, ...added]
}
