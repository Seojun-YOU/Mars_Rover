#!/usr/bin/env bash
# 세션 루틴. 시작할 때: bash init.sh   끝낼 때: bash init.sh out
cd "$(dirname "$0")" || exit 1

clock_in() {
  echo "===== PROGRESS.md (현재 상태) ====="
  cat PROGRESS.md
  echo
  echo "===== DECISION.md (중요 결정) ====="
  cat DECISION.md
  echo
  echo "===== 여기서부터 시작한다 ====="
  sed -n '/^## 다음 step/,$p' PROGRESS.md
}

# task 파일의 state와 report.md가 맞는지, active가 하나 이하인지, 타입 검사와 테스트가 통과하는지 본다.
clock_out() {
  local fail=0 active=0 passing=0 total=0 file n id state expected reported
  for file in docs/tasks/task*.md; do
    n=${file##*/task}; n=${n%.md}
    id=$(printf 'F%02d' "$n")
    state=$(tr -d '\r' < "$file" | awk '/^## state/{f=1;next} f&&NF{print $1;exit}')
    total=$((total + 1))
    expected=$state
    [ "$state" = active ] && active=$((active + 1))
    [ "$state" = passing ] && { passing=$((passing + 1)); expected=pass; }
    reported=$(tr -d '\r' < report.md | awk -F'|' -v id="$id" '{gsub(/ /,"",$2); gsub(/ /,"",$3)} $2==id{print $3;exit}')
    [ "$reported" = "$expected" ] || { echo "불일치: $id task 파일=$state, report.md=${reported:-없음}"; fail=1; }
  done
  [ "$active" -le 1 ] || { echo "active task가 ${active}개다 (1개까지)"; fail=1; }
  grep -q "$passing / $total task pass" report.md || { echo "report.md의 완료 지표가 $passing / $total 이 아니다"; fail=1; }
  npx tsc || { echo "타입 검사 실패"; fail=1; }
  npm test || { echo "테스트 실패"; fail=1; }

  echo
  echo "===== clock out ====="
  echo "1. progress_tracker로 PROGRESS.md(와 DECISION.md)를 업데이트한다."
  echo "2. PROGRESS.md의 상태, 진행중, 다음 step이 아래 결과와 맞는지 다시 검수한다."
  echo "3. cleaner(mode: exit)를 실행한다. SESSION_EXIT.md가 모두 체크돼야 종료한다."
  echo "task: ${passing} / ${total} passing, active ${active}개"
  [ "$fail" -eq 0 ] && echo "상태 검수: 통과" || echo "상태 검수: 실패. 위 항목을 바로잡고 다시 실행한다."
  return "$fail"
}

case "${1:-in}" in
  in) clock_in ;;
  out) clock_out ;;
  *) echo "사용법: bash init.sh [in|out]"; exit 1 ;;
esac
