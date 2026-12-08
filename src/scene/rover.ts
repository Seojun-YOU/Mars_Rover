// 바퀴 없는 호버 기체와 지면의 그림자. 모델의 앞은 -z(북), craft의 y = 0이 기체 밑면이다
import {
  CapsuleGeometry,
  CircleGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Shape,
  SphereGeometry,
  Vector2,
  Vector3,
  type BufferGeometry,
} from 'three'
import { dataTexture, smoothstep } from './environment'
import { HOVER, hoverHeight, type Point } from './layout'

const FLIGHT_MS = 250 // 한 칸 이동과 90도 회전에 걸리는 시간. 명령 간격 300ms 안에 끝난다

type Pose = { position: Point; rotation: number }

// 위에서 본 (x, z) 윤곽을 y로 밀어 올린다
function slab(outline: [number, number][], depth: number, bevel: number) {
  const shape = new Shape(outline.map(([x, z]) => new Vector2(x, -z)))
  return new ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
  }).rotateX(-Math.PI / 2)
}

// scale은 기체의 크기(밑면이 원점이라 떠 있는 높이는 같다), shadow는 그림자의 [너비, 깊이], shadowOffset은 남쪽으로 어긋난 거리
export function createRover({ scale, shadow: [width, depth], shadowOffset }: { scale: Point; shadow: [number, number]; shadowOffset: number }) {
  const rover = new Group()
  rover.name = 'rover'
  const craft = new Group()
  craft.name = 'craft'
  craft.scale.set(...scale)

  const part = (geometry: BufferGeometry, material: MeshStandardMaterial, position: Point, name = '') => {
    const mesh = new Mesh(geometry, material)
    mesh.position.set(...position)
    mesh.name = name
    craft.add(mesh)
  }
  const white = new MeshStandardMaterial({ color: '#E8EDF2', roughness: 0.42, metalness: 0.15 })
  const metal = new MeshStandardMaterial({ color: '#9AA4B4', roughness: 0.35, metalness: 0.5 })
  const dark = new MeshStandardMaterial({ color: '#2A3040', roughness: 0.6, metalness: 0.4 })
  const glass = new MeshStandardMaterial({ color: '#35557F', roughness: 0.08, metalness: 0.65 })
  const yellow = new MeshStandardMaterial({ color: '#FFE14D', emissive: '#FFE14D', emissiveIntensity: 0.3, roughness: 0.5 })
  const thrust = new MeshStandardMaterial({ color: '#8FB4FF', emissive: '#8FB4FF', emissiveIntensity: 1.4 })
  const light = new MeshStandardMaterial({ color: '#FFFFFF', emissive: '#FFFFFF', emissiveIntensity: 1 })

  // 동체: 앞이 뾰족하고 뒤가 뭉툭하다
  const hull = slab([[0, -0.36], [0.17, -0.19], [0.19, 0.2], [0.13, 0.32], [-0.13, 0.32], [-0.19, 0.2], [-0.17, -0.19]], 0.09, 0.025)
  part(hull, white, [0, 0.055, 0], 'hull')
  // 옆면의 이음 띠와 앞의 전조등
  part(slab([[0, -0.39], [0.197, -0.2], [0.218, 0.21], [0.145, 0.348], [-0.145, 0.348], [-0.218, 0.21], [-0.197, -0.2]], 0.016, 0), dark, [0, 0.082, 0])
  const lamp = new SphereGeometry(0.017, 10, 8)
  for (const x of [-0.055, 0.055]) part(lamp, light, [x, 0.062, -0.33])
  part(slab([[0, -0.37], [0.165, -0.1], [-0.165, -0.1]], 0.025, 0), yellow, [0, 0.17, 0], 'front')
  part(new SphereGeometry(0.085, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.7, 1.45), glass, [0, 0.17, 0.09], 'canopy')

  // 양옆의 부양 장치와 밑면의 분사광
  const pod = new CapsuleGeometry(0.055, 0.34, 4, 12).rotateX(Math.PI / 2)
  const strut = new CylinderGeometry(0.018, 0.018, 0.1, 8).rotateZ(Math.PI / 2)
  const nozzle = new CylinderGeometry(0.036, 0.046, 0.02, 12)
  for (const x of [-0.255, 0.255]) {
    part(pod, metal, [x, 0.07, 0.04])
    part(strut, dark, [x * 0.8, 0.09, 0.04])
    for (const z of [-0.09, 0.17]) part(nozzle, thrust, [x, 0.01, z])
  }
  // 뒤의 추진구와 안테나
  const engine = new CylinderGeometry(0.044, 0.044, 0.06, 12).rotateX(Math.PI / 2)
  const flame = new CircleGeometry(0.03, 12)
  for (const x of [-0.07, 0.07]) {
    part(engine, dark, [x, 0.095, 0.35])
    part(flame, thrust, [x, 0.095, 0.382])
  }
  part(new CylinderGeometry(0.006, 0.006, 0.13, 6), metal, [0.1, 0.235, 0.23])
  part(new SphereGeometry(0.018, 8, 6), metal, [0.1, 0.305, 0.23])

  // 햇빛 그림자는 높이만큼 옆 칸으로 밀리므로, 칸을 읽을 수 있게 바로 아래에 부드러운 그림자를 따로 그린다
  const blob = dataTexture(64, (x, y) => [1, 1, 1, 1 - smoothstep(0.55, 1, Math.hypot(x - 31.5, y - 31.5) / 31.5)])
  const shadowMaterial = new MeshBasicMaterial({ color: '#000000', map: blob, transparent: true, depthWrite: false, fog: false })
  const shadow = new Mesh(new PlaneGeometry(width, depth).rotateX(-Math.PI / 2), shadowMaterial)
  shadow.name = 'rover-shadow'
  shadow.renderOrder = 1 // 번진 먼지보다 나중에 그린다
  rover.add(craft, shadow)

  const up = new Vector3(0, 1, 0)
  const place = (position: Point, rotation: number) => {
    rover.position.set(...position)
    rover.rotation.y = rotation
    // 그림자의 자리와 모양은 rover가 돌아도 같다
    shadow.position.set(0.05, 0.02, shadowOffset).applyAxisAngle(up, -rotation)
    shadow.rotation.y = -rotation
  }

  let goal: Pose | null = null // fly로 마지막에 보낸 자리
  let flight: { from: Pose; start: number } | null = null

  // 비행 중이면 time의 자리에 놓는다. time이 null이면 바로 도착한다
  const advance = (time: number | null) => {
    if (!flight || !goal) return
    const { from, start } = flight
    const progress = time === null ? 1 : Math.min(Math.max((time - start) / FLIGHT_MS, 0), 1)
    if (progress === 1) {
      flight = null
      place(goal.position, goal.rotation)
      return
    }
    const position = from.position.map((value, i) => value + (goal!.position[i] - value) * progress) as Point
    const turn = goal.rotation - from.rotation
    // 짧은 쪽으로 돈다 (남에서 동으로 갈 때 270도를 돌지 않게)
    place(position, from.rotation + Math.atan2(Math.sin(turn), Math.cos(turn)) * progress)
  }

  return {
    object: rover,
    place,
    // 앞서 보낸 자리에서 새 자리까지 날아간다. start는 출발 시각(ms)이며, null이거나 처음이면 바로 놓는다.
    // 앞의 비행이 남아 있어도 그 도착점에서 출발한다
    fly(position: Point, rotation: number, start: number | null) {
      flight = goal && start !== null ? { from: goal, start } : null
      goal = { position, rotation }
      const { from } = flight ?? { from: goal }
      place(from.position, from.rotation)
    },
    // 비행을 진행하고 위아래로 흔든다. 높이 올라갈수록 그림자는 작고 옅어진다
    hover(time: number | null) {
      advance(time)
      craft.position.y = hoverHeight(time)
      const lift = craft.position.y - HOVER.height
      shadow.scale.setScalar(1 - lift * 2.5)
      shadowMaterial.opacity = 0.78 - lift * 3
    },
  }
}
