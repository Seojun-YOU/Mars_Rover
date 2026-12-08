// 3D 화면에서 WebGL 없이 계산할 수 있는 부분: 좌표, 회전값, 그릴 대상, 카메라, 부유 높이
import { PerspectiveCamera } from 'three'
import type { Cell, Direction, GameMap } from '../game/map'
import type { GameState } from '../game/state'

export type Point = [number, number, number]

// 타이틀 화면의 UI를 놓는 틀이자 카메라 투영의 기준. 창이 더 크면 타이틀 UI는 가운데에 두고 3D 화면만 넓어진다
export const FRAME = { width: 1280, height: 720 }

// rover 기체 밑면의 높이(칸)와 부유 흔들림. period는 ms
export const HOVER = { height: 0.46, amplitude: 0.035, period: 3000 }

// time이 null이면 정지 상태("동작 줄이기")
export const hoverHeight = (time: number | null) =>
  time === null ? HOVER.height : HOVER.height + HOVER.amplitude * Math.sin((time / HOVER.period) * Math.PI * 2)

// 격자 (x, y) → three.js (x, 0, -y). 0 - y는 -0을 만들지 않는다
export const toWorld = ({ x, y }: Cell): Point => [x, 0, 0 - y]

// 모델의 앞이 -z(북)일 때의 y축 회전값
export const HEADING: Record<Direction, number> = { N: 0, E: -Math.PI / 2, S: Math.PI, W: Math.PI / 2 }

export function sceneObjects(map: GameMap, state: GameState) {
  const key = ({ x, y }: Cell) => `${x},${y}`
  const revealed = new Set(state.revealed.map(key))
  const isRevealed = (cell: Cell) => revealed.has(key(cell))

  const fog: Point[] = [] // 먼지로 덮을 미공개 칸
  for (let x = 0; x < map.size; x++) {
    for (let y = 0; y < map.size; y++) {
      if (!isRevealed({ x, y })) fog.push(toWorld({ x, y }))
    }
  }

  return {
    fog,
    rocks: map.rocks.filter(isRevealed).map(toWorld),
    samples: state.samples.filter(isRevealed).map(toWorld),
    rover: { position: toWorld(state.position), rotation: HEADING[state.direction] },
  }
}

// x 번호는 남쪽, y 번호는 서쪽 가장자리 바깥. 북쪽 표시는 북쪽 바깥
export function axisLabels(size: number): { text: string; position: Point }[] {
  const indexes = Array.from({ length: size }, (_, i) => i)
  return [
    ...indexes.map((x) => ({ text: `${x}`, position: [x, 0, 1] as Point })),
    ...indexes.map((y) => ({ text: `${y}`, position: [-1, 0, 0 - y] as Point })),
    { text: '▲ 북', position: [(size - 1) / 2, 0, -size - 1.05] },
  ]
}

// 카메라의 투영은 틀을 기준으로 하고, 창이 크면 같은 투영을 바깥으로 넓힌다.
// shift는 카메라가 보는 점을 틀의 가운데에서 옮기는 px
export function fitCamera(camera: PerspectiveCamera, width: number, height: number, shift: [number, number] = camera.userData.shift ?? [0, 0]) {
  camera.userData.shift = shift
  const left = Math.max(0, (width - FRAME.width) / 2)
  const top = Math.max(0, (height - FRAME.height) / 2)
  camera.aspect = FRAME.width / FRAME.height
  camera.setViewOffset(FRAME.width, FRAME.height, -left - shift[0], -top - shift[1], width, height)
}
