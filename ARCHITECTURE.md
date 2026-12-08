# ARCHITECTURE

어디에 무엇이 있는지 찾는 문서다. 요구사항, 규칙, 진행 방식의 내용은 각 원본에만 적고 여기에는 경로만 둔다.

## 빠른 찾기

| 알고 싶은 것 | 문서 |
|--------------|------|
| 이어서 작업할 때 먼저 볼 것 (현재 상태, 이슈, 다음 단계) | [`PROGRESS.md`](PROGRESS.md) |
| 중요한 결정과 사유, 버린 대안 | [`DECISION.md`](DECISION.md) |
| 세션 시작·종료 루틴 | [`init.sh`](init.sh) |
| 세션 종료 체크리스트 (`cleaner`가 생성) | `SESSION_EXIT.md` |
| 기능별 품질 보고서 (`cleaner`가 생성) | `QUALITY.md` |
| 실행 명령, 작업 규칙 | [`CLAUDE.md`](CLAUDE.md) |
| 에이전트 구성과 진행 순서 | 이 문서의 아래 절 |
| 게임 소개, 조작 방법 | [`README.md`](README.md) |
| 무엇을 만드는가 (요구사항, 인수 조건 AC, 결정 D) | [`docs/PRD.md`](docs/PRD.md) |
| 어떻게 동작하는가 (게임 규칙, 지도, 3D 표현, 화면) | [`docs/spec.md`](docs/spec.md) |
| task 목록, 진행 순서, 판정 범위 | [`docs/tasks.md`](docs/tasks.md) |
| task 하나의 동작, 검증 방법, 상태, 근거 | `docs/tasks/task<번호>.md` |
| 검증 근거 (명령 출력, 스크린샷) | `docs/evidence/task<번호>/` |
| 검증에서 나온 문제, 원인, 해결 | [`COMPOUND.md`](COMPOUND.md) |
| 완료 지표, 기능별 상태와 loop 횟수 | [`report.md`](report.md) |
| 구현한 디자인 패턴 | [`docs/design/DESIGN.md`](docs/design/DESIGN.md) |
| 디자인 참고 자료 (Figma) | [`docs/design/reference-figma-mars.md`](docs/design/reference-figma-mars.md) |
| 이전 8비트 시안 (이력) | [`docs/design/archive/arcade.html`](docs/design/archive/arcade.html) |

## 에이전트 구성과 진행 순서

에이전트 정의는 `.claude/agents/`에 있다. 단계 사이의 전달은 main 세션이 맡는다.

| 역할 | 에이전트 | 하는 일 |
|------|----------|---------|
| Planner | `planner` | 요구사항 → `docs/spec.md`, `docs/PRD.md`, `docs/tasks.md`, `docs/tasks/task#.md` |
| Generator | `generator` | task 하나 구현 (코드, 테스트, 문서) |
| Evaluator | `static_reviewer` | 정적 리뷰, 코드 스타일 일치 |
| Evaluator | `unit_tester` | 현재 task 기능의 단위 테스트 |
| Evaluator | `e2e_tester` | playwright MCP 검증. workflow에서는 현재 task 전체 + 이전 기능은 기준 명령열 한 번 (F10에서 모두 확인) |
| Compound | `compound` | evaluator 결과의 문제, 원인, 해결을 `COMPOUND.md`에 기록 (feedback loop) |
| Verifier | `verifier` | evaluator 기록으로 완료 판정, task state 변경, `report.md` 기록 |
| Progress | `progress_tracker` | 다음 세션에 넘길 `PROGRESS.md`와 결정 기록 `DECISION.md` 작성. workflow의 매 loop에서 `verifier` 다음에 실행하고, 작업을 마치거나 중단할 때는 main 세션이 실행 |
| Cleaner | `cleaner` | task pass 직후 정리(workflow), 세션 종료 체크리스트와 `QUALITY.md`, 주기적 구조·harness 점검 |

1. `planner`를 실행한다. 질문이 있으면 사용자에게 묻고 문서에 반영한다.
2. 사용자가 문서를 승인하면 `docs/tasks.md`에 적힌 순서로 task를 하나씩 진행한다.
3. main 세션이 task 하나의 state를 `active`로 바꾸고 workflow `.claude/workflows/task-loop.js`를 실행한다 (`args: { task }`).
4. workflow는 `generator` → `static_reviewer` + `unit_tester`(병렬) → `e2e_tester` → `compound` → `verifier` → `progress_tracker` 순으로 돌고, 마지막에 `cleaner`가 실행된다 (pass면 immediate 정리, 5번 실패면 exit 체크리스트). 앞의 두 검증 중 FAIL이 있으면 `e2e_tester`는 건너뛴다.
5. `verifier`가 완료를 선언하지 않으면 지적을 `generator`에게 넘겨 다시 돈다. loop는 최대 5번이다.
6. state 변경, 근거(evidence), `report.md`는 `verifier`가 남긴다. 문제, 원인, 해결은 `compound`가 `COMPOUND.md`에 남기고 `generator`가 다음 작업 전에 읽는다.
7. 5번째 loop에도 pass가 아니면 state를 `blocked`로 바꾸고 `report.md`에 사유를 적은 뒤, **세션의 작업을 중단**하고 사용자에게 보고한다. 다음 task로 가지 않는다.
8. 에이전트가 context window 80% 이상을 보고하면 workflow는 loop를 중단하고 `progress_tracker` → `cleaner`를 실행한 뒤 `handoff`로 끝난다. task는 `active`로 두고 fresh session에서 다시 실행한다.

evaluator에게는 task 번호와 변경 파일 목록만 전달한다. "잘 동작한다" 같은 generator의 평가는 전달하지 않는다.

## 폴더 구조

```
mars_rover/
├─ ARCHITECTURE.md      이 문서
├─ CLAUDE.md            에이전트 지침
├─ QUALITY.md, SESSION_EXIT.md   품질 보고서, 종료 체크리스트 (cleaner가 생성)
├─ COMPOUND.md          검증에서 나온 문제와 해결 기록
├─ DECISION.md          중요한 결정과 사유
├─ README.md            사용 방법
├─ PROGRESS.md          다음 세션에 넘기는 현재 상태
├─ init.sh              세션 시작(clock in)·종료(clock out) 루틴
├─ .gitignore           저장소에서 뺄 것 (빌드 결과, 로컬 경로가 든 로그, 외부 skill). 배포는 README의 "배포"
├─ report.md            완료 지표와 기능별 상태
├─ index.html           진입 HTML (웹 글꼴 링크)
├─ package.json, tsconfig.json, vite.config.ts
├─ .claude/
│  ├─ agents/           planner, generator, static_reviewer, unit_tester, e2e_tester, compound, verifier, progress_tracker, cleaner
│  ├─ workflows/        task-loop.js (task 하나의 구현·검증 loop)
│  └─ skills/           threejs-geometry, threejs-lighting (참고용)
├─ docs/
│  ├─ PRD.md, spec.md, tasks.md
│  ├─ tasks/            task1.md ~ task10.md, task11.md
│  ├─ design/           DESIGN.md, 참고 자료, archive/(이전 시안)
│  └─ evidence/         task별 검증 근거
├─ src/                 코드와 테스트 (테스트는 대상 파일 옆의 *.test.ts)
├─ dist/                빌드 결과 (생성물)
└─ node_modules/        의존성 (생성물)
```

## 코드 구조

| 층 | 파일 (`src/`) | 역할 |
|----|---------------|------|
| 게임 규칙 | `game/map.ts` | 고정 지도 데이터와 기본 타입 |
| | `game/state.ts` | 게임 상태와 시작값 |
| | `game/input.ts` | 입력 문자열 → 명령 목록 |
| | `game/command.ts` | 명령 1개를 상태에 적용 |
| | `game/visibility.ts` | 공개 칸 계산 |
| | `game/mission.ts` | 임무 성공/실패 판정 |
| 실행 진행 | `runner.ts` | 대기 명령과 오류를 한 단계씩 진행 |
| 화면 (React) | `main.tsx`, `App.tsx` | 시작점, 타이틀/게임 전환 |
| | `TitleScreen.tsx`, `GameScreen.tsx` | 화면. 300ms 타이머는 `GameScreen.tsx` |
| | `MapView.tsx` | 3D 지도 생성, 갱신, 정리 |
| | `Minimap.tsx` | 10 x 10 미니맵 (SVG, three.js를 쓰지 않는다) |
| | `hud.ts`, `styles.css` | 연료 게이지 계산, 스타일 |
| 3D (three.js) | `scene/layout.ts` | 좌표, 방향, 틀에 맞춘 투영, 그릴 대상, 부유 값 |
| | `scene/followCamera.ts` | 게임 화면의 추적 카메라, 드래그와 휠 |
| | `scene/mapScene.ts`, `scene/titleScene.ts` | 게임 지도 장면, 타이틀 장면 |
| | `scene/environment.ts` | 지형, 바위, 하늘, 조명 |
| | `scene/rover.ts` | rover 모델, 부유와 비행 이동(칸 사이 이동, 회전의 중간 모습) |
| | `scene/stage.ts` | 렌더러 준비와 정리, 창 크기 대응, 부유·비행 이동의 반복 그리기 |

## 흐름과 의존 방향

```
입력창 → runner → game/command → 새 상태 → HUD (GameScreen)
                                         → MapView → scene/mapScene
```

- `game/`은 React와 three.js를 쓰지 않는다.
- `scene/`은 상태를 읽어 그리기만 하고 바꾸지 않는다.
- 상태를 바꾸는 규칙은 `game/`에만 둔다.
