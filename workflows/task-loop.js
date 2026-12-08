export const meta = {
  name: 'task-loop',
  description: 'task 하나를 generator → static_reviewer + unit_tester(병렬) → e2e_tester → compound → verifier → progress_tracker 순으로 돌고 마지막에 cleaner를 실행한다 (최대 5 loop)',
  whenToUse: 'task의 state를 active로 바꾼 뒤. args: { task: 번호, files?: 이미 구현했다면 바뀐 파일 목록 }',
  phases: [
    { title: 'Generate' },
    { title: 'Static review' },
    { title: 'Unit test' },
    { title: 'E2E test' },
    { title: 'Compound' },
    { title: 'Verify' },
    { title: 'Progress' },
    { title: 'Cleanup' },
  ],
}

const MAX_LOOP = 5
const { task, files: builtFiles } = args
const doc = `docs/tasks/task${task}.md`
const servers = '이미 실행 중인 dev 서버(5173, 5174 등 네가 띄우지 않은 것)는 건드리지 않는다.'

const GENERATED = {
  type: 'object',
  properties: { files: { type: 'array', items: { type: 'string' } }, report: { type: 'string' }, contextFull: { type: 'boolean' } },
  required: ['files', 'report', 'contextFull'],
}
const VERDICT = {
  type: 'object',
  properties: { verdict: { type: 'string', enum: ['PASS', 'FAIL'] }, report: { type: 'string' }, contextFull: { type: 'boolean' } },
  required: ['verdict', 'report', 'contextFull'],
}
const JUDGEMENT = {
  type: 'object',
  properties: { complete: { type: 'boolean' }, unmet: { type: 'string' } },
  required: ['complete', 'unmet'],
}

const CONTEXT_RULE = `
네 context window가 80% 이상 찼으면(대화가 요약됐거나 용량 경고를 받은 경우 포함) 새 작업을 시작하지 말고, 한 것과 남은 것을 report에 적고 contextFull: true로 끝낸다. 아니면 false다.`

// agent가 중간에 죽거나 건너뛰면 FAIL로 세지 않고 workflow를 멈춘다.
const run = async (agentType, phaseTitle, loop, schema, prompt) => {
  const result = await agent(schema === JUDGEMENT ? prompt : prompt + CONTEXT_RULE, { agentType, schema, phase: phaseTitle, label: `${agentType} #${loop}` })
  if (!result) throw new Error(`${agentType}가 결과 없이 끝났다 (task ${task}, loop ${loop})`)
  return result
}

const files = new Set(builtFiles || [])

// context가 80% 이상이면 loop를 중단하고 다음 세션에 넘긴다. state는 active로 남는다.
const handoff = async (loop, who, report) => {
  await agent(
    `대상: task ${task}, loop ${loop}. ${who}의 context window가 80% 이상이라 loop를 중단했다. \`PROGRESS.md\`에 어디까지 했고, 바뀐 파일(${[...files].join(', ') || '없음'})과 남은 일, "fresh session에서 workflow를 다시 실행"을 적어라. test는 실행하지 않는다. ${servers}

${report}`,
    { agentType: 'progress_tracker', phase: 'Progress', label: 'progress_tracker (handoff)', effort: 'low' },
  )
  await agent(
    `mode: exit. task ${task}를 중간에 넘기고 세션을 끝낸다. ${servers}`,
    { agentType: 'cleaner', phase: 'Cleanup', label: 'cleaner' },
  )
  return { task, status: 'handoff', loop, files: [...files] }
}
let feedback = ''
let history = ''

for (let loop = 1; loop <= MAX_LOOP; loop++) {
  let generatorReport = '(이번 loop는 이미 구현된 코드를 검증한다)'
  if (loop > 1 || !builtFiles) {
    const generated = await run('generator', 'Generate', loop, GENERATED,
      `task ${task}(\`${doc}\`)를 ${feedback ? '수정해라. 아래 지적을 모두 고치거나, 틀린 지적이면 근거를 적는다.' : '구현해라.'}
먼저 \`COMPOUND.md\`를 읽는다. 이 task 범위만 만든다. 의존성을 추가하지 않고 dev 서버를 띄우지 않는다. ${servers}
files에는 바꾼 파일의 상대 경로를 모두 적는다.
${feedback}`)
    generated.files.forEach((f) => files.add(f))
    generatorReport = generated.report
    if (generated.contextFull) return handoff(loop, 'generator', generated.report)
  }

  const target = `대상: task ${task} (\`${doc}\`). 변경 파일: ${[...files].join(', ')}\n${servers}`
  const [reviewed, tested] = await parallel([
    () => run('static_reviewer', 'Static review', loop, VERDICT, `${target}\nreport에는 정한 반환 형식 전체를 적는다.`),
    () => run('unit_tester', 'Unit test', loop, VERDICT, `${target}\nreport에는 정한 반환 형식 전체를 적는다.`),
  ])
  // parallel은 실패를 null로 돌려주므로 여기서 멈춘다.
  if (!reviewed || !tested) throw new Error(`evaluator가 결과 없이 끝났다 (task ${task}, loop ${loop})`)
  const results = { static_reviewer: reviewed, unit_tester: tested }
  if (reviewed.contextFull || tested.contextFull) return handoff(loop, 'evaluator', `${reviewed.report}

${tested.report}`)

  if (results.static_reviewer.verdict === 'PASS' && results.unit_tester.verdict === 'PASS') {
    results.e2e_tester = await run('e2e_tester', 'E2E test', loop, VERDICT,
      `대상: task ${task} (\`${doc}\`)와 passing인 task (뒤 task가 대체한 항목은 \`docs/tasks.md\` 판정 범위대로 제외). viewport 1280x720을 window.innerWidth로 먼저 확인한다.
근거는 \`docs/evidence/task${task}/\`에 저장하고 이전 task의 근거는 덮어쓰지 않는다. ${task === 10 ? '마지막 task이므로 이전 task도 빠짐없이 확인한다.' : '이전 task의 회귀는 명령열 `WWWWFWWWWDWWWFWWWWDWFWWWWAWFDWDWWF` 한 번(채집 5/5, fuel 32)과 콘솔 확인으로 끝낸다. 스크린샷은 task 파일의 evidence에 적힌 것만 남긴다.'}
서버는 \`npm run dev -- --port 5180 --strictPort\`(lock으로 거부되면 \`--bypass-lock\`)로 띄우고 끝나면 네 서버 프로세스만 종료한다. 브라우저를 닫고 \`.playwright-mcp/\`를 삭제한다. ${servers}
report에는 정한 반환 형식 전체를 적는다.`)
    if (results.e2e_tester.contextFull) return handoff(loop, 'e2e_tester', results.e2e_tester.report)
  }

  const evaluations = Object.entries(results)
    .map(([name, r]) => `[${name}: ${r.verdict}]\n${r.report}`)
    .join('\n\n')

  await agent(
    `대상: task ${task}, loop ${loop}. 아래 evaluator 결과와 generator 보고에서 규칙에 맞는 문제를 \`COMPOUND.md\`에 기록해라.\n\n${evaluations}\n\n[generator]\n${generatorReport}`,
    { agentType: 'compound', phase: 'Compound', label: `compound #${loop}`, effort: 'low' },
  )

  const judgement = await run('verifier', 'Verify', loop, JUDGEMENT,
    `대상: task ${task}. loop 횟수: ${loop} / 최대 ${MAX_LOOP}. ${servers}
${loop === MAX_LOOP ? '마지막 loop다. 완료가 아니면 state를 `blocked`로 바꾸고 `report.md`에 중단 사유를 적는다.' : '완료가 아니면 state는 `active`로 둔다.'}
e2e_tester 결과가 없으면 앞 단계가 FAIL해서 실행하지 않은 것이며 완료가 아니다.

${evaluations}`)

  await agent(
    `대상: task ${task}, loop ${loop} / 최대 ${MAX_LOOP}. \`PROGRESS.md\`와 \`DECISION.md\`를 갱신해라. ${servers}
\`npm test\`와 \`npx tsc\`는 다시 실행하지 말고 verifier가 방금 \`docs/evidence/task${task}/\`에 저장한 출력을 쓴다.
verifier 판정: ${judgement.complete ? '완료' : `미완료 (${loop === MAX_LOOP ? '마지막 loop, 작업 중단' : '다음 loop에서 수정'})\n${judgement.unmet}`}

${evaluations}

[generator]
${generatorReport}`,
    { agentType: 'progress_tracker', phase: 'Progress', label: `progress_tracker #${loop}`, effort: 'low' },
  )

  if (judgement.complete) {
    await agent(
      `mode: immediate. task ${task}가 방금 pass했다. build와 test는 verifier가 \`docs/evidence/task${task}/\`에 저장한 출력을 쓰고 다시 실행하지 않는다. ${servers}`,
      { agentType: 'cleaner', phase: 'Cleanup', label: 'cleaner', effort: 'low' },
    )
    return { task, status: 'pass', loop, files: [...files] }
  }

  feedback = `\n## 지난 loop의 지적\n${judgement.unmet}\n\n${evaluations}`
  history += `loop ${loop}: ${judgement.unmet}\n`
  log(`task ${task} loop ${loop} 미완료`)
}

// blocked면 작업을 중단하므로 종료 체크리스트를 남긴다.
await agent(
  `mode: exit. task ${task}가 ${MAX_LOOP} loop에도 pass하지 못해 작업을 중단한다. ${servers}`,
  { agentType: 'cleaner', phase: 'Cleanup', label: 'cleaner' },
)

return { task, status: 'blocked', loop: MAX_LOOP, reason: history, files: [...files] }
