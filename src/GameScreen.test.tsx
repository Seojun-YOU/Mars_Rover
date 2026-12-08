import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test, vi } from 'vitest'
import { MAP } from './game/map'
import type { GameState } from './game/state'
import GameScreen from './GameScreen'

const html = renderToStaticMarkup(<GameScreen onTitle={() => {}} />)

test('AC8.1 HUD는 시작 상태의 샘플, 연료, 위치, 방향을 표시한다', () => {
  expect(html).toContain('<dt>샘플</dt><dd class="samples">0/5</dd>')
  expect(html).toContain('<span class="fuel-number">100</span>')
  expect(html.match(/class="fuel-block full"/g)).toHaveLength(12)
  expect(html).toContain('<dt>위치</dt><dd class="position">0,0</dd>')
  expect(html).toContain('<dt>방향</dt><dd class="direction">북 ▲</dd>')
})

test.each([
  ['W', '전진', 2],
  ['A', '좌회전', 1],
  ['D', '우회전', 1],
  ['F', '채집', 3],
])('AC10.1 조작 안내에 %s %s 연료 %i가 있다', (key, label, cost) => {
  expect(html).toContain(`<kbd>${key}</kbd><span>${label}<br/><span class="cost">연료 ${cost}</span></span>`)
})

test('AC15.3 게이지의 블록은 모두 12개이고 HUD는 샘플, 연료, 위치, 방향 순서다', () => {
  expect(html.match(/class="fuel-block( full)?"/g)).toHaveLength(12)
  expect([...html.matchAll(/<dt>(.*?)<\/dt>/g)].map((match) => match[1])).toEqual(['샘플', '연료', '위치', '방향'])
})

test('AC10.1 조작 안내의 항목은 W, A, D, F 네 개뿐이다', () => {
  expect([...html.matchAll(/<kbd>(.*?)<\/kbd>/g)].map((match) => match[1])).toEqual(['W', 'A', 'D', 'F'])
})

// 시작값이 박혀 있지 않고 게임 상태에서 가져오는지 확인한다 (연료 부족 상태 포함)
async function renderWithState(state: GameState) {
  vi.resetModules()
  vi.doMock('./game/state', () => ({ createState: () => state }))
  const { default: Screen } = await import('./GameScreen')
  const markup = renderToStaticMarkup(<Screen onTitle={() => {}} />)
  vi.doUnmock('./game/state')
  return markup
}

test.each([
  { fuel: 91, filled: 11, direction: 'E', name: '동 ▶' },
  { fuel: 50, filled: 6, direction: 'S', name: '남 ▼' },
  { fuel: 2, filled: 1, direction: 'W', name: '서 ◀' },
  { fuel: 0, filled: 0, direction: 'N', name: '북 ▲' },
] as const)(
  'AC8.1, AC15.3 HUD는 게임 상태를 표시한다: fuel $fuel, 블록 $filled, $name',
  async ({ fuel, filled, direction, name }) => {
    const markup = await renderWithState({
      position: { x: 7, y: 9 },
      direction,
      fuel,
      samples: [MAP.samples[0], MAP.samples[1]],
      revealed: [],
    })

    expect(markup).toContain('<dd class="samples">3/5</dd>')
    expect(markup).toContain(`<span class="fuel-number">${fuel}</span>`)
    expect(markup.match(/class="fuel-block full"/g) ?? []).toHaveLength(filled)
    expect(markup.match(/class="fuel-block"/g) ?? []).toHaveLength(12 - filled)
    expect(markup).toContain('<dd class="position">7,9</dd>')
    expect(markup).toContain(`<dd class="direction">${name}</dd>`)
  },
)

test('게임 화면에는 3D 화면 자리가 하나 있고, 초기화 전에는 실패 안내가 없다', () => {
  expect(html.match(/class="map"/g)).toHaveLength(1)
  expect(html).not.toContain('WebGL 초기화 실패')
})

test('AC20.9 시작 화면에 미니맵과 번호 0~9, "▲ 북"이 있다', () => {
  expect(html.match(/class="minimap"/g)).toHaveLength(1)
  expect(html).toContain('▲ 북')
  for (const name of ['minimap-x', 'minimap-y']) {
    const texts = [...html.matchAll(new RegExp(`class="${name}"[^>]*>(\\d)<`, 'g'))].map((match) => match[1])
    expect(texts.join('')).toBe('0123456789')
  }
})

// 여기부터 다시 시작(F06).DOM 도구 없이, 상태/effect/ref만 흉내 낸 최소 hook으로 화면의 버튼과 타이머를 실행한다
type Element = { type: unknown; props: Record<string, any> }

function elements(node: unknown): Element[] {
  if (Array.isArray(node)) return node.flatMap(elements)
  if (!node || typeof node !== 'object') return []
  const element = node as Element
  return [element, ...elements(element.props.children)]
}

async function mountGame() {
  vi.resetModules()
  const slots: any[] = []
  let cursor = 0
  let effects: (() => void)[] = []
  let dirty = false
  vi.doMock('react', () => ({
    useState(initial: any) {
      const i = cursor++
      if (!(i in slots)) slots[i] = typeof initial === 'function' ? initial() : initial
      const set = (next: any) => {
        const value = typeof next === 'function' ? next(slots[i]) : next
        if (Object.is(value, slots[i])) return
        slots[i] = value
        dirty = true
      }
      return [slots[i], set]
    },
    useRef(initial: any) {
      const i = cursor++
      return (slots[i] ??= { current: initial })
    },
    useEffect(effect: () => (() => void) | void, deps: unknown[]) {
      const i = cursor++
      const previous = slots[i]
      if (previous && deps.every((value, k) => Object.is(value, previous.deps[k]))) return
      effects.push(() => {
        previous?.cleanup?.()
        slots[i] = { deps, cleanup: effect() }
      })
    },
  }))
  const { default: Screen } = await import('./GameScreen')
  vi.doUnmock('react')

  const onTitle = vi.fn()
  let tree: Element[] = []
  let focused = false
  const find = (test: (element: Element) => boolean) => tree.find(test)!
  const input = () => find(({ type }) => type === 'input')
  // 브라우저처럼 비활성인 입력창은 포커스를 받지 않는다
  const node = { focus: () => void (focused ||= !input().props.disabled) }
  const render = () => {
    do {
      dirty = false
      cursor = 0
      effects = []
      tree = elements((Screen as unknown as (props: object) => unknown)({ onTitle }))
      input().props.ref.current = node
      effects.forEach((run) => run())
    } while (dirty)
  }
  render()

  const text = (className: string) => find(({ props }) => props.className === className).props.children
  const restartButton = () => find(({ props }) => props.className === 'restart')

  return {
    input,
    restartButton,
    onTitle,
    dialog: () => tree.find(({ props }) => props.role === 'dialog'),
    runButton: () => find(({ props }) => props.className === 'run primary'),
    press(label: string) {
      focused = false
      find(({ type, props }) => type === 'button' && props.children === label).props.onClick()
      render()
    },
    focused: () => focused,
    hud: () => [text('samples'), text('fuel-number'), text('position'), text('direction')],
    full: () => tree.filter(({ props }) => props.className === 'fuel-block full').length,
    error: () => text('error'),
    mapState: () => find(({ props }) => 'map' in props && 'state' in props).props.state,
    stateOf: (name: string) => find(({ type }) => typeof type === 'function' && type.name === name).props.state,
    type(value: string) {
      input().props.onChange({ target: { value } })
      render()
    },
    run() {
      find(({ type }) => type === 'form').props.onSubmit({ preventDefault() {} })
      render()
    },
    restart() {
      focused = false
      restartButton().props.onClick()
      render()
    },
    wait(ms: number) {
      for (let passed = 0; passed < ms; passed += 100) {
        vi.advanceTimersByTime(100)
        render()
      }
    },
  }
}

const START_HUD = ['0/5', 100, '0,0', '북 ▲']

test('AC11.1 채집하고 오류가 난 뒤 "다시 시작"하면 시작 상태이고 써 둔 명령은 실행되지 않는다', async () => {
  vi.useFakeTimers()
  const game = await mountGame()
  const start = game.mapState()
  game.type('WWWWF')
  game.run()
  game.wait(2000)
  game.type('F')
  game.run()
  game.type('WW')
  expect(game.hud()).toEqual(['1/5', 89, '0,4', '북 ▲'])
  expect(game.error()).toBe('1번째 명령 F 실패: 샘플 없음')

  game.restart()
  expect(game.focused()).toBe(true)
  game.wait(2000)

  expect(game.hud()).toEqual(START_HUD)
  expect(game.full()).toBe(12)
  expect(game.error()).toBeNull()
  expect([game.input().props.value, game.input().props.disabled]).toEqual(['', false])
  expect(game.mapState()).toEqual(start)
  vi.useRealTimers()
})

test('AC11.3, AC11.4 실행 중에도 "다시 시작"을 누를 수 있고 남은 명령과 타이머는 버린다', async () => {
  vi.useFakeTimers()
  const game = await mountGame()
  game.type('D'.repeat(40))
  game.run()
  game.wait(2000)
  expect(game.input().props.disabled).toBe(true)
  expect(game.restartButton().props.disabled).toBeFalsy()

  game.restart()

  expect(game.hud()).toEqual(START_HUD)
  expect(game.input().props.disabled).toBe(false)
  expect(game.focused()).toBe(true)
  expect(vi.getTimerCount()).toBe(0)
  game.wait(13_000)
  expect(game.hud()).toEqual(START_HUD)
  vi.useRealTimers()
})

test('AC11.4 "다시 시작" 직후의 새 명령열은 그 결과만 반영된다 (이전 타이머가 남지 않는다)', async () => {
  vi.useFakeTimers()
  const game = await mountGame()
  game.type('D'.repeat(40))
  game.run()
  game.wait(200) // 이전 타이머가 100ms 뒤에 예정된 시점

  game.restart()
  game.type('WW')
  game.run()
  game.wait(200)
  expect(game.hud()).toEqual(['0/5', 98, '0,1', '북 ▲'])
  game.wait(2000)

  expect(game.hud()).toEqual(['0/5', 96, '0,2', '북 ▲'])
  vi.useRealTimers()
})

test('AC11.1 연료가 2만 남은 상태에서도 "다시 시작"하면 연료 100, 게이지 12칸이다', async () => {
  vi.useFakeTimers()
  const game = await mountGame()
  game.type('D'.repeat(98))
  game.run()
  game.wait(98 * 300)
  expect([game.hud()[1], game.full()]).toEqual([2, 1])

  game.restart()

  expect(game.hud()).toEqual(START_HUD)
  expect(game.full()).toBe(12)
  vi.useRealTimers()
})

test('AC20.9 미니맵은 명령마다 HUD, 3D와 같은 순간에 같은 상태를 받는다 (실패, 채집, 다시 시작 포함)', async () => {
  vi.useFakeTimers()
  const game = await mountGame()
  const same = () => {
    const [minimap, view] = ['Minimap', 'MapView'].map((name) => game.stateOf(name))
    expect(view).toBe(minimap)
    expect(game.hud().slice(1, 3)).toEqual([minimap.fuel, `${minimap.position.x},${minimap.position.y}`])
    expect(game.hud()[0]).toBe(`${5 - minimap.samples.length}/5`)
    return minimap
  }
  game.type('WWWWFF')
  game.run()
  for (const y of [1, 2, 3, 4]) {
    expect(same().position).toEqual({ x: 0, y }) // 비행을 기다리지 않는다
    game.wait(300)
  }
  expect(same().samples).toHaveLength(4)
  game.wait(300)
  expect(game.error()).toBe('6번째 명령 F 실패: 샘플 없음')
  expect(same().fuel).toBe(89)

  game.restart()

  expect(same()).toMatchObject({ position: { x: 0, y: 0 }, fuel: 100 })
  vi.useRealTimers()
})

// 여기부터 임무 성공(F07의 성공 부분)
const words = (node: Element) =>
  elements(node)
    .flatMap(({ props }) => [props.children].flat())
    .filter((child) => typeof child === 'string' || typeof child === 'number')
    .join('')

async function clearGame() {
  vi.useFakeTimers()
  const game = await mountGame()
  game.type('WWWWFWWWWDWWWFWWWWDWFWWWWAWFDWDWWFW') // 끝의 W는 실행되지 않아야 한다
  game.run()
  expect(game.dialog()).toBeUndefined() // 실행 중에는 창이 없다
  game.wait(35 * 300)
  return game
}

test('AC14.1 샘플 5개를 모두 채집하면 "CLEAR!" 창이 뜨고 입력이 막힌다', async () => {
  const game = await clearGame()

  const text = words(game.dialog()!)
  for (const part of ['CLEAR!', '임무 성공', '샘플 5 / 5, 남은 연료 32', '한 번 더', '타이틀로']) {
    expect(text).toContain(part)
  }
  expect(game.hud()).toEqual(['5/5', 32, '6,2', '서 ◀'])
  expect([game.input().props.disabled, game.runButton().props.disabled]).toEqual([true, true])
  expect(vi.getTimerCount()).toBe(0)
  vi.useRealTimers()
})

test('AC14.4 종료 창이 뜨면 뒤의 "다시 시작"도 누를 수 없고, 닫으면 다시 누를 수 있다', async () => {
  const game = await clearGame()
  expect(game.restartButton().props.disabled).toBe(true)

  game.press('한 번 더')
  expect(game.restartButton().props.disabled).toBeFalsy()
  vi.useRealTimers()
})

test('AC14.6 "한 번 더"는 창을 닫고 시작 상태로 되돌리며 입력창에 포커스를 둔다', async () => {
  const game = await clearGame()

  game.press('한 번 더')

  expect(game.dialog()).toBeUndefined()
  expect(game.hud()).toEqual(START_HUD)
  expect(game.input().props.disabled).toBe(false)
  expect(game.focused()).toBe(true)
  vi.useRealTimers()
})

test('AC14.7 "타이틀로"는 타이틀 화면으로 보낸다', async () => {
  const game = await clearGame()

  game.press('타이틀로')

  expect(game.onTitle).toHaveBeenCalledOnce()
  vi.useRealTimers()
})

test('AC9.2, AC14.2 샘플이 남은 채 연료가 2가 되면 "GAME OVER" 창이 뜨고 입력이 막힌다', async () => {
  vi.useFakeTimers()
  const game = await mountGame()
  game.type('D'.repeat(97))
  game.run()
  game.wait(97 * 300)
  expect(game.dialog()).toBeUndefined() // 연료 3은 아직 진행 중

  game.type('D')
  game.run()

  const text = words(game.dialog()!)
  for (const part of ['GAME OVER', '연료 고갈', '샘플 0 / 5, 남은 연료 2', '한 번 더', '타이틀로']) {
    expect(text).toContain(part)
  }
  expect(text).not.toContain('CLEAR!')
  expect([game.input().props.disabled, game.runButton().props.disabled]).toEqual([true, true])

  game.press('한 번 더')
  expect(game.dialog()).toBeUndefined()
  expect(game.hud()).toEqual(START_HUD)
  expect(game.focused()).toBe(true)
  vi.useRealTimers()
})
