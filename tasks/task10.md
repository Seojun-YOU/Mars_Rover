# task10. 안정화와 마무리

## id

F10

## behavior

새 기능 없이 정리 누락, 입력 검사의 빈틈, 문서를 바로잡고 production build로 전체 플레이를 확인한다. F07 다음, 마지막에 한다. F11의 추적 카메라와 미니맵이 최종 동작에 포함된다.

- 3D 자원 정리: 화면을 전환하거나 해제할 때 그 화면이 만든 geometry, material, texture, renderer, 반복 그리기, 이벤트 listener(카메라 조작 포함)를 모두 정리한다. 해제 시점에 장면에 없는 자원(보관해 둔 것, 이미 지운 물체의 것)도 포함한다.
- 입력 검사: 대문자로 바꾸면 허용 문자가 되는 다른 문자(U+FB00 합자 `ﬀ` → `FF`)를 거부한다. `w a d f`와 `W A D F`, 공백 처리는 그대로다.
- 문서: `README.md`와 `docs/design/DESIGN.md`를 최종 동작과 코드에 맞춘다.
- production build를 `npm run preview`로 띄워 전체 플레이와 콘솔을 확인한다. 여기서 찾은 결함은 기존 AC를 어긴 것만 고친다.

이 task에서 만들지 않는 것

- 새 기능, 디자인과 게임 규칙의 변경
- 관련 없는 리팩터링, 성능 최적화
- 배포 설정, 새 의존성, 새 테스트 도구

연결 AC: AC3.2, AC18.1~18.3

## verification

### 명령

| 명령 | 기대 결과 |
|------|-----------|
| `npx tsc` | 타입 오류 없음 |
| `npm test` | 전부 통과 |
| `npm ls --depth=0` | 이 task 전과 같은 의존성 |
| `npm run build` | 성공 |
| `npm run preview` | 터미널에 표시된 주소에서 화면이 열림 |

### 단위 테스트 대상

- `src/game/input.test.ts`: AC3.2 (`ﬀ`, `Wﬀ` 거부. `wadf`는 허용)
- `src/scene/mapScene.test.ts`와 타이틀 장면의 테스트: AC18.1 (해제하면 만든 geometry, material, texture가 모두 정리되고, 반복 그리기가 멈추며, listener가 제거된다)

### 브라우저

`npm run build` 뒤 `npm run preview`의 주소에서 확인한다. viewport 1280x720. 1단계 뒤의 단계는 앞 단계에 이어서 한다.

| # | 조작 | 기대 결과 | AC |
|---|------|-----------|----|
| 1 | 페이지를 열고 "게임 시작", 3D 화면을 드래그하고 휠 | 타이틀 화면을 거쳐 시작 상태의 게임 화면. 시점이 돌고 확대·축소되며 미니맵이 보인다. 개발자 도구의 Elements에서 `canvas`가 1개 | AC18.3 |
| 2 | PowerShell에서 `[string][char]0xFB00 \| Set-Clipboard` 후 붙여 넣고 실행 | 입력 거부 오류. (0,0), fuel 100, 입력창에 붙여 넣은 글자가 남는다 | AC3.2 |
| 3 | 입력창을 비우고 `WWWWFWWWWDWWWFWWWWDWFWWWWAWFDWDWWF` 실행 | "CLEAR!", 샘플 5 / 5, 남은 연료 32 | AC18.3 |
| 4 | "한 번 더" | 창이 닫히고 시작 상태, 입력창 포커스 | AC18.3 |
| 5 | `W` 실행 후 "다시 시작" | 시작 상태 | AC18.3 |
| 6 | `"D"*98 \| Set-Clipboard`의 결과를 실행 | "GAME OVER", 샘플 0 / 5, 남은 연료 2 | AC18.3 |
| 7 | "타이틀로", "게임 시작" | 타이틀 화면을 거쳐 시작 상태. `canvas`는 각 화면에서 1개 | AC18.1, AC18.3 |
| 8 | 3, 7단계의 방법(성공 → "타이틀로" → "게임 시작")을 두 번 더 반복한 뒤 드래그와 휠 | 화면, rover의 흔들림 속도, 드래그와 휠의 감도가 처음과 같고, `canvas`는 1개, WebGL context 경고가 없다 | AC18.1 |
| 9 | 콘솔과 Network를 확인한다 | 오류와 경고 없음. 앱 주소와 Google Fonts 외의 요청 없음 | AC18.3 |
| 10 | `README.md`를 읽고 적힌 명령과 조작을 위 결과와 비교한다 | 실행 방법(preview 포함), 조작(드래그, 휠 포함), 미니맵, 연료, 성공/실패, 다시 시작, 구조가 실제와 같고 "아직 동작하지 않는다" 같은 옛 설명이 없다 | AC18.2 |
| 11 | `docs/design/DESIGN.md`를 화면과 비교한다 | 색, 글꼴, 배치, 추적 카메라와 미니맵, 종료 창, 부유와 비행 이동이 실제와 같고 8비트 설명이 현재 디자인으로 남아 있지 않다 | AC18.2 |

## state

passing

## evidence

검증할 때 `docs/evidence/task10/`에 남긴다.

- `tsc.txt`, `test.txt`, `ls.txt`, `build.txt`: 각 명령의 전체 출력과 종료 코드
- `02-ligature.png`: 합자 입력을 거부한 화면
- `03-clear.png`, `06-gameover.png`: preview에서의 종료 창
- `browser.txt`: preview 주소, 단계 번호별 실제 결과와 통과/실패, 콘솔 메시지
