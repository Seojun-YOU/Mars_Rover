import { useEffect, useRef, useState } from 'react'
import type { GameMap } from './game/map'
import type { GameState } from './game/state'
import { createMapScene } from './scene/mapScene'

export default function MapView({ map, state }: { map: GameMap; state: GameState }) {
  const container = useRef<HTMLDivElement>(null)
  const scene = useRef<ReturnType<typeof createMapScene>>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    try {
      scene.current = createMapScene(container.current!, map)
    } catch {
      setFailed(true)
      return
    }
    return () => {
      scene.current?.dispose()
      scene.current = null
    }
  }, [map])

  // 위의 effect 다음에 실행되므로 3D 화면이 만들어진 뒤에 그린다
  useEffect(() => {
    scene.current?.draw(state)
  }, [map, state])

  return (
    <>
      {/* 3D 화면은 창 전체를 채우고, 지도 자리에는 실패 안내만 둔다 */}
      <div className="backdrop" ref={container} />
      <div className="map">{failed && <p className="map-failed">WebGL 초기화 실패</p>}</div>
    </>
  )
}
