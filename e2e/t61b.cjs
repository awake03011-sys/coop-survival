// 61단계 ②: 건축가
//   패시브: 건설 비용 -25% 그대로 · 건설 속도 ×1.5 · 동시에 5곳 (가까운 짓기 자리부터) — 다른 직업은 1곳씩 차례로
//   Q 긴급 시공: 10초 동안 근처 건물 건설 시간 -20% (+ 예전 긴급 보수처럼 수리) · 쿨 20초
//   X 보호막: 조준한 곳 근처 건물에 최대 체력 30%만큼 막는 막 (8초) · 쿨 20초
//   R 장인의 손길: 포탑 하나가 맞힌 일반 몹 즉사 (보스 제외) · 금빛 망치 표시 · 쿨 5분
//                  64단계부터 영구 (쓸 때마다 포탑 하나씩 · 이미 금빛인 포탑은 다시 못 고름)
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3611), OUT = E2E.outDir('t61b');
const C = require(E2E.ROOT + '/server/dist/shared/src/data/classes.js');
const B = require(E2E.ROOT + '/server/dist/shared/src/data/buildings.js');
const T = 32;
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const errors = [];
const me = (p) => p.evaluate(() => { const r = window.__game.room; const m = r.state.players.get(r.sessionId); return { id: r.sessionId, x: m.x, y: m.y }; });
const bAt = (p, tx, ty) => p.evaluate(([tx, ty]) => { for (const [id, b] of window.__game.room.state.buildings) if (b.tx === tx && b.ty === ty) return { id, progress: b.progress, fx: b.fx, hp: b.hp, maxHp: b.maxHp }; return null; }, [tx, ty]);
const ev = (p, k) => p.evaluate((k) => window.__ev[k] || [], k);

async function open(browser, name, url, cls) {
  const p = await (await browser.newContext({ viewport: { width: 1280, height: 820 } })).newPage();
  p.on('pageerror', e => errors.push(`${name}: ${e.message}`));
  await p.addInitScript((name) => {
    if (sessionStorage.getItem('__init')) return;
    sessionStorage.setItem('__init', '1');
    localStorage.setItem('coop-survival.tutorialDone', '1');
    localStorage.setItem('coop-survival.name', name);
  }, name);
  await p.goto(url);
  await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
  await p.evaluate(() => {
    window.__ev = {};
    const r = window.__game.room;
    for (const t of ['buildError', 'skill', 'skillError', 'goldKill']) { window.__ev[t] = []; r.onMessage(t, (e) => window.__ev[t].push(e)); }
  });
  await send(p, 'chooseClass', { cls }); await sleep(400);
  await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); });
  await dbg(p, { action: 'god' });
  await dbg(p, { action: 'bots', on: false });
  return p;
}

/** 내 자리 기준 빈 칸에 나무 벽 n개 (놓은 칸 목록) — 놓였는지(건물이 생김) 또는 거절(buildError)을 기다려 확인 */
async function placeWalls(p, n, x0 = 3, kind = 'wood_wall') {
  await dbg(p, { action: 'give', res: { wood: 300, stone: 100 } });
  const a = await me(p);
  const ax = Math.floor(a.x / T), ay = Math.floor(a.y / T);
  const out = [];
  for (let dy = -3; dy <= 3 && out.length < n; dy += 2) for (let dx = x0; dx <= x0 + 8 && out.length < n; dx += 2) {
    const tx = ax + dx, ty = ay + dy;
    if (await bAt(p, tx, ty)) continue;
    const n0 = (await ev(p, 'buildError')).length;
    await send(p, 'build', { kind, tx, ty });
    for (let i = 0; i < 20; i++) {
      await sleep(30);
      if (await bAt(p, tx, ty)) { out.push([tx, ty]); break; }
      if ((await ev(p, 'buildError')).length > n0) break;
    }
  }
  return out;
}

/** 한 번에 여러 칸에 보내고(기다리지 않음) 실제로 놓인 칸만 — 앞의 것이 먼저 다 지어지지 않게 */
async function placeBurst(p, kind, x0 = 3, cols = 4, rows = 3) {
  await dbg(p, { action: 'give', res: { wood: 400, stone: 300 } });
  const a = await me(p);
  const ax = Math.floor(a.x / T), ay = Math.floor(a.y / T);
  const cand = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) cand.push([ax + x0 + i * 2, ay - 2 + j * 2]);
  await p.evaluate(([kind, cand]) => { for (const [tx, ty] of cand) window.__game.room.send('build', { kind, tx, ty }); }, [kind, cand]);
  await sleep(500);
  const out = [];
  for (const c of cand) if (await bAt(p, c[0], c[1])) out.push(c);
  return out;
}

/** 짓는 중인 건물들의 초당 진행도 (%/초) — 두 번 재서 */
async function rates(p, spots, ms = 1000) {
  const a = await Promise.all(spots.map(([tx, ty]) => bAt(p, tx, ty)));
  const t0 = Date.now();
  await sleep(ms);
  const b = await Promise.all(spots.map(([tx, ty]) => bAt(p, tx, ty)));
  const dt = (Date.now() - t0) / 1000;
  return a.map((x, i) => (x && b[i] && x.progress < 100 && b[i].progress < 100 ? (b[i].progress - x.progress) / dt : null));
}

(async () => {
  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1', DAY_SECONDS: '1500', NIGHT_SECONDS: '900' });
  const browser = await chromium.launch();
  const URL = `http://localhost:${PORT}/?debug=1&quick=1`;
  try {
    const bd = C.CLASSES.builder;
    check('데이터: 비용 -25% · 속도 ×1.5 · 5곳 동시', bd.buildCostMul === 0.75 && bd.buildSpeedMul === 1.5 && bd.parallelBuilds === 5, JSON.stringify([bd.buildCostMul, bd.buildSpeedMul, bd.parallelBuilds]));
    check('Q 긴급 시공: 10초 · -20% · 쿨 20초 · 수리 같이', bd.skill.id === 'mass_repair' && bd.skill.name === '긴급 시공' && bd.skill.durationMs === 10000 && bd.skill.buildBoost === 0.2 && bd.skill.cooldownMs === 20000 && bd.skill.repairRatio > 0);
    check('E 보호막: 30% · 8초 · 쿨 20초', bd.skill2?.id === 'shield_wall' && bd.skill2.shieldFrac === 0.3 && bd.skill2.durationMs === 8000 && bd.skill2.cooldownMs === 20000);
    check('R 장인의 손길: 영구 (지속 시간 없음) · 쿨 5분', bd.ult?.id === 'master_touch' && !bd.ult.durationMs && bd.ult.cooldownMs === 300000);
    check('다른 직업은 1곳씩 (parallelBuilds 없음)', ['warrior', 'hunter', 'gatherer'].every(k => !C.CLASSES[k].parallelBuilds));

    // ── 전사: 3곳 놓으면 1곳만 올라가고 나머지는 ⏳
    const W = await open(browser, '전사', URL, 'warrior');
    const code = await W.evaluate(() => window.__game.room.roomId);
    const ws = await placeWalls(W, 3);
    await sleep(1500);
    const wb = await Promise.all(ws.map(([tx, ty]) => bAt(W, tx, ty)));
    const going = wb.filter(b => b && b.progress > 0 && !(b.fx & 1)).length;
    const waiting = wb.filter(b => b && b.progress === 0 && (b.fx & 1)).length;
    check('전사: 3곳 놓으면 1곳만 지어지고 2곳은 ⏳ 차례 기다림', ws.length === 3 && going === 1 && waiting === 2, JSON.stringify(wb));
    await W.screenshot({ path: OUT + 'warrior_queue.png' });

    // ── 건축가: 6곳 놓으면 5곳이 같이 올라감 · 속도 ×1.5
    const Bd = await open(browser, '건축가', `${URL}&room=${code}`, 'builder');
    await dbg(Bd, { action: 'tp', x: (await me(W)).x, y: (await me(W)).y + 9 * T });
    await sleep(500);
    const bs = await placeBurst(Bd, 'wood_wall', 3, 4, 2);
    const r6 = await rates(Bd, bs, 800);
    const bb = await Promise.all(bs.map(([tx, ty]) => bAt(Bd, tx, ty)));
    const moving = r6.filter(r => r !== null && r > 0).length;
    const still = bb.filter((b, i) => b && b.progress < 100 && (b.fx & 1) && r6[i] === 0).length;
    check('건축가: 6곳 넘게 놓으면 5곳만 같이 지어지고 나머지는 ⏳', bs.length >= 6 && moving === 5 && still === bs.length - 5, JSON.stringify({ n: bs.length, r6, fx: bb.map(b => b && [b.progress, b.fx]) }));
    const sp = Math.max(...r6.filter(r => r !== null));
    const expect = 100 * 1.5 / B.BUILDINGS.wood_wall.buildTime;
    check('건축가 속도 ×1.5 (나무 벽 초당 약 30%)', sp >= expect * 0.75 && sp <= expect * 1.3, `${sp.toFixed(1)}%/초 (기대 ${expect.toFixed(0)})`);
    await Bd.screenshot({ path: OUT + 'builder_five.png' });
    await dbg(Bd, { action: 'finishBuilds' }); await dbg(W, { action: 'finishBuilds' });
    await sleep(400);

    // ── Q 긴급 시공: 놓은 벽이 ×1.25 빨리
    const q1 = await placeWalls(Bd, 1, 3, 'stone_wall');
    const rq0 = (await rates(Bd, q1, 700))[0];
    await send(Bd, 'skill', { ax: 1, ay: 0 }); await sleep(300);
    const rq1 = (await rates(Bd, q1, 700))[0];
    const qb = await bAt(Bd, q1[0][0], q1[0][1]);
    const qe = (await ev(Bd, 'skill')).find(e => e.skill === 'mass_repair');
    check('Q 긴급 시공: 근처 짓는 건물 ⚡ 표시 + 건설 ×1.25', !!qe && qe.left >= 1 && qb && (qb.fx & 8) && rq1 > rq0 * 1.1, JSON.stringify({ qb, rq0, rq1, left: qe?.left }));
    await dbg(Bd, { action: 'finishBuilds' }); await sleep(300);

    // ── X 보호막: 30%만큼 막음
    const a = await me(Bd);
    const tx = Math.floor(a.x / T) - 3, ty = Math.floor(a.y / T);
    await dbg(Bd, { action: 'putBuilding', kind: 'stone_wall', tx, ty }); await sleep(300);
    const s0 = await bAt(Bd, tx, ty);
    const d = Math.hypot((tx + 0.5) * T - a.x, (ty + 0.5) * T - a.y);
    await send(Bd, 'skill2', { ax: -1, ay: 0, d: Math.round(d) }); await sleep(400);
    const s1 = await bAt(Bd, tx, ty);
    check('X 보호막: 조준한 건물에 막 (fx 2)', s0 && s1 && (s1.fx & 2), JSON.stringify(s1));
    await dbg(Bd, { action: 'hitBld', tx, ty, dmg: Math.round(s0.maxHp * 0.2) }); await sleep(200);
    const s2 = await bAt(Bd, tx, ty);
    await dbg(Bd, { action: 'hitBld', tx, ty, dmg: Math.round(s0.maxHp * 0.2) }); await sleep(300);
    const s3 = await bAt(Bd, tx, ty);
    const lost = s0.hp - s3.hp;
    check('보호막이 최대 체력 30%까지 막음 (20% 두 번 → 10%만 깎임)', s2.hp === s0.hp && Math.abs(lost - s0.maxHp * 0.1) <= 2 && !(s3.fx & 2), JSON.stringify({ s0: s0.hp, s2: s2.hp, s3: s3.hp, max: s0.maxHp }));
    const n2 = (await ev(Bd, 'skillError')).length;
    await dbg(Bd, { action: 'skillReset' });
    await send(Bd, 'skill2', { ax: 0, ay: 1, d: 10 }); await sleep(300);
    // 바로 아래엔 건물이 없을 수도 — 없으면 "근처에 없어요" 이고 쿨타임 안 듦
    const errs = (await ev(Bd, 'skillError')).slice(n2);
    check('건물 없는 곳이면 이유를 알려 줌 (쿨타임 안 듦)', errs.length === 0 || /건물/.test(errs[0].reason), JSON.stringify(errs));

    // ── R 장인의 손길: 포탑 하나 금빛 → 일반 몹 즉사, 보스는 아님
    const tt = Math.floor(a.x / T) + 2, tty = Math.floor(a.y / T) - 4;
    await dbg(Bd, { action: 'putBuilding', kind: 'arrow_turret', tx: tt, ty: tty }); await sleep(300);
    const nE = (await ev(Bd, 'skillError')).length;
    await send(Bd, 'ult', { ax: 0, ay: -1, d: Math.round(Math.hypot((tt + 0.5) * T - a.x, (tty + 0.5) * T - a.y)) }); await sleep(400);
    const tb = await bAt(Bd, tt, tty);
    const ue = (await ev(Bd, 'skill')).find(e => e.skill === 'master_touch');
    check('R 장인의 손길: 포탑에 금빛 망치 (fx 4)', !!ue && ue.ids?.[0] === tb?.id && (tb.fx & 4) && (await ev(Bd, 'skillError')).length === nE, JSON.stringify({ ue, tb }));
    const look = await Bd.evaluate((id) => { const v = window.__game.game.scene.getScene('game').buildings.get(id); return v ? v.fx : -1; }, tb?.id);
    check('화면: 포탑 그림에 금빛 망치', look & 4, `${look}`);
    await Bd.screenshot({ path: OUT + 'gold_turret.png' });
    const tx0 = (tt + 0.5) * T, ty0 = (tty + 0.5) * T;
    const p0 = await me(Bd);
    await dbg(Bd, { action: 'spawn', kind: 'troll', dx: Math.round(tx0 - p0.x + 120), dy: Math.round(ty0 - p0.y) });
    await sleep(2500);
    const gk = await ev(Bd, 'goldKill');
    const trolls = await Bd.evaluate(() => [...window.__game.room.state.monsters.values()].filter(m => m.kind === 'troll').length);
    check('일반 몹(바위곰)은 한 방에 쓰러짐', gk.length >= 1 && trolls === 0, JSON.stringify({ gk: gk.length, trolls }));
    await dbg(Bd, { action: 'spawn', kind: 'golem', dx: Math.round(tx0 - p0.x + 140), dy: Math.round(ty0 - p0.y) });
    await sleep(2500);
    const golem = await Bd.evaluate(() => [...window.__game.room.state.monsters.values()].find(m => m.kind === 'golem'));
    const gk2 = (await ev(Bd, 'goldKill')).length;
    check('보스(바위곰 대왕)는 즉사 안 함', !!golem && golem.hp > golem.maxHp * 0.5 && gk2 === gk.length, JSON.stringify({ hp: golem?.hp, max: golem?.maxHp }));
    // 64단계: 이미 금빛인 포탑은 다시 못 고름 (쿨타임을 지워도)
    await dbg(Bd, { action: 'skillReset' });
    const nE2 = (await ev(Bd, 'skillError')).length;
    await send(Bd, 'ult', { ax: 0, ay: -1, d: Math.round(Math.hypot((tt + 0.5) * T - a.x, (tty + 0.5) * T - a.y)) }); await sleep(400);
    const e2 = (await ev(Bd, 'skillError')).slice(nE2);
    check('이미 금빛인 포탑은 다시 못 고름', e2.length >= 1 && /금빛/.test(e2[0].reason), JSON.stringify(e2));
    const tb2 = await bAt(Bd, tt, tty);
    check('금빛 망치가 계속 보임', tb2 && (tb2.fx & 4), JSON.stringify(tb2));
    check('페이지 오류 없음', errors.length === 0, errors.join(' | '));
  } catch (e) {
    fails++; console.log('❌ 예외', e.stack || e);
  } finally {
    await browser.close();
  }
  console.log(fails ? `❌ ${fails}개 실패` : '✅ 모두 통과');
  process.exit(fails ? 1 : 0);
})();
