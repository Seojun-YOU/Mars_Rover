export type Command = 'W' | 'A' | 'D' | 'F'

// 공백을 지우고 전체를 검사한 뒤 대문자로 바꾼다. 허용되지 않은 문자가 있으면 null (docs/spec.md 3.3).
// 먼저 바꾸면 합자 'ﬀ'가 'FF'가 되어 통과한다
export function parseInput(text: string): Command[] | null {
  const letters = text.replace(/\s/g, '')
  return /^[WADF]*$/i.test(letters) ? ([...letters.toUpperCase()] as Command[]) : null
}
