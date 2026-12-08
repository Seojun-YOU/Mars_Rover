# COMPOUND

evaluator(static_reviewer, unit_tester, e2e_tester)가 찾은 문제와 해결 기록이다. `compound` 에이전트가 쓴다.

---

Task#: 1
Function#: F01
ERROR: `.command` 입력창의 브라우저 기본 포커스 링이 청록 테두리를 가렸다.
WHY: 입력창은 들어가자마자 포커스를 받는데, 기본 포커스 링이 지정한 테두리 위에 겹쳐 보였다.
FIX: F08의 디자인 교체로 사라짐. 현재 `src/styles.css`는 `.command:focus`에 청록 outline 2px, outline-offset 2px를 지정하고 청록 테두리는 없다.

---

Task#: 1
Function#: F01
ERROR: 타이틀의 별 1개 위치가 시안과 달랐다.
WHY: 확인 안 됨
FIX: F08에서 8비트 시안과 정적인 별 장식을 버려 사라짐. 현재 별은 `src/scene/environment.ts`의 하늘 셰이더가 그린다.

---

Task#: 1
Function#: F01
ERROR: 대체 글꼴에서 제목 그림자가 글자가 겹친 것처럼 보였다.
WHY: 확인 안 됨 (당시 CSS는 남아 있지 않다)
FIX: F08의 디자인 교체로 사라짐. 현재 `src/styles.css`의 `.title` 그림자는 위치를 어긋나게 하지 않은 번짐(`0 0 18px`, `0 0 46px`)뿐이다.

---

Task#: 1
Function#: F01
ERROR: `createState`가 지도 데이터의 배열/객체 참조를 그대로 돌려준다. 상태를 직접 변경하면 `MAP`이 바뀐다.
WHY: `src/game/state.ts`가 `map.start`, `map.samples`를 복사하지 않고 `position`, `samples`에 넣는다.
FIX: 해결 (2026-12-08). `createState`가 시작 위치와 샘플을 복사한다.

---

Task#: 2
Function#: F02
ERROR: `mapScene.dispose()`가 renderer만 정리하고 geometry/material을 개별 해제하지 않았다.
WHY: dispose에 장면의 자원을 해제하는 코드가 없었다.
FIX: 현재 `src/scene/stage.ts`의 `dispose()`가 장면을 순회해 Mesh/Sprite의 geometry, material, map을 해제하고 `forceContextLoss()`를 부른다. `mapScene.dispose`는 이 함수를 쓴다.

---

Task#: 2
Function#: F02
ERROR: `state.test.ts`의 `revealed` 기대값을 구현 함수 `visibleCells`로 계산해, 시야 계산이 틀려도 이 테스트는 통과한다.
WHY: 기대값을 칸 목록으로 적지 않고 테스트 대상이 쓰는 함수를 그대로 호출했다.
FIX: 해결 (2026-12-08). 기대하는 칸을 테스트가 직접 만든다.

---

Task#: 2
Function#: F02
ERROR: rover 한쪽 바퀴가 차체에 가려 얇게 보였다.
WHY: 고정 카메라의 원근 때문이다.
FIX: F08에서 바퀴 없는 호버 기체로 바꿔 사라짐 (`src/scene/rover.ts`).

---

Task#: 2
Function#: F02
ERROR: 3D 초기화 중간에 예외가 나면 canvas가 남을 수 있다 (추정, 재현 안 함).
WHY: 현재 `src/scene/stage.ts`는 canvas를 container에 붙인 뒤 나머지 초기화를 하고, `src/MapView.tsx`의 `catch`는 실패 표시만 하고 정리하지 않는다.
FIX: 고치지 않음 (2026-12-08). 재현된 적이 없는 가정이다.

---

Task#: 3
Function#: F03
ERROR: 합자 U+FB00(`ﬀ`)이 `FF`로 바뀌어 입력 검사를 통과한다.
WHY: `src/game/input.ts`가 `toUpperCase()`를 한 뒤의 문자열을 검사한다.
FIX: 해결 (F10). `src/game/input.ts`가 대문자로 바꾸기 전의 글자를 검사한다.

---

Task#: 3
Function#: F03
ERROR: fuel에 하한이 없어 음수가 될 수 있다.
WHY: `src/game/command.ts`가 남은 fuel을 확인하지 않고 비용을 뺀다. 연료 고갈 판정은 F03 범위가 아니었다.
FIX: 해결 (F07). 종료 판정(`src/game/mission.ts`)이 실행을 멈춰 실행 중에는 음수가 되지 않는다.

---

Task#: 4, 5
Function#: F04, F05
ERROR: 샘플 칸의 rover를 샘플이 크게 덮었다. F05에서 샘플을 줄여 모서리에 놓은 뒤에도 샘플이 작고 바퀴 모서리와 겹쳤다.
WHY: rover와 샘플이 같은 칸에 그려진다.
FIX: F05에서 샘플을 작게 줄여 남동쪽 모서리에 놓고, F08에서 rover를 바퀴 없는 호버 기체로 다시 만들었다. 작은 모서리 배치는 `src/scene/mapScene.ts`에 남아 있고, 가림은 `mapScene.test.ts`의 AC2.4 테스트가 검사한다 (F08 검증 중, 이 기록에서 실행하거나 화면을 확인하지 않음).

---

Task#: 5
Function#: F05
ERROR: README의 `"다시 시작"도 아직 동작하지 않는다`에서 "도"가 가리키는 대상이 없다.
WHY: 확인 안 됨
FIX: 해결 (F10). `README.md`를 최종 동작에 맞췄다.

---

Task#: 5
Function#: F05
ERROR: `src/runner.test.ts`의 실제 지도 테스트 머리 주석이 task4만 말한다. 아래에는 task5의 채집 테스트도 있다.
WHY: 같은 구역에 F05 테스트를 덧붙이면서 주석은 그대로 두었다.
FIX: 해결 (2026-12-08). 주석에 task5를 더했다.

---

Task#: 3
Function#: F03
ERROR: (검증 과정) e2e가 viewport 1280x720이 적용되지 않은 채 실행되어 다시 실행했다.
WHY: 확인 안 됨
FIX: viewport를 맞춰 e2e를 다시 실행했다.

---

Task#: 4
Function#: F04
ERROR: (검증 과정) unit_tester가 추가한 테스트의 기대 좌표를 잘못 계산해 4건이 실패했다.
WHY: 기대 좌표의 계산이 spec의 시야 반경 2와 맞지 않았다.
FIX: 테스트의 기대값을 spec의 반경 2에 맞춰 고쳤다.

---

Task#: 1~5 (발생한 task 확인 안 됨)
Function#: 확인 안 됨
ERROR: (검증 과정) 개발 서버를 종료한 뒤에도 vite node 프로세스가 남았다.
WHY: 확인 안 됨
FIX: 미해결 (처리할 task 미정)

---

Task#: 8
Function#: F08
ERROR: 첫 구현에서 10x10 지도가 지형 위에 얹은 평평한 판처럼 보였고, rover가 작아 떠 있는 것이 보이지 않았다. 단위 테스트 256개는 모두 통과한 상태였고, main 세션이 캡처를 보고 되돌려 보냈다.
WHY: 화면이 어떻게 보이는지는 당시 단위 테스트로 걸러지지 않았다. 첫 구현 코드의 원인은 확인 안 됨.
FIX: generator가 지표의 결, 음영, 먼지를 더하고 rover를 키우고 그림자 위치를 옮겼다 (`src/scene/mapScene.ts`의 `relief`, `createDust`, `createRover` 인자). `mapScene.test.ts`에 rover의 화면 너비, 기체와 그림자 사이의 지면, 격자 안 음영 기복을 검사하는 테스트가 있다.

---

Task#: 8
Function#: F08
ERROR: `stage.dispose()`의 자원 해제가 빠짐없지 않다. `material.map`만 해제하고 `bumpMap`은 해제하지 않아, 모듈에 캐시한 texture의 listener가 이전 renderer를 계속 참조할 수 있다. 장면에서 빠진 보관 자원(`dustGeometries`, `rockGeometries`, 샘플 자원)과 shadow map도 명시적으로 해제하지 않는다.
WHY: `src/scene/stage.ts`의 해제가 `scene.traverse`로 찾은 Mesh/Sprite와 그 `map`에만 의존한다. 지형과 먼지의 `bumpMap`(`groundSurface().bump`)은 어느 재질의 `map`도 아니다.
FIX: 해결 (F10, 2026-12-08). `bumpMap`, 보관 자원, shadow map, `InstancedMesh`를 해제한다.

---

Task#: 8
Function#: F08
ERROR: `fitCamera`의 `shift`를 한 번도 넘기지 않은 카메라로 호출하면 실행 시 실패하는데, 타입 검사가 잡지 못한다.
WHY: `src/scene/layout.ts`에서 `shift`의 기본값이 `any` 타입인 `camera.userData.shift`다. 현재 `createCamera`와 `titleScene.ts`는 먼저 `shift`를 넘긴다.
FIX: 해결 (2026-12-08). `shift`를 준 적이 없으면 `[0, 0]`을 쓴다.

---

Task#: 8
Function#: F08
ERROR: 하늘 shader가 지평선의 색을 `HAZE` 상수와 별도로 숫자로 적었다. 한쪽만 바꾸면 안개와 하늘의 경계가 어긋난다.
WHY: `src/scene/environment.ts`의 `SKY_FRAGMENT` 문자열이 `vec3(166.0, 90.0, 66.0)`을 직접 쓰고, 상수와는 주석으로만 연결되어 있다.
FIX: 해결 (2026-12-08). shader의 색을 `HAZE`에서 만든다.

---

Task#: 8
Function#: F08
ERROR: `mapScene.test.ts`의 `expect(named('wheel')).toEqual([])`는 항상 참이라 바퀴가 없는지 검사하지 못한다.
WHY: 장면의 이름이 `wheel`인 물체만 찾는다. 다른 이름이나 이름 없는 바퀴는 걸리지 않는다. 같은 테스트의 기체 밑면 높이 검사는 지면에 닿는 부분을 따로 확인한다.
FIX: 해결 (2026-12-08). 항상 참인 검사를 지웠다. 기체 밑면 높이 검사는 남아 있다.

---

Task#: 8
Function#: F08
ERROR: AC7.4 테스트가 먼지의 색을 비교하지 않아, 숨은 바위나 샘플의 흔적이 색에 남아도 통과할 수 있었다.
WHY: 비교 대상이 먼지, 격자선, 번호의 위치, 크기, 꼭짓점 위치뿐이었다.
FIX: unit_tester가 색, 불투명도, 지형, 장식 바위까지 비교하는 테스트를 `src/scene/mapScene.test.ts`에 추가했다.

---

Task#: 8
Function#: F08
ERROR: (검증 과정) unit_tester가 추가한 AC16.3 테스트가 한 번 실패했다.
WHY: 번호 sprite의 투명한 여백까지 재었다.
FIX: 글자가 차지하는 범위를 재도록 테스트를 고쳤다 (`src/scene/mapScene.test.ts`).

---

Task#: 8
Function#: F08
ERROR: `AW`의 오류 문구가 "지도 / 밖"으로 줄바꿈되어 한 글자만 다음 줄에 놓인다.
WHY: `src/styles.css`의 `.error`는 너비 230px(좌우 padding 18px), 글자 18px, `word-break: keep-all`이라 띄어쓰기에서 줄이 바뀐다.
FIX: 해결 (2026-12-08). `.error`에 `text-wrap: balance`를 넣었다.

---

Task#: 8
Function#: F08
ERROR: Orbitron의 `D`가 `0`, `O`, `ㅁ`처럼 보인다. `D`는 입력 명령 문자다.
WHY: 명세가 정한 글꼴의 글자 모양이다. `src/styles.css`의 입력창과 조작 안내의 키 표시가 이 글꼴을 쓴다.
FIX: 해결 (2026-12-08). 입력창과 조작 키의 글꼴을 "Noto Sans KR"로 바꿨다.

---

Task#: 8
Function#: F08
ERROR: `ARCHITECTURE.md`에 `scene/stage.ts` 설명이 없었고 "구현 중" 표기가 남아 있었다.
WHY: 확인 안 됨
FIX: main 세션이 고쳤다.

---

Task#: 9
Function#: F09
ERROR: 반복 그리기가 비행 이동도 진행하는데 `src/scene/stage.ts`의 머리 주석과 `FRAME_MS` 주석, `README.md`와 `ARCHITECTURE.md`의 `stage.ts` 설명은 부유만 말한다.
WHY: `stage.ts`가 받는 `hover` 콜백(`src/scene/rover.ts`) 안에서 `advance`를 부르게 되어 `stage.ts` 코드를 바꾸지 않고도 역할이 늘었고, 설명은 그대로 남았다.
FIX: 해결 (2026-12-08). `stage.ts` 주석, `README.md`, `ARCHITECTURE.md`의 설명을 고쳤다.

---

Task#: 9
Function#: F09
ERROR: (검증 과정) e2e의 첫 시도에서 playwright MCP가 자기가 띄운 브라우저와 연결을 잃고 "Browser is already in use"를 반환했다. 제품 결함은 아니다.
WHY: 확인 안 됨
FIX: e2e_tester가 이번 실행에서 생성된 Chrome의 프로세스 트리만 종료하고 다시 진행했다. 재발 방지는 미해결 (처리할 task 미정).

---

Task#: 6
Function#: F06
ERROR: `src/runner.test.ts`의 AC11.1, AC11.3 초기화 테스트는 "다시 시작" 버튼 연결(`restart()`)이 빠지거나 틀려도 통과한다.
WHY: 초기화한 값을 `createRunner(MAP)`로 따로 만들어, 앞에서 진행한 `played`, `running`이나 화면의 `restart()`와 이어지지 않는다.
FIX: unit_tester가 `src/GameScreen.test.tsx`에 `useState`, `useEffect`, `useRef`를 흉내 낸 hook으로 버튼과 타이머를 실행하는 테스트를 추가했다. `runner.test.ts`의 기존 테스트는 그대로다. 실제 React와 브라우저 동작은 이 테스트가 대신하지 않는다.

---

Task#: 6
Function#: F06
ERROR: 빈 대기열에서 `step`을 부르면 `undefined` 명령이 좌회전으로 적용됐다.
WHY: `step`이 대기열 길이를 확인하지 않았고, `src/game/command.ts`의 `applyCommand`는 `W`, `F`, `D`가 아닌 값을 모두 좌회전으로 처리한다.
FIX: generator가 `src/runner.ts`의 `step`이 대기열이 비어 있으면 같은 값을 돌려주게 고쳤다.

---

Task#: 6
Function#: F06
ERROR: `docs/design/DESIGN.md` 머리말은 "F09까지 구현된 코드"라고 하는데 본문에는 F06의 "다시 시작" 동작이 들어 있다.
WHY: F06이 F09 뒤에 구현되었고, 본문에 동작을 더하면서 머리말의 범위 표기는 그대로 두었다.
FIX: 해결 (F10). 머리말을 F01~F11로 고쳤다.

---

Task#: 6
Function#: F06
ERROR: (검증 과정) e2e의 브라우저 호출 중 "Target page, context or browser has been closed"가 3번 발생했다. 콘솔에 앱 오류나 crash 기록은 없었다.
WHY: 확인 안 됨
FIX: e2e_tester가 해당 단계를 다시 실행해 통과했다. 재발 방지는 미해결 (처리할 task 미정).

---

Task#: 11
Function#: F11
ERROR: rover와 같은 칸의 샘플이 보는 방향에 따라 거의 보이지 않았다.
WHY: 바닥의 어느 자리에 놓아도 기체에 가려졌다.
FIX: 샘플을 작게 줄여 rover 위에 띄웠다 (`src/scene/mapScene.ts`).

---

Task#: 7
Function#: F07
ERROR: 종료 창 뒤의 "다시 시작" 버튼이 활성 상태였다.
WHY: 버튼에 `disabled`가 없었다.
FIX: `disabled={ended}`를 넣었다 (`src/GameScreen.tsx`).

---

Task#: 7
Function#: F07
ERROR: 종료 창의 수치가 spec의 "샘플 n / 5, 남은 연료 m"과 달리 두 줄이었다.
WHY: 두 개의 `<p>`로 나눠 그렸고 테스트는 두 부분을 따로 검사했다.
FIX: 해결 (2026-12-08). 한 줄로 합치고 테스트도 한 문장으로 검사한다.

---

Task#: 7
Function#: F07, F11
ERROR: 끄는 중에 종료 창이 떠도 커서가 창 밖에 있으면 뒤의 시점이 돌았다.
WHY: `src/scene/followCamera.ts`가 이벤트 대상으로 종료 창을 판단했는데, 창 밖에서는 대상이 `HTML`이다.
FIX: 해결 (2026-12-08). 문서에 종료 막이 있는지 본다. 브라우저에서 재현하고 다시 확인했다.

---

Task#: 10
Function#: F10
ERROR: 타이틀 장면의 AC18.1 테스트가 없었다.
WHY: 게임 장면에만 테스트를 두었다.
FIX: `src/scene/titleScene.test.ts`에 추가했다.
