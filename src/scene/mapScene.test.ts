// WebGL과 canvas만 가짜로 바꾸고, mapScene이 실제로 만드는 three.js 장면을 검사한다
import { Box3, InstancedMesh, Matrix4, Mesh, Raycaster, Vector2, Vector3, type Camera, type MeshStandardMaterial, type Object3D, type PerspectiveCamera, type Scene, type ShaderMaterial, DirectionalLight, Sprite, type Texture } from 'three'
import { afterAll, beforeAll, beforeEach, expect, test, vi } from 'vitest'
import { applyCommand } from '../game/command'
import { MAP, type Cell, type GameMap } from '../game/map'
import { createState, type GameState } from '../game/state'
import { createRunner, step, submit } from '../runner'
import { HOVER, hoverHeight } from './layout'
import { createMapScene } from './mapScene'

// 광선을 수만 번 쏘는 CPU 작업이라, 전체 테스트를 함께 돌리면 기본 5초를 넘긴다
vi.setConfig({ testTimeout: 60_000 })

const gl = vi.hoisted(() => ({
  fail: false,
  scene: undefined as unknown,
  camera: undefined as unknown,
  dispose: 0,
  forceContextLoss: 0,
  removed: 0,
  loop: null as null | ((time: number) => void),
  renders: 0,
  reduced: false,
  listeners: new Map<string, () => void>(),
}))

vi.mock('three', async (importOriginal) => ({
  ...(await importOriginal<typeof import('three')>()),
  WebGLRenderer: class {
    domElement = { remove: () => gl.removed++ }
    shadowMap = {}
    constructor() {
      if (gl.fail) throw new Error('WebGL unavailable')
    }
    setPixelRatio() {}
    setSize() {}
    setAnimationLoop(loop: ((time: number) => void) | null) {
      gl.loop = loop
    }
    render(scene: unknown, camera: unknown) {
      gl.renders++
      gl.scene = scene
      gl.camera = camera
    }
    dispose() {
      gl.dispose++
    }
    forceContextLoss() {
      gl.forceContextLoss++
    }
  },
}))

beforeAll(() => {
  vi.stubGlobal('window', {
    devicePixelRatio: 1,
    addEventListener: (type: string, listener: () => void) => gl.listeners.set(type, listener),
    removeEventListener: (type: string, listener: () => void) => {
      if (gl.listeners.get(type) === listener) gl.listeners.delete(type)
    },
    matchMedia: () => ({
      get matches() {
        return gl.reduced
      },
      addEventListener: (_: string, listener: () => void) => gl.listeners.set('motion', listener),
      removeEventListener: () => gl.listeners.delete('motion'),
    }),
  })
  vi.stubGlobal('document', { querySelector: () => null, createElement: () => ({ getContext: () => ({ fillText() {}, strokeText() {} }) }) })
})
afterAll(() => vi.unstubAllGlobals())
beforeEach(() => {
  vi.restoreAllMocks()
  Object.assign(gl, { fail: false, scene: undefined, dispose: 0, forceContextLoss: 0, removed: 0 })
  Object.assign(gl, { loop: null, renders: 0, reduced: false })
  gl.listeners.clear()
})

function setup(map: GameMap = MAP) {
  const appended: unknown[] = []
  const container = { clientWidth: 1280, clientHeight: 720, append: (node: unknown) => appended.push(node) }
  const view = createMapScene(container as unknown as HTMLElement, map)
  return { view, appended }
}

function named(name: string) {
  const found: Mesh[] = []
  ;(gl.scene as Scene).traverse((object) => {
    if (object.name === name) found.push(object as Mesh)
  })
  return found
}

const color = (object: Object3D) => `#${((object as Mesh).material as MeshStandardMaterial).color.getHexString().toUpperCase()}`
const cells = (objects: Object3D[]) => objects.map(({ position }) => `${position.x},${0 - position.z}`).sort()

// 그림자를 뺀 rover 기체의 mesh
function craftMeshes() {
  const found: Mesh[] = []
  named('craft')[0].traverse((object) => {
    if (object instanceof Mesh) found.push(object)
  })
  return found
}
const bounds = (object: Object3D) => new Box3().setFromObject(object, true)

test.each([
  ['N', 0, 1],
  ['E', 1, 0],
  ['S', 0, -1],
  ['W', -1, 0],
] as const)('AC2.3 그린 rover의 노란 앞 표시가 %s쪽에 있고 위치는 상태와 같다', (direction, dx, dy) => {
  const { view } = setup()
  view.draw({ ...createState(MAP), position: { x: 4, y: 6 }, direction })
  const scene = gl.scene as Scene
  scene.updateMatrixWorld(true)

  const [front] = named('front')
  const [rover] = named('rover')
  const offset = bounds(front).getCenter(new Vector3()).sub(rover.position)

  expect(color(front)).toBe('#FFE14D')

  expect(rover.position.toArray()).toEqual([4, 0, -6])
  expect(Math.sign(Math.round(offset.x * 100))).toBe(dx)
  expect(Math.sign(Math.round(0 - offset.z * 100))).toBe(dy)
})

test('AC7.3 시작 화면의 장면에는 바위 (2,1) 하나만 있고 샘플은 없다', () => {
  setup().view.draw(createState(MAP))

  expect(cells(named('rock'))).toEqual(['2,1'])
  expect(named('sample')).toEqual([])
})

test('다시 그리면 이전 상태의 물체가 남거나 쌓이지 않는다', () => {
  const { view } = setup()
  const all: GameState = { ...createState(MAP), revealed: [...MAP.rocks, ...MAP.samples] }

  view.draw(all)
  view.draw(all)
  expect(named('rock')).toHaveLength(10)
  expect(named('sample')).toHaveLength(5)
  expect(named('dust')).toHaveLength(100 - 15)

  view.draw({ ...all, revealed: [] })
  expect(named('rock')).toEqual([])
  expect(named('sample')).toEqual([])
  expect(named('dust')).toHaveLength(100)
  expect(named('rover')).toHaveLength(1)
})

test('AC2.1 바위, 샘플, rover, 격자선의 기본색은 spec 6장과 같고 샘플은 스스로 빛난다', () => {
  setup().view.draw({ ...createState(MAP), revealed: [...MAP.rocks, ...MAP.samples] })
  const sample = named('sample')[0]

  expect(color(named('rock')[0])).toBe('#4C4F5C')
  expect(color(sample)).toBe('#4DF3E3')
  expect(sample.geometry.type).toBe('OctahedronGeometry')
  expect((sample.material as MeshStandardMaterial).emissiveIntensity).toBeGreaterThan(0)
  expect((sample.material as MeshStandardMaterial).emissive.getHexString()).toBe('4df3e3')
  expect(color(named('hull')[0])).toBe('#E8EDF2')
  const line = named('grid')[0].material as MeshStandardMaterial
  expect(color(named('grid')[0])).toBe('#F2BE8C') // 흙과 같은 계열의 모래색
  expect(line.transparent).toBe(true)
  expect(line.opacity).toBeCloseTo(0.5)
})

test('AC2.5 미공개 칸에서도 격자선이 보이도록 먼지보다 나중에 그린다', () => {
  setup().view.draw(createState(MAP))
  const dustOrder = Math.max(...named('dust').map(({ renderOrder }) => renderOrder))

  for (const line of named('grid')) expect(line.renderOrder).toBeGreaterThan(dustOrder)
})

test('AC2.1 바위는 칸 너비의 절반 이상이고 칸 안에서 지면에 붙어 있다', () => {
  setup().view.draw({ ...createState(MAP), revealed: MAP.rocks })

  for (const rock of named('rock')) {
    const box = bounds(rock)
    const size = box.getSize(new Vector3())
    expect(Math.max(size.x, size.z)).toBeGreaterThanOrEqual(0.5)
    expect(box.min.y).toBeLessThanOrEqual(0)
    expect(box.min.x).toBeGreaterThan(rock.position.x - 0.5)
    expect(box.max.x).toBeLessThan(rock.position.x + 0.5)
    expect(box.min.z).toBeGreaterThan(rock.position.z - 0.5)
    expect(box.max.z).toBeLessThan(rock.position.z + 0.5)
  }
})

test.each(['N', 'E', 'S', 'W'] as const)(
  'AC2.8 %s향 rover는 어느 부분도 지면에 닿지 않고(바퀴 없음) 밑면이 0.25~0.5칸 위이며 그림자를 드리운다',
  (direction) => {
    setup().view.draw({ ...createState(MAP), position: { x: 4, y: 6 }, direction })
    const [shadow] = named('rover-shadow')
    ;(gl.scene as Scene).updateMatrixWorld(true)

    const bottom = Math.min(...craftMeshes().map((mesh) => bounds(mesh).min.y))
    expect(bottom).toBeGreaterThanOrEqual(0.25)
    expect(bottom).toBeLessThanOrEqual(0.5)
    const center = bounds(shadow).getCenter(new Vector3())
    expect(center.y).toBeLessThan(0.05)
    expect(Math.abs(center.x - 4)).toBeLessThan(0.3)
    expect(Math.abs(center.z + 6)).toBeLessThan(0.3)
    expect(shadow.visible).toBe(true)
    expect((shadow.material as MeshStandardMaterial).opacity).toBeGreaterThan(0.3)
  },
)

// rover 기체와 그림자를 뺀 모든 물체와 카메라의 위치, 회전, 크기
function stillness() {
  const moving = new Set<Object3D>([...named('rover-shadow')])
  named('craft')[0].traverse((object) => moving.add(object))
  ;(gl.scene as Scene).updateMatrixWorld(true)
  const matrices: number[][] = []
  ;(gl.scene as Scene).traverse((object) => {
    if (!moving.has(object)) matrices.push(object.matrixWorld.toArray())
  })
  const camera = gl.camera as Camera
  return [...matrices, camera.matrixWorld.toArray(), camera.projectionMatrix.toArray()]
}

test('AC2.9, AC16.4 시간이 흐르면 rover의 높이만 변하고 수평 위치, 방향, 다른 물체와 카메라는 그대로다', () => {
  setup().view.draw({ ...createState(MAP), position: { x: 4, y: 6 }, direction: 'E' })
  const [craft] = named('craft')
  const at = (time: number) => {
    gl.loop!(time)
    return craft.getWorldPosition(new Vector3())
  }
  const middle = at(HOVER.period)
  const before = stillness()
  const shadowScale = named('rover-shadow')[0].scale.x
  const top = at(HOVER.period * 1.25)
  const topShadowScale = named('rover-shadow')[0].scale.x

  expect(top.y - middle.y).toBeCloseTo(HOVER.amplitude)
  expect(topShadowScale).toBeLessThan(shadowScale) // 그림자가 높이에 반응한다
  expect(stillness()).toEqual(before)
  const bottom = at(HOVER.period * 1.75)
  expect(bottom.y - middle.y).toBeCloseTo(-HOVER.amplitude)
  for (const { x, z } of [top, bottom]) {
    expect(x).toBeCloseTo(middle.x)
    expect(z).toBeCloseTo(middle.z)
  }
  expect(named('rover')[0].rotation.y).toBeCloseTo(-Math.PI / 2)
})

test('AC2.9, AC16.4 "동작 줄이기"에서는 반복해 그리지 않고 rover는 가운데 높이에 있다', () => {
  gl.reduced = true
  setup().view.draw(createState(MAP))

  expect(gl.loop).toBeNull()
  expect(named('craft')[0].position.y).toBe(HOVER.height)
  expect(gl.renders).toBeGreaterThan(0)
})

test('AC2.9 실행 중에 "동작 줄이기"를 켜면 멈추고 가운데 높이로, 끄면 다시 움직인다', () => {
  setup().view.draw(createState(MAP))
  gl.loop!(HOVER.period * 1.25)

  gl.reduced = true
  gl.listeners.get('motion')!()
  expect(gl.loop).toBeNull()
  expect(named('craft')[0].position.y).toBe(HOVER.height)

  gl.reduced = false
  gl.listeners.get('motion')!()
  expect(gl.loop).not.toBeNull()
})

test('AC16.4, AC20.11 dispose 뒤에는 반복 그리기를 하지 않고 창, 설정, 마우스를 듣지 않는다', () => {
  const { view } = setup()
  view.draw(createState(MAP))
  expect(gl.loop).not.toBeNull()
  expect([...gl.listeners.keys()].sort()).toEqual(['motion', 'mousedown', 'mousemove', 'resize', 'wheel'])

  view.dispose()

  expect(gl.loop).toBeNull()
  expect(gl.listeners.size).toBe(0)
})

test('AC16.1 창 크기가 바뀌면 다시 그린다', () => {
  gl.reduced = true
  setup().view.draw(createState(MAP))
  const renders = gl.renders

  gl.listeners.get('resize')!()

  expect(gl.renders).toBe(renders + 1)
})

// 지도 격자의 범위는 x -0.5~9.5, z -9.5~0.5
test('AC16.5 지도에 바위가 없으면 격자 안과 1칸 이내에 바위가 하나도 없고 격자 안의 지면은 아래로만 완만하게 파인다', () => {
  const empty: GameMap = { ...MAP, rocks: [] }
  setup(empty).view.draw({ ...createState(empty), revealed: [...MAP.rocks] })

  expect(named('rock')).toEqual([])
  const decor = named('decor-rock') as InstancedMesh[]
  expect(decor.length).toBeGreaterThan(0)
  const matrix = new Matrix4()
  for (const mesh of decor) {
    mesh.geometry.computeBoundingBox()
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix)
      const box = mesh.geometry.boundingBox!.clone().applyMatrix4(matrix)
      const dx = Math.max(-0.5 - box.max.x, box.min.x - 9.5)
      const dz = Math.max(-9.5 - box.max.z, box.min.z - 0.5)
      expect(Math.max(dx, dz)).toBeGreaterThanOrEqual(1)
    }
  }
  const positions = named('terrain')[0].geometry.getAttribute('position')
  let inside = 0
  let lowest = 0
  for (let i = 0; i < positions.count; i++) {
    const [x, y, z] = [positions.getX(i), positions.getY(i), positions.getZ(i)]
    if (x < -0.5 || x > 9.5 || z < -9.5 || z > 0.5) continue
    inside++
    // rover, 그림자, 샘플의 빛이 땅에 묻히지 않게 0보다 솟지 않는다
    expect(y).toBeLessThanOrEqual(0)
    expect(y).toBeGreaterThanOrEqual(-0.181)
    lowest = Math.min(lowest, y)
  }
  expect(inside).toBeGreaterThan(100)
  expect(lowest).toBeLessThan(-0.08) // 눈에 보이는 높낮이가 있다
})

test('AC7.4 먼지, 격자선, 번호는 지도의 바위, 샘플 배치와 관계없이 같다', () => {
  const decoration = (map: GameMap) => {
    setup(map).view.draw(createState(map))
    const parts = [...named('dust'), ...named('grid'), ...named('label')]
    return parts.map((part) => {
      const { position, scale } = part
      const vertices = part instanceof Mesh ? Array.from(part.geometry.getAttribute('position').array) : []
      return [...position.toArray(), ...scale.toArray(), ...vertices]
    })
  }
  const actual = decoration(MAP)

  expect(actual).toHaveLength(91 + 22 + 21)
  expect(decoration({ ...MAP, rocks: [], samples: [] })).toEqual(actual)
})

test('AC7.3 공개되지 않은 칸에는 그림자를 드리울 바위나 샘플이 없다', () => {
  setup().view.draw(createState(MAP))
  const casters: string[] = []
  ;(gl.scene as Scene).traverse((object) => {
    if (object instanceof Mesh && !(object instanceof InstancedMesh) && object.castShadow) casters.push(object.name)
  })

  expect(casters).toEqual(['rock'])
})

test('WebGL을 초기화할 수 없으면 예외를 던지고 canvas를 붙이지 않는다', () => {
  gl.fail = true

  expect(() => setup()).toThrow('WebGL unavailable')
})

test('dispose는 renderer와 WebGL context를 정리하고 canvas를 제거한다', () => {
  const { view, appended } = setup()
  expect(appended).toHaveLength(1)

  view.dispose()

  expect([gl.dispose, gl.forceContextLoss, gl.removed]).toEqual([1, 1, 1])
})

// target이 화면에서 차지하는 범위의 격자점마다 광선을 쏘아, target이 있는 점 중 others에 가리지 않은 비율을 구한다
function visibleRatio(target: Mesh[], others: Mesh[]) {
  const camera = gl.camera as Camera
  const box = screenBox(target)
  const targetSet = new Set<Object3D>(target)
  const raycaster = new Raycaster()
  let total = 0
  let visible = 0
  for (let i = 0; i <= 40; i++) {
    for (let j = 0; j <= 40; j++) {
      const x = box.left + ((box.right - box.left) * i) / 40
      const y = box.top + ((box.bottom - box.top) * j) / 40
      raycaster.setFromCamera(new Vector2((x / 1280) * 2 - 1, 1 - (y / 720) * 2), camera)
      const hits = raycaster.intersectObjects([...target, ...others], false)
      if (!hits.some(({ object }) => targetSet.has(object))) continue
      total++
      if (targetSet.has(hits[0].object)) visible++
    }
  }
  return visible / total
}

const onSampleCells = MAP.samples.flatMap((cell) =>
  (['N', 'E', 'S', 'W'] as const).map((direction) => ({ ...cell, direction })),
)

test.each(onSampleCells)(
  'AC2.4 샘플 칸 ($x,$y)에서 방향 $direction rover와 샘플이 서로 거의 가리지 않는다',
  ({ x, y, direction }) => {
    setup().view.draw({ ...createState(MAP), position: { x, y }, direction, revealed: [{ x, y }] })
    const [sample] = named('sample')
    const front = named('front')

    // 부유의 가장 높은 곳, 가운데, 가장 낮은 곳에서 모두 확인한다
    for (const time of [HOVER.period * 0.25, HOVER.period, HOVER.period * 1.75]) {
      gl.loop!(time)
      ;(gl.scene as Scene).updateMatrixWorld(true)

      expect(visibleRatio([sample], craftMeshes())).toBeGreaterThan(0.8)
      expect(visibleRatio(craftMeshes(), [sample])).toBeGreaterThan(0.9)
      expect(visibleRatio(front, [...craftMeshes().filter((mesh) => mesh !== front[0]), sample])).toBeGreaterThan(0.9)
    }
    // 샘플은 rover의 칸 안에 그린다
    expect(Math.abs(sample.position.x - x)).toBeLessThan(0.5)
    expect(Math.abs(sample.position.z + y)).toBeLessThan(0.5)
  },
)

test('rover가 없는 칸의 샘플은 칸 가운데에 원래 크기로 그린다', () => {
  const { view } = setup()
  const state = { ...createState(MAP), revealed: MAP.samples }
  view.draw({ ...state, position: MAP.samples[0] })
  view.draw(state) // rover가 떠난 뒤

  const samples = named('sample')
  expect(cells(samples)).toEqual(MAP.samples.map(({ x, y }) => `${x},${y}`).sort())
  expect(samples.map(({ scale }) => scale.toArray())).toEqual(Array(5).fill([1, 1, 1]))
})

test('AC5.2 채집한 뒤 다시 그리면 그 샘플만 장면에서 사라지고 rover는 남는다', () => {
  const { view } = setup()
  const before: GameState = { ...createState(MAP), position: MAP.samples[0], revealed: MAP.samples }
  view.draw(before)
  expect(named('sample')).toHaveLength(5)

  const { state } = applyCommand(MAP, before, 'F')
  view.draw(state)

  expect(cells(named('sample'))).toEqual(MAP.samples.slice(1).map(({ x, y }) => `${x},${y}`).sort())
  expect(named('rover')).toHaveLength(1)
})

// 틀(1280x720) 기준 화면 좌표. y는 아래로 커진다
function onScreen(point: Vector3) {
  const { x, y } = point.clone().project(gl.camera as Camera)
  return { x: ((x + 1) / 2) * 1280, y: ((1 - y) / 2) * 720 }
}

// mesh의 모든 꼭짓점을 화면에 옮긴 범위
function screenBox(meshes: Mesh[]) {
  ;(gl.scene as Scene).updateMatrixWorld(true)
  const points = meshes.flatMap((mesh) => {
    const positions = mesh.geometry.getAttribute('position')
    return Array.from({ length: positions.count }, (_, i) =>
      onScreen(new Vector3().fromBufferAttribute(positions, i).applyMatrix4(mesh.matrixWorld)),
    )
  })
  const xs = points.map(({ x }) => x)
  const ys = points.map(({ y }) => y)
  return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) }
}

test.each(['N', 'E', 'S', 'W'] as const)('AC2.8 %s향에서 기체와 그림자의 진한 부분 사이에 지면이 보인다', (direction) => {
  setup().view.draw({ ...createState(MAP), position: { x: 4, y: 2 }, direction })
  const [shadow] = named('rover-shadow')

  for (const time of [HOVER.period * 0.25, HOVER.period, HOVER.period * 1.75]) {
    gl.loop!(time)
    const craft = screenBox(craftMeshes())
    const center = bounds(shadow).getCenter(new Vector3())
    const depth = bounds(shadow).getSize(new Vector3()).z
    const coreTop = onScreen(center.clone().setZ(center.z - depth * 0.35))

    expect(coreTop.y - craft.bottom).toBeGreaterThan(3)
    // 그림자는 rover의 칸 (4,2) 안에 있다
    expect(Math.abs(center.x - 4)).toBeLessThan(0.5)
    expect(center.z + depth * 0.35).toBeLessThan(-2 + 0.5)
  }
})

test('AC2.2 게임 화면의 rover는 북향일 때 칸 너비의 80% 이상이다', () => {
  setup().view.draw({ ...createState(MAP), position: { x: 4, y: 2 }, direction: 'N' })
  const craft = screenBox(craftMeshes())
  const cell = onScreen(new Vector3(4.5, 0, -2)).x - onScreen(new Vector3(3.5, 0, -2)).x

  expect(craft.right - craft.left).toBeGreaterThan(cell * 0.8)
})

test('AC2.1 격자선, 번호, 북쪽 표시는 지형의 높낮이를 따라 지면에 칠해진다', () => {
  setup().view.draw(createState(MAP))
  const terrain = named('terrain')[0]
  terrain.updateMatrixWorld()
  const ray = new Raycaster()
  const labels = named('label')
  expect(labels).toHaveLength(21)

  for (const paint of [...named('grid'), ...labels]) {
    const positions = paint.geometry.getAttribute('position')
    for (let i = 0; i < positions.count; i += 23) {
      const vertex = new Vector3().fromBufferAttribute(positions, i).add(paint.position)
      ray.set(new Vector3(vertex.x, 5, vertex.z), new Vector3(0, -1, 0))
      const gap = vertex.y - ray.intersectObject(terrain)[0].point.y
      expect(gap).toBeGreaterThan(0) // 땅에 묻히지 않고
      expect(gap).toBeLessThan(0.06) // 떠 있지도 않다
    }
  }
}, 60_000) // 큰 지형에 광선을 여러 번 쏜다

test('AC2.2 번호와 북쪽 표시는 앞에 있는 rover와 바위를 덮어 그리지 않는다', () => {
  setup().view.draw(createState(MAP))

  for (const label of named('label')) expect((label.material as MeshStandardMaterial).depthTest).toBe(true)
})

test('AC16.5 격자 안의 지면은 음영에 기복이 있다', () => {
  setup().view.draw(createState(MAP))
  const { geometry } = named('terrain')[0]
  const positions = geometry.getAttribute('position')
  const normals = geometry.getAttribute('normal')
  const tilts: number[] = []
  for (let i = 0; i < positions.count; i++) {
    const [x, z] = [positions.getX(i), positions.getZ(i)]
    if (x > -0.5 && x < 9.5 && z > -9.5 && z < 0.5) tilts.push(1 - normals.getY(i))
  }

  expect(tilts.filter((tilt) => tilt > 0.005).length).toBeGreaterThan(tilts.length * 0.3)
})

// 칸 (x, y)의 먼지 꼭짓점: 칸 가운데 기준의 좌표와 불투명도
function dustAt(x: number, y: number) {
  const dust = named('dust').find(({ position }) => position.x === x && position.z === -y)!
  const positions = dust.geometry.getAttribute('position')
  const colors = dust.geometry.getAttribute('color')
  return Array.from({ length: positions.count }, (_, i) => ({ x: positions.getX(i), z: positions.getZ(i), alpha: colors.getW(i) }))
}

test('AC2.1 먼지는 미공개 칸끼리 이어지고, 공개 칸과의 경계는 부드럽게 사라진다', () => {
  setup().view.draw(createState(MAP))

  // 사방이 미공개인 칸은 가장자리까지 짙고 칸 밖으로 나가지 않는다
  for (const { x, z, alpha } of dustAt(5, 5)) {
    expect(alpha).toBeGreaterThan(0.8)
    expect(Math.max(Math.abs(x), Math.abs(z))).toBeLessThanOrEqual(0.501)
  }
  // 서쪽이 공개 칸인 (3,1)은 서쪽으로만 조금 번지며 끝에서 사라진다
  const edge = dustAt(3, 1)
  const west = Math.min(...edge.map(({ x }) => x))
  expect(west).toBeLessThan(-0.55)
  expect(west).toBeGreaterThanOrEqual(-0.701)
  expect(Math.max(...edge.filter(({ x }) => x === west).map(({ alpha }) => alpha))).toBe(0)
  expect(Math.max(...edge.map(({ x }) => x))).toBeLessThanOrEqual(0.501)
  // 칸의 가운데는 짙게 덮인다
  for (const { x, z, alpha } of edge) {
    if (Math.max(Math.abs(x), Math.abs(z)) < 0.25) expect(alpha).toBeGreaterThan(0.8)
  }
})

test('AC2.3 명령을 적용해 다시 그릴 때마다 rover, 앞 표시, 그림자가 새 상태를 따른다', () => {
  const { view } = setup()
  let state = createState(MAP)
  let time = 0
  const clock = vi.spyOn(performance, 'now')
  view.draw(state)
  const ahead = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] } as const

  for (const command of ['W', 'D', 'W', 'D', 'D', 'A', 'A', 'A'] as const) {
    const result = applyCommand(MAP, state, command)
    expect(result.state, command).not.toBe(state)
    state = result.state
    clock.mockReturnValue((time += 1000))
    view.draw(state)
    gl.loop!(time + 300) // 비행 이동이 끝난 뒤
    ;(gl.scene as Scene).updateMatrixWorld(true)

    const [rover] = named('rover')
    expect(rover.position.toArray()).toEqual([state.position.x, 0, 0 - state.position.y])
    const offset = bounds(named('front')[0]).getCenter(new Vector3()).sub(rover.position)
    const [dx, dz] = ahead[state.direction]
    expect(offset.x * dx + offset.z * dz, `앞 표시 ${state.direction}`).toBeGreaterThan(0.1)
    expect(Math.abs(offset.x * dz - offset.z * dx)).toBeLessThan(0.01)
    // 그림자는 방향과 무관하게 칸 안의 같은 자리에 있다
    const shadow = named('rover-shadow')[0].getWorldPosition(new Vector3()).sub(rover.position)
    expect(shadow.x).toBeCloseTo(0.05)
    expect(shadow.z).toBeCloseTo(0.28)
  }
})

test.each(['N', 'E', 'S', 'W'] as const)('AC2.9 %s향 rover의 밑면은 흔들리는 내내 0.25~0.5칸 위다', (direction) => {
  setup().view.draw({ ...createState(MAP), direction })
  const bottoms: number[] = []
  for (let time = HOVER.period; time <= HOVER.period * 2; time += HOVER.period / 20) {
    gl.loop!(time)
    ;(gl.scene as Scene).updateMatrixWorld(true)
    bottoms.push(Math.min(...craftMeshes().map((mesh) => bounds(mesh).min.y)))
  }

  expect(Math.min(...bottoms)).toBeGreaterThanOrEqual(0.25)
  expect(Math.max(...bottoms)).toBeLessThanOrEqual(0.5)
  expect(Math.max(...bottoms) - Math.min(...bottoms)).toBeGreaterThan(0.04)
})

test('AC16.4 흔들리는 동안 rover 그림자 밖의 재질과 하늘의 값은 변하지 않는다', () => {
  setup().view.draw({ ...createState(MAP), position: MAP.samples[0], revealed: [...MAP.samples, ...MAP.rocks] })
  const look = () => {
    const found: string[] = []
    ;(gl.scene as Scene).traverse((object) => {
      const { material } = object as Mesh
      if (!material || object.name === 'rover-shadow') return
      const { opacity, color, emissiveIntensity, uniforms } = material as unknown as Record<string, unknown>
      found.push(JSON.stringify({ opacity, color, emissiveIntensity, uniforms, visible: object.visible }))
    })
    return found
  }
  gl.loop!(HOVER.period)
  const before = look()
  gl.loop!(HOVER.period * 1.25)

  expect(look()).toEqual(before)
})

test('AC2.9 "동작 줄이기"에서는 상태를 다시 그려도 높이와 그림자가 그대로이고 반복 그리기가 없다', () => {
  gl.reduced = true
  const { view } = setup()
  view.draw(createState(MAP))
  const shadow = () => named('rover-shadow')[0]
  const before = shadow().scale.toArray()

  view.draw({ ...createState(MAP), position: { x: 0, y: 1 } })

  expect(gl.loop).toBeNull()
  expect(named('craft')[0].position.y).toBe(HOVER.height)
  expect(shadow().scale.toArray()).toEqual(before)
  expect(named('rover')[0].position.toArray()).toEqual([0, 0, -1])
})

test('AC7.4 숨은 바위, 샘플은 먼지의 색과 불투명도, 지형, 장식 바위 어디에도 흔적이 없다', () => {
  const look = (map: GameMap) => {
    setup(map).view.draw(createState(map))
    const found: unknown[] = []
    ;(gl.scene as Scene).traverse((object) => {
      // 공개된 바위 (2,1)은 두 지도에 모두 둔다
      const { geometry, instanceMatrix } = object as unknown as InstancedMesh
      const attributes = ['position', 'color', 'normal', 'uv'].map((key) => Array.from(geometry?.getAttribute(key)?.array ?? []))
      found.push([object.name, object.type, object.visible, object.renderOrder, object.position.toArray(), attributes, Array.from(instanceMatrix?.array ?? [])])
    })
    return found
  }
  const hidden: GameMap = { ...MAP, rocks: [{ x: 2, y: 1 }], samples: [] }

  expect(look(MAP)).toEqual(look(hidden))
})

test('AC7.3, AC7.4 이어서 그린 먼지는 같은 상태를 처음 그린 것과 같다 (이전 시야의 흔적 없음)', () => {
  const moved: GameState = { ...createState(MAP), position: { x: 0, y: 1 }, revealed: [...createState(MAP).revealed, { x: 0, y: 3 }, { x: 1, y: 3 }, { x: 2, y: 3 }] }
  const dust = () =>
    named('dust')
      .map((mesh) => [mesh.position.x, mesh.position.z, ...mesh.geometry.getAttribute('position').array, ...mesh.geometry.getAttribute('color').array].join())
      .sort()

  setup().view.draw(moved)
  const fresh = dust()
  const { view } = setup()
  view.draw(createState(MAP))
  const start = dust()
  view.draw(moved)
  expect(dust()).toEqual(fresh)
  view.draw(createState(MAP))
  expect(dust()).toEqual(start)
})

test('AC5.2 채집한 샘플의 결정과 빛이 모두 사라지고 바위와 먼지는 그대로다', () => {
  const { view } = setup()
  const before: GameState = { ...createState(MAP), position: MAP.samples[0], revealed: [MAP.samples[0], ...MAP.rocks] }
  const count = () => {
    let total = 0
    ;(gl.scene as Scene).traverse(() => total++)
    return total
  }
  view.draw(before)
  const [all, rocks, dust] = [count(), named('rock').length, named('dust').length]

  view.draw(applyCommand(MAP, before, 'F').state)

  expect(count()).toBe(all - 3) // 결정, 후광, 지면의 빛
  expect(named('rock')).toHaveLength(rocks)
  expect(named('dust')).toHaveLength(dust)
})

test('AC2.4 지도의 모든 바위가 공개되어도 샘플 칸의 rover와 샘플을 바위가 가리지 않는다', () => {
  for (const cell of MAP.samples) {
    setup().view.draw({ ...createState(MAP), position: cell, revealed: [...MAP.rocks, ...MAP.samples] })
    ;(gl.scene as Scene).updateMatrixWorld(true)
    const sample = named('sample').find(({ position }) => Math.abs(position.x - cell.x) < 0.5 && Math.abs(position.z + cell.y) < 0.5)!

    expect(visibleRatio([sample], [...named('rock'), ...craftMeshes()])).toBeGreaterThan(0.8)
    expect(visibleRatio(craftMeshes(), [...named('rock'), sample])).toBeGreaterThan(0.9)
  }
})

test('AC16.1, AC20.1 창을 1920x1080으로 키웠다 되돌려도 지도는 가운데 틀의 같은 자리에 있다', () => {
  const container = { clientWidth: 1280, clientHeight: 720, append() {} }
  const view = createMapScene(container as unknown as HTMLElement, MAP)
  view.draw(createState(MAP))
  const point = new Vector3(0, 0, 0)
  const at = () => {
    const { x, y } = point.clone().project(gl.camera as Camera)
    return [((x + 1) / 2) * container.clientWidth, ((1 - y) / 2) * container.clientHeight]
  }
  const [x, y] = at()

  Object.assign(container, { clientWidth: 1920, clientHeight: 1080 })
  gl.listeners.get('resize')!()
  expect(at()[0]).toBeCloseTo(x + 320)
  expect(at()[1]).toBeCloseTo(y + 180)

  Object.assign(container, { clientWidth: 1280, clientHeight: 720 })
  gl.listeners.get('resize')!()
  expect(at()[0]).toBeCloseTo(x)
  expect(at()[1]).toBeCloseTo(y)
})

test('AC16.4 새로 불러와도 지형, 장식 바위, 지표 무늬가 같다', async () => {
  const load = async () => {
    vi.resetModules()
    const { createMapScene: create } = await import('./mapScene')
    create({ clientWidth: 1280, clientHeight: 720, append() {} } as unknown as HTMLElement, MAP).draw(createState(MAP))
    return [...named('terrain'), ...named('decor-rock'), ...named('dust')].map((object) => {
      const { geometry, material, instanceMatrix } = object as InstancedMesh
      const map = (material as MeshStandardMaterial).map?.image as { data?: Uint8Array } | undefined
      return [
        Array.from(geometry.getAttribute('position').array),
        Array.from(geometry.getAttribute('color')?.array ?? []),
        Array.from(instanceMatrix?.array ?? []),
        Array.from(map?.data ?? []).join(),
      ]
    })
  }
  const first = await load()

  expect(first.length).toBeGreaterThan(90)
  expect(await load()).toEqual(first)
}, 60_000)

// 여기부터 비행 이동(F09). draw를 부른 시각을 정해 두고 반복 그리기의 시간을 직접 진행한다
const HEADINGS = { N: 0, E: -Math.PI / 2, S: Math.PI, W: Math.PI / 2 }
const turned = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from))
const at = (x: number, y: number, direction: GameState['direction'] = 'N'): GameState => ({
  ...createState(MAP),
  position: { x, y },
  direction,
})

// from을 그린 뒤 시각 1000에 to를 그린다. after(ms)는 그로부터 ms가 지난 화면을 그린다
function flight(from: GameState, to: GameState) {
  const clock = vi.spyOn(performance, 'now').mockReturnValue(1000)
  const { view } = setup()
  view.draw(from)
  view.draw(to)
  const [rover] = named('rover')
  const after = (ms: number) => gl.loop!(1000 + ms)
  return { view, rover, clock, after }
}

test.each([
  ['N', 4, 7],
  ['E', 5, 6],
  ['S', 4, 5],
  ['W', 3, 6],
] as const)('AC17.1 %s향 W는 rover와 그림자가 두 칸 사이를 직선으로 지나 300ms 안에 새 칸에 닿는다', (direction, x, y) => {
  const { rover, after } = flight(at(4, 6, direction), at(x, y, direction))
  const progress = () => {
    ;(gl.scene as Scene).updateMatrixWorld(true)
    const shadow = named('rover-shadow')[0].getWorldPosition(new Vector3())
    expect(shadow.x - rover.position.x).toBeCloseTo(0.05)
    expect(shadow.z - rover.position.z).toBeCloseTo(0.28)
    const dx = x - 4
    const dz = 6 - y
    const along = (rover.position.x - 4) * dx + (rover.position.z + 6) * dz
    expect((rover.position.x - 4) * dz - (rover.position.z + 6) * dx).toBeCloseTo(0)
    return along
  }
  expect(progress()).toBeCloseTo(0) // 그리자마자는 이전 칸이다

  let last = 0
  for (const ms of [50, 100, 150, 200]) {
    after(ms)
    const now = progress()
    expect(now).toBeGreaterThan(last)
    expect(now).toBeLessThan(1)
    last = now
  }
  after(300)
  expect(rover.position.toArray()).toEqual([x, 0, 0 - y])
})

test.each([
  ['N', 'A', 'W'],
  ['W', 'A', 'S'],
  ['S', 'A', 'E'],
  ['E', 'A', 'N'],
  ['N', 'D', 'E'],
  ['E', 'D', 'S'],
  ['S', 'D', 'W'],
  ['W', 'D', 'N'],
] as const)('AC17.2 %s향에서 %s는 90도 안에서 부드럽게 돌아 %s향이 된다', (from, command, to) => {
  const { state } = applyCommand(MAP, at(4, 6, from), command)
  expect(state.direction).toBe(to)
  const { rover, after } = flight(at(4, 6, from), state)
  const side = command === 'A' ? 1 : -1 // A는 위에서 보아 반시계
  const angle = () => turned(HEADINGS[from], rover.rotation.y) * side
  expect(angle()).toBeCloseTo(0)

  let last = 0
  for (const ms of [50, 100, 150, 200]) {
    after(ms)
    expect(angle()).toBeGreaterThan(last)
    expect(angle()).toBeLessThan(Math.PI / 2)
    last = angle()
    expect(rover.position.toArray()).toEqual([4, 0, -6])
    // 도는 중에도 그림자는 같은 자리에 있다
    ;(gl.scene as Scene).updateMatrixWorld(true)
    const shadow = named('rover-shadow')[0].getWorldPosition(new Vector3()).sub(rover.position)
    expect(shadow.x).toBeCloseTo(0.05)
    expect(shadow.z).toBeCloseTo(0.28)
  }
  after(300)
  expect(rover.rotation.y).toBe(HEADINGS[to])
})

test('AC17.3 60Hz 화면에서 300ms 안에 도착한 모습을 그린다', () => {
  const { rover, after } = flight(at(0, 0), at(0, 1))
  let renders = gl.renders
  let arrived = Infinity
  for (let ms = 1000 / 60; ms <= 400; ms += 1000 / 60) {
    after(ms)
    if (gl.renders > renders && rover.position.z === -1) arrived = Math.min(arrived, ms)
    renders = gl.renders
  }

  expect(arrived).toBeLessThanOrEqual(300)
})

test('AC17.3 이동이 끝나기 전에 다음 상태가 오면 앞 이동을 마친 자리에서 다음 이동을 시작한다', () => {
  const { view, rover, clock, after } = flight(at(0, 0), at(0, 1))
  after(100)
  clock.mockReturnValue(1100)
  view.draw(at(0, 1, 'E'))
  expect(rover.position.toArray()).toEqual([0, 0, -1])
  expect(rover.rotation.y).toBeCloseTo(0)

  after(150)
  clock.mockReturnValue(1160)
  view.draw(at(1, 1, 'E'))
  expect(rover.position.toArray()).toEqual([0, 0, -1])
  expect(rover.rotation.y).toBe(HEADINGS.E)

  after(460)
  expect(rover.position.toArray()).toEqual([1, 0, -1])
  expect(rover.rotation.y).toBe(HEADINGS.E)
})

test('AC17.3 시야와 샘플의 위치는 비행을 기다리지 않고 바로 바뀐다', () => {
  const sample = MAP.samples[0]
  const from = at(sample.x, sample.y - 1)
  flight(from, applyCommand(MAP, from, 'W').state)

  const [crystal] = named('sample')
  expect(crystal.scale.x).toBeLessThan(1) // 모서리로 비켜 있다
  expect(named('dust').some(({ position }) => position.x === 0 && position.z === -(sample.y + 2))).toBe(false)
})

test.each([
  ['바위로의 W 실패', at(2, 0, 'N'), 'W'],
  ['지도 밖 W 실패', at(0, 0, 'W'), 'W'],
  ['F 채집', at(0, 4, 'E'), 'F'],
] as const)('AC17.4 %s에서는 rover가 움직이거나 돌지 않는다', (_, from, command) => {
  const { rover, after } = flight(from, { ...applyCommand(MAP, from, command).state })

  for (const ms of [0, 50, 125, 300]) {
    after(ms)
    expect(rover.position.toArray()).toEqual([from.position.x, 0, 0 - from.position.y])
    expect(rover.rotation.y).toBe(HEADINGS[from.direction])
  }
})

test('AC17.5 "동작 줄이기"에서는 그리는 즉시 새 위치와 방향이다', () => {
  gl.reduced = true
  const { view } = setup()
  view.draw(at(0, 0))
  view.draw(at(0, 1, 'E'))

  expect(named('rover')[0].position.toArray()).toEqual([0, 0, -1])
  expect(named('rover')[0].rotation.y).toBe(HEADINGS.E)
  expect(gl.loop).toBeNull()
})

test('AC17.5 이동 중에 "동작 줄이기"를 켜면 곧바로 도착한다', () => {
  const { rover, after } = flight(at(0, 0), at(0, 1))
  after(50)

  gl.reduced = true
  gl.listeners.get('motion')!()

  expect(rover.position.toArray()).toEqual([0, 0, -1])
})

test('AC17.6 첫 그림은 비행 없이 곧바로 그 위치다', () => {
  vi.spyOn(performance, 'now').mockReturnValue(1000)
  setup().view.draw(at(4, 6, 'S'))
  const [rover] = named('rover')

  for (const ms of [0, 50, 125]) {
    gl.loop!(1000 + ms)
    expect(rover.position.toArray()).toEqual([4, 0, -6])
    expect(rover.rotation.y).toBe(HEADINGS.S)
  }
})

test('AC17.6 이동 중에도 부유 흔들림이 F08의 범위에서 계속된다', () => {
  const { after } = flight(at(0, 0), at(0, 1))
  const [craft] = named('craft')

  for (const ms of [40, 80, 120, 160, 200]) {
    after(ms)
    expect(craft.position.y).toBeCloseTo(hoverHeight(1000 + ms))
    expect(Math.abs(craft.position.y - HOVER.height)).toBeLessThanOrEqual(HOVER.amplitude)
  }
})

// 앱과 같이 명령열을 300ms 간격으로 적용하며 60Hz의 반복 그리기를 진행한다. 매 순간의 rover 자세를 모은다
function play(input: string) {
  const clock = vi.spyOn(performance, 'now').mockReturnValue(1000)
  const { view } = setup()
  let runner = createRunner(MAP)
  view.draw(runner.game)
  const [rover] = named('rover')
  const poses: { x: number; z: number; angle: number }[] = []
  const sample = () => poses.push({ x: rover.position.x, z: rover.position.z, angle: rover.rotation.y })
  sample()
  let time = 1000
  let frame = 1000
  runner = submit(MAP, { ...runner, input })
  for (;;) {
    clock.mockReturnValue(time)
    view.draw(runner.game)
    sample()
    for (; frame < time + 300; frame += 1000 / 60) {
      gl.loop!(frame)
      sample()
    }
    if (runner.queue.length === 0) break
    time += 300
    runner = step(MAP, runner)
  }
  return { rover, poses, game: runner.game }
}

test.each([
  ['WWDWW', 2, 2, 'E', 91],
  ['DDDD', 0, 0, 'N', 96],
  ['AAAA', 0, 0, 'N', 96],
] as const)('AC17.1~17.3 %s를 300ms 간격으로 실행하면 순간이동 없이 이어지고 끝은 상태와 같다', (input, x, y, direction, fuel) => {
  const { rover, poses, game } = play(input)

  expect([game.position, game.direction, game.fuel]).toEqual([{ x, y }, direction, fuel])
  expect(rover.position.toArray()).toEqual([x, 0, 0 - y])
  expect(rover.rotation.y).toBe(HEADINGS[direction])
  // 한 번 그리는 간격(약 33ms)에 움직이는 양은 한 칸, 90도의 일부다
  for (let i = 1; i < poses.length; i++) {
    expect(Math.hypot(poses[i].x - poses[i - 1].x, poses[i].z - poses[i - 1].z)).toBeLessThan(0.2)
    expect(Math.abs(turned(poses[i - 1].angle, poses[i].angle))).toBeLessThan(0.2 * (Math.PI / 2))
  }
})

test.each([
  ['D', -1],
  ['A', 1],
] as const)('AC17.2 %s를 네 번 이어서 실행하면 매번 같은 방향으로만 돌아 한 바퀴가 된다', (command, side) => {
  const { poses } = play(command.repeat(4))
  let total = 0
  for (let i = 1; i < poses.length; i++) {
    const delta = turned(poses[i - 1].angle, poses[i].angle) * side
    expect(delta).toBeGreaterThan(-1e-9)
    total += delta
  }

  expect(total).toBeCloseTo(Math.PI * 2)
})

test('AC17.3 반복 그리기가 한 번도 없이 상태가 이어서 와도 마지막 상태에 닿는다', () => {
  const clock = vi.spyOn(performance, 'now').mockReturnValue(1000)
  const { view } = setup()
  for (const state of [at(0, 0), at(0, 1), at(0, 2), at(0, 2, 'E'), at(1, 2, 'E')]) view.draw(state)
  const [rover] = named('rover')
  expect(rover.position.toArray()).toEqual([0, 0, -2]) // 마지막 이동의 출발점

  gl.loop!(clock() + 5000)

  expect(rover.position.toArray()).toEqual([1, 0, -2])
  expect(rover.rotation.y).toBe(HEADINGS.E)
})

test('AC17.1 draw 시각보다 이른 시각의 반복 그리기에도 rover는 출발점 뒤로 밀리지 않는다', () => {
  const { rover, after } = flight(at(4, 6), at(4, 7))

  after(-16)

  expect(rover.position.toArray()).toEqual([4, 0, -6])
})

test('AC17.4 이동을 마친 뒤 같은 자세를 다시 그려도(W 다음의 F) 이전 칸으로 돌아가지 않는다', () => {
  const { view, rover, clock, after } = flight(at(0, 3), at(0, 4))
  after(300)
  clock.mockReturnValue(1300)
  view.draw(applyCommand(MAP, at(0, 4), 'F').state)

  for (const ms of [300, 350, 425, 600]) {
    expect(rover.position.toArray()).toEqual([0, 0, -4])
    expect(rover.rotation.y).toBeCloseTo(0)
    after(ms + 40)
  }
})

test('AC17.5 "동작 줄이기"를 끄면 다음 이동은 지금 자리에서 다시 날아간다', () => {
  gl.reduced = true
  const clock = vi.spyOn(performance, 'now').mockReturnValue(1000)
  const { view } = setup()
  view.draw(at(0, 0))
  view.draw(at(0, 1))
  gl.reduced = false
  gl.listeners.get('motion')!()
  clock.mockReturnValue(2000)
  view.draw(at(0, 2))
  const [rover] = named('rover')

  gl.loop!(2125)
  expect(rover.position.z).toBeCloseTo(-1.5)
  gl.loop!(2300)
  expect(rover.position.toArray()).toEqual([0, 0, -2])
})

test('AC17.6 화면을 해제하고 다시 들어가면 이전 위치에서 날아오지 않는다', () => {
  const first = flight(at(0, 0), at(0, 1))
  first.view.dispose() // 비행 중에 해제
  expect(gl.loop).toBeNull()

  setup().view.draw(createState(MAP))
  const [rover] = named('rover')

  expect(rover.position.toArray()).toEqual([0, 0, 0])
  gl.loop!(1100)
  expect(rover.position.toArray()).toEqual([0, 0, 0])
})

test('AC17.1 비행 중 갱신하지 않는 햇빛 그림자를 rover 기체가 만들지 않는다 (이전 칸에 남지 않게)', () => {
  setup().view.draw(createState(MAP))

  expect(craftMeshes().filter(({ castShadow }) => castShadow)).toEqual([])
})

// 여기부터 다시 시작(F06). 초기화는 앱과 같이 createRunner의 새 상태를 그리는 것이다
test.each([
  ['한 칸 이동 중', 'W', 100],
  ['한 칸 옆에 도착한 뒤', 'W', 400],
  ['여러 칸 이동 중', 'WWWW', 100],
  ['방향을 바꿔 이동 중', 'DW', 100],
  ['180도 돌아선 뒤', 'DD', 400],
  ['제자리 회전 중', 'A', 100],
] as const)('AC11.5 %s에 초기화를 그리면 rover가 바로 시작 위치와 방향이고 이후 수평으로 움직이지 않는다', (_, input, elapsed) => {
  const clock = vi.spyOn(performance, 'now').mockReturnValue(1000)
  const { view } = setup()
  let runner = createRunner(MAP)
  view.draw(runner.game)
  runner = submit(MAP, { ...runner, input })
  view.draw(runner.game)
  while (runner.queue.length > 0) view.draw((runner = step(MAP, runner)).game)
  gl.loop!(1000 + elapsed)
  const [rover] = named('rover')

  clock.mockReturnValue(1000 + elapsed)
  view.draw(createRunner(MAP).game)

  for (const ms of [0, 50, 125, 300, 1000]) {
    if (ms > 0) gl.loop!(1000 + elapsed + ms)
    expect(rover.position.toArray()).toEqual([0, 0, 0])
    expect(rover.rotation.y).toBe(HEADINGS.N)
  }
})

test('AC11.5 초기화를 그리면 채집한 샘플과 시야의 먼지가 시작 화면과 같고, 다음 이동은 다시 날아간다', () => {
  const clock = vi.spyOn(performance, 'now').mockReturnValue(1000)
  const { view } = setup()
  let runner = createRunner(MAP)
  view.draw(runner.game)
  const start = { dust: cells(named('dust')), rock: cells(named('rock')), sample: cells(named('sample')) }
  runner = submit(MAP, { ...runner, input: 'WWWWF' })
  view.draw(runner.game)
  while (runner.queue.length > 0) view.draw((runner = step(MAP, runner)).game)

  view.draw(createRunner(MAP).game)
  expect({ dust: cells(named('dust')), rock: cells(named('rock')), sample: cells(named('sample')) }).toEqual(start)

  clock.mockReturnValue(2000)
  view.draw(submit(MAP, { ...createRunner(MAP), input: 'W' }).game)
  gl.loop!(2125)
  expect(named('rover')[0].position.z).toBeCloseTo(-0.5)
})

test('AC11.5 연료가 2만 남은 상태를 초기화해 그려도 바로 시작 자세이고, 부유 흔들림은 계속된다', () => {
  const clock = vi.spyOn(performance, 'now').mockReturnValue(1000)
  const { view } = setup()
  view.draw(createState(MAP))
  view.draw({ ...at(4, 6, 'S'), fuel: 2 })

  clock.mockReturnValue(1100)
  view.draw(createRunner(MAP).game)
  const [rover] = named('rover')
  const [craft] = named('craft')

  expect(rover.position.toArray()).toEqual([0, 0, 0])
  expect(rover.rotation.y).toBe(HEADINGS.N)
  for (const time of [HOVER.period * 1.25, HOVER.period * 1.75]) {
    gl.loop!(time)
    expect(craft.position.y).toBeCloseTo(hoverHeight(time))
    expect(rover.position.toArray()).toEqual([0, 0, 0])
  }
})

test('AC11.5 "동작 줄이기"에서 초기화를 그려도 시작 자세, 시작 샘플과 먼지이고 반복 그리기가 없다', () => {
  gl.reduced = true
  const { view } = setup()
  view.draw(createState(MAP))
  const start = { dust: cells(named('dust')), sample: cells(named('sample')) }
  view.draw({ ...at(0, 4, 'E'), fuel: 89, revealed: [...MAP.samples], samples: [] })

  view.draw(createRunner(MAP).game)

  expect(named('rover')[0].position.toArray()).toEqual([0, 0, 0])
  expect(named('rover')[0].rotation.y).toBe(HEADINGS.N)
  expect({ dust: cells(named('dust')), sample: cells(named('sample')) }).toEqual(start)
  expect(gl.loop).toBeNull()
})

// 여기부터 추적 카메라(F11). 마우스 조작은 window의 listener로 넣는다
function mouse(type: string, values: object = {}) {
  const event = { button: 0, buttons: 1, clientX: 0, clientY: 0, deltaY: 0, target: { closest: () => null }, preventDefault() {}, ...values }
  ;(gl.listeners.get(type) as unknown as (event: object) => void)(event)
}

// 시작 시점에서 방위(도), 높이각, 거리를 바꾼다. 드래그 1px의 크기는 큰 값과 작은 값의 차이로 잰다
function aim(azimuth: number, elevation: 'low' | 'start' | 'high', distance: 'near' | 'start' | 'far') {
  const camera = gl.camera as PerspectiveCamera
  const target = () => named('rover')[0].position.clone().setY(0.5)
  const heading = () => {
    const offset = camera.position.clone().sub(target())
    return Math.atan2(offset.x, offset.z)
  }
  const drag = (dx: number, dy: number) => {
    mouse('mousedown')
    mouse('mousemove', { clientX: dx, clientY: dy })
    mouse('mousemove', { buttons: 0 })
  }
  const before = heading()
  drag(1, 0)
  const perPixel = turned(before, heading())
  drag(-1, 0)
  drag(turned(heading(), (azimuth * Math.PI) / 180) / perPixel, 0)
  if (elevation !== 'start') drag(0, elevation === 'high' ? 100_000 : -100_000)
  if (distance !== 'start') mouse('wheel', { deltaY: distance === 'far' ? 1_000_000 : -1_000_000 })
  ;(gl.scene as Scene).updateMatrixWorld(true)
}

// 카메라에서 본 보는 점까지의 수평 거리와 방향
function view() {
  const camera = gl.camera as PerspectiveCamera
  return camera.position.clone().sub(named('rover')[0].position)
}

test('AC20.1 게임 화면의 카메라는 rover를 남쪽 뒤에서 보고, rover가 있는 칸을 따른다', () => {
  setup().view.draw(at(4, 6, 'E'))
  const offset = view()

  expect(offset.x).toBeCloseTo(0)
  expect(offset.y).toBeCloseTo(0.5 + 4.5 * Math.sin((20 * Math.PI) / 180))
  expect(offset.z).toBeCloseTo(4.5 * Math.cos((20 * Math.PI) / 180))
})

test('AC20.4 W의 비행 중에 카메라는 rover의 그 시각 위치를 따라가고 방위, 높이각, 거리는 같다', () => {
  const clock = vi.spyOn(performance, 'now').mockReturnValue(1000)
  const { view: scene } = setup()
  scene.draw(at(4, 6, 'E'))
  aim(130, 'start', 'far')
  const before = view().toArray()
  scene.draw(at(5, 6, 'E'))

  for (const ms of [0, 50, 125, 200, 300]) {
    gl.loop!(clock() + ms)
    view().toArray().forEach((value, i) => expect(value).toBeCloseTo(before[i]))
    if (ms === 125) expect(named('rover')[0].position.x).toBeCloseTo(4.5)
  }
  expect((gl.camera as Camera).position.x).toBeCloseTo(5 + before[0])
})

test('AC20.4 회전, 부유, 실패한 명령에는 카메라가 변하지 않는다', () => {
  const clock = vi.spyOn(performance, 'now').mockReturnValue(1000)
  const { view: scene } = setup()
  scene.draw(at(0, 0, 'W'))
  const camera = () => (gl.camera as Camera).matrixWorld.toArray()
  const before = camera()

  scene.draw(applyCommand(MAP, at(0, 0, 'W'), 'W').state) // 지도 밖
  scene.draw({ ...at(0, 0, 'N'), fuel: 99 })
  for (const ms of [50, 125, 300, 750, 2250]) {
    gl.loop!(clock() + ms)
    expect(camera()).toEqual(before)
  }
})

test('AC20.4 "동작 줄이기"에서는 그리는 즉시 따라가고 드래그와 휠은 바로 다시 그린다', () => {
  gl.reduced = true
  const { view: scene } = setup()
  scene.draw(at(0, 0))
  scene.draw(at(0, 1))
  expect((gl.camera as Camera).position.z).toBeCloseTo(-1 + 4.5 * Math.cos((20 * Math.PI) / 180))

  const renders = gl.renders
  mouse('mousedown')
  mouse('mousemove', { clientX: 100 })
  mouse('wheel', { deltaY: 100 })

  expect(gl.renders).toBe(renders + 2)
  expect(gl.loop).toBeNull()
})

test('AC20.5 초기화를 그리면 보는 점이 바로 시작 칸이 되고 방위, 높이각, 거리는 유지된다', () => {
  const clock = vi.spyOn(performance, 'now').mockReturnValue(1000)
  const { view: scene } = setup()
  scene.draw(createState(MAP))
  aim(-70, 'high', 'far')
  const kept = view().toArray()
  scene.draw({ ...at(4, 6, 'S'), fuel: 50 })
  gl.loop!(clock() + 5000)

  scene.draw(createRunner(MAP).game)

  expect(named('rover')[0].position.toArray()).toEqual([0, 0, 0])
  view().toArray().forEach((value, i) => expect(value).toBeCloseTo(kept[i]))
})

// rover 기체의 꼭짓점 중 일부
function craftPoints() {
  return craftMeshes().flatMap((mesh) => {
    const positions = mesh.geometry.getAttribute('position')
    const step = Math.max(1, Math.floor(positions.count / 4))
    return Array.from({ length: Math.ceil(positions.count / step) }, (_, i) =>
      new Vector3().fromBufferAttribute(positions, i * step).applyMatrix4(mesh.matrixWorld),
    )
  })
}

test.each([
  [0, 0],
  [9, 0],
  [0, 9],
  [9, 9],
])(
  'AC20.6 모서리 (%i,%i)의 어느 방위, 높이각, 거리에서도 지형과 장식 바위가 rover를 가리지 않고 카메라는 땅 위다',
  (x, y) => {
    setup().view.draw(at(x, y))
    const blockers = [...named('terrain'), ...named('decor-rock')]
    ;(gl.scene as Scene).updateMatrixWorld(true)
    const raycaster = new Raycaster()
    const points = [...craftPoints().filter((_, i) => i % 5 === 0), new Vector3(x, 0.5, -y), named('rover-shadow')[0].getWorldPosition(new Vector3())]

    for (let azimuth = 0; azimuth < 360; azimuth += 45) {
      for (const elevation of ['low', 'high'] as const) {
        for (const distance of ['near', 'far'] as const) {
          setup().view.draw(at(x, y))
          aim(azimuth, elevation, distance)
          const camera = (gl.camera as Camera).position
          const config = `방위 ${azimuth} ${elevation} ${distance}`

          raycaster.set(new Vector3(camera.x, 50, camera.z), new Vector3(0, -1, 0))
          raycaster.far = Infinity
          const [ground] = raycaster.intersectObjects(blockers, false)
          expect(camera.y, config).toBeGreaterThan(ground.point.y + 0.2)

          const hidden = points.filter((point) => {
            const direction = point.clone().sub(camera)
            raycaster.set(camera, direction.clone().normalize())
            raycaster.far = direction.length() - 0.005
            return raycaster.intersectObjects(blockers, false).length > 0
          })
          expect(hidden, config).toEqual([])
        }
      }
    }
  },
  300_000,
)

test('AC20.6 지형은 어느 칸의 카메라에서도 안개 너머까지 사방으로 이어진다', () => {
  setup().view.draw(createState(MAP))
  const box = bounds(named('terrain')[0])
  const reach = (gl.scene as Scene & { fog: { far: number } }).fog.far + 9

  expect(box.min.x).toBeLessThan(0 - reach)
  expect(box.max.x).toBeGreaterThan(9 + reach)
  expect(box.min.z).toBeLessThan(-9 - reach)
  expect(box.max.z).toBeGreaterThan(0 + reach)
  // 사방에 장식 바위가 있다
  const sides = [0, 0, 0, 0]
  const matrix = new Matrix4()
  for (const mesh of named('decor-rock') as InstancedMesh[]) {
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix)
      const { x, z } = new Vector3().setFromMatrixPosition(matrix)
      if (x < -5) sides[0]++
      if (x > 14) sides[1]++
      if (z < -14) sides[2]++
      if (z > 5) sides[3]++
    }
  }
  for (const count of sides) expect(count).toBeGreaterThan(100)
})

test('AC20.6 하늘은 화면 좌표가 아니라 보는 방향으로 그려 시점과 함께 돌아간다', () => {
  setup().view.draw(createState(MAP))
  const sky = (gl.scene as Scene).getObjectByName('sky') as Mesh
  const { vertexShader, uniforms } = sky.material as ShaderMaterial

  expect(vertexShader).toContain('viewMatrix')
  expect(uniforms).toEqual({})
})

test.each(onSampleCells)(
  'AC20.7 샘플 칸 ($x,$y)의 방향 $direction rover는 시작 높이각의 네 방위에서 샘플을 완전히 가리지 않는다',
  ({ x, y, direction }) => {
    for (const azimuth of [0, 90, 180, 270]) {
      setup().view.draw({ ...createState(MAP), position: { x, y }, direction, revealed: [{ x, y }] })
      aim(azimuth, 'start', 'start')
      const [sample] = named('sample')

      expect(visibleRatio([sample], craftMeshes()), `방위 ${azimuth}`).toBeGreaterThan(0.2)
      expect(visibleRatio(named('front'), [sample]), `방위 ${azimuth}`).toBeGreaterThan(0.9)
    }
  },
)

test('AC20.5 화면을 해제하고 다시 들어가면 드래그, 휠로 바꾼 시점이 아니라 시작 시점이다', () => {
  const first = setup()
  first.view.draw(createState(MAP))
  const start = view().toArray()
  aim(140, 'high', 'far')
  expect(view().toArray()).not.toEqual(start)
  first.view.dispose()

  setup().view.draw(createState(MAP))

  expect(view().toArray()).toEqual(start)
})

test('AC20.5 창 크기를 바꿨다 되돌려도 방위, 높이각, 거리와 보는 점은 같다', () => {
  const container = { clientWidth: 1280, clientHeight: 720, append() {} }
  createMapScene(container as unknown as HTMLElement, MAP).draw(createState(MAP))
  aim(110, 'high', 'far')
  const camera = () => (gl.camera as Camera).matrixWorld.toArray()
  const before = camera()

  for (const [width, height] of [[1920, 1080], [1280, 720]]) {
    Object.assign(container, { clientWidth: width, clientHeight: height })
    gl.listeners.get('resize')!()
    expect(camera()).toEqual(before)
  }
})

test('AC20.5 비행 중에 초기화를 그리면 카메라는 이후의 반복 그리기에서도 미끄러지지 않는다', () => {
  // 이동에는 연료가 든다. 연료가 늘어야 초기화로 판단한다
  const { view: scene, after } = flight(at(4, 6), { ...at(4, 7), fuel: 98 })
  after(100)

  scene.draw(createRunner(MAP).game)
  const camera = () => (gl.camera as Camera).matrixWorld.toArray()
  const start = camera()

  expect((gl.camera as Camera).position.x).toBeCloseTo(0)
  for (const ms of [140, 200, 300, 1000]) {
    after(ms)
    expect(camera()).toEqual(start)
  }
})

test('AC20.4 비행 중에 "동작 줄이기"를 켜면 카메라도 곧바로 도착한 rover를 본다', () => {
  const { after } = flight(at(0, 0), at(0, 1))
  after(50)

  gl.reduced = true
  gl.listeners.get('motion')!()

  expect(view().z).toBeCloseTo(4.5 * Math.cos((20 * Math.PI) / 180))
  expect((gl.camera as Camera).position.z).toBeCloseTo(-1 + 4.5 * Math.cos((20 * Math.PI) / 180))
})

test('AC20.11 WebGL을 초기화할 수 없으면 마우스 listener를 남기지 않는다', () => {
  gl.fail = true

  expect(() => setup()).toThrow('WebGL unavailable')
  expect(gl.listeners.size).toBe(0)
})

// 시작 높이각에서 방위를 15도씩 돌리며 확인한다. 칸의 배치는 모든 샘플 칸에서 같다
test.each(['N', 'E', 'S', 'W'] as const)(
  'AC20.7 %s향 rover는 어느 방위에서도 같은 칸의 샘플을 완전히 가리지 않고 앞 표시가 보인다 (부유 높낮이 포함)',
  (direction) => {
    const cell = MAP.samples[1]
    setup().view.draw({ ...createState(MAP), position: cell, direction, revealed: [cell] })
    const [sample] = named('sample')
    const front = named('front')
    const body = craftMeshes().filter((mesh) => mesh !== front[0])
    let turnedTo = 0

    for (let azimuth = 0; azimuth < 360; azimuth += 15) {
      aim(azimuth, 'start', 'start')
      const offset = view()
      turnedTo = Math.atan2(offset.x, offset.z)
      expect(turned(turnedTo, (azimuth * Math.PI) / 180), `방위 ${azimuth}`).toBeCloseTo(0)
      for (const time of [HOVER.period * 0.25, HOVER.period * 1.75]) {
        gl.loop!((azimuth + 1) * HOVER.period * 2 + time)
        ;(gl.scene as Scene).updateMatrixWorld(true)
        expect(visibleRatio([sample], craftMeshes()), `샘플, 방위 ${azimuth}`).toBeGreaterThan(0.2)
        expect(visibleRatio(front, [...body, sample]), `앞 표시, 방위 ${azimuth}`).toBeGreaterThan(0.5)
      }
    }
  },
  300_000,
)

// 모서리가 아닌 가장자리 칸에서, 지형이 가장 가리기 쉬운 낮은 높이각으로 방위를 15도씩 돌린다
test.each([
  [4, 0],
  [0, 4],
  [9, 5],
  [5, 9],
])(
  'AC20.6 가장자리 (%i,%i)에서 낮게 한 바퀴 돌려도 지형과 장식 바위가 rover를 가리지 않는다',
  (x, y) => {
    setup().view.draw(at(x, y))
    const blockers = [...named('terrain'), ...named('decor-rock')]
    ;(gl.scene as Scene).updateMatrixWorld(true)
    const points = [new Vector3(x, 0.5, -y), named('rover-shadow')[0].getWorldPosition(new Vector3())]
    const raycaster = new Raycaster()

    for (const distance of ['near', 'far'] as const) {
      for (let azimuth = 15; azimuth < 360; azimuth += 30) {
        aim(azimuth, 'low', distance)
        const camera = (gl.camera as Camera).position
        for (const point of points) {
          const direction = point.clone().sub(camera)
          raycaster.set(camera, direction.clone().normalize())
          raycaster.far = direction.length() - 0.005
          expect(raycaster.intersectObjects(blockers, false), `방위 ${azimuth} ${distance}`).toEqual([])
        }
      }
    }
  },
  300_000,
)

test('AC18.1 해제하면 장면에서 이미 빠진 것까지 geometry, material, texture, 그림자 map을 정리한다', () => {
  const { view } = setup()
  const seen = new Set<object>()
  const left = new Set<string>()
  const shadows: ReturnType<typeof vi.spyOn>[] = []
  const watch = (resource: object | null | undefined, name: string) => {
    if (!resource || seen.has(resource)) return
    seen.add(resource)
    const key = `${name}#${seen.size}`
    left.add(key)
    ;(resource as Texture).addEventListener('dispose', () => left.delete(key))
  }
  const collect = () =>
    (gl.scene as Scene).traverse((object) => {
      if (object instanceof DirectionalLight && object.castShadow) shadows.push(vi.spyOn(object.shadow, 'dispose'))
      const { geometry, material, name } = object as Mesh
      if (!material) return
      if (object instanceof InstancedMesh) watch(object, `${name} instances`)
      const { map, bumpMap } = material as MeshStandardMaterial
      if (!(object instanceof Sprite)) watch(geometry, `${name} geometry`) // Sprite의 geometry는 three가 함께 쓰는 것이다
      watch(material as MeshStandardMaterial, `${name} material`)
      watch(map, `${name} map`)
      watch(bumpMap, `${name} bumpMap`)
    })
  const everywhere = Array.from({ length: 100 }, (_, i) => ({ x: i % 10, y: Math.floor(i / 10) }))

  view.draw(createState(MAP)) // 먼지
  collect()
  view.draw({ ...createState(MAP), revealed: everywhere }) // 바위와 샘플
  collect()
  view.draw({ ...createState(MAP), revealed: everywhere, samples: [] }) // 먼지와 샘플이 모두 빠진다
  view.dispose()

  expect([...left]).toEqual([])
  expect(shadows[0]).toHaveBeenCalled()
}, 60_000)
