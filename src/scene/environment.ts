// 행성 풍경의 재료: 하늘, 지형, 바위, 햇빛. 모두 코드로 만들며 난수는 고정이라 매번 같다
import {
  BufferGeometry,
  Color,
  DataTexture,
  DirectionalLight,
  Float32BufferAttribute,
  HemisphereLight,
  IcosahedronGeometry,
  InstancedMesh,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  RepeatWrapping,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
} from 'three'
import type { Point } from './layout'

// 지평선의 뿌연 주황. 안개와 두 하늘 shader의 haze가 같은 색이어야 경계가 이어진다
export const HAZE = '#A65A42'
// shader는 색 공간 변환 없이 HAZE의 값을 그대로 쓴다
const HAZE_RGB = `vec3(${[1, 3, 5].map((i) => `${parseInt(HAZE.slice(i, i + 2), 16)}.0`).join(', ')}) / 255.0`

const fract = (value: number) => value - Math.floor(value)
export const hash = (x: number, y: number) => fract(Math.sin(x * 127.1 + y * 311.7) * 43758.5453)

export function smoothstep(from: number, to: number, value: number) {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)))
  return t * t * (3 - 2 * t)
}

// 값 잡음 (0~1). period를 주면 그 간격으로 반복된다
function noise(x: number, y: number, period = 0) {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const wrap = (i: number) => (period ? ((i % period) + period) % period : i)
  const u = smoothstep(0, 1, x - ix)
  const v = smoothstep(0, 1, y - iy)
  const at = (dx: number, dy: number) => hash(wrap(ix + dx), wrap(iy + dy))
  return (at(0, 0) * (1 - u) + at(1, 0) * u) * (1 - v) + (at(0, 1) * (1 - u) + at(1, 1) * u) * v
}

export function fbm(x: number, y: number) {
  let sum = 0
  for (let i = 0, amplitude = 0.5; i < 4; i++, amplitude /= 2) sum += amplitude * noise(x * 2 ** i, y * 2 ** i)
  return sum / 0.9375
}

export function dataTexture(size: number, pixel: (x: number, y: number) => [number, number, number, number]) {
  const data = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      data.set(pixel(x, y).map((v) => Math.min(255, Math.max(0, v * 255))), (y * size + x) * 4)
    }
  }
  const texture = new DataTexture(data, size, size)
  texture.magFilter = LinearFilter
  texture.minFilter = LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}

let grain: DataTexture | undefined

// 지표의 결: 모래 알갱이, 자갈, 작은 구덩이. 상하좌우가 이어진다. 한 번만 만든다
export function grainTexture() {
  if (grain) return grain
  const size = 256
  const height = new Float32Array(size * size)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let value = 0.55
      for (const [cells, amplitude] of [[8, 0.14], [24, 0.12], [64, 0.12], [128, 0.1]]) {
        value += (noise((x * cells) / size, (y * cells) / size, cells) - 0.5) * amplitude
      }
      height[y * size + x] = value
    }
  }
  // 자갈(솟음)과 구덩이(파이고 둘레가 솟음)
  for (let i = 0; i < 260; i++) {
    const crater = i < 22
    const radius = crater ? 4 + hash(i, 1) * 9 : 1 + hash(i, 2) ** 3 * 4
    const cx = Math.round(hash(i, 3) * size)
    const cy = Math.round(hash(i, 4) * size)
    const reach = Math.ceil(radius * 1.5)
    for (let dy = -reach; dy <= reach; dy++) {
      for (let dx = -reach; dx <= reach; dx++) {
        const d = Math.hypot(dx, dy) / radius
        const bump = crater
          ? (d < 1 ? -0.22 * (1 - d * d) : 0) + 0.12 * Math.exp(-(((d - 1) / 0.2) ** 2))
          : d < 1 ? 0.3 * Math.sqrt(1 - d * d) : 0
        height[((cy + dy + size) % size) * size + ((cx + dx + size) % size)] += bump
      }
    }
  }
  const texture = dataTexture(size, (x, y) => {
    const value = 0.55 + height[y * size + x] * 0.55
    return [value, value, value, 1]
  })
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.anisotropy = 4
  return (grain = texture)
}
export const GRAIN_MEAN = 0.855 // 결 texture의 평균 밝기. 지표색에서 이만큼 보정한다

export type Surface = { map: DataTexture; bump: DataTexture; mean: number }

let ground: Surface | undefined

// 지도 둘레의 가까운 지표: 모래 얼룩, 바람결, 작은 자갈과 그 그늘. 자갈은 물체가 아니라 무늬다. 한 번만 만든다
export function groundSurface(): Surface {
  if (ground) return ground
  const size = 512
  const albedo = new Float32Array(size * size)
  const height = new Float32Array(size * size)
  const tile = (x: number, y: number, cells: number) => noise((x * cells) / size, (y * cells) / size, cells) - 0.5
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x
      const wind = Math.sin(((x * 9 + y * 23) / size) * Math.PI * 2 + tile(x, y, 7) * 9) * smoothstep(-0.05, 0.25, tile(x, y, 5))
      albedo[i] = 1 + tile(x, y, 6) * 0.22 + tile(x, y, 40) * 0.16 + tile(x, y, 160) * 0.14 + wind * 0.06
      height[i] = 0.4 + tile(x, y, 16) * 0.2 + tile(x, y, 64) * 0.14 + tile(x, y, 160) * 0.1 + wind * 0.06
    }
  }
  // 그늘이 지는 방향(햇빛의 반대쪽). terrain의 uv가 0.5 rad 돌아가 있는 만큼 돌린 값
  const [sx, sy] = [0.68, 0.73]
  const index = (x: number, y: number) => ((y + size) % size) * size + ((x + size) % size)
  for (let n = 0; n < 1100; n++) {
    const radius = 1 + hash(n, 11) ** 5 * 5
    const cx = Math.floor(hash(n, 12) * size)
    const cy = Math.floor(hash(n, 13) * size)
    const tone = hash(n, 14) < 0.55 ? 0.8 : 1.14
    const reach = Math.ceil(radius * 2.2)
    for (let dy = -reach; dy <= reach; dy++) {
      for (let dx = -reach; dx <= reach; dx++) {
        const i = index(cx + dx, cy + dy)
        const d = Math.hypot(dx, dy) / radius
        if (d < 1) {
          albedo[i] = tone * (1 - 0.3 * ((dx * sx + dy * sy) / radius))
          height[i] = 0.5 + 0.35 * Math.sqrt(1 - d * d)
        } else if (Math.hypot(dx - sx * radius * 0.9, dy - sy * radius * 0.9) < radius) {
          albedo[i] *= 0.7
        }
      }
    }
  }
  const SCALE = 0.72 // 밝은 자갈이 잘리지 않게 낮춰 담는다
  const texture = (pixel: (i: number) => number) => {
    const result = dataTexture(size, (x, y) => {
      const value = pixel(y * size + x)
      return [value, value, value, 1]
    })
    result.wrapS = result.wrapT = RepeatWrapping
    result.anisotropy = 4
    return result
  }
  const mean = (albedo.reduce((sum, value) => sum + value, 0) / albedo.length) * SCALE
  return (ground = { map: texture((i) => albedo[i] * SCALE), bump: texture((i) => height[i]), mean })
}

// from~to를 나눈 좌표. fineFrom~fineTo는 촘촘히, 바깥은 성기게
export function axis(from: number, to: number, fineFrom: number, fineTo: number, fine: number, coarse: number) {
  const values = [from]
  while (values[values.length - 1] < to) {
    const last = values[values.length - 1]
    values.push(Math.min(to, last + (last >= fineFrom && last < fineTo ? fine : coarse)))
  }
  return values
}

// 반복되는 결이 격자와 나란하지 않게 돌린 지표의 uv
export function groundUv(x: number, z: number): [number, number] {
  const [cos, sin] = [Math.cos(0.5), Math.sin(0.5)]
  return [(x * cos - z * sin) / 5.3, (x * sin + z * cos) / 5.3]
}

export function createTerrain(
  xs: number[],
  zs: number[],
  height: (x: number, z: number) => number,
  color: (x: number, z: number) => Color,
  surface: Surface = { map: grainTexture(), bump: grainTexture(), mean: GRAIN_MEAN },
  // 지면은 그대로 두고 음영에만 주는 낮은 기복
  relief?: (x: number, z: number) => number,
) {
  const positions: number[] = []
  const colors: number[] = []
  const uvs: number[] = []
  const indices: number[] = []
  for (const z of zs) {
    for (const x of xs) {
      positions.push(x, height(x, z), z)
      const { r, g, b } = color(x, z)
      colors.push(r / surface.mean, g / surface.mean, b / surface.mean)
      uvs.push(...groundUv(x, z))
    }
  }
  for (let j = 0; j < zs.length - 1; j++) {
    for (let i = 0; i < xs.length - 1; i++) {
      const a = j * xs.length + i
      const below = a + xs.length
      indices.push(a, below, a + 1, a + 1, below, below + 1)
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  if (relief) tiltNormals(geometry, relief)

  const { map, bump } = surface
  const terrain = new Mesh(geometry, new MeshStandardMaterial({ vertexColors: true, map, bumpMap: bump, bumpScale: 3, roughness: 1 }))
  terrain.name = 'terrain'
  terrain.receiveShadow = true
  return terrain
}

// relief의 기울기만큼 법선을 눕힌다. (cx, cz)는 geometry가 놓일 자리
export function tiltNormals(geometry: BufferGeometry, relief: (x: number, z: number) => number, cx = 0, cz = 0) {
  const positions = geometry.getAttribute('position')
  const normals = geometry.getAttribute('normal')
  const normal = new Vector3()
  const step = 0.06
  for (let i = 0; i < positions.count; i++) {
    const x = cx + positions.getX(i)
    const z = cz + positions.getZ(i)
    normal.fromBufferAttribute(normals, i)
    normal.x -= ((relief(x + step, z) - relief(x - step, z)) / (2 * step)) * normal.y
    normal.z -= ((relief(x, z + step) - relief(x, z - step)) / (2 * step)) * normal.y
    normal.normalize()
    normals.setXYZ(i, normal.x, normal.y, normal.z)
  }
}

// 큰 굴곡과 잔 모서리를 준 덩어리. 면의 흔들림은 roughness의 1.9배를 넘지 않는다
export function createRockGeometry(radius: number, seed: number, roughness: number, detail = 1) {
  const geometry = new IcosahedronGeometry(radius, detail)
  const positions = geometry.getAttribute('position')
  const vertex = new Vector3()
  for (let i = 0; i < positions.count; i++) {
    vertex.fromBufferAttribute(positions, i).divideScalar(radius)
    // 위치로만 정해야 같은 자리의 꼭짓점이 벌어지지 않는다
    const { x, y, z } = vertex
    const lump = noise(x * 1.9 + z * 1.3 + seed * 7, y * 1.9 - z * 1.1) - 0.5
    const ridge = detail > 1 ? noise(x * 4.3 + z * 2.9, y * 4.3 - z * 3.1 + seed) - 0.5 : 0
    const chip = (hash(Math.round(x * 97 + y * 389 + z * 1543), seed) - 0.5) / detail
    vertex.multiplyScalar(radius * (1 + (lump * 2 + ridge * 1.6 + chip) * roughness))
    positions.setXYZ(i, vertex.x, vertex.y, vertex.z)
  }
  geometry.computeVertexNormals()
  return geometry
}

// 면의 법선에 이웃 면의 평균을 섞어, 각은 남기되 도형처럼 보이지 않게 한다
function softenNormals(geometry: BufferGeometry) {
  const positions = geometry.getAttribute('position')
  const normals = geometry.getAttribute('normal')
  const keys = Array.from({ length: positions.count }, (_, i) =>
    [positions.getX(i), positions.getY(i), positions.getZ(i)].map((v) => v.toFixed(3)).join(),
  )
  const sums = new Map<string, Vector3>()
  const normal = new Vector3()
  keys.forEach((key, i) => {
    const sum = sums.get(key) ?? new Vector3()
    sums.set(key, sum.add(normal.fromBufferAttribute(normals, i)))
  })
  keys.forEach((key, i) => {
    normal.fromBufferAttribute(normals, i).multiplyScalar(0.35).addScaledVector(sums.get(key)!.clone().normalize(), 0.65)
    normal.normalize()
    normals.setXYZ(i, normal.x, normal.y, normal.z)
  })
  return geometry
}

export type Boulder = { x: number; y: number; z: number; size: number }

export function createRockMaterial(color: string, flatShading: boolean) {
  const map = grainTexture()
  return new MeshStandardMaterial({ color, map, bumpMap: map, bumpScale: 3, roughness: 0.95, flatShading })
}

// 장애물이 아닌 장식 바위. 장애물(청회색)과 헷갈리지 않게 지표와 비슷한 갈색이다
export function createDecorRocks(boulders: Boulder[]) {
  const material = createRockMaterial('#FFFFFF', false)
  const dummy = new Object3D()
  const tints = ['#8E4A31', '#73392E', '#A05C3E'].map((tint) => new Color(tint))
  // 클수록 면을 잘게 나눈다
  const detailOf = (size: number) => (size > 0.4 ? 3 : size > 0.22 ? 2 : 1)
  return [1, 2, 3].flatMap((detail) =>
    [0, 1, 2].map((variant) => {
      const own = boulders.filter(({ size }, i) => i % 3 === variant && detailOf(size) === detail)
      const geometry = softenNormals(createRockGeometry(1, variant + 5, 0.26, detail))
      const mesh = new InstancedMesh(geometry, material, own.length)
      own.forEach(({ x, y, z, size }, i) => {
        dummy.position.set(x, y, z)
        dummy.rotation.set(0, hash(z, x) * Math.PI * 2, 0)
        dummy.scale.set(size, size * (0.5 + hash(z, z) * 0.35), size)
        dummy.updateMatrix()
        mesh.setMatrixAt(i, dummy.matrix)
        mesh.setColorAt(i, tints[Math.floor(hash(x, variant) * 3)])
      })
      mesh.name = 'decor-rock'
      mesh.castShadow = true
      mesh.receiveShadow = true
      return mesh
    }),
  )
}

// 한 방향의 햇빛(그림자)과 하늘, 지면에서 반사되는 약한 빛.
// 물리 기반 조명이라 평평한 면에 닿는 세기의 합이 약 PI일 때 기본색이 그대로 나온다
export function addLights(scene: Scene, center: Point, from: Point, extent: number) {
  const sun = new DirectionalLight('#FFE2C2', 4.1)
  sun.position.set(center[0] + from[0], center[1] + from[1], center[2] + from[2])
  sun.target.position.set(...center)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  Object.assign(sun.shadow.camera, { left: -extent, right: extent, top: extent, bottom: -extent, near: 0.5, far: 60 })
  sun.shadow.bias = -0.0005
  sun.shadow.normalBias = 0.02

  const fill = new DirectionalLight('#FF9E76', 0.45) // 카메라 쪽 면이 새까맣지 않게 한다
  fill.position.set(2, 2, 6)
  scene.add(sun, sun.target, fill, new HemisphereLight('#AAB4E6', '#8A4A30', 1.3))
}

// 두 하늘 shader가 함께 쓰는 잡음
const SKY_NOISE = /* glsl */ `
float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float hash3(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}
float noise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash3(i), hash3(i + vec3(1, 0, 0)), f.x), mix(hash3(i + vec3(0, 1, 0)), hash3(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash3(i + vec3(0, 0, 1)), hash3(i + vec3(1, 0, 1)), f.x), mix(hash3(i + vec3(0, 1, 1)), hash3(i + vec3(1, 1, 1)), f.x), f.y),
    f.z);
}
float fbm3(vec3 p) {
  float sum = 0.0;
  float amplitude = 0.5;
  for (int i = 0; i < 5; i++) {
    sum += amplitude * noise3(p);
    p *= 2.03;
    amplitude *= 0.5;
  }
  return sum / 0.97;
}
`

// 화면에 붙는 하늘 (타이틀). 좌표는 1280x720 틀 기준 px이라 창이 커지면 바깥이 더 보인다
const SKY_FRAGMENT = /* glsl */ `
uniform vec2 uOrigin;
uniform float uHeight;
uniform float uRatio;
uniform float uHorizon;
uniform vec3 uPlanet; // 중심 x, y와 반지름. 반지름이 0이면 없다
${SKY_NOISE}
vec3 surface(vec3 n) {
  float warp = fbm3(n * 2.2);
  float land = fbm3(n * 3.1 + warp * 1.6);
  vec3 color = mix(vec3(0.42, 0.15, 0.09), vec3(0.80, 0.39, 0.19), smoothstep(0.34, 0.62, land));
  color = mix(color, vec3(0.90, 0.60, 0.38), smoothstep(0.58, 0.76, fbm3(n * 5.0 + 7.0)) * 0.7);
  color = mix(color, vec3(0.25, 0.10, 0.09), smoothstep(0.52, 0.70, fbm3(n * 2.4 + warp * 2.0 + 3.0)) * 0.75);
  color *= 0.82 + 0.36 * fbm3(n * 17.0);
  // 협곡
  float rift = abs(n.y + 0.12 - 0.22 * (fbm3(n * 4.0) - 0.5) - 0.18 * n.x);
  color *= 1.0 - 0.4 * (1.0 - smoothstep(0.0, 0.025, rift)) * smoothstep(-0.8, -0.2, n.x);
  // 충돌구
  for (int i = 0; i < 14; i++) {
    float k = float(i);
    vec3 c = normalize(vec3(hash(vec2(k, 1.0)) - 0.5, hash(vec2(k, 2.0)) - 0.5, hash(vec2(k, 3.0)) * 0.5 + 0.05));
    float d = distance(n, c) / (0.025 + 0.09 * pow(hash(vec2(k, 4.0)), 2.0));
    color *= 1.0 - 0.22 * (1.0 - smoothstep(0.6, 1.0, d));
    color += vec3(0.12, 0.07, 0.04) * exp(-pow((d - 1.0) * 4.0, 2.0));
  }
  return color;
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, uHeight - gl_FragCoord.y) / uRatio - uOrigin;
  vec3 haze = ${HAZE_RGB};
  float above = max(uHorizon - p.y, 0.0);

  vec3 color = vec3(5.0, 10.0, 30.0) / 255.0;
  color += vec3(0.07, 0.04, 0.10) * smoothstep(0.45, 0.8, fbm3(vec3(p / 340.0, 2.0))); // 은은한 성운

  // 별 (정지)
  for (int layer = 0; layer < 2; layer++) {
    float size = layer == 0 ? 19.0 : 47.0;
    vec2 cell = floor(p / size);
    vec2 seed = cell + float(layer) * 31.7;
    if (hash(seed) > 0.72) {
      vec2 center = (cell + 0.15 + 0.7 * vec2(hash(seed + 1.3), hash(seed + 2.7))) * size;
      float radius = (layer == 0 ? 0.5 : 0.9) + 0.7 * hash(seed + 5.1);
      float star = 1.0 - smoothstep(radius - 0.5, radius + 0.6, distance(p, center));
      color += mix(vec3(0.75, 0.83, 1.0), vec3(1.0, 0.88, 0.75), hash(seed + 8.0)) * star * (0.35 + 0.65 * hash(seed + 9.2));
    }
  }

  if (uPlanet.z > 0.0) {
    vec2 q = (p - uPlanet.xy) / uPlanet.z;
    float r = length(q);
    vec3 light = normalize(vec3(-0.72, 0.34, 0.6));
    // 가장자리 바깥의 따뜻한 빛
    float side = smoothstep(-0.7, 0.8, dot(normalize(vec2(q.x, -q.y) + 1e-5), normalize(light.xy)));
    color += vec3(1.0, 0.44, 0.18) * exp(-max(r - 1.0, 0.0) * 13.0) * (0.1 + 0.55 * side) * step(1.0, r);
    if (r < 1.0) {
      vec3 n = vec3(q.x, -q.y, sqrt(1.0 - r * r));
      float lit = dot(n, light);
      vec3 body = surface(n) * (0.045 + 1.25 * pow(max(lit, 0.0), 0.85));
      body += vec3(1.0, 0.5, 0.26) * pow(1.0 - n.z, 2.2) * smoothstep(-0.25, 0.7, lit) * 0.9;
      color = mix(color, body, 1.0 - smoothstep(1.0 - 2.0 / uPlanet.z, 1.0, r));
    }
  }

  // 지평선의 뿌연 대기
  color = mix(color, vec3(0.30, 0.13, 0.17), 0.9 * exp(-above / (uHorizon * 0.34)));
  color = mix(color, haze, exp(-above / (uHorizon * 0.13)));
  color += vec3(0.20, 0.09, 0.02) * exp(-above / 14.0);

  // 먼 산 두 겹 (지평선 근처에서만 계산한다)
  for (int layer = 0; layer < 2 && p.y > uHorizon - 38.0; layer++) {
    float k = float(layer);
    float peak = fbm3(vec3(p.x / (150.0 - 70.0 * k), 4.0 + 5.0 * k, 0.5));
    float ridge = uHorizon - (35.0 - 21.0 * k) * smoothstep(0.28, 0.78, peak);
    vec3 rock = mix(vec3(0.33, 0.14, 0.14), haze, 0.52 - 0.3 * k);
    rock = mix(rock, haze, smoothstep(ridge, uHorizon + 8.0, p.y) * 0.8);
    color = mix(color, rock, smoothstep(ridge - 0.7, ridge + 0.7, p.y));
  }

  color += (hash(p) - 0.5) / 190.0; // 색 띠 방지
  gl_FragColor = vec4(color, 1.0);
}
`

// 보는 방향으로 그리는 하늘 (게임 화면). 별과 먼 산이 사방에 있고 시점과 함께 돌아간다.
// 높이와 방위는 rad이며, 지평선(0) 아래는 안개와 같은 색이다
const DOME_VERTEX = /* glsl */ `
varying vec3 vDirection;
void main() {
  vec3 ray = vec3(
    (position.x + projectionMatrix[2][0]) / projectionMatrix[0][0],
    (position.y + projectionMatrix[2][1]) / projectionMatrix[1][1],
    -1.0);
  vDirection = ray * mat3(viewMatrix); // 카메라 기준의 방향을 세계 기준으로 돌린다
  gl_Position = vec4(position.xy, 1.0, 1.0);
}
`

const DOME_FRAGMENT = /* glsl */ `
varying vec3 vDirection;
${SKY_NOISE}
void main() {
  vec3 direction = normalize(vDirection);
  float elevation = asin(direction.y);
  float azimuth = atan(direction.x, -direction.z);
  float above = max(elevation, 0.0);
  vec3 haze = ${HAZE_RGB};

  vec3 color = vec3(5.0, 10.0, 30.0) / 255.0;
  color += vec3(0.07, 0.04, 0.10) * smoothstep(0.45, 0.8, fbm3(direction * 2.3 + 2.0)); // 은은한 성운

  // 별 (정지). 방위는 한 바퀴의 칸 수가 정수라 이음새가 없다
  for (int layer = 0; layer < 2; layer++) {
    float count = layer == 0 ? 260.0 : 105.0;
    float size = 6.2831853 / count;
    vec2 grid = vec2(azimuth, elevation) / size;
    vec2 cell = floor(grid);
    vec2 seed = vec2(mod(cell.x, count), cell.y) + float(layer) * 31.7;
    if (hash(seed) > 0.72) {
      vec2 center = cell + 0.15 + 0.7 * vec2(hash(seed + 1.3), hash(seed + 2.7));
      float radius = ((layer == 0 ? 0.5 : 0.9) + 0.7 * hash(seed + 5.1)) / 772.0; // 772px가 1rad
      float away = length((grid - center) * size * vec2(cos(elevation), 1.0));
      float star = 1.0 - smoothstep(radius - 0.0007, radius + 0.0008, away);
      color += mix(vec3(0.75, 0.83, 1.0), vec3(1.0, 0.88, 0.75), hash(seed + 8.0)) * star * (0.35 + 0.65 * hash(seed + 9.2));
    }
  }

  // 지평선의 뿌연 대기
  color = mix(color, vec3(0.30, 0.13, 0.17), 0.9 * exp(-above / 0.1));
  color = mix(color, haze, exp(-above / 0.035));
  color += vec3(0.20, 0.09, 0.02) * exp(-above / 0.018) * smoothstep(-0.012, 0.0, elevation);

  // 먼 산 두 겹
  vec2 around = normalize(direction.xz + 1e-5);
  for (int layer = 0; layer < 2 && elevation < 0.06; layer++) {
    float k = float(layer);
    float peak = fbm3(vec3(around * (5.0 + 5.0 * k), 4.0 + 5.0 * k));
    float ridge = (0.05 - 0.027 * k) * smoothstep(0.28, 0.78, peak);
    vec3 rock = mix(vec3(0.33, 0.14, 0.14), haze, 0.52 - 0.3 * k);
    rock = mix(rock, haze, (1.0 - smoothstep(-0.012, ridge, elevation)) * 0.8);
    color = mix(color, rock, 1.0 - smoothstep(ridge - 0.001, ridge + 0.001, elevation));
  }
  color = mix(color, haze, 1.0 - smoothstep(-0.012, 0.0, elevation));

  color += (hash(gl_FragCoord.xy) - 0.5) / 190.0; // 색 띠 방지
  gl_FragColor = vec4(color, 1.0);
}
`

// 가장 먼 깊이에 나중에 그려, 지형이 덮은 곳은 계산하지 않는다
function skyMesh(material: ShaderMaterial) {
  const sky = new Mesh(new PlaneGeometry(2, 2), material)
  sky.name = 'sky'
  sky.frustumCulled = false
  sky.renderOrder = 1
  return sky
}

export function createSkyDome() {
  return skyMesh(new ShaderMaterial({ vertexShader: DOME_VERTEX, fragmentShader: DOME_FRAGMENT, depthWrite: false }))
}

export function createSky(horizon: number, planet = new Vector3()) {
  const material = new ShaderMaterial({
    uniforms: {
      uOrigin: { value: new Vector2() },
      uHeight: { value: 720 },
      uRatio: { value: 1 },
      uHorizon: { value: horizon },
      uPlanet: { value: planet },
    },
    vertexShader: 'void main() { gl_Position = vec4(position.xy, 1.0, 1.0); }',
    fragmentShader: SKY_FRAGMENT,
    depthWrite: false,
  })
  return skyMesh(material)
}
