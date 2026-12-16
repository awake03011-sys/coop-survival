// 48단계: 결투 승률 시험 — 서버와 같은 격투 계산(DuelSim)을 노드에서 바로 돌려, 자동 여우신사(사람 흉내)가 보스와 여러 판 싸운다.
//   자동 여우신사: 0.15초마다 판단 · 판단의 15% 는 실수(가만히) · 그림자를 보면 비켜섬 · 칼날은 점프/앉기 · 장풍·공격은 막기 · 붙으면 때리기 · 게이지 차면 필살
//   쓰는 법: node e2e/duel_winrate.cjs [판 수=30] [난이도들=easy,normal,hard]   (먼저 npm run build)
//   결과 끝에 JSON 한 줄 (WINRATE {...}) — t48 이 읽어서 "보통이 쉬움보다 어렵다" 등을 확인
const path = require('path');
const D = path.resolve(__dirname, '..', 'server/dist/shared/src');
const { DuelSim, DIR_BIT } = require(D + '/duel.js');
const { DUEL, DUEL_BOSSES, BOSS_DUEL, DUEL_STAGE } = require(D + '/data/duel.js');

const N = Number(process.argv[2] || 30);
const DIFFS = (process.argv[3] || 'easy,normal,hard').split(',');
const NO_HAZARD = process.argv.includes('--no-hazard');
// 실력: good = 능숙한 사람 (0.15초 판단 · 실수 15%) · avg = 보통 사람 (0.25초 판단 · 실수 30% · 그림자를 늦게 봄 · 기술 덜 씀)
const SKILL = (process.argv.find((a) => a.startsWith('--skill=')) || '--skill=good').slice(8);
const P = SKILL === 'avg' ? { think: 250, miss: 0.3, seeAt: 450, techs: 0.6 } : { think: 150, miss: 0.15, seeAt: 250, techs: 1 };

// 같은 결과가 나오게 씨앗 있는 난수
function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

function fight(kind, diff, seed, hazards = true) {
  const r = rng(seed * 7919 + 13);
  const me = rng(seed * 104729 + 7);
  const sim = new DuelSim(kind, r, { diff });
  sim.hazardsOn = hazards;
  const dt = 50; // 서버 틱
  let thinkAt = 0;
  let held = 0;
  let lastTech = -9999;
  let lastAtk = -9999;
  for (let guard = 0; guard < 200000 && sim.phase !== 'done'; guard++) {
    if (sim.phase === 'fight' && sim.t >= thinkAt) {
      thinkAt = sim.t + P.think;
      const presses = [];
      const f = sim.fox, b = sim.boss;
      const face = b.x >= f.x ? 1 : -1;
      const fwd = face > 0 ? DIR_BIT.right : DIR_BIT.left;
      const back = face > 0 ? DIR_BIT.left : DIR_BIT.right;
      const gap = Math.abs(b.x - f.x) - f.w - b.w;
      held = 0;
      if (me() < P.miss) {
        // 실수: 이번엔 아무것도 안 함
      } else {
        // 1) 그림자 피하기: 내 자리에 떨어질 것이 있으면 안전한 쪽으로
        const danger = (sim.drops || []).filter((d) => d.delay <= 0 && d.t > P.seeAt && Math.abs(d.x - f.x) < d.w + f.w + 14);
        const puddle = (sim.puddles || []).some((p) => Math.abs(p.x - f.x) < p.w + f.w);
        // 2) 칼날
        const blade = sim.projs.find((p) => p.kind === 'blade' && (p.wait < 350) && Math.abs(p.x - f.x) < 420 && Math.sign(f.x - p.x) === Math.sign(p.vx || 1));
        const incoming = sim.projs.find((p) => p.owner === 'boss' && p.kind !== 'blade' && p.wait <= 0 && Math.abs(p.x - f.x) < 230 && (p.vx === 0 || Math.sign(f.x - p.x) === Math.sign(p.vx)));
        const rising = sim.projs.find((p) => p.owner === 'boss' && p.wait > 0 && p.wait < 500 && Math.abs(p.x - f.x) < p.w + f.w + 10);
        if (danger.length || puddle || rising) {
          const bad = [...danger.map((d) => d.x), ...(sim.puddles || []).map((p) => p.x), ...(rising ? [rising.x] : [])];
          const score = (x) => Math.min(...bad.map((o) => Math.abs(o - x)));
          const left = Math.max(DUEL.wall + f.w, f.x - 90), right = Math.min(DUEL.stageW - DUEL.wall - f.w, f.x + 90);
          held = score(left) > score(right) ? DIR_BIT.left : DIR_BIT.right;
        } else if (blade) {
          held = blade.def.low ? DIR_BIT.up : DIR_BIT.down;
        } else if (incoming || (b.act === 'move' && gap < 170)) {
          held = back | (me() < 0.5 ? DIR_BIT.down : 0);
        } else if (f.gauge >= DUEL.gaugeBar && gap < 160 && me() < 0.7) {
          sim.tech('fox', 'super');
        } else if (gap > 230) {
          if (sim.t - lastTech > 1300 && me() < 0.6 * P.techs) { sim.tech('fox', 'butterfly'); lastTech = sim.t; }
          else held = fwd;
        } else if (gap > 50) {
          if (me() < 0.35 * P.techs && sim.t - lastTech > 900) { sim.tech('fox', 'ribbon'); lastTech = sim.t; }
          else held = fwd;
        } else {
          const roll = me();
          if (b.y > 30 && roll < 0.6) sim.tech('fox', 'uppercut');
          else if (roll < 0.2 && sim.t - lastAtk > 300) sim.tech('fox', 'handshake');
          else if (roll < 0.55) { sim.tech('fox', 'ribbon'); }
          else presses.push(me() < 0.5 ? 'lp' : 'hp');
          lastAtk = sim.t;
        }
      }
      sim.input('fox', held, presses);
    } else if (sim.phase === 'fight') {
      // 리본 이어 넣기 (닿았으면)
      if (sim.fox.move.startsWith('ribbon') && sim.fox.contact && me() < 0.08) sim.tech('fox', 'ribbon');
      sim.input('fox', held, []);
    }
    sim.step(dt);
    sim.fx = [];
  }
  return { win: !!sim.result?.win, reason: sim.result?.reason, foxHp: sim.fox.hp / sim.fox.maxHp, bossHp: sim.boss.hp / sim.boss.maxHp, hazards: sim.hazardCount };
}

const out = {};
const t0 = Date.now();
const rows = [];
for (const diff of DIFFS) {
  out[diff] = {};
  for (const kind of DUEL_BOSSES) {
    let wins = 0, ko = 0, haz = 0, foxHp = 0;
    for (let i = 0; i < N; i++) {
      const r = fight(kind, diff, i + 1, !NO_HAZARD);
      if (r.win) wins++;
      if (r.reason === 'ko') ko++;
      haz += r.hazards || 0;
      foxHp += r.foxHp;
    }
    out[diff][kind] = Math.round((wins / N) * 100);
    rows.push(`${diff.padEnd(9)} ${BOSS_DUEL[kind].name.padEnd(10)} 이김 ${String(Math.round((wins / N) * 100)).padStart(3)}%  (K.O. 판 ${ko}/${N} · 무대 기술 평균 ${(haz / N).toFixed(1)}번 · 남은 체력 평균 ${Math.round((foxHp / N) * 100)}%)`);
  }
  const vals = Object.values(out[diff]);
  out[diff].avg = Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
}
console.log(rows.join('\n'));
for (const d of DIFFS) console.log(`${d} 평균 이김 ${out[d].avg}%`);
console.log(`(실력 ${SKILL} · ${N}판씩 · ${((Date.now() - t0) / 1000).toFixed(1)}초${NO_HAZARD ? ' · 무대 기술 끔' : ''})`);
console.log('WINRATE ' + JSON.stringify({ skill: SKILL, ...out }));
void DUEL_STAGE;
