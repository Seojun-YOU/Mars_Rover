// WebGL만 가짜로 바꾸고, 타이틀 배경의 실제 three.js 장면을 검사한다
import { Vector3, type Camera, type InstancedMesh, type Mesh, type MeshStandardMaterial, type Object3D, type Scene, type Texture } from 'three'
import { afterAll, beforeAll, beforeEach, expect, test, vi } from 'vitest'
import { HOVER } from './layout'
import { createTitleScene } from './titleScene'

const gl = vi.hoisted(() => ({
  scene: undefined as unknown,
  camera: undefined as unknown,
  fail: false,
  appended: 0,
  loop: null as null | ((time: number) => void),
  reduced: false,
  listeners: new Set<unknown>(),
  released: 0,
}))

vi.mock('three', async (importOriginal) => ({
  ...(await importOriginal<typeof import('three')>()),
  WebGLRenderer: class {
    domElement = { remove() {} }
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
      gl.scene = scene
      gl.camera = camera
    }
    dispose() {
      gl.released++
    }
    forceContextLoss() {}
  },
}))

beforeAll(() => {
  vi.stubGlobal('window', {
    devicePixelRatio: 1,
    addEventListener: (_: string, listener: unknown) => gl.listeners.add(listener),
    removeEventListener: (_: string, listener: unknown) => gl.listeners.delete(listener),
    matchMedia: () => ({
      get matches() {
        return gl.reduced
      },
      addEventListener: (_: string, listener: unknown) => gl.listeners.add(listener),
      removeEventListener: (_: string, listener: unknown) => gl.listeners.delete(listener),
    }),
  })
})
afterAll(() => vi.unstubAllGlobals())
beforeEach(() => Object.assign(gl, { scene: undefined, loop: null, reduced: false, fail: false, appended: 0 }))

const setup = () => createTitleScene({ clientWidth: 1280, clientHeight: 720, append() {} } as unknown as HTMLElement)
const named = (name: string) => (gl.scene as Scene).getObjectByName(name) as Object3D
const height = () => named('craft').position.y

test('AC13.3, AC2.9 타이틀의 rover는 그림자 위에 떠서 위아래로만 흔들리고, dispose 뒤에는 멈춘다', () => {
  const view = setup()
  const craft = () => named('craft').getWorldPosition(new Vector3())
  expect(named('rover-shadow')).toBeDefined()

  gl.loop!(HOVER.period)
  ;(gl.scene as Scene).updateMatrixWorld(true)
  const middle = craft()
  gl.loop!(HOVER.period * 1.25)
  ;(gl.scene as Scene).updateMatrixWorld(true)

  expect(height()).toBeCloseTo(HOVER.height + HOVER.amplitude)
  expect(craft().y).toBeGreaterThan(middle.y)
  expect(craft().x).toBeCloseTo(middle.x)
  expect(craft().z).toBeCloseTo(middle.z)

  view.dispose()
  expect(gl.loop).toBeNull()
})

test('AC18.1 타이틀 화면을 해제하면 geometry, material, texture, listener, renderer를 정리한다', () => {
  gl.listeners.clear()
  gl.released = 0
  const view = setup()
  const left = new Set<object>()
  ;(gl.scene as Scene).traverse((object) => {
    const { geometry, material } = object as Mesh
    if (!material) return
    const { map, bumpMap } = material as MeshStandardMaterial
    for (const resource of [geometry, material as MeshStandardMaterial, map, bumpMap]) {
      if (!resource || left.has(resource)) continue
      left.add(resource)
      ;(resource as Texture).addEventListener('dispose', () => left.delete(resource))
    }
  })
  expect(left.size).toBeGreaterThan(5)
  expect(gl.listeners.size).toBeGreaterThan(0)

  view.dispose()

  expect(left.size).toBe(0)
  expect(gl.listeners.size).toBe(0)
  expect([gl.loop, gl.released]).toEqual([null, 1])
})

test('AC2.9 "동작 줄이기"에서 타이틀의 rover는 정지해 있다', () => {
  gl.reduced = true
  setup()

  expect(gl.loop).toBeNull()
  expect(height()).toBe(HOVER.height)
})

test('AC16.4 타이틀에서 rover와 그림자 외의 물체와 카메라는 시간이 흘러도 그대로다', () => {
  setup()
  const still = () => {
    const scene = gl.scene as Scene
    scene.updateMatrixWorld(true)
    const moving = new Set<Object3D>([named('rover-shadow')])
    named('craft').traverse((object) => moving.add(object))
    const found: number[][] = []
    scene.traverse((object) => {
      if (!moving.has(object)) found.push(object.matrixWorld.toArray())
    })
    const camera = gl.camera as Camera
    return [...found, camera.matrixWorld.toArray(), camera.projectionMatrix.toArray()]
  }
  gl.loop!(HOVER.period)
  const before = still()
  gl.loop!(HOVER.period * 1.25)

  expect(still()).toEqual(before)
})

test('AC16.4 타이틀의 지형과 장식 바위는 새로 불러와도 같다', async () => {
  const load = async () => {
    vi.resetModules()
    const { createTitleScene: create } = await import('./titleScene')
    create({ clientWidth: 1280, clientHeight: 720, append() {} } as unknown as HTMLElement)
    const found: number[][] = []
    ;(gl.scene as Scene).traverse((object) => {
      const { geometry, instanceMatrix } = object as InstancedMesh
      if (object.name === 'terrain') found.push(Array.from(geometry.getAttribute('position').array))
      if (object.name === 'decor-rock') found.push(Array.from(instanceMatrix.array))
    })
    return found
  }
  const first = await load()

  expect(first.length).toBeGreaterThan(1)
  expect(await load()).toEqual(first)
}, 60_000)

test('WebGL을 초기화할 수 없으면 타이틀 배경은 예외를 던지고 canvas를 붙이지 않는다', () => {
  gl.fail = true
  const container = { clientWidth: 1280, clientHeight: 720, append: () => gl.appended++ }

  expect(() => createTitleScene(container as unknown as HTMLElement)).toThrow('WebGL unavailable')
  expect(gl.appended).toBe(0)
})
