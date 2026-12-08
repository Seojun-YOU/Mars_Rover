# task5. 샘플 채집

## id

F05

## behavior

> F08 이후: 채집 동작과 확인 단계는 유효하다. rover와 지도의 모양만 바뀌었고 evidence의 캡처는 이전 디자인이다. 7단계는 F07부터 성공 종료 창이 뜬다 (`../tasks.md`의 "판정 범위").

샘플이 있는 칸에서 `F`를 실행하면 샘플을 채집한다.

- 채집은 fuel을 3 소비하고, 채집 수가 1 늘며, 그 샘플은 3D 화면에서 사라진다.
- 샘플 칸에 도착하거나 지나가는 것만으로는 채집되지 않는다.
- rover가 샘플 칸에 있어도 rover와 샘플이 모두 보인다.
- 샘플이 없는 칸(이미 채집한 칸 포함)의 `F`는 실패한다. fuel이 줄지 않고 남은 명령을 버리며, F04와 같은 형식으로 순번과 사유를 표시한다.

이 task에서 만들지 않는 것

- 다시 시작 (F06), 성공/실패 판정과 종료 창 (F07)
- fuel 충전

연결 AC: AC2.4, AC3.3, AC5.1, AC5.2, AC5.3, AC6.2, AC6.3, AC6.4, AC8.2

## verification

### 명령

| 명령 | 기대 결과 |
|------|-----------|
| `npx tsc` | 타입 오류 없음 |
| `npm test -- src/game/command.test.ts src/scene/layout.test.ts` | 전부 통과 |
| `npm run build` | 성공 |
| `npm run dev` | 터미널에 표시된 주소에서 화면이 열림 |

### 단위 테스트 대상

- `src/game/command.test.ts`: AC5.1, AC5.2(채집 수), AC5.3, AC6.2의 채집 비용 3, AC6.3, AC6.4(`W A D F` 어느 것도 fuel을 늘리지 않는다)
- `src/scene/layout.test.ts`: AC5.2(채집한 샘플은 그릴 대상에 없다)

### 브라우저

viewport 1280x720. 각 단계는 새로고침한 뒤 "게임 시작"을 누른 직후에 실행한다(2, 3단계는 앞 단계에 이어서).

| # | 조작 | 기대 결과 | AC |
|---|------|-----------|----|
| 1 | `WWWW` | (0,4), 북, fuel 92, 채집 0/5. rover와 샘플이 모두 보인다 | AC5.1, AC2.4 |
| 2 | 이어서 `F` | 채집 1/5, fuel 89, 샘플이 사라진다 | AC5.2, AC6.2, AC8.2 |
| 3 | 이어서 `F` | 1번째 `F` 실패(샘플 없음). 채집 1/5, fuel 89 | AC5.3, AC6.3 |
| 4 | `F` | 1번째 실패. (0,0), fuel 100, 채집 0/5 | AC5.3, AC6.3 |
| 5 | `WFW` | 2번째 `F` 실패. (0,1), 북, fuel 98. 3번째 `W`는 실행되지 않는다 | AC3.3 |
| 6 | `WWWWFWWWWDWWWF` | (3,8), 동, fuel 71, 채집 2/5 | AC5.2, AC8.2 |
| 7 | `WWWWFWWWWDWWWFWWWWDWFWWWWAWFDWDWWF` | (6,2), 서, fuel 32, 채집 5/5. 채집한 자리에 샘플이 없다 | AC5.2, AC6.2 |
| 8 | 화면의 조작 요소를 살펴본다 | fuel을 늘리는 버튼이나 입력이 없다 | AC6.4 |
| 9 | 콘솔을 확인한다 | 오류와 경고 없음 | - |

## state

passing

## evidence

검증할 때 `docs/evidence/task5/`에 남긴다.

- `tsc.txt`, `test.txt`, `build.txt`: 각 명령의 전체 출력과 종료 코드
- `01-on-sample.png`: rover와 샘플 (0,4)가 같은 칸에 보이는 화면
- `02-collected.png`: 채집 직후 화면
- `07-all-collected.png`: 채집 5/5 화면
- `browser.txt`: 단계 번호별 실제 결과와 통과/실패, 콘솔 메시지

### 검증 결과

- static_reviewer PASS (문서·주석 minor 2건), unit_tester PASS (237개), e2e_tester PASS (task 5 8단계, task 1~4 회귀)
- 남은 minor: rover와 같은 칸의 샘플이 작고 바퀴 모서리와 겹침 (F08에서 모델을 다시 만들 때 해소)
