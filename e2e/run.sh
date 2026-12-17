#!/bin/bash
# e2e 테스트 실행: e2e/run.sh t34a s29e ...   (이름 없이 실행하면 사용법만)
#   e2e/run.sh --all          모든 테스트 (큰 변경 때만: 서버 구조 · 저장 · 이동)
# 먼저 `npm run build` 를 해 두세요. 테스트는 하나씩 차례로 돌아요 (포트가 겹치는 테스트가 있음).
# 결과: e2e/out/results.txt (한 줄에 하나), 로그: e2e/out/logs/<이름>.log
set -u
DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$DIR"
# playwright 는 전역 설치를 씀 (저장소 의존성에 넣지 않음)
export NODE_PATH="${NODE_PATH:-$(npm root -g)}"
# 55단계: 제단과 상관없는 옛 테스트가 긴 밤에 제단이 부서져 끝나지 않게 (제단 테스트 t55a·t55b 는 ALTAR_GOD=0 으로 띄움)
export ALTAR_GOD="${ALTAR_GOD:-1}"
if [ $# -eq 0 ]; then sed -n '2,5p' "$0"; exit 1; fi
if [ "$1" = "--all" ]; then set -- $(ls [st]*.cjs | sed 's/\.cjs$//' | sort -V); fi
mkdir -p out/logs
RES=out/results.txt
: > "$RES"
fail_total=0
for t in "$@"; do
  t="${t%.cjs}"
  start=$(date +%s)
  # 54단계: 바깥 필드 보스 넷과 실제로 싸우는 t45b 는 10분이 넘어서 기본 30분
  lim=600; [ "$t" = "t45b" ] && lim=1800
  timeout "${E2E_TIMEOUT:-$lim}" node "$t.cjs" > "out/logs/$t.log" 2>&1
  code=$?
  # ❌ 로 시작하는 줄만 실패로 셈 (알림 글자 안의 ❌ 는 세지 않음)
  fails=$(grep -c '^❌' "out/logs/$t.log")
  [ $code -ne 0 ] && [ $fails -eq 0 ] && fails=1
  line="$t fails=$fails exit=$code $(( $(date +%s) - start ))s :: $(grep '^❌' "out/logs/$t.log" | head -3 | cut -c1-120 | tr '\n' ' ')"
  echo "$line" | tee -a "$RES"
  fail_total=$((fail_total + fails))
done
echo "DONE fails=$fail_total" | tee -a "$RES"
[ $fail_total -eq 0 ]
