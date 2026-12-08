// 추적 카메라의 시점 계산과 마우스 조작. window와 document만 가짜로 바꾼다
import { Vector3, type PerspectiveCamera } from 'three'
import { afterAll, beforeAll, beforeEach, expect, test, vi } from 'vitest'
import { createFollowCamera } from './followCamera'
import { fitCamera } from './layout'

const listeners = new Map<string, (event: unknown) => void>()
let dialog: object | null = null // 떠 있는 종료 창

beforeAll(() => {
  vi.stubGlobal('window', {
    addEventListener: (type: string, listener: (event: unknown) => void) => listeners.set(type, listener),
    removeEventListener: (type: string, listener: unknown) => {
      if (listeners.get(type) === listener) listeners.delete(type)
    },
  })
  vi.stubGlobal('document', { querySelector: (selector: string) => (selector === '.end-layer' ? dialog : null) })
})
afterAll(() => vi.unstubAllGlobals())
beforeEach(() => {
  listeners.clear()
  dialog = null
})

function setup() {
  const view = createFollowCamera()
  const changed = vi.fn()
  const dispose = view.listen(changed)
  return { view, camera: view.camera, changed, dispose }
}

// 3D 화면(ui = false)이나 UI(ui = true)에서 일어난 마우스 사건
function fire(type: string, values: object = {}, ui = false) {
  const event = {
    button: 0,
    buttons: 1,
    clientX: 0,
    clientY: 0,
    deltaY: 0,
    target: { closest: (selector: string) => (ui && selector !== '.end-layer' ? {} : null) },
    preventDefault: vi.fn(),
    ...values,
  }
  listeners.get(type)?.(event)
  return event
}

function drag(dx: number, dy: number, ui = false) {
  fire('mousedown', {}, ui)
  fire('mousemove', { clientX: dx, clientY: dy })
  fire('mousemove', { clientX: dx, clientY: dy, buttons: 0 })
}

// 보는 점에서 본 카메라의 방위(남쪽이 0), 높이각(도), 거리
function orbit(camera: PerspectiveCamera, target = new Vector3(0, 0.5, 0)) {
  const offset = camera.position.clone().sub(target)
  const distance = offset.length()
  return {
    azimuth: (Math.atan2(offset.x, offset.z) * 180) / Math.PI,
    elevation: (Math.asin(offset.y / distance) * 180) / Math.PI,
    distance,
  }
}

function onFrame(camera: PerspectiveCamera, point: Vector3, width = 1280, height = 720) {
  const { x, y } = point.clone().project(camera)
  return { x: ((x + 1) / 2) * width - (width - 1280) / 2, y: ((1 - y) / 2) * height - (height - 720) / 2 }
}

test('AC20.1 시작 카메라는 rover의 남쪽, 높이각 20도, 거리 4.5, 세로 화각 50도다', () => {
  const { camera } = setup()
  const { azimuth, elevation, distance } = orbit(camera)

  expect(azimuth).toBeCloseTo(0)
  expect(elevation).toBeCloseTo(20)
  expect(distance).toBeCloseTo(4.5)
  expect(camera.fov).toBe(50)
  expect(camera.position.z).toBeGreaterThan(0)
})

test.each([
  [1280, 720],
  [1920, 1080],
])('AC20.1 창이 %i x %i여도 보는 점은 틀의 (640, 430)이고 지평선은 HUD 아래다', (width, height) => {
  const { camera } = setup()
  fitCamera(camera, width, height)

  const target = onFrame(camera, new Vector3(0, 0.5, 0), width, height)
  expect(Math.abs(target.x - 640)).toBeLessThan(10)
  expect(Math.abs(target.y - 430)).toBeLessThan(10)
  const horizon = onFrame(camera, new Vector3(0, camera.position.y, -10_000), width, height)
  expect(horizon.y).toBeGreaterThan(98)
  expect(horizon.y).toBeLessThan(430)
})

test('AC20.2 상하 드래그는 높이각을 10~70도 안에서만 바꾼다 (끌어내리면 위에서 본다)', () => {
  const { camera, changed } = setup()

  drag(0, 40)
  expect(orbit(camera).elevation).toBeGreaterThan(20)
  drag(0, 100_000)
  expect(orbit(camera).elevation).toBeCloseTo(70)
  drag(0, -100_000)
  expect(orbit(camera).elevation).toBeCloseTo(10)
  expect(camera.position.y).toBeGreaterThan(0.9)
  expect(orbit(camera).distance).toBeCloseTo(4.5)
  expect(changed).toHaveBeenCalled()
})

test('AC20.2 좌우 드래그는 제한 없이 한 바퀴를 넘어 돌고 보는 점의 화면 위치는 같다', () => {
  const { camera } = setup()
  fire('mousedown')
  let total = 0
  let last = 0
  for (let x = 50; x <= 3000; x += 50) {
    fire('mousemove', { clientX: x })
    const { azimuth, elevation } = orbit(camera)
    const turned = ((azimuth - last + 540) % 360) - 180
    expect(turned).toBeLessThan(0) // 계속 같은 쪽으로 돈다
    expect(elevation).toBeCloseTo(20)
    total -= turned
    last = azimuth
    expect(onFrame(camera, new Vector3(0, 0.5, 0)).x).toBeCloseTo(640)
  }

  expect(total).toBeGreaterThan(720)
})

test('AC20.3 휠은 거리를 3~9 안에서만 바꾸고 방향은 그대로다', () => {
  const { camera, changed } = setup()

  fire('wheel', { deltaY: 100 })
  expect(orbit(camera).distance).toBeGreaterThan(4.5)
  fire('wheel', { deltaY: 1_000_000 })
  expect(orbit(camera).distance).toBeCloseTo(9)
  fire('wheel', { deltaY: -1_000_000 })
  expect(orbit(camera).distance).toBeCloseTo(3)
  expect(orbit(camera).elevation).toBeCloseTo(20)
  expect(orbit(camera).azimuth).toBeCloseTo(0)
  expect(changed).toHaveBeenCalledTimes(3)
})

test('AC20.4, AC20.5 보는 점을 옮겨도 사용자가 맞춘 방위, 높이각, 거리는 그대로다', () => {
  const { view, camera } = setup()
  drag(200, 50)
  fire('wheel', { deltaY: 200 })
  const before = orbit(camera)

  view.follow({ x: 7, z: -3 })

  const after = orbit(camera, new Vector3(7, 0.5, -3))
  expect(after.azimuth).toBeCloseTo(before.azimuth)
  expect(after.elevation).toBeCloseTo(before.elevation)
  expect(after.distance).toBeCloseTo(before.distance)
})

test('AC20.11 UI에서 시작한 드래그와 휠은 시점을 바꾸지 않고 기본 동작을 막지 않는다', () => {
  const { camera, changed } = setup()
  const before = camera.matrixWorld.toArray()

  const down = fire('mousedown', {}, true)
  fire('mousemove', { clientX: 300, clientY: 100 })
  const wheel = fire('wheel', { deltaY: 500 }, true)

  expect(camera.matrixWorld.toArray()).toEqual(before)
  expect(changed).not.toHaveBeenCalled()
  expect(down.preventDefault).not.toHaveBeenCalled()
  expect(wheel.preventDefault).not.toHaveBeenCalled()
})

test('AC20.11 3D에서 시작한 드래그는 UI 위를 지나도 계속된다', () => {
  const { camera } = setup()

  fire('mousedown')
  fire('mousemove', { clientX: 100 }, true)

  expect(orbit(camera).azimuth).not.toBeCloseTo(0)
})

test('AC20.12 3D 화면의 누름과 휠은 기본 동작(포커스 이동, 글자 선택, 스크롤)을 막는다', () => {
  setup()

  expect(fire('mousedown').preventDefault).toHaveBeenCalled()
  expect(fire('mousedown', { button: 2 }).preventDefault).toHaveBeenCalled()
  expect(fire('wheel', { deltaY: 100 }).preventDefault).toHaveBeenCalled()
})

test('카메라는 왼쪽 버튼의 드래그에만 돌고, 버튼을 놓은 뒤의 이동에는 돌지 않는다', () => {
  const { camera } = setup()

  fire('mousedown', { button: 2, buttons: 2 })
  fire('mousemove', { clientX: 300, buttons: 2 })
  fire('mousemove', { clientX: 600, buttons: 0 })
  expect(orbit(camera).azimuth).toBeCloseTo(0)

  fire('mousedown')
  fire('mousemove', { buttons: 0 })
  fire('mousemove', { clientX: 300 })
  expect(orbit(camera).azimuth).toBeCloseTo(0)
})

test('AC20.11 해제하면 카메라 조작의 listener가 제거된다', () => {
  const { dispose } = setup()
  expect([...listeners.keys()].sort()).toEqual(['mousedown', 'mousemove', 'wheel'])

  dispose()

  expect(listeners.size).toBe(0)
})

// 위의 fire는 어떤 selector에도 같은 답을 한다. 여기서는 실제 class 이름과 대조한다
const within = (...classes: string[]) => ({
  closest: (selector: string) => (selector.split(',').some((part) => classes.includes(part.trim().slice(1))) ? {} : null),
})

test.each(['hud', 'minimap', 'controls', 'error', 'command', 'run', 'restart'])(
  'AC20.11 .%s 위에서 시작한 드래그와 휠은 시점을 바꾸지 않는다',
  (name) => {
    const { camera, changed } = setup()
    const before = camera.matrixWorld.toArray()
    const target = within(name)

    fire('mousedown', { target })
    fire('mousemove', { clientX: 300, clientY: 100 })
    fire('wheel', { target, deltaY: 500 })

    expect(camera.matrixWorld.toArray()).toEqual(before)
    expect(changed).not.toHaveBeenCalled()
  },
)

test.each(['screen', 'game', 'map', 'map-failed', 'backdrop', ''])(
  'AC20.11 UI가 아닌 곳(class "%s")에서 시작한 드래그와 휠은 시점을 바꾼다',
  (name) => {
    const { camera, changed } = setup()
    const target = within(name)

    fire('mousedown', { target })
    fire('mousemove', { clientX: 100 })
    fire('wheel', { target, deltaY: 100 })

    expect(orbit(camera).azimuth).not.toBeCloseTo(0)
    expect(orbit(camera).distance).toBeGreaterThan(4.5)
    expect(changed).toHaveBeenCalledTimes(2)
  },
)

test('AC20.11 3D에서 끌다가 놓친 뒤 UI에서 새로 누르면 이전 드래그가 이어지지 않는다', () => {
  const { camera } = setup()

  fire('mousedown')
  fire('mousedown', {}, true)
  fire('mousemove', { clientX: 300 })

  expect(orbit(camera).azimuth).toBeCloseTo(0)
})

test('AC20.3 휠의 deltaY가 0이면(가로 휠) 거리가 그대로이고, 한계에서 반대로 굴리면 바로 움직인다', () => {
  const { camera } = setup()

  fire('wheel', { deltaY: 0 })
  expect(orbit(camera).distance).toBeCloseTo(4.5)
  fire('wheel', { deltaY: 1_000_000 })
  fire('wheel', { deltaY: -100 })
  expect(orbit(camera).distance).toBeLessThan(9)
})

test('AC20.2 가장 낮고 가까워도, 가장 높고 멀어도 카메라는 지면 위이고 뒤집히지 않는다', () => {
  const { camera } = setup()

  for (const [dy, deltaY] of [[-100_000, -1_000_000], [-100_000, 1_000_000], [100_000, -1_000_000], [100_000, 1_000_000]]) {
    drag(0, dy)
    fire('wheel', { deltaY })
    expect(camera.position.y).toBeGreaterThan(1)
    expect(new Vector3(0, 1, 0).applyQuaternion(camera.quaternion).y).toBeGreaterThan(0)
  }
})

test('AC20.1 시작 시점에는 rover 둘레 3 x 3칸의 가운데가 모두 틀 안, HUD 아래에 있다', () => {
  const { camera } = setup()

  for (const x of [-1, 0, 1]) {
    for (const z of [-1, 0, 1]) {
      const point = onFrame(camera, new Vector3(x, 0, z))
      expect(point.x).toBeGreaterThan(0)
      expect(point.x).toBeLessThan(1280)
      expect(point.y).toBeGreaterThan(98)
      expect(point.y).toBeLessThan(720)
    }
  }
})

test('AC9.3 종료 창이 떠 있으면 새 드래그, 휠, 끄던 드래그 모두 시점을 바꾸지 않는다', () => {
  const { camera, changed } = setup()
  const before = camera.matrixWorld.toArray()
  const target = within('end-layer')

  fire('mousedown') // 창이 뜨기 전에 끌기 시작
  dialog = {}
  fire('mousemove', { target, clientX: 200 })
  fire('mousedown', { target })
  fire('mousemove', { target, clientX: 300, clientY: 100 })
  fire('wheel', { target, deltaY: 500 })

  expect(camera.matrixWorld.toArray()).toEqual(before)
  expect(changed).not.toHaveBeenCalled()
})

test('AC9.3 끄는 중에 종료 창이 뜨면 커서가 창 밖에 있어도 시점을 바꾸지 않는다', () => {
  const { camera, changed } = setup()
  const before = camera.matrixWorld.toArray()

  fire('mousedown')
  dialog = {}
  fire('mousemove', { clientX: -300 }) // 창 밖에서는 대상이 종료 막이 아니다

  expect(camera.matrixWorld.toArray()).toEqual(before)
  expect(changed).not.toHaveBeenCalled()
})
