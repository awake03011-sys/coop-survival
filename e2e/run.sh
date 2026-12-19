#!/bin/bash
# e2e 테스트 실행: e2e/run.sh t34a s29e ...   (이름 없이 실행하면 사용법만)
#   e2e/run.sh --all          모든 테스트 (큰 변경 때만: 서버 구조 · 저장 · 이동) — 기본 3개씩 동시에
#   e2e/run.sh -j 2 t34a s29e 고른 테스트를 2개씩 동시에 (기본은 하나씩)
# 먼저 `npm run build` 를 해 두세요. 도는 동안에는 빌드하지 마세요.
# 결과: e2e/out/results.txt (한 줄에 하나, 끝나면 테스트 순서로 다시 정렬), 로그: e2e/out/logs/<이름>.log
#
# 66단계: 동시 실행
# - 칸(1·2·3…)마다 포트를 10000씩 밀어요 (E2E_PORT_OFFSET → 테스트는 E2E.port(3100) 으로 포트를 씀)
#   결과 폴더도 칸마다 따로 (out/j1 · out/j2 …, 저장 파일 saves_<포트> 도 그 안에) → 서로 간섭 없음
# - 시간을 재는 테스트(SOLO)는 동시 실행이 다 끝난 뒤 혼자 돌아요
# - 동시에 돌 때 실패한 테스트는 마지막에 혼자 한 번 더 돌려요 (E2E_RETRY=0 이면 안 함)
#   결과 줄에 "(혼자 다시)" 가 붙고, 맨 끝에 "동시에 돌 때만 실패" 목록이 남아요
# - 오래 걸리는 테스트부터 먼저 시작해요 (지난 실행 시간: out/times.txt)
set -u
DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$DIR"
# playwright 는 전역 설치를 씀 (저장소 의존성에 넣지 않음)
export NODE_PATH="${NODE_PATH:-$(npm root -g)}"
# 55단계: 제단과 상관없는 옛 테스트가 긴 밤에 제단이 부서져 끝나지 않게 (제단 테스트 t55a·t55b 는 ALTAR_GOD=0 으로 띄움)
export ALTAR_GOD="${ALTAR_GOD:-1}"
# 시간(프레임·틱·렉)을 재는 테스트: 다른 테스트와 같이 돌면 숫자가 흔들려서 혼자 돌림
SOLO=" t36p t37w t38h t38p t46p t51p "

JOBS="${E2E_JOBS:-}"
if [ "${1:-}" = "-j" ]; then JOBS="${2:-}"; shift 2 || true; fi
case "${1:-}" in -j[0-9]*) JOBS="${1#-j}"; shift ;; esac
if [ $# -eq 0 ]; then sed -n '2,6p' "$0"; exit 1; fi
if [ "$1" = "--all" ]; then
  set -- $(ls [st]*.cjs | sed 's/\.cjs$//' | sort -V)
  JOBS="${JOBS:-3}"
fi
JOBS="${JOBS:-1}"
case "$JOBS" in ''|*[!0-9]*|0) echo "-j 뒤에는 1 이상의 숫자"; exit 1 ;; esac
[ "$JOBS" -gt 6 ] && { echo "-j 는 6 까지 (포트가 65535 를 넘음)"; exit 1; }

mkdir -p out/logs
RES=out/results.txt
TIMES=out/times.txt
LOCK=out/.run.lock
T0=$(date +%s)
: > "$RES"
touch "$TIMES"
ALL=()
for t in "$@"; do t="${t%.cjs}"; [[ " ${ALL[*]} " == *" $t "* ]] || ALL+=("$t"); done # 같은 이름은 한 번만
[ "$JOBS" -gt "${#ALL[@]}" ] && JOBS=${#ALL[@]}

# 지난 실행 시간 (모르면 120초)
est() { local s; s=$(awk -v n="$1" '$1==n{print $2}' "$TIMES" | tail -1); echo "${s:-120}"; }

# 테스트 하나: run_one <이름> <칸> <꼬리표>
run_one() {
  local t=$1 slot=$2 tag=${3:-} out lim start code fails line log
  out="$DIR/out"; [ "$JOBS" -gt 1 ] && out="$DIR/out/j$slot"
  log="out/logs/$t.log"
  start=$(date +%s)
  # 54단계: 바깥 필드 보스 넷과 실제로 싸우는 t45b 는 10분이 넘어서 기본 30분
  lim=600; [ "$t" = "t45b" ] && lim=1800
  E2E_PORT_OFFSET=$(( (slot - 1) * 10000 )) E2E_OUT="$out" \
    timeout -k 20 "${E2E_TIMEOUT:-$lim}" node "$t.cjs" > "$log" 2>&1
  code=$?
  # ❌ 로 시작하는 줄만 실패로 셈 (알림 글자 안의 ❌ 는 세지 않음)
  fails=$(grep -c '^❌' "$log")
  [ $code -ne 0 ] && [ $fails -eq 0 ] && fails=1
  line="$t fails=$fails exit=$code $(( $(date +%s) - start ))s${tag} :: $(grep '^❌' "$log" | head -3 | cut -c1-120 | tr '\n' ' ')"
  (
    flock 9
    echo "$line" | tee -a "$RES"
    [ $fails -eq 0 ] && echo "$t $(( $(date +%s) - start ))" >> "$TIMES"
  ) 9>"$LOCK"
}

# 동시에 돌릴 것과 혼자 돌릴 것 나누기
PAR=(); SOLOS=()
for t in "${ALL[@]}"; do
  if [ "$JOBS" -gt 1 ] && [[ "$SOLO" == *" $t "* ]]; then SOLOS+=("$t"); else PAR+=("$t"); fi
done

if [ "$JOBS" -gt 1 ]; then
  trap 'kill 0 2>/dev/null; exit 130' INT TERM
  echo "동시 실행: ${#PAR[@]}개를 ${JOBS}칸에서 · 혼자: ${#SOLOS[@]}개"
  # 오래 걸리는 것부터
  mapfile -t PAR < <(for t in "${PAR[@]}"; do echo "$(est "$t") $t"; done | sort -rn -s -k1,1 | awk '{print $2}')
  QUEUE=out/.queue
  echo 0 > "$QUEUE"
  next() { # 다음 차례 번호 (없으면 실패)
    local i
    i=$( ( flock 8; i=$(cat "$QUEUE"); echo $((i + 1)) > "$QUEUE"; echo "$i" ) 8>"$QUEUE.lock")
    [ "$i" -lt "${#PAR[@]}" ] && echo "$i"
  }
  for slot in $(seq 1 "$JOBS"); do
    ( while i=$(next); do run_one "${PAR[$i]}" "$slot"; done ) &
    sleep 2 # 브라우저가 한꺼번에 뜨지 않게 조금씩 늦게
  done
  wait
  for t in "${SOLOS[@]}"; do run_one "$t" 1 " (혼자)"; done
  # 동시에 돌 때 실패한 것은 혼자 한 번 더
  if [ "${E2E_RETRY:-1}" != "0" ]; then
    for t in "${PAR[@]}"; do
      if ! grep -q "^$t fails=0 " "$RES"; then
        cp "out/logs/$t.log" "out/logs/$t.par.log"
        run_one "$t" 1 " (혼자 다시)"
      fi
    done
  fi
else
  for t in "${PAR[@]}"; do run_one "$t" 1; done
fi

# 테스트 이름 순서로 정리: 테스트마다 마지막 결과가 최종 결과
fail_total=0; only_par=()
{
  [ "$JOBS" -gt 1 ] && echo "동시 실행 ${JOBS}칸 · 혼자 ${#SOLOS[@]}개"
  for t in "${ALL[@]}"; do
    last=$(grep "^$t fails=" "$RES" | tail -1)
    echo "$last"
    f=$(echo "$last" | sed -n 's/^[^ ]* fails=\([0-9]*\).*/\1/p'); f=${f:-1}
    fail_total=$((fail_total + f))
    if [ "$(grep -c "^$t fails=" "$RES")" -gt 1 ] && [ "$f" -eq 0 ]; then only_par+=("$t"); fi
  done
  [ ${#only_par[@]} -gt 0 ] && echo "동시에 돌 때만 실패 (혼자는 통과): ${only_par[*]}"
  echo "걸린 시간: $(( ($(date +%s) - T0) / 60 ))분 $(( ($(date +%s) - T0) % 60 ))초 (${JOBS}칸)"
  echo "DONE fails=$fail_total"
} > "$RES.tmp"
mv "$RES.tmp" "$RES"
tail -3 "$RES"
[ $fail_total -eq 0 ]
