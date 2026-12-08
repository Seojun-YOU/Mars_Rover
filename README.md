# Mars Rover

rover를 커맨드로 조작해 주어진 연료 안에 샘플을 모두 채집하는 3D 시뮬레이터. 요구사항은 `docs/`에 있다.

플레이: https://devnomad11.github.io/mars-rover/

## 실행

```
npm install
npm run dev      # 터미널에 표시된 주소를 연다
npm test
npm run build
npm run preview  # build 결과를 본다. 터미널에 표시된 주소를 연다
```

## 현재 상태

타이틀 화면에서 "게임 시작"을 누르면 게임 화면(HUD, 3D 지도, 조작 안내, 입력창, 버튼)이 나온다. 화면 전체의 배경은 three.js 코드로 만든 외계 행성이고, 지도는 그 지형 위에 놓이며(왼쪽 위의 미니맵이 10 x 10 전체를 보여준다) 시작할 때 rover 주변만 공개한다(나머지는 짙은 먼지). 바퀴 없는 rover는 살짝 위아래로 떠다니며, 운영체제의 "동작 줄이기" 설정에서는 정지한다.

입력창에 명령열을 쓰고 "실행!"이나 Enter를 누르면 첫 명령은 바로, 이후는 300ms 간격으로 실행한다. 대소문자와 공백은 무시하며 `W A D F` 이외의 문자가 있으면 전체를 거부한다. `A`, `D`는 회전(연료 1), `W`는 1칸 전진(연료 2)이며 이동하면 rover 주변 5x5 칸이 추가로 공개된다. `F`는 현재 칸의 샘플을 채집한다(연료 3). 연료는 100에서 시작하며 충전은 없다. 3D의 rover는 다음 칸까지 미끄러지듯 날아가고 부드럽게 회전하며(약 250ms), HUD와 시야는 바로 바뀐다. "동작 줄이기" 설정에서는 즉시 이동하고 회전한다. 채집한 샘플은 지도에서 사라지고 HUD의 샘플 수가 늘어난다. 지도 밖이나 바위로의 전진, 샘플이 없는 칸의 `F`는 실패해 남은 명령을 버리고, 화면 오른쪽에 순번, 명령, 사유를 표시한다. rover가 샘플 칸에 있으면 3D의 샘플은 rover 위에 작게 떠 보인다. "다시 시작" 버튼은 실행 중에도 누를 수 있으며, 새로고침 없이 남은 명령, 입력, 오류를 버리고 처음 상태로 되돌린다. 이때 rover는 날아서 돌아가지 않고 바로 시작 위치에 놓인다. 샘플 5개를 모두 채집하면 남은 명령을 버리고 "CLEAR!" 창이 뜬다. "한 번 더"는 다시 시작, "타이틀로"는 타이틀 화면으로 간다. 샘플이 남았는데 연료가 3 미만이 되면 같은 방식의 "GAME OVER" 창이 뜬다.

게임 화면의 카메라는 rover를 뒤에서 비스듬히 내려다보며 따라간다. 처음에는 남쪽에서 북쪽을 본다.

| 조작 | 동작 |
|------|------|
| 3D 화면에서 왼쪽 버튼 드래그 (좌우) | rover 둘레를 360도 돈다 |
| 3D 화면에서 왼쪽 버튼 드래그 (상하) | 높이각 10~70도 |
| 3D 화면에서 휠 | 거리 3~9칸 |

HUD, 미니맵, 조작 안내, 입력창, 버튼 위에서 시작한 드래그와 휠은 시점을 바꾸지 않는다. "다시 시작" 뒤에도 맞춘 시점은 유지한다. 미니맵은 항상 북쪽이 위이며 공개된 칸, 바위, 샘플, rover의 위치와 방향을 보여준다.

WebGL을 쓸 수 없으면 바탕은 짙은 남색 단색이고, 게임 화면의 지도 자리에 "WebGL 초기화 실패"가 보인다.

## 구조

| 경로 | 내용 |
|------|------|
| `src/game/` | 지도 데이터, 게임 상태, 시야 계산, 입력 해석, 명령 1개 적용, 성공/실패 판정. React, three.js를 쓰지 않는다 |
| `src/runner.ts` | 입력창, 대기 명령, 오류를 한 단계씩 진행하는 순수 함수. 300ms 타이머는 `GameScreen.tsx`에 있다 |
| `src/scene/layout.ts` | 격자 좌표, 방향의 회전값, 그릴 대상, 틀에 맞춘 투영, 부유 높이. WebGL 없이 테스트한다 |
| `src/scene/followCamera.ts` | rover를 따라가는 카메라와 마우스 조작 |
| `src/scene/environment.ts` | 하늘, 지형, 바위, 조명. 외부 파일 없이 코드로 만든다 |
| `src/scene/rover.ts` | 호버 rover와 그림자, 비행 이동 |
| `src/scene/stage.ts` | renderer, 창 크기 변화, 부유와 비행 이동을 위한 반복 그리기, 정리 |
| `src/scene/mapScene.ts` | 지도와 게임 상태를 행성 지형 위에 그린다. 상태를 바꾸지 않는다 |
| `src/scene/titleScene.ts` | 타이틀 화면의 배경 |
| `src/MapView.tsx` | 게임 화면의 3D 화면을 만들고 정리하며, 상태가 바뀌면 다시 그린다 |
| `src/App.tsx` | 타이틀/게임 화면 전환 |
| `src/TitleScreen.tsx`, `src/GameScreen.tsx` | 화면 |
| `src/Minimap.tsx` | 미니맵 (SVG) |
| `src/hud.ts` | 연료 게이지 블록 수 계산 |
| `src/styles.css` | 색, 글꼴, 배치 (타이틀은 창 가운데의 1280x720 틀, 게임 UI는 창 가장자리) |

디자인 설명은 `docs/design/DESIGN.md`에 있다.

글꼴("Orbitron", "Noto Sans KR")은 `index.html`에서 Google Fonts로 불러오며, 실패하면 대체 글꼴로 보인다.

## 배포

GitHub Pages는 `gh-pages` 브랜치의 빌드 결과를 보여준다. `main`에 올려도 자동으로 바뀌지 않으며, 다시 배포하려면 아래를 실행한다.

```bash
npm run build
email=$(git config user.email)   # 저장소에 설정한 주소를 배포 커밋에도 쓴다
cd dist && touch .nojekyll && git init -q -b gh-pages && git add -A
git -c user.email="$email" commit -qm deploy
git push -f https://github.com/DevNomad11/mars-rover.git gh-pages && rm -rf .git && cd ..
```
