# Project Progress

기준: 2026-12-08, 사용자 요청("남은 minor 문제들도 정리해줘")으로 새 task 없이 main session이 minor를 정리한 뒤 작성.

## 현재 상태
- 저장소: https://github.com/DevNomad11/mars-rover (`main`), 배포: https://devnomad11.github.io/mars-rover/ (`gh-pages`, 수동). 11 / 11 task passing, active 0개. 마지막으로 pass한 task는 F10 (`report.md`)
- Test status: 440/440 통과 (14 files, minor 정리 뒤 main session의 `npm test`). `bash init.sh out` 통과
- Lint: lint 설정 없음. `npm run build`(`tsc && vite build`) exit 0
- 실행 확인: http://localhost:5174 HTTP 200

## 완성
- [x] F01 타이틀 화면과 게임 화면 뼈대
- [x] F02 3D 지도의 시작 화면
- [x] F03 명령 입력과 회전
- [x] F04 전진, 시야 확장, 이동 실패
- [x] F05 샘플 채집
- [x] F06 다시 시작
- [x] F07 임무 성공/실패와 종료 창
- [x] F08 외계 행성 배경과 계기판 디자인
- [x] F09 비행 이동
- [x] F10 안정화와 마무리
- [x] F11 추적 카메라와 미니맵
- [x] minor 정리 (task 아님, 상세 `COMPOUND.md`): 창 밖 드래그 중 종료 창 뒤 시점 회전, 종료 창 수치 한 줄, 타이틀 글자 선택, 그 밖의 코드·테스트·주석·문서 항목

## 진행중
- 없음

## 알려진 이슈
아래는 미해결 minor이며 요구된 작업이 아니다.
- 화면: 뒤에서 볼 때 두 칸 앞 샘플이 rover와 겹침 (고치려면 카메라 설계 변경 필요)
- 코드: 3D 초기화 중 예외가 나면 canvas가 남을 수 있음 (추정, 재현 안 됨)
- 테스트: `runner.test`에 AC11.2 테스트 없음 (`GameScreen.test`가 검사)
- 개발 도구: 개발 서버 종료 뒤 vite 프로세스 잔류, playwright 브라우저 연결 끊김
- 검증 범위: 이번 정리는 독립 검수(`static_reviewer` 등)를 받지 않았다. 창 밖 드래그, 종료 창 문구, 타이틀 글자 선택, 콘솔 오류 없음은 main session이 Playwright로 확인했다.
- 검증 범위: F11, F07, F10은 사용자 승인으로 main session의 확인과 `static_reviewer`만으로 통과했다 (`DECISION.md`). F10의 FAIL 지적은 수정 뒤 재검수를 받지 않았다.
- 사람이 결정할 것: 상위 폴더 `12.7/CLAUDE.md`의 중복 정리 여부를 물었으나 답이 없다.

## 진행 방식 (상세: `ARCHITECTURE.md`)
- 세션 시작은 `bash init.sh`, 종료는 `progress_tracker` → `bash init.sh out` → `cleaner`(mode: exit).
- harness(에이전트, workflow 단계, 규칙, skill) 삭제는 사용자 확인 후에 한다.

## 사용자와의 약속
- 답변은 한국어.
- 모든 task가 끝나면 localhost URL 하나만 보낸다 (보냈는지는 확인 안 됨).
- 실행 중인 dev 서버는 건드리지 않는다. 사용자가 보는 것은 http://localhost:5174, 5173은 상위 폴더의 옛 프로젝트다.

## 다음 step
1. 예정된 task는 없다. 새 요청이 오면 `planner`부터 시작한다.

결정과 사유는 `DECISION.md`.
