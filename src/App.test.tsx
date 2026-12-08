import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'
import App from './App'

test('AC13.1 처음 화면은 제목, 설명, 게임 시작 버튼이 있는 타이틀 화면이다', () => {
  const html = renderToStaticMarkup(<App />)

  expect(html).toMatch(/<h1[^>]*>MARS ROVER<\/h1>/)
  expect(html).toContain('연료가 다 떨어지기 전에 샘플 5개를 모아라!')
  expect(html).toMatch(/<button[^>]*>게임 시작<\/button>/)
  expect(html).not.toContain('<input')
})

test('AC13.1 처음 화면에는 상태 표시, 조작 안내, 입력창, 지도가 없고 버튼은 하나다', () => {
  const html = renderToStaticMarkup(<App />)

  for (const absent of ['<input', '<textarea', '<dl', '<kbd', '<canvas', 'class="hud"', 'class="controls"', 'class="map"']) {
    expect(html).not.toContain(absent)
  }
  for (const label of ['샘플</dt>', '연료</dt>', '위치</dt>', '방향</dt>', '실행!', '다시 시작']) {
    expect(html).not.toContain(label)
  }
  expect(html.match(/<button/g)).toHaveLength(1)
})
