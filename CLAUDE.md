# CLAUDE.md

미지의 행성을 탐험하며 샘플을 모두 채집하는 3D 시뮬레이터 (Mars Rover).
Tech stack: react, vite, typescript, three.js, vitest

**task를 시작하기 전에 [`ARCHITECTURE.md`](ARCHITECTURE.md)를 읽고 그 "에이전트 구성과 진행 순서"를 따른다.** 폴더 구조와 문서 위치도 거기에 있다.

## 세션 루틴 ([`init.sh`](init.sh))
- **시작 (clock in):** `bash init.sh`를 먼저 실행한다. `PROGRESS.md`로 현재 상태를, `DECISION.md`로 중요한 결정을 확인하고, `PROGRESS.md`의 "다음 step"부터 시작한다.
- **종료 (clock out):** `progress_tracker`로 `PROGRESS.md`를 업데이트하고 `bash init.sh out`으로 상태를 다시 검수한 뒤, `cleaner`(mode: exit)를 실행한다. `SESSION_EXIT.md`의 모든 항목이 완료돼야 작업을 종료한다.
- **context 80%:** task 진행 중 context window가 80% 이상 차면 loop를 중단한다. `progress_tracker`로 넘길 내용을 적고 clock out한 뒤, fresh session에서 다시 시작한다.

## 작업 규칙
- WIP=1, 즉 한번에 활성되어있는 업무는 단 하나뿐이어야 한다. (only one task allowed in "active" status at any time)
- 항상 한 작업에는 하나의 기능만을 구현한다.
- 기능 A를 구현하는 동안, 다른 기능에 대한 구현 또는 기존 코드의 refactoring등을 진행하지 않는다.
- 현재 작업중인 기능이 end-to-end test를 통과한 이후에 다음 기능 구현을 시작한다.
- 폴더나 파일이 추가, 이동, 삭제되거나 역할, 구조, 진행 방식이 바뀌면 같은 작업에서 `ARCHITECTURE.md`에도 반영한다.

## 코딩 원칙
속도보다 신중함을 우선한다. 사소한 작업은 상황에 맞게 판단한다.

1. **생각 먼저:** 가정을 명시하고, 불분명하면 질문한다. 해석이 여럿이면 모두 제시한다. 더 단순한 방법이 있으면 말한다.
2. **단순함:** 문제를 푸는 최소한의 코드만 쓴다. 요청하지 않은 기능, 추상화, 설정, 불가능한 상황의 에러 처리를 넣지 않는다.
3. **필요한 곳만:** 주변 코드를 개선하거나 리팩터링하지 않고 기존 스타일을 따른다. 내 변경으로 안 쓰게 된 것만 지우고, 원래의 죽은 코드는 알려만 준다.
4. **목표 중심:** 검증 가능한 성공 기준을 정하고 통과할 때까지 반복한다. 여러 단계면 `[단계] → 검증: [방법]` 계획을 먼저 제시한다.

## 명령
- `npm install` / `npm ls --depth=0` : 의존성 설치 / 누락 확인
- `npx tsc` / `npm test` : 타입 검사 / 단위 테스트
- `npm run dev` : 개발 서버 (기본 5173, 사용 중이면 터미널에 표시된 주소)
- `npm run build` / `npm run preview` : 프로덕션 빌드 / 미리보기 (기본 4173)
