// 게임 화면의 카메라: rover의 둘레를 돌며 따라간다. 수치는 docs/spec.md 6장 "카메라와 미니맵"
import { MathUtils, PerspectiveCamera, Vector3 } from 'three'
import { FRAME, fitCamera } from './layout'

const TARGET_HEIGHT = 0.5 // 보는 점의 높이. 부유 흔들림은 따라가지 않는다
const ELEVATION = { start: 20, min: 10, max: 70 } // 도
const DISTANCE = { start: 4.5, min: 3, max: 9 } // 칸
const TURN = 0.3 // 좌우 드래그 1px에 도는 방위 (도)
const TILT = 0.25 // 상하 드래그 1px에 바뀌는 높이각 (도)
const ZOOM = 0.001 // 휠의 deltaY 1에 바뀌는 거리의 비율 (지수)
// 이 위에서 시작한 드래그와 휠은 카메라를 바꾸지 않는다
const UI = '.hud, .minimap, .controls, .error, .command, .run, .restart, .end-layer'

const onUi = (event: MouseEvent) => (event.target as Element).closest(UI) !== null

export function createFollowCamera() {
  const camera = new PerspectiveCamera(50, FRAME.width / FRAME.height, 0.1, 200)
  const target = new Vector3(0, TARGET_HEIGHT, 0)
  let azimuth = 0 // 0은 남쪽에서 북쪽을 본다 (도)
  let elevation = ELEVATION.start
  let distance = DISTANCE.start

  const place = () => {
    camera.position
      .setFromSphericalCoords(distance, MathUtils.degToRad(90 - elevation), MathUtils.degToRad(azimuth))
      .add(target)
    camera.lookAt(target)
    camera.updateMatrixWorld()
  }
  place()
  fitCamera(camera, FRAME.width, FRAME.height, [0, 70]) // 보는 점이 틀의 (640, 430)

  return {
    camera,
    // rover의 수평 위치를 본다. 방위, 높이각, 거리는 그대로다
    follow({ x, z }: { x: number; z: number }) {
      target.set(x, TARGET_HEIGHT, z)
      place()
    },
    // 왼쪽 버튼 드래그와 휠을 듣는다. 돌려주는 함수가 듣기를 끝낸다
    listen(onChange: () => void) {
      let last: { x: number; y: number } | null = null // 드래그 중인 마우스의 자리

      const down = (event: MouseEvent) => {
        const ui = onUi(event)
        if (!ui) event.preventDefault() // 포커스를 옮기거나 글자를 선택하지 않게
        if (event.button === 0) last = ui ? null : { x: event.clientX, y: event.clientY }
      }
      const move = (event: MouseEvent) => {
        if (!last) return
        // 버튼을 놓쳤거나, 끄는 중에 종료 창이 떴다. 창 밖의 커서는 대상이 종료 막이 아니라서 문서에서 찾는다
        if ((event.buttons & 1) === 0 || document.querySelector('.end-layer')) {
          last = null
          return
        }
        azimuth -= (event.clientX - last.x) * TURN
        elevation = MathUtils.clamp(elevation + (event.clientY - last.y) * TILT, ELEVATION.min, ELEVATION.max)
        last = { x: event.clientX, y: event.clientY }
        place()
        onChange()
      }
      const wheel = (event: WheelEvent) => {
        if (onUi(event)) return
        event.preventDefault()
        distance = MathUtils.clamp(distance * Math.exp(event.deltaY * ZOOM), DISTANCE.min, DISTANCE.max)
        place()
        onChange()
      }

      window.addEventListener('mousedown', down)
      window.addEventListener('mousemove', move)
      window.addEventListener('wheel', wheel, { passive: false })
      return () => {
        window.removeEventListener('mousedown', down)
        window.removeEventListener('mousemove', move)
        window.removeEventListener('wheel', wheel)
      }
    },
  }
}
