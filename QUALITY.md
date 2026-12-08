# Quality Document

기준: 2026-12-08 (`cleaner`, mode: exit, minor 정리 뒤). 11 / 11 task pass.

- 현재 코드의 `npm test` 440/440 (14 files, 14:20 시작), `npm run build` exit 0 (500 kB 초과 chunk 경고). 둘 다 main session 실행이다. `src/`의 마지막 수정은 14:19다.
- **minor 정리는 독립 검수(`static_reviewer` 등)를 받지 않았다.** 창 밖 드래그, 종료 창 문구, 타이틀 글자 선택, 콘솔 오류 없음은 main session이 Playwright로 확인했다 (`PROGRESS.md`).
- 브라우저 동작의 "Yes"는 각 task의 pass 당시 기록(`report.md`, `docs/evidence/`)이다. minor 정리 뒤에 기능마다의 브라우저 단계를 다시 실행하지는 않았다.

## 타이틀 화면과 게임 화면 뼈대 (F01, Quality: A)
- Verification passing: Yes
- Agent understandable: Yes
- Test stability: Stable
- Architecture boundaries: Compliant
- Code conventions: Followed

## 3D 지도의 시작 화면 (F02, Quality: A)
- Verification passing: Yes
- Agent understandable: Yes
- Test stability: Stable
- Architecture boundaries: Compliant
- Code conventions: Followed
- 참고 (미해결): 3D 초기화 중 예외가 나면 canvas가 남을 수 있다 (추정, 재현 안 됨).

## 명령 입력과 회전 (F03, Quality: A)
- Verification passing: Yes
- Agent understandable: Yes
- Test stability: Stable
- Architecture boundaries: Compliant
- Code conventions: Followed

## 전진, 시야 확장, 이동 실패 (F04, Quality: A)
- Verification passing: Yes
- Agent understandable: Yes
- Test stability: Stable
- Architecture boundaries: Compliant
- Code conventions: Followed

## 샘플 채집 (F05, Quality: A)
- Verification passing: Yes
- Agent understandable: Yes
- Test stability: Stable
- Architecture boundaries: Compliant
- Code conventions: Followed

## 다시 시작 (F06, Quality: A)
- Verification passing: Yes
- Agent understandable: Yes
- Test stability: Stable
- Architecture boundaries: Compliant
- Code conventions: Followed
- 참고: 실제 React의 effect, 타이머, 포커스는 브라우저 검증에 의존한다 (`DECISION.md` "테스트 도구").

## 임무 성공/실패와 종료 창 (F07, Quality: A)
- Verification passing: Yes (main session의 테스트와 브라우저 15단계, 사용자 승인. `unit_tester`, `e2e_tester`, verifier는 실행하지 않음)
- Agent understandable: Yes
- Test stability: Stable
- Architecture boundaries: Compliant
- Code conventions: Followed
- 참고 (미해결 minor): `runner.test`에 AC11.2 테스트 없음 (`GameScreen.test`가 검사).

## 외계 행성 배경과 계기판 디자인 (F08, Quality: B)
- Verification passing: Yes (선택 확인인 AC16.7의 브라우저 확인은 안 함)
- Agent understandable: Yes
- Test stability: Stable (F09 검증 중 AC2.4 가림 테스트의 5000ms 초과가 한 번 있었고, 지금은 제한 60초)
- Architecture boundaries: Compliant
- Code conventions: Partially followed (`spec.md` 7.2는 명령 입력의 대체 글꼴이 `monospace`라고 하는데, `styles.css`의 `.command`는 `--korean`을 써서 대체 글꼴이 `sans-serif`다)

## 비행 이동 (F09, Quality: A)
- Verification passing: Yes
- Agent understandable: Yes
- Test stability: Stable
- Architecture boundaries: Compliant
- Code conventions: Followed

## 안정화와 마무리 (F10, Quality: A)
- Verification passing: Yes (main session의 테스트와 production build 브라우저 11단계, 사용자 승인. `static_reviewer`의 첫 판정 FAIL 지적은 수정했고 재검수는 받지 않음)
- Agent understandable: Yes
- Test stability: Stable
- Architecture boundaries: Compliant
- Code conventions: Followed

## 추적 카메라와 미니맵 (F11, Quality: A)
- Verification passing: Yes (main session의 테스트와 브라우저 19단계 및 회귀, 사용자 승인. `unit_tester`는 끝까지 실행되지 않았고 `e2e_tester`와 verifier 재판정은 없음)
- Agent understandable: Yes
- Test stability: Stable
- Architecture boundaries: Compliant
- Code conventions: Followed
- 참고: 칸 key와 공개 여부 판정이 `Minimap.tsx`와 `scene/layout.ts`에 중복된다. `scene/followCamera.ts`는 UI의 CSS 클래스(드래그를 무시할 목록, 종료 막 `.end-layer` 검색)를 직접 알고 있어 클래스 이름이 바뀌면 함께 고쳐야 한다. 뒤에서 볼 때 두 칸 앞 샘플이 rover와 겹친다 (`PROGRESS.md`, 미해결).

## 문서 불일치
- `report.md`의 task10, task11 비고는 "`COMPOUND.md`에 F10/F11 항목이 없다"고 하는데, 지금 `COMPOUND.md`에는 `Task#: 10`, `Task#: 11` 항목이 있다.
