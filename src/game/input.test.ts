import { expect, test } from 'vitest'
import { parseInput } from './input'

test('AC3.1 ww d는 WWD와 같다', () => {
  expect(parseInput('ww d')).toEqual(['W', 'W', 'D'])
  expect(parseInput('ww d')).toEqual(parseInput('WWD'))
})

test('AC3.1 줄바꿈과 탭을 포함한 모든 공백을 무시한다', () => {
  expect(parseInput(' a\td\r\nf　W ')).toEqual(['A', 'D', 'F', 'W'])
})

test.each(['WWX', 'B', 'L', 'R', 'S', 'D,D', '1'])('AC3.2 %s는 전체를 거부한다', (text) => {
  expect(parseInput(text)).toBeNull()
})

test.each(['', '   ', '\n\t '])('AC3.6 빈 입력과 공백만 있는 입력은 명령이 없다: %j', (text) => {
  expect(parseInput(text)).toEqual([])
})

test.each(['XDD', 'DXD', 'd d x', 'ㅇ', 'Ｄ', 'D\u200bD', 'D\0', 'D;', '-D'])(
  'AC3.2 허용되지 않은 문자가 어느 위치에 있어도 거부한다: %j',
  (text) => {
    expect(parseInput(text)).toBeNull()
  },
)

test('AC3.1 대소문자가 섞여도 같은 명령이다', () => {
  expect(parseInput('wAdFWaDf')).toEqual(parseInput('WADFWADF'))
})

test('입력 길이에는 제한이 없다 (spec 3.3)', () => {
  expect(parseInput('d '.repeat(100_000))).toHaveLength(100_000)
  expect(parseInput('D'.repeat(100_000) + 'X')).toBeNull()
})

test.each(['ﬀ', 'Wﬀ'])('AC3.2 대문자로 바꾸면 허용 문자가 되는 합자는 거부한다: %j', (text) => {
  expect(parseInput(text)).toBeNull()
})

test('AC3.2 wadf는 허용한다', () => {
  expect(parseInput('wadf')).toEqual(['W', 'A', 'D', 'F'])
})
