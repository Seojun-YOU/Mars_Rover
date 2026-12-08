import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { MAP, type Direction } from './game/map'
import { missionStatus } from './game/mission'
import { FUEL_BLOCKS, filledBlocks } from './hud'
import MapView from './MapView'
import Minimap from './Minimap'
import { createRunner, step, submit } from './runner'

const directionNames: Record<Direction, string> = { N: '북 ▲', E: '동 ▶', S: '남 ▼', W: '서 ◀' }

const controls = [
  { key: 'W', label: '전진', cost: 2 },
  { key: 'A', label: '좌회전', cost: 1 },
  { key: 'D', label: '우회전', cost: 1 },
  { key: 'F', label: '채집', cost: 3 },
]

const STEP_MS = 300

// 종료 창의 Tab, Shift+Tab은 두 버튼 사이만 오간다. 누르고 있는 Enter의 반복 입력은 버튼을 누르지 않는다
function keepInDialog(event: KeyboardEvent<HTMLDivElement>) {
  if (event.key === 'Enter' && event.repeat) event.preventDefault()
  if (event.key !== 'Tab') return
  event.preventDefault()
  const [first, second] = event.currentTarget.querySelectorAll('button')
  ;(document.activeElement === first ? second : first).focus()
}

export default function GameScreen({ onTitle }: { onTitle: () => void }) {
  const [runner, setRunner] = useState(() => createRunner(MAP))
  const { game: state, input, queue, error } = runner
  const filled = filledBlocks(state.fuel)
  const running = queue.length > 0
  const status = missionStatus(state)
  const ended = status !== 'playing'
  const collected = MAP.samples.length - state.samples.length
  const command = useRef<HTMLInputElement>(null)

  // 대기 명령이 바뀔 때마다 다음 한 단계를 예약한다. 정리 함수가 있어 StrictMode에서도 한 번만 실행된다
  useEffect(() => {
    if (queue.length === 0) return
    const timer = setTimeout(() => setRunner((current) => step(MAP, current)), STEP_MS)
    return () => clearTimeout(timer)
  }, [queue])

  // 실행 중에 비활성화되며 잃은 포커스를 되돌린다
  useEffect(() => {
    if (!running && !ended) command.current?.focus()
  }, [running, ended])

  function run(event: FormEvent) {
    event.preventDefault()
    setRunner((current) => submit(MAP, current))
    command.current?.focus() // 거부, 빈 입력, 명령 1개, 첫 명령 실패는 실행 중 상태를 거치지 않는다
  }

  // 대기열이 새 값이 되므로 예약한 타이머는 위의 정리 함수가 취소한다
  function restart() {
    setRunner(createRunner(MAP))
    command.current?.focus() // 실행 중이었다면 입력창이 아직 비활성이라 위의 effect가 포커스를 준다
  }

  return (
    <main className="screen game">
      <dl className="hud">
        <div>
          <dt>샘플</dt>
          <dd className="samples">{`${collected}/${MAP.samples.length}`}</dd>
        </div>
        <div>
          <dt>연료</dt>
          <dd className="fuel">
            {Array.from({ length: FUEL_BLOCKS }, (_, i) => (
              <span key={i} className={i < filled ? 'fuel-block full' : 'fuel-block'} aria-hidden="true" />
            ))}
            <span className="fuel-number">{state.fuel}</span>
          </dd>
        </div>
        <div>
          <dt>위치</dt>
          <dd className="position">{`${state.position.x},${state.position.y}`}</dd>
        </div>
        <div>
          <dt>방향</dt>
          <dd className="direction">{directionNames[state.direction]}</dd>
        </div>
      </dl>

      <Minimap map={MAP} state={state} />

      <ul className="controls">
        {controls.map(({ key, label, cost }) => (
          <li key={key}>
            <kbd>{key}</kbd>
            <span>
              {label}
              <br />
              <span className="cost">연료 {cost}</span>
            </span>
          </li>
        ))}
      </ul>
      <MapView map={MAP} state={state} />
      <div className="error" role="alert">
        {error}
      </div>

      <form onSubmit={run}>
        <input
          ref={command}
          className="command"
          name="command"
          aria-label="명령열"
          autoComplete="off"
          spellCheck={false}
          autoFocus
          value={input}
          onChange={(event) => {
            const { value } = event.target
            setRunner((current) => ({ ...current, input: value }))
          }}
          disabled={running || ended}
        />
        <button type="submit" className="run primary" disabled={running || ended}>
          실행!
        </button>
      </form>
      <button type="button" className="restart" onClick={restart} disabled={ended}>
        다시 시작
      </button>

      {ended && (
        // 창 전체를 덮어 뒤의 화면을 누를 수 없게 한다. 막을 눌러도 포커스는 버튼에 남는다
        <div className="end-layer" onMouseDown={(event) => event.preventDefault()}>
          <div className={status === 'failed' ? 'end failed' : 'end'} role="dialog" aria-modal="true" aria-labelledby="end-title" onKeyDown={keepInDialog}>
            <h2 id="end-title">{status === 'success' ? 'CLEAR!' : 'GAME OVER'}</h2>
            <p>{status === 'success' ? '임무 성공' : '연료 고갈'}</p>
            <p>{`샘플 ${collected} / ${MAP.samples.length}, 남은 연료 ${state.fuel}`}</p>
            <button type="button" className="primary" autoFocus onClick={restart}>
              한 번 더
            </button>
            <button type="button" className="to-title" onClick={onTitle}>
              타이틀로
            </button>
          </div>
        </div>
      )}
    </main>
  )
}
