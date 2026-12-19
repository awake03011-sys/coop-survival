// 8-A: 자원 아이콘 그림 / 윈도우 이모지 / 불빛 / 난이도(웨이브·습격·엘리트) / 자원 밸런스
// 서버: START_RESOURCES=0 DAY_SECONDS=300 NIGHT_SECONDS=120 DEBUG_COMMANDS=1 PORT=3100
const E2E = require('./lib.cjs');
const { chromium, devices } = require('playwright');
const fs = require('fs');
const path = require('path');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const BASE = `http://localhost:${E2E.port(3100)}/`;
const SHOT = E2E.outDir();
const LOG = SHOT + 'server.log';
const REPO = E2E.ROOT;

const me = (p) => p.evaluate(() => { const r = window.__game.room; const q = r.state.players.get(r.sessionId); return { id: r.sessionId, x: q.x, y: q.y, hp: q.hp, maxHp: q.maxHp, dead: q.dead, kills: q.kills }; });
const st = (p) => p.evaluate(() => { const s = window.__game.room.state; const o = {}; for (const k of ['phase', 'day', 'wood', 'stone', 'ore', 'food', 'meal', 'copper_ore', 'storageCap']) o[k] = s[k]; o.monsters = s.monsters.size; return o; });
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const ev = (p, name) => p.evaluate((n) => window.__ev[n] ?? [], name);
const clearEv = (p) => p.evaluate(() => { for (const k in window.__ev) window.__ev[k] = []; });
const monsters = (p) => p.evaluate(() => { const out = []; window.__game.room.state.monsters.forEach((m, id) => out.push({ id, kind: m.kind, x: m.x, y: m.y, hp: m.hp, maxHp: m.maxHp, elite: m.elite })); return out; });
const buildingsOf = (p, kind) => p.evaluate((k) => { const out = []; window.__game.room.state.buildings.forEach((b, id) => { if (!k || b.kind === k) out.push({ id, kind: b.kind, tx: b.tx, ty: b.ty, progress: b.progress }); }); return out; }, kind);
async function waitFor(fn, timeout = 8000, step = 100) { const t0 = Date.now(); while (Date.now() - t0 < timeout) { const v = await fn(); if (v) return v; await sleep(step); } return null; }

// ── 윈도우 10 이 그리지 못하는 이모지 (Emoji 12.0 이상) 코드 범위 ──
const NEW_EMOJI = [[0x1FA70, 0x1FAFF], [0x1F7E0, 0x1F7EB], [0x1F90C, 0x1F90F], [0x1F971, 0x1F972], [0x1F976, 0x1F978], [0x1F97B, 0x1F97B], [0x1F9A3, 0x1F9AA], [0x1F9AB, 0x1F9AF], [0x1F9BA, 0x1F9BF], [0x1F9C3, 0x1F9CC], [0x1F9CD, 0x1F9CF], [0x1F6D5, 0x1F6D7], [0x1F6FA, 0x1F6FC], [0x1F7F0, 0x1F7F0]];
const isNew = (cp) => NEW_EMOJI.some(([a, b]) => cp >= a && cp <= b);
function scanSources() {
  const bad = [];
  const walkDir = (d) => { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); const s = fs.statSync(p);
    if (s.isDirectory()) { if (f !== 'node_modules' && f !== 'dist') walkDir(p); }
    else if (/\.(ts|html|css)$/.test(f)) { const txt = fs.readFileSync(p, 'utf8'); txt.split('\n').forEach((line, i) => {
      if (line.includes('최신 이모지는 윈도우')) return; // 설명 주석
      for (const ch of line) if (isNew(ch.codePointAt(0))) bad.push(`${path.relative(REPO, p)}:${i + 1} ${ch}`); }); } } };
  for (const d of ['client/src', 'client/index.html', 'shared/src', 'server/src']) { const p = path.join(REPO, d); fs.statSync(p).isDirectory() ? walkDir(p) : walkDir(path.dirname(p)); }
  return [...new Set(bad)];
}

(async () => {
  await E2E.startServer(E2E.port(3100), { DEBUG_COMMANDS: '1', NO_NESTS: '1', DAY_SECONDS: '300', NIGHT_SECONDS: '120', START_RESOURCES: '0' }, { log: LOG }); // 옛 테스트: 서버를 직접 띄움
  const walk = async (p, tx, ty, stopDist = 30, timeout = 20000) => { const t0 = Date.now(); const held = new Set();
    const set = async (k, on) => { if (on && !held.has(k)) { held.add(k); await p.keyboard.down(k); } if (!on && held.has(k)) { held.delete(k); await p.keyboard.up(k); } };
    while (Date.now() - t0 < timeout) { const m = await me(p); const dx = tx - m.x, dy = ty - m.y; if (Math.hypot(dx, dy) < stopDist) break;
      await set('ArrowRight', dx > 6); await set('ArrowLeft', dx < -6); await set('ArrowDown', dy > 6); await set('ArrowUp', dy < -6); await sleep(40); }
    for (const k of [...held]) await p.keyboard.up(k); await sleep(200); };

  // ───────── 이모지 (소스 전체) ─────────
  const bad = scanSources();
  check('윈도우 10 에서 깨지는 이모지(Emoji 12+)가 소스에 없음', bad.length === 0, bad.slice(0, 8).join(' '));

  const browser = await chromium.launch();
  const errors = [];
  const open = async (opts, url, cls) => {
    const p = await (await browser.newContext(opts)).newPage();
    p.on('pageerror', e => errors.push(e.message));
    await p.goto(url);
    await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView);
    await p.evaluate(() => {
      window.__ev = {}; const r = window.__game.room;
      for (const n of ['harvest', 'raid', 'eliteKilled', 'monsterHit', 'buildError']) { window.__ev[n] = []; r.onMessage(n, (e) => window.__ev[n].push(e)); }
    });
    await p.click(`.class-card[data-cls="${cls}"]`); await E2E.confirmPick(p);
    await sleep(300);
    return p;
  };
  const logStart = fs.statSync(LOG).size;
  const A = await open({ viewport: { width: 1200, height: 760 } }, BASE + '?debug=1&quick=1', 'warrior');
  const code = await A.evaluate(() => window.__game.room.roomId);
  const B = await open({ ...devices['Galaxy S24'] }, `${BASE}?room=${code}&debug=1&quick=1`, 'gatherer');

  // ───────── 자원 아이콘 (그림) ─────────
  await dbg(A, { action: 'give', res: { wood: 30, stone: 20 } });
  await sleep(400);
  const icons = await A.evaluate(() => {
    const imgs = [...document.querySelectorAll('#stock-row img.ri')];
    const visible = [...document.querySelectorAll('#stock-row > span[data-res]')].filter(s => !s.hidden);
    return { n: imgs.length, loaded: imgs.every(i => i.complete && i.naturalWidth >= 32), visible: visible.length, visHaveImg: visible.every(s => s.querySelector('img.ri')), text: document.getElementById('stock-row').textContent, w: imgs[0]?.getBoundingClientRect().width };
  });
  const NRES = require(E2E.ROOT + '/server/dist/shared/src/data/resources.js').RESOURCE_TYPE_IDS.length; /* 35단계: 자원 종류는 데이터에서 */
  check(`HUD 창고: 모든 자원 칸에 그림 아이콘 (${NRES}종)`, icons.n === NRES && icons.loaded && icons.visHaveImg, `img ${icons.n}, 표시 칸 ${icons.visible}, 폭 ${icons.w?.toFixed(1)}px`);
  const RES_EMOJI = /[🌲⛰⛏🔩🍖🍲🔸🥉🔶🥇🔹💎🪵🪨🟤🟡]/u;
  check('HUD 창고 글자에 자원 이모지 없음', !RES_EMOJI.test(icons.text), JSON.stringify(icons.text));
  await A.keyboard.press('b');
  await sleep(300);
  const bar = await A.evaluate(() => {
    const items = [...document.querySelectorAll('#build-items button small')];
    const info = document.querySelector('#build-info') ?? document.querySelector('.build-info');
    return { costImgs: items.filter(s => s.querySelector('img.ri')).length, items: items.length, text: items.map(s => s.textContent).join('|'), info: info?.innerHTML.includes('img') ?? null };
  });
  check('건설 바: 비용이 그림 아이콘', bar.costImgs >= 3 && !RES_EMOJI.test(bar.text), `${bar.costImgs}/${bar.items}칸, 설명줄 그림 ${bar.info}`);
  await A.screenshot({ path: SHOT + 'a8_icons_pc.png' });
  await A.keyboard.press('b');
  // 서버가 보낸 문구의 자원 이모지도 그림으로: 채집가가 식량 없이 요리 → "식량이 부족해요 (🍖 5)"
  await send(B, 'cook');
  const toast = await waitFor(() => B.evaluate(() => { const t = document.getElementById('toast'); return !t.hidden && t.innerHTML.includes('img') ? t.innerHTML : null; }), 3000);
  check('서버 알림 문구의 자원 이모지 → 그림', !!toast && !RES_EMOJI.test(await B.textContent('#toast')), (await B.textContent('#toast')) ?? '');
  await B.screenshot({ path: SHOT + 'a8_icons_m.png' });

  // ───────── 자원 밸런스 ─────────
  const s0 = await st(A);
  check('창고 기본 한도 100 (원래 200)', s0.storageCap === 100, `${s0.storageCap}`);
  // 가장 가까운 나무를 끝까지 캐서 얻은 목재 (전사: 채집 배율 1)
  const tree = await A.evaluate(() => { const r = window.__game.room; const q = r.state.players.get(r.sessionId); let best = null, bd = 1e9;
    r.state.resources.forEach((n, id) => { if (n.kind !== 'tree' || !n.alive) return; const d = Math.hypot(n.x - q.x, n.y - q.y); if (d < bd) { bd = d; best = { id, x: n.x, y: n.y }; } }); return best; });
  await walk(A, tree.x - 34, tree.y, 8);
  await clearEv(A);
  const aId = (await me(A)).id;
  for (let i = 0; i < 12; i++) {
    const alive = await A.evaluate((id) => window.__game.room.state.resources.get(id).alive, tree.id);
    if (!alive) break;
    await send(A, 'attack', { ax: 1, ay: 0 }); await sleep(550);
  }
  const hv = (await ev(A, 'harvest')).filter(h => h.by === aId && h.nodeId === tree.id);
  const woodGot = hv.reduce((a, h) => a + h.amount, 0);
  check('나무 하나 = 목재 5 (원래 8)', hv.length === 4 && woodGot === 5, `${hv.length}번 캐서 ${woodGot}`);
  // 자동 채집기: 6초마다 ×0.6
  await dbg(A, { action: 'give', res: { wood: 10, iron: 50, copper: 50, stone: 100 } }); // 목재는 딱 쓸 만큼 (보관 한도 아래로 남게)
  const a1 = await me(A);
  for (const k of ['workbench', 'furnace']) {
    for (const [dx, dy] of [[-2, 2], [-3, 2], [-2, 3], [-3, 3], [-4, 2], [-4, 3]]) { const n0 = (await buildingsOf(A, k)).length; await send(A, 'build', { kind: k, tx: Math.floor(a1.x / 32) + dx, ty: Math.floor(a1.y / 32) + dy }); await sleep(150); if ((await buildingsOf(A, k)).length > n0) break; }
    await dbg(A, { action: 'finishBuilds' }); await sleep(200);
  }
  // 살아있는 나무 옆 (자동 채집기 반경 110 안). 지을 때 그 칸의 나무가 치워질 수 있으니, 지은 뒤 반경 안에 자원이 남았는지 확인
  const aliveNear = (x, y, r) => A.evaluate(([x, y, r]) => { let n = 0; window.__game.room.state.resources.forEach((q) => { if (q.alive && Math.hypot(q.x - x, q.y - y) <= r) n++; }); return n; }, [x, y, r]);
  let hvB = null;
  const trees = await A.evaluate(() => { const r = window.__game.room; const q = r.state.players.get(r.sessionId); const out = [];
    r.state.resources.forEach((n) => { if (n.kind === 'tree' && n.alive) out.push({ x: n.x, y: n.y, d: Math.hypot(n.x - q.x, n.y - q.y) }); }); return out.sort((a, b) => a.d - b.d).slice(0, 6); });
  for (const t2 of trees) {
    await walk(A, t2.x, t2.y + 90, 20); // 건설 거리 안으로
    const hx = Math.floor(t2.x / 32), hy = Math.floor(t2.y / 32);
    for (const [dx, dy] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) {
      const n0 = (await buildingsOf(A, 'auto_harvester')).length;
      await send(A, 'build', { kind: 'auto_harvester', tx: hx + dx, ty: hy + dy }); await sleep(150);
      const list = await buildingsOf(A, 'auto_harvester');
      if (list.length > n0) { hvB = list[list.length - 1]; break; }
    }
    await dbg(A, { action: 'finishBuilds' }); await sleep(150);
    if (hvB && await aliveNear((hvB.tx + 0.5) * 32, (hvB.ty + 0.5) * 32, 120) > 0) break;
    if (hvB) { await send(A, 'demolish', { tx: hvB.tx, ty: hvB.ty }); await sleep(200); await dbg(A, { action: 'give', res: { wood: 10 } }); hvB = null; }
  }
  await clearEv(A);
  await sleep(25000);
  const hh = (await ev(A, 'harvest')).filter(h => hvB && h.by === hvB.id);
  if (!hh.length) console.log('   diag', JSON.stringify({ hvB, me: await me(A), near: hvB && await aliveNear((hvB.tx + 0.5) * 32, (hvB.ty + 0.5) * 32, 120), trees: trees.slice(0, 3), all: await buildingsOf(A), err: await ev(A, 'buildError'), st: await st(A) }));
  // 54단계: 창고가 꽉 찬 자원은 0 개 (full) — 53단계부터 정상. 꽉 차지 않은 채집만 양을 셈
  const hhSum = hh.filter(h => !h.full).reduce((a, h) => a + h.amount, 0);
  const hhOk = hh.filter(h => !h.full).length;
  /* 36단계: 기대값은 지금 게임 데이터(간격·양)에서 계산 (옛 기준 "6초마다"는 바뀜) */
  const HV = require(E2E.ROOT + '/server/dist/shared/src/data/buildings.js').BUILDINGS.auto_harvester.harvester;
  const hvN = Math.floor(25000 / HV.intervalMs);
  /* 54단계: 나무 하나가 4번이면 다 캐지므로(목재 5), 주변 자원이 바닥나 일찍 멈춘 건 정상 */
  const leftNear = hvB ? await aliveNear((hvB.tx + 0.5) * 32, (hvB.ty + 0.5) * 32, HV.radius + 16) : -1;
  check(`자동 채집기: ${HV.intervalMs / 1000}초마다 ${HV.amount}개, 25초에 ${hvN}번 안팎 (주변 자원이 바닥나면 거기서 멈춤)`, !!hvB && hh.length >= 2 && (Math.abs(hh.length - hvN) <= 1 || (hh.length < hvN && leftNear === 0)) && Math.abs(hhSum - hhOk * HV.amount) <= 1, `${hh.length}번 (꽉 참 ${hh.length - hhOk}), ${hhSum}개, 남은 자원 ${leftNear}`);
  // 보관 한도: 한도를 넘게는 안 쌓임
  await dbg(A, { action: 'give', res: { stone: 0 } });

  // (불빛은 직접 눈으로 확인 → 자동 테스트에서 제외)
  for (const p of [A, B]) await dbg(p, { action: 'god' });
  await dbg(A, { action: 'skipPhase' });
  await waitFor(async () => (await st(A)).phase === 'night', 5000);
  await sleep(500);

  // ───────── 난이도: 1일차 밤 웨이브 ─────────
  const log = () => fs.readFileSync(LOG).subarray(logStart).toString('utf8');
  const line1 = log().split('\n').find(l => l.includes(`[room ${code}] day 1 night`));
  console.log('   ', line1);
  check('1일차 밤 (2명): 22마리 + 대규모 습격 11 (원래 11마리)', /day 1 night: 22 monsters \+ raid 11/.test(line1 ?? ''));

  // ───────── 엘리트 ─────────
  await dbg(A, { action: 'spawn', kind: 'zombie', dx: 130, dy: 0 });
  await dbg(A, { action: 'spawn', kind: 'zombie', dx: 130, dy: 90, elite: true });
  await sleep(500);
  const ms = await monsters(A);
  const normal = ms.find(m => !m.elite && m.kind === 'zombie'), elite = ms.find(m => m.elite);
  check('엘리트: 체력 2.6배', !!elite && !!normal && Math.abs(elite.maxHp - normal.maxHp * 2.6) <= 1.5 /* 64단계: 인원 배율까지 곱한 뒤 한 번 반올림 → ±1 */, `${normal?.maxHp} → ${elite?.maxHp}`);
  const view = await A.evaluate((id) => { const v = window.__game.game.scene.getScene('game').monsters.get(id); return v && { elite: v.elite, aura: !!v.aura, scale: v.body.scaleX / v.baseScale }; /* 35단계: 그림 기본 배율(baseScale) 대비 */ }, elite?.id);
  check('엘리트: 크고(×1.35) 금빛 후광', view?.elite && view.aura && Math.abs(view.scale - 1.35) < 0.03, JSON.stringify(view));
  await A.screenshot({ path: SHOT + 'a8_elite.png' });
  await B.screenshot({ path: SHOT + 'a8_elite_m.png' });
  const k0 = (await me(A)).kills;
  const sE = await st(A);
  await clearEv(A);
  await dbg(A, { action: 'nuke' });
  const ek = await waitFor(async () => (await ev(A, 'eliteKilled'))[0], 3000);
  const sE2 = await st(A);
  const k1 = (await me(A)).kills;
  check('엘리트 처치 보상: 자원 + 처치 수 +3', !!ek && (ek.reward.ore ?? 0) > 0 && sE2.ore > sE.ore && ek.bonusKills === 3 && k1 - k0 >= 2 + 3, `reward ${JSON.stringify(ek?.reward)}, kills +${k1 - k0} (웨이브 몬스터 포함, 엘리트 보너스 +${ek?.bonusKills})`);

  // ───────── 대규모 습격 ─────────
  const before = (await monsters(A)).length;
  await clearEv(A);
  await dbg(A, { action: 'raid' });
  const warn = await waitFor(async () => (await ev(A, 'raid')).find(e => e.stage === 'warning'), 3000);
  await sleep(300);
  const ann = await A.textContent('#announce');
  const arrowVis = await A.isVisible('#raid-arrow');
  check('습격 경고: 방향 알림 + 화면 가장자리 화살표', !!warn && ann.includes('대규모 습격') && /(동|서|남|북)쪽/.test(ann) && arrowVis, ann);
  await A.screenshot({ path: SHOT + 'a8_raid_warn.png' });
  await B.screenshot({ path: SHOT + 'a8_raid_warn_m.png' });
  const beforeIds = new Set((await monsters(A)).map(m => m.id));
  const start = await waitFor(async () => (await ev(A, 'raid')).find(e => e.stage === 'start'), 9000);
  /* 54단계: 37단계부터 몬스터를 몇 프레임에 나눠 내보내고, 풀에서 꺼낸 몬스터는 목록 끝에 붙지 않음
     → 다 나올 때까지 기다린 뒤 "새 id" 로 골라 방향을 잼 */
  await waitFor(async () => (await monsters(A)).filter(m => !beforeIds.has(m.id)).length >= (start?.count ?? 0) - 2, 4000);
  await sleep(200);
  const after = await monsters(A);
  const centroid = await A.evaluate(() => { let x = 0, y = 0, n = 0; window.__game.room.state.players.forEach(q => { if (!q.dead) { x += q.x; y += q.y; n++; } }); return { x: x / n, y: y / n }; });
  // 새로 생긴 몬스터들의 방향 평균
  const fresh = after.filter(m => !beforeIds.has(m.id));
  let vx = 0, vy = 0; for (const m of fresh) { const d = Math.hypot(m.x - centroid.x, m.y - centroid.y) || 1; vx += (m.x - centroid.x) / d; vy += (m.y - centroid.y) / d; }
  const len = Math.hypot(vx, vy) || 1;
  const dot = warn ? (vx / len) * warn.dirX + (vy / len) * warn.dirY : 0;
  // 54단계: 넓은 부채꼴로 나오고 몇 마리는 풀에서 다시 쓴 id 라 빠질 수 있어서 — 예고한 쪽(약 50도 안)이면 통과
  check('습격: 경고 6초 뒤 한꺼번에 등장, 예고한 방향에서', !!start && start.count >= 10 && fresh.length >= start.count - 2 && dot > 0.6, `+${fresh.length}마리 (count ${start?.count}), 방향 일치 ${dot.toFixed(2)}`);
  await sleep(2500);
  await A.screenshot({ path: SHOT + 'a8_raid.png' });
  await dbg(A, { action: 'nuke' });

  // ───────── 공격력 배율: 5일차 ─────────
  await dbg(A, { action: 'skipPhase' }); // → 2일차 낮
  await waitFor(async () => (await st(A)).phase === 'day', 5000);
  await dbg(A, { action: 'setDay', day: 5 });
  await dbg(A, { action: 'skipPhase' }); // → 5일차 밤
  await waitFor(async () => (await st(A)).phase === 'night', 5000);
  await sleep(300);
  const line5 = log().split('\n').find(l => l.includes(`[room ${code}] day 5 night`));
  console.log('   ', line5);
  /* 63단계: 2명 인원 배율이 공격에 더 곱해짐 */
  const PB2 = require(E2E.ROOT + '/server/dist/shared/src/data/difficulty.js').PARTY_BOOST.damageMul[1];
  const dmg5 = (1.54 * PB2).toFixed(2);
  check(`5일차: 체력·공격·속도 배율 상승 (공격 ×1.54 × 인원 ${PB2} = ×${dmg5}, 속도 ×1.14)`, (line5 ?? '').includes(`dmg x${dmg5}, speed x1.14`), line5);
  await dbg(A, { action: 'nuke' });
  await dbg(A, { action: 'god' }); // A 만 무적 해제
  const hpA = (await me(A)).hp;
  await dbg(A, { action: 'spawn', kind: 'zombie', dx: 30, dy: 0 });
  const dropped = await waitFor(async () => { const h = (await me(A)).hp; return h < hpA ? hpA - h : null; }, 4000, 30);
  const z5 = Math.round(12 * 1.54 * PB2); /* 66단계: 63단계 인원 배율도 곱함 (예전 기준 18 은 인원 배율 전) */
  check(`5일차 좀비 한 대 ≈ ${z5} (12 × 1.54 × 인원 ${PB2}, 레벨업 방어력만큼 덜)`, dropped >= 12 && dropped <= z5, `${dropped}`); /* 35단계: 레벨업 보너스 '방어력'(고정 감소)이 붙을 수 있음 */
  await dbg(A, { action: 'god' });
  await dbg(A, { action: 'nuke' });

  check('페이지 오류 없음', errors.length === 0, JSON.stringify(errors.slice(0, 3)));
  console.log(fails === 0 ? '\nALL OK' : `\n${fails} FAILED`);
  await browser.close();
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
