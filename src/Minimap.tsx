// 북쪽이 위인 10 x 10 평면도. 공개된 칸의 것만 그린다. 색은 styles.css
import type { Cell, Direction, GameMap } from './game/map'
import type { GameState } from './game/state'

const CELL = 18
const LEFT = 26 // 격자의 왼쪽 위 (왼쪽은 y 번호, 위는 북쪽 표시)
const TOP = 32

const ANGLE: Record<Direction, number> = { N: 0, E: 90, S: 180, W: 270 }

const key = ({ x, y }: Cell) => `${x},${y}`

const diamond = (x: number, y: number, r: number) => `${x},${y - r} ${x + r},${y} ${x},${y + r} ${x - r},${y}`

export default function Minimap({ map, state }: { map: GameMap; state: GameState }) {
  const revealed = new Set(state.revealed.map(key))
  const isRevealed = (cell: Cell) => revealed.has(key(cell))
  const indexes = Array.from({ length: map.size }, (_, i) => i)
  const left = (x: number) => LEFT + x * CELL
  const top = (y: number) => TOP + (map.size - 1 - y) * CELL
  const center = ({ x, y }: Cell): [number, number] => [left(x) + CELL / 2, top(y) + CELL / 2]
  const samples = state.samples.filter(isRevealed)
  const underRover = samples.find((cell) => key(cell) === key(state.position))
  const [roverX, roverY] = center(state.position)

  return (
    <div className="minimap">
      <svg width="218" height="238" viewBox="0 0 218 238" role="img" aria-label="미니맵">
        <text className="minimap-north" x={left(map.size / 2)} y="21">
          ▲ 북
        </text>
        {indexes.flatMap((x) =>
          indexes.map((y) => (
            <rect
              key={`${x},${y}`}
              className={isRevealed({ x, y }) ? 'minimap-cell revealed' : 'minimap-cell'}
              data-cell={`${x},${y}`}
              x={left(x)}
              y={top(y)}
              width={CELL}
              height={CELL}
            />
          )),
        )}
        {indexes.map((x) => (
          <text key={x} className="minimap-x" x={left(x) + CELL / 2} y={TOP + map.size * CELL + 15}>
            {x}
          </text>
        ))}
        {indexes.map((y) => (
          <text key={y} className="minimap-y" x={LEFT - 10} y={top(y) + 13}>
            {y}
          </text>
        ))}
        {map.rocks.filter(isRevealed).map((cell) => (
          <rect key={key(cell)} className="minimap-rock" data-cell={key(cell)} x={left(cell.x) + 3} y={top(cell.y) + 3} width="12" height="12" />
        ))}
        {samples
          .filter((cell) => cell !== underRover)
          .map((cell) => (
            <polygon key={key(cell)} className="minimap-sample" data-cell={key(cell)} points={diamond(...center(cell), 6)} />
          ))}
        <g className="minimap-rover" data-cell={key(state.position)} data-direction={state.direction} transform={`translate(${roverX} ${roverY})`}>
          <polygon points="0,-8 6,6 -6,6" transform={`rotate(${ANGLE[state.direction]})`} />
        </g>
        {/* rover와 같은 칸의 샘플은 모서리에 작게 덧그려 둘 다 보이게 한다 */}
        {underRover && <polygon className="minimap-sample" data-cell={key(underRover)} points={diamond(roverX + 5, roverY + 5, 4)} />}
      </svg>
    </div>
  )
}
