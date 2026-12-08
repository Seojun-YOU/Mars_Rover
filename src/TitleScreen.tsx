import { useEffect, useRef } from 'react'
import { createTitleScene } from './scene/titleScene'

export default function TitleScreen({ onStart }: { onStart: () => void }) {
  const container = useRef<HTMLDivElement>(null)

  useEffect(() => {
    try {
      return createTitleScene(container.current!).dispose
    } catch {
      // WebGL을 쓸 수 없으면 짙은 남색 바탕에서 그대로 동작한다
    }
  }, [])

  return (
    <main className="screen">
      <div className="backdrop" ref={container} />
      <h1 className="title">MARS ROVER</h1>
      <p className="tagline">연료가 다 떨어지기 전에 샘플 5개를 모아라!</p>
      <button type="button" className="start" autoFocus onClick={onStart}>
        게임 시작
      </button>
    </main>
  )
}
