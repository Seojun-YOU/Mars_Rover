import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'
import { MAP, type Direction } from './game/map'
import { createState, type GameState } from './game/state'
import Minimap from './Minimap'

const render = (state: GameState) => renderToStaticMarkup(<Minimap map={MAP} state={state} />)

// 해당 class를 가진 표시들의 칸
const cells = (html: string, name: string) =>
  [...html.matchAll(new RegExp(`class="${name}" data-cell="(\\d+,\\d+)"`, 'g'))].map((match) => match[1]).sort()

const revealed = (html: string) => cells(html, 'minimap-cell revealed')

test('AC20.8, AC7.3 시작 상태는 공개 9칸, 바위 (2,1), 샘플 없음, rover (0,0) 북향이다', () => {
  const html = render(createState(MAP))

  expect(revealed(html)).toEqual(['0,0', '0,1', '0,2', '1,0', '1,1', '1,2', '2,0', '2,1', '2,2'])
  expect(cells(html, 'minimap-cell')).toHaveLength(91)
  expect(cells(html, 'minimap-rock')).toEqual(['2,1'])
  expect(cells(html, 'minimap-sample')).toEqual([])
  expect(cells(html, 'minimap-rover')).toEqual(['0,0'])
  expect(html).toContain('data-direction="N"')
})

test('AC2.5, AC2.6, AC2.7 10 x 10 칸, x와 y 번호 0~9, "▲ 북"이 있다', () => {
  const html = render(createState(MAP))
  const digits = Array.from({ length: 10 }, (_, i) => `${i}`)
  const texts = (name: string) => [...html.matchAll(new RegExp(`class="${name}"[^>]*>([^<]*)<`, 'g'))].map((match) => match[1])

  expect(html.match(/class="minimap-cell( revealed)?"/g)).toHaveLength(100)
  expect(texts('minimap-x')).toEqual(digits)
  expect(texts('minimap-y')).toEqual(digits)
  expect(texts('minimap-north')).toEqual(['▲ 북'])
})

test('AC2.7 북쪽이 위, x=0이 왼쪽이다', () => {
  const html = render(createState(MAP))
  const rect = (cell: string) => {
    const [, x, y] = html.match(new RegExp(`data-cell="${cell}" x="([\\d.]+)" y="([\\d.]+)"`))!
    return { x: Number(x), y: Number(y) }
  }

  expect(rect('0,9').y).toBeLessThan(rect('0,0').y)
  expect(rect('0,0').x).toBeLessThan(rect('9,0').x)
  expect(rect('1,0').x - rect('0,0').x).toBe(18)
})

test('AC20.8 공개된 바위와 남은 샘플만 있고 채집한 샘플과 미공개 칸의 것은 없다', () => {
  const state: GameState = {
    ...createState(MAP),
    position: { x: 3, y: 4 },
    samples: MAP.samples.slice(1), // (0,4)는 채집했다
    revealed: [{ x: 0, y: 4 }, { x: 3, y: 4 }, { x: 3, y: 8 }, { x: 3, y: 3 }, { x: 4, y: 5 }],
  }
  const html = render(state)

  expect(cells(html, 'minimap-rock')).toEqual(['3,3', '4,5'])
  expect(cells(html, 'minimap-sample')).toEqual(['3,8'])
  expect(cells(html, 'minimap-rover')).toEqual(['3,4'])
  expect(revealed(html)).toHaveLength(5)
})

test.each([
  ['N', 0],
  ['E', 90],
  ['S', 180],
  ['W', 270],
] as const satisfies [Direction, number][])('AC20.8 %s향 rover의 삼각형은 %i도 돌아 있다', (direction, angle) => {
  const html = render({ ...createState(MAP), position: { x: 4, y: 6 }, direction })

  expect(cells(html, 'minimap-rover')).toEqual(['4,6'])
  expect(html).toContain(`data-direction="${direction}"`)
  expect(html).toContain(`rotate(${angle})`)
})

test('AC2.4 rover와 샘플이 같은 칸이면 샘플을 모서리에 작게 그려 둘 다 보인다', () => {
  const state: GameState = { ...createState(MAP), position: MAP.samples[0], revealed: [...MAP.samples] }
  const html = render(state)

  expect(cells(html, 'minimap-rover')).toEqual(['0,4'])
  expect(cells(html, 'minimap-sample')).toContain('0,4')
  // 겹친 칸의 샘플은 다른 칸의 샘플보다 작고, rover보다 나중에 그린다
  const points = (cell: string) => html.match(new RegExp(`class="minimap-sample" data-cell="${cell}" points="([^"]*)"`))![1]
  const width = (cell: string) => {
    const xs = points(cell).split(' ').map((pair) => Number(pair.split(',')[0]))
    return Math.max(...xs) - Math.min(...xs)
  }
  expect(width('0,4')).toBeLessThan(width('3,8'))
  expect(html.indexOf('class="minimap-sample" data-cell="0,4"')).toBeGreaterThan(html.indexOf('class="minimap-rover"'))
})

// data-cell만이 아니라 실제로 그린 좌표가 그 칸의 사각형 안인지 확인한다
function cellBox(html: string, cell: string) {
  const [, x, y] = html.match(new RegExp(`class="minimap-cell(?: revealed)?" data-cell="${cell}" x="([\\d.]+)" y="([\\d.]+)"`))!
  return { left: Number(x), top: Number(y), right: Number(x) + 18, bottom: Number(y) + 18 }
}

const everything: GameState = {
  ...createState(MAP),
  position: { x: 9, y: 9 },
  revealed: Array.from({ length: 100 }, (_, i) => ({ x: i % 10, y: Math.floor(i / 10) })),
}

test('AC20.8 바위, 샘플, rover는 번호로 읽는 그 칸의 자리에 그린다', () => {
  const html = render(everything)
  const rocks = [...html.matchAll(/class="minimap-rock" data-cell="([\d,]+)" x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/g)]
  const samples = [...html.matchAll(/class="minimap-sample" data-cell="([\d,]+)" points="([^"]+)"/g)]

  expect(rocks).toHaveLength(10)
  expect(samples).toHaveLength(5)
  for (const [, cell, x, y, width, height] of rocks) {
    const box = cellBox(html, cell)
    expect(Number(x) + Number(width) / 2).toBe(box.left + 9)
    expect(Number(y) + Number(height) / 2).toBe(box.top + 9)
  }
  for (const [, cell, points] of samples) {
    const box = cellBox(html, cell)
    for (const [x, y] of points.split(' ').map((pair) => pair.split(',').map(Number))) {
      expect(x).toBeGreaterThanOrEqual(box.left)
      expect(x).toBeLessThanOrEqual(box.right)
      expect(y).toBeGreaterThanOrEqual(box.top)
      expect(y).toBeLessThanOrEqual(box.bottom)
    }
  }
  const rover = cellBox(html, '9,9')
  expect(html).toContain(`transform="translate(${rover.left + 9} ${rover.top + 9})"`)
  // 돌리지 않은 삼각형의 뾰족한 끝은 위(북)다
  expect(html).toContain('points="0,-8 6,6 -6,6"')
})

test('AC2.7 x 번호는 그 열의 아래, y 번호는 그 줄의 왼쪽에 있다', () => {
  const html = render(createState(MAP))
  const labels = (name: string) => [...html.matchAll(new RegExp(`class="${name}" x="([\\d.]+)" y="([\\d.]+)">(\\d)<`, 'g'))]

  expect(labels('minimap-x')).toHaveLength(10)
  expect(labels('minimap-y')).toHaveLength(10)
  for (const [, x, y, text] of labels('minimap-x')) {
    expect(Number(x)).toBe(cellBox(html, `${text},0`).left + 9)
    expect(Number(y)).toBeGreaterThan(cellBox(html, `${text},0`).bottom)
  }
  for (const [, x, y, text] of labels('minimap-y')) {
    const box = cellBox(html, `0,${text}`)
    expect(Number(x)).toBeLessThan(box.left)
    expect(Number(y)).toBeGreaterThan(box.top)
    expect(Number(y)).toBeLessThanOrEqual(box.bottom)
  }
})

test('AC20.8, AC7.3 공개된 칸이 없으면 바위와 샘플이 하나도 없고 rover는 보인다', () => {
  const html = render({ ...createState(MAP), revealed: [] })

  expect(cells(html, 'minimap-rock')).toEqual([])
  expect(cells(html, 'minimap-sample')).toEqual([])
  expect(cells(html, 'minimap-cell')).toHaveLength(100)
  expect(cells(html, 'minimap-rover')).toEqual(['0,0'])
})

test('AC20.8 연료가 0이고 샘플을 모두 채집한 상태에서는 샘플이 없다', () => {
  const html = render({ ...everything, fuel: 0, samples: [] })

  expect(cells(html, 'minimap-sample')).toEqual([])
  expect(cells(html, 'minimap-rock')).toHaveLength(10)
})
