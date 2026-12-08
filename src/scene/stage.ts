// 창 전체를 채우는 renderer 하나: 창 크기, 부유와 비행 이동을 위한 반복 그리기, 정리
import { DirectionalLight, InstancedMesh, Mesh, Scene, ShaderMaterial, Sprite, WebGLRenderer, type Material, type MeshStandardMaterial, type PerspectiveCamera } from 'three'
import { FRAME, fitCamera } from './layout'

const FRAME_MS = 30 // 흔들림이 느려 초당 30번 안팎이면 충분하다

// WebGL을 초기화할 수 없으면 예외를 던진다
export function createStage(
  container: HTMLElement,
  scene: Scene,
  camera: PerspectiveCamera,
  sky: Mesh,
  hover: (time: number | null) => void,
) {
  const renderer = new WebGLRenderer({ antialias: true })
  const ratio = Math.min(window.devicePixelRatio, 1.5)
  renderer.setPixelRatio(ratio)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.autoUpdate = false // 햇빛 그림자는 장면이 바뀔 때만 달라진다
  renderer.shadowMap.needsUpdate = true
  container.append(renderer.domElement)
  scene.add(sky)

  const render = () => renderer.render(scene, camera)

  const fit = () => {
    const { clientWidth: width, clientHeight: height } = container
    renderer.setSize(width, height)
    fitCamera(camera, width, height)
    const { uniforms } = sky.material as ShaderMaterial
    if (!uniforms.uOrigin) return // 보는 방향으로 그리는 하늘은 창 크기를 알 필요가 없다
    uniforms.uOrigin.value.set(Math.max(0, (width - FRAME.width) / 2), Math.max(0, (height - FRAME.height) / 2))
    uniforms.uHeight.value = Math.floor(height * ratio)
    uniforms.uRatio.value = ratio
  }
  const resize = () => {
    fit()
    render()
  }

  const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
  let last = -Infinity
  const animate = () => {
    if (motion.matches) {
      renderer.setAnimationLoop(null)
      hover(null)
      render()
      return
    }
    renderer.setAnimationLoop((time) => {
      if (time - last < FRAME_MS) return
      last = time
      hover(time)
      render()
    })
  }

  hover(null)
  fit()
  animate()
  window.addEventListener('resize', resize)
  motion.addEventListener('change', animate)

  return {
    // 카메라만 바뀌었을 때 바로 다시 그린다
    render,
    // "동작 줄이기"가 켜져 있는지
    reducedMotion: () => motion.matches,
    // 장면을 바꾼 뒤 바로 다시 그린다
    refresh() {
      renderer.shadowMap.needsUpdate = true
      render()
    },
    dispose() {
      window.removeEventListener('resize', resize)
      motion.removeEventListener('change', animate)
      renderer.setAnimationLoop(null)
      scene.traverse((object) => {
        if (object instanceof DirectionalLight) object.shadow.dispose()
        if (!(object instanceof Mesh || object instanceof Sprite)) return
        const material = object.material as Material & Partial<MeshStandardMaterial>
        material.map?.dispose()
        material.bumpMap?.dispose()
        material.dispose()
        if (object instanceof Mesh) object.geometry.dispose()
        if (object instanceof InstancedMesh) object.dispose()
      })
      renderer.dispose()
      renderer.forceContextLoss() // 화면을 다시 만들어도 WebGL context가 쌓이지 않게 한다
      renderer.domElement.remove()
    },
  }
}
