// 지도와 게임 상태를 받아 행성 지형 위에 그리기만 한다. 색과 모양은 docs/spec.md 6장
import {
  AdditiveBlending,
  CanvasTexture,
  Color,
  Float32BufferAttribute,
  Fog,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  OctahedronGeometry,
  PlaneGeometry,
  Scene,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
} from 'three'
import type { GameMap } from '../game/map'
import type { GameState } from '../game/state'
import {
  GRAIN_MEAN,
  HAZE,
  addLights,
  createDecorRocks,
  createRockGeometry,
  createRockMaterial,
  createSkyDome,
  createTerrain,
  dataTexture,
  fbm,
  grainTexture,
  groundSurface,
  groundUv,
  hash,
  smoothstep,
  tiltNormals,
  type Boulder,
} from './environment'
import { createFollowCamera } from './followCamera'
import { axisLabels, sceneObjects, type Point } from './layout'
import { createRover } from './rover'
import { createStage } from './stage'

// 지표의 낮은 둔덕과 얕은 구덩이. 지면의 높낮이와 음영이 함께 따른다
const DENTS = [[1.6, -3.2, 0.5], [6.8, -1.4, 0.6], [3.4, -7.2, 0.75], [8.3, -8.1, 0.45], [0.9, -6.1, 0.35], [5.3, -4.4, 0.4]]
function relief(x: number, z: number) {
  let value = (fbm(x * 0.8 + 31, z * 0.8) - 0.5) * 1.1 + (fbm(x * 2.3, z * 2.3 + 9) - 0.5) * 0.2
  for (const [cx, cz, r] of DENTS) {
    const d = Math.hypot(x - cx, z - cz) / r
    if (d < 1.8) value += r * 0.26 * ((d < 1 ? -(1 - d * d) : 0) + 0.4 * Math.exp(-(((d - 1) / 0.25) ** 2)))
  }
  return value
}

const DEPTH = 0.18 // 지도 안에서 가장 깊이 파이는 곳 (칸)
// 낮은 곳일수록 파인다. 위로는 솟지 않아 rover의 그림자, 바위, 샘플의 빛이 묻히지 않는다
const sink = (x: number, z: number) => -DEPTH * smoothstep(-0.3, 0.3, -relief(x, z))

// 지면에 칠하는 것(격자선, 번호)의 꼭짓점을 지형의 높낮이에 맞추고 같은 음영을 준다
function drape(geometry: PlaneGeometry, height: (x: number, z: number) => number) {
  const positions = geometry.getAttribute('position')
  for (let i = 0; i < positions.count; i++) positions.setY(i, height(positions.getX(i), positions.getZ(i)) + 0.027) // 지형 mesh의 면이 height보다 솟는 폭만큼 띄운다
  geometry.computeVertexNormals()
  tiltNormals(geometry, relief)
  return geometry
}

// center의 둘레는 촘촘히, 멀어질수록 성기게 나눈 좌표. 안개에 잠기는 거리 너머까지 간다
function spread(center: number) {
  const offsets = [0]
  while (offsets[offsets.length - 1] < 95) {
    const last = offsets[offsets.length - 1]
    offsets.push(last + Math.min(3, 0.2 + Math.max(0, last - 12) * 0.1))
  }
  return [...offsets.slice(1).map((v) => -v).reverse(), ...offsets].map((v) => center + v)
}

// 지도와 그 바깥의 지형. height는 그 지면의 높이다
function createLand(size: number) {
  const edge = size - 0.5
  // 격자 가장자리에서의 거리
  const distance = (x: number, z: number) => Math.max(-0.5 - x, x - edge, -edge - z, z - 0.5, 0)
  const craters = [[-6, -2, 2.3], [15.5, -5, 2.8], [13.5, 3, 1.4], [-9, -8.5, 1.8], [-4, 4.5, 1.3], [20, 1, 3]]

  const height = (x: number, z: number) => {
    const outside = Math.hypot(Math.max(-1.8 - x, 0, x - (size + 0.8)), Math.max(-(size + 0.8) - z, 0, z - 1.8))
    let rise = (fbm(x * 0.24 + 11, z * 0.24) - 0.45) * 2.4 + (fbm(x * 0.9, z * 0.9 + 5) - 0.5) * 0.35
    for (const [cx, cz, r] of craters) {
      const d = Math.hypot(x - cx, z - cz) / r
      if (d < 1.8) rise += r * 0.3 * ((d < 1 ? -(1 - d * d) : 0) + 0.45 * Math.exp(-(((d - 1) / 0.22) ** 2)))
    }
    const value = rise * smoothstep(0, 2.8, outside)
    // 낮게 돌아보는 카메라가 땅에 묻히거나 rover가 가리지 않게, 솟은 곳은 지도에서의 거리에 비례해 누른다
    const limit = 0.08 * distance(x, z)
    const land = (value > 0 && limit > 0 ? limit * Math.tanh(value / limit) : Math.min(value, 0)) || 0
    return land + sink(x, z) * (1 - smoothstep(0, 2, distance(x, z))) || 0
  }

  // 지도 안팎이 같은 땅으로 보이게, 바깥의 흙색은 불규칙한 경계로 천천히 섞고 얼룩은 지도 안에도 둔다
  const board = new Color('#B8643C')
  const soil = new Color('#8E4429')
  const dark = new Color('#6A3223')
  const pale = new Color('#CE8452')

  const color = (x: number, z: number) => {
    const outside = distance(x, z)
    return board
      .clone()
      .lerp(soil, smoothstep(0.3, 6, outside + (fbm(x * 0.45, z * 0.45 + 7) - 0.5) * 5))
      .lerp(dark, smoothstep(0.48, 0.72, fbm(x * 0.34, z * 0.34 + 20)) * (0.45 + 0.4 * smoothstep(0, 3, outside)))
      .lerp(pale, smoothstep(0.5, 0.76, fbm(x * 0.5 + 40, z * 1.2 + x * 0.3)) * 0.6)
      .multiplyScalar((0.86 + 0.28 * fbm(x * 1.7, z * 1.7)) * (1 + relief(x, z) * 0.22))
  }

  const middle = (size - 1) / 2
  const terrain = createTerrain(spread(middle), spread(-middle), height, color, groundSurface(), relief)

  // 장식 바위: 격자에서 1칸 이상 떨어진 곳에만 둔다. 지도에 가까울수록 작게 두어 rover를 가리지 않는다
  const boulders: Boulder[] = []
  for (let i = 0; i < 3200; i++) {
    const big = i % 9 === 0
    const x = middle + (hash(i, 1) - 0.5) * 64
    const z = -middle + (hash(i, 2) - 0.5) * 64
    const radius = Math.min(big ? 0.2 + hash(i, 3) ** 2 * 0.55 : 0.035 + hash(i, 4) ** 2 * 0.13, 0.09 * distance(x, z))
    const gap = distance(x, z) - radius * 1.5
    const onNorthLabel = z < -9 && z > -13 && Math.abs(x - middle) < 2
    if (gap >= (big ? 1.4 : 1.05) && !onNorthLabel) boulders.push({ x, y: height(x, z) + radius * 0.2, z, size: radius })
  }

  return { objects: [terrain, ...createDecorRocks(boulders)], height }
}

const SPILL = 0.2 // 먼지가 공개 칸 쪽으로 옅게 번지는 폭

// 미공개 칸을 덮는 낮고 짙은 먼지. 이웃한 먼지와 이어지고, open인 쪽(서, 동, 북, 남)은 흩어지며 사라진다.
// 모양은 칸의 위치와 공개 여부로만 정한다
function createDust(cx: number, cz: number, [west, east, north, south]: boolean[], height: (x: number, z: number) => number) {
  const left = -0.5 - (west ? SPILL : 0)
  const right = 0.5 + (east ? SPILL : 0)
  const back = -0.5 - (north ? SPILL : 0)
  const front = 0.5 + (south ? SPILL : 0)
  const geometry = new PlaneGeometry(right - left, front - back, 14, 14)
    .rotateX(-Math.PI / 2)
    .translate((left + right) / 2, 0, (back + front) / 2)
  const positions = geometry.getAttribute('position')
  const uvs = geometry.getAttribute('uv')
  const base = new Color('#33222A')
  const wisp = new Color('#6B4146')
  const deep = new Color('#1C121A')
  const colors: number[] = []
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i)
    const z = positions.getZ(i)
    const wx = cx + x
    const wz = cz + z
    const puff = fbm(wx * 2.4, wz * 2.4)
    // 열린 경계에서 바깥쪽으로 나간 거리
    const beyond = Math.max(west ? -0.5 - x : -1, east ? x - 0.5 : -1, north ? -0.5 - z : -1, south ? z - 0.5 : -1)
    const ragged = beyond + (fbm(wx * 3.5, wz * 3.5) - 0.5) * 0.55
    const cover = smoothstep(SPILL, -0.16, ragged) * smoothstep(SPILL - 0.005, SPILL * 0.5, beyond)
    positions.setY(i, height(wx, wz) + 0.025 + cover * smoothstep(0.2, 0.8, puff) * 0.052)
    uvs.setXY(i, ...groundUv(wx, wz))
    // 칸을 넘어 이어지는 바람결
    const color = base
      .clone()
      .lerp(wisp, smoothstep(0.5, 0.76, fbm(wx * 0.9 + wz * 0.5, wz * 2.2 - wx * 0.4)))
      .lerp(deep, smoothstep(0.5, 0.28, puff))
      .multiplyScalar((0.7 + puff * 0.6) / GRAIN_MEAN)
    // 옅은 곳은 아래의 지표가 비친다
    colors.push(color.r, color.g, color.b, cover * (0.82 + 0.17 * smoothstep(0.25, 0.7, puff)))
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 4))
  geometry.computeVertexNormals()
  tiltNormals(geometry, relief, cx, cz)
  return geometry
}

const PAINT = '#F2BE8C' // 격자선과 번호: 흙과 같은 계열의 밝은 모래색

// 번호와 북쪽 표시는 지면에 칠한 글자다. 글자의 위가 북쪽이다
function createLabel(text: string, [x, , z]: Point, height: (x: number, z: number) => number) {
  const canvas = document.createElement('canvas')
  canvas.width = text.length > 1 ? 160 : 64
  canvas.height = 64
  const context = canvas.getContext('2d')!
  context.font = 'bold 46px sans-serif'
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.fillStyle = '#FFFFFF' // 색은 재질이 입힌다
  context.fillText(text, canvas.width / 2, canvas.height / 2)

  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 4
  const size = text.length > 1 ? 0.9 : 0.6
  const geometry = new PlaneGeometry((canvas.width / canvas.height) * size, size, 8, 4).rotateX(-Math.PI / 2).translate(x, 0, z)
  const material = new MeshStandardMaterial({ color: PAINT, map: texture, roughness: 1, transparent: true, opacity: 0.8, depthWrite: false })
  const label = new Mesh(drape(geometry, height), material)
  label.name = 'label'
  label.renderOrder = 2
  return label
}

// WebGL을 초기화할 수 없으면 예외를 던진다
export function createMapScene(container: HTMLElement, map: GameMap) {
  const scene = new Scene()
  scene.fog = new Fog(HAZE, 24, 62) // 지도 너머의 먼 지형만 뿌옇게 한다
  // 칸을 거의 채우게 크게 그리고, 그림자는 남쪽으로 조금 어긋나게 둔다
  const rover = createRover({ scale: [1.4, 1.35, 1.18], shadow: [0.7, 0.4], shadowOffset: 0.28 })
  // 낮은 시점에서는 윗면을 비스듬히 보므로, 돔을 낮춰 그 너머의 앞 표시가 보이게 한다
  rover.object.getObjectByName('canopy')!.scale.y = 0.5
  const follow = createFollowCamera()
  // 부유와 비행을 진행하고, 카메라는 rover의 수평 위치를 따라간다
  const animate = (time: number | null) => {
    rover.hover(time)
    follow.follow(rover.object.position)
  }
  const stage = createStage(container, scene, follow.camera, createSkyDome(), animate)
  const unlisten = follow.listen(stage.render) // 3D 화면을 만든 뒤에 듣는다 (실패하면 남지 않게)

  const center = (map.size - 1) / 2
  addLights(scene, [center, 0, -center], [-9, 7, -3], 15)
  const { objects: land, height } = createLand(map.size)
  scene.add(...land)

  // 햇빛과 흙의 결을 함께 받아 지면에 스며 보인다
  const gridMaterial = new MeshStandardMaterial({
    color: PAINT,
    map: grainTexture(),
    roughness: 1,
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
  })
  const length = map.size + 0.035
  for (let i = 0; i <= map.size; i++) {
    const eastWest = new PlaneGeometry(length, 0.035, map.size * 10, 1).rotateX(-Math.PI / 2).translate(center, 0, 0.5 - i)
    const northSouth = new PlaneGeometry(0.035, length, 1, map.size * 10).rotateX(-Math.PI / 2).translate(i - 0.5, 0, -center)
    for (const geometry of [eastWest, northSouth]) {
      const line = new Mesh(drape(geometry, height), gridMaterial)
      line.name = 'grid'
      line.renderOrder = 2 // 투명한 먼지가 선을 덮지 않게 나중에 그린다
      scene.add(line)
    }
  }

  for (const { text, position } of axisLabels(map.size)) scene.add(createLabel(text, position, height))

  const grain = grainTexture()
  const dustMaterial = new MeshStandardMaterial({
    vertexColors: true,
    map: grain,
    bumpMap: groundSurface().bump,
    bumpScale: 3,
    roughness: 1,
    transparent: true,
    depthWrite: false,
    fog: false,
  })
  const dustGeometries = new Map<string, PlaneGeometry>()
  const rockGeometries = [0, 1, 2].map((seed) => createRockGeometry(0.36, seed, 0.2))
  const rockMaterial = createRockMaterial('#4C4F5C', true)
  const sampleGeometry = new OctahedronGeometry(0.23).scale(1, 1.45, 1)
  const sampleMaterial = new MeshStandardMaterial({
    color: '#4DF3E3',
    emissive: '#4DF3E3',
    emissiveIntensity: 0.55,
    roughness: 0.18,
    metalness: 0.2,
    flatShading: true,
  })
  const glow = dataTexture(64, (x, y) => [1, 1, 1, Math.max(0, 1 - Math.hypot(x - 31.5, y - 31.5) / 31.5) ** 2])
  const glowOptions = { map: glow, color: '#4DF3E3', transparent: true, blending: AdditiveBlending, depthWrite: false, fog: false }
  const haloMaterial = new SpriteMaterial({ ...glowOptions, opacity: 0.55 })
  const poolMaterial = new MeshBasicMaterial({ ...glowOptions, opacity: 0.8 })
  const pool = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2)

  function createSample([x, , z]: Point, onRover: boolean) {
    const sample = new Mesh(sampleGeometry, sampleMaterial)
    sample.name = 'sample'
    sample.castShadow = true
    // rover와 같은 칸이면 작게 줄여 rover 위에 띄운다. 바닥의 어느 자리도 보는 방향에 따라 기체에 가려진다
    const scale = onRover ? 0.5 : 1
    const height = onRover ? 1.25 : 0.38
    sample.scale.setScalar(scale)
    sample.position.set(x, height, z)

    const halo = new Sprite(haloMaterial)
    halo.scale.setScalar(0.9)
    const light = new Mesh(pool, poolMaterial) // 지면에 번진 빛
    light.position.y = (0.025 - height) / scale
    light.scale.setScalar(1.1)
    sample.add(halo, light)
    return sample
  }

  // 상태에 따라 바뀌는 것
  const objects = new Group()
  scene.add(objects, rover.object)
  let fuel = 0 // 마지막으로 그린 fuel

  return {
    draw(state: GameState) {
      const next = sceneObjects(map, state)
      objects.clear()

      const covered = new Set(next.fog.map(([x, , z]) => `${x},${z}`))
      for (const [x, , z] of next.fog) {
        // 서, 동, 북, 남의 이웃이 공개 칸이거나 지도 밖이면 그쪽 경계는 흩어진다
        const open = [[-1, 0], [1, 0], [0, -1], [0, 1]].map(([dx, dz]) => !covered.has(`${x + dx},${z + dz}`))
        const key = `${x},${z},${open}`
        let geometry = dustGeometries.get(key)
        if (!geometry) dustGeometries.set(key, (geometry = createDust(x, z, open, height)))
        const dust = new Mesh(geometry, dustMaterial)
        dust.name = 'dust'
        dust.position.set(x, 0, z)
        objects.add(dust)
      }
      for (const [x, , z] of next.rocks) {
        const rock = new Mesh(rockGeometries[Math.floor(hash(x, z) * 3)], rockMaterial)
        rock.name = 'rock'
        rock.castShadow = true
        rock.receiveShadow = true
        rock.position.set(x, 0.2, z)
        rock.scale.y = 0.88
        rock.rotation.y = hash(z, x) * Math.PI * 2
        objects.add(rock)
      }
      for (const position of next.samples) {
        const onRover = position[0] === next.rover.position[0] && position[2] === next.rover.position[2]
        objects.add(createSample(position, onRover))
      }
      // 시야와 샘플은 바로 바뀌고 rover만 날아간다. 반복 그리기의 시각은 performance.now()와 기준이 같다.
      // 충전이 없으므로 fuel이 늘었다면 초기화다. 이때는 날아가지 않고 바로 놓는다
      const instant = state.fuel > fuel || stage.reducedMotion()
      fuel = state.fuel
      rover.fly(next.rover.position, next.rover.rotation, instant ? null : performance.now())
      follow.follow(rover.object.position)

      stage.refresh()
    },
    dispose() {
      unlisten()
      // 보관해 둔 자원은 지금 장면에 없을 수 있다 (먼지가 걷힌 칸, 채집한 샘플)
      const kept = [...dustGeometries.values(), ...rockGeometries, rockMaterial, dustMaterial, sampleGeometry, sampleMaterial, haloMaterial, poolMaterial, pool, glow]
      kept.forEach((resource) => resource.dispose())
      stage.dispose()
    },
  }
}
