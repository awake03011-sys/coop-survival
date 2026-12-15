// 36단계 11: 환생 포인트 — 혼자 1인당 = 같은 난이도·날짜 같이 할 때 1인당의 90~100% · 같이 할 때 예전보다 줄지 않음
// 서버 없이 공용 계산(shared/src/data/rebirthScore.ts)과 실제 밤 몬스터 수(waveFor)로 확인
const E2E = require('./lib.cjs');
const D = E2E.ROOT + '/server/dist/shared/src/data/';
const { rebirthScore, crowdMul, crowdFor, REBIRTH_SCORE } = require(D + 'rebirthScore.js');
const { waveFor } = require(D + 'difficulty.js');
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const old = (days, myKills) => 1 + days * 3 + Math.floor(myKills / 3);

// 가정: 밤마다 나온 몬스터를 모두 잡음. 사람이 잡는 몫 = humanShare, 나머지는 포탑·봇·함정
function game(days, n, diff, humanShare) {
  let kills = 0;
  for (let d = 1; d <= days; d++) kills += waveFor(d, n, diff).count;
  const human = Math.round(kills * humanShare);
  const my = Math.round(human / n);
  const sc = rebirthScore({ survivedDays: days, myKills: my, mateKills: human - my, helperKills: kills - human, bosses: Math.floor(days / 5), difficulty: diff, humans: n });
  return { kills, my, base: sc.base, old: old(days, my), sc };
}

const rows = [];
let worst = { r: 9, k: '' }, best = { r: 0, k: '' };
for (const diff of ['easy', 'normal', 'hard', 'nightmare']) {
  for (const days of [3, 7, 12]) {
    // 혼자는 포탑·봇이 대부분 잡음 (사람 30%), 같이 할 때는 사람이 더 많이 잡음 (60%)
    const solo = game(days, 1, diff, 0.3);
    for (const n of [2, 3, 4]) {
      const co = game(days, n, diff, 0.6);
      const r = solo.base / co.base;
      rows.push({ diff, days, n, solo: solo.base, soloOld: solo.old, coop: co.base, coopOld: co.old, ratio: +r.toFixed(2) });
      if (r < worst.r) worst = { r, k: `${diff} ${days}일 ${n}명` };
      if (r > best.r) best = { r, k: `${diff} ${days}일 ${n}명` };
      if (co.base < co.old) check(`같이 할 때 줄지 않음 ${diff} ${days}일 ${n}명`, false, `${co.base} < 예전 ${co.old}`);
    }
  }
}
console.table(rows.filter(r => r.n === 4 || r.n === 2));
require('fs').writeFileSync(E2E.outDir('s36') + '/rebirth.json', JSON.stringify(rows, null, 2));
check('혼자 1인당 ≥ 같이 할 때 1인당의 90%', worst.r >= 0.9, `가장 낮음 ${Math.round(worst.r * 100)}% (${worst.k})`);
check('혼자 1인당 ≤ 같이 할 때 1인당의 100%(+반올림 5%)', best.r <= 1.05, `가장 높음 ${Math.round(best.r * 100)}% (${best.k})`);
check('같이 할 때 1인당이 예전 공식보다 줄지 않음 (모든 경우)', rows.every(r => r.coop >= r.coopOld));
// 한 사람이 거의 다 잡아도 (4명 중 1명이 사람 처치의 85%) 예전보다 줄지 않음
{
  const kills = 400, human = 300, my = 255;
  const sc = rebirthScore({ survivedDays: 7, myKills: my, mateKills: human - my, helperKills: kills - human, bosses: 0, difficulty: 'normal', humans: 4 });
  check('혼자 많이 잡은 사람도 예전보다 줄지 않음', sc.base >= old(7, my), `${sc.base} ≥ ${old(7, my)}`);
}
check('인원 보정 표 1·1.8·2.4·3.0', [1, 2, 3, 4].map(crowdMul).join() === '1,1.8,2.4,3', [1, 2, 3, 4].map(crowdMul).join());
check('실제 인원 보정은 표보다 작거나 같음 (악몽 7일 4명)', crowdFor(7, 4, 'nightmare') <= 3 && crowdFor(7, 4, 'nightmare') > 2, String(crowdFor(7, 4, 'nightmare')));
check('악몽 배율 > 1', REBIRTH_SCORE.difficultyMul.nightmare > 1);
console.log(fails ? `FAILS ${fails}` : 'ALL PASS');
process.exit(fails ? 1 : 0);
