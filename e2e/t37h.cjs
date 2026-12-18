// 37단계 3: 채집 판정 (그림 크기 · 앞쪽 가장 가까운 자원 자동 조준 · 서버 위치 차이 여유 · 폰 탭)
// 37단계 추가: 배고픔 속도(게임 날짜 기준) · 🍙 배고픔 바 (체력바 바로 아래, 주황빛 노랑, 빨강·깜박임 없음, 폰에서 겹치지 않음) · 회복식 양
const E2E = require('./lib.cjs');
const { chromium, devices } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const OUT = E2E.outDir('s37');
const D = E2E.ROOT + '/server/dist/shared/src/data/';
const C = require(E2E.ROOT + '/server/dist/shared/src/constants.js');
const { RESOURCES, RESOURCE_HIT } = require(D + 'resources.js');
const H = require(D + 'hunger.js');
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const clean = async (p) => { await p.evaluate(() => { const e = document.getElementById('bot-roles'); if (e) e.hidden = true; for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); }); await sleep(200); };
const errors = [];

async function open(browser, port, opt, url = '?debug=1&quick=1') {
  const ctx = await browser.newContext(opt);
  const A = await ctx.newPage();
  A.on('pageerror', e => errors.push(e.message));
  await A.addInitScript(() => localStorage.setItem('coop-survival.tutorialDone', '1'));
  await A.goto(`http://localhost:${port}/${url}`);
  await A.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
  await dbg(A, { action: 'safeOff' });
  await send(A, 'chooseClass', { cls: 'warrior' }); await sleep(500); await clean(A);
  return { ctx, A };
}

(async () => {
  // ── 공용 계산 ──
  const oldReach = (k) => C.PLAYER_RADIUS + RESOURCES[k].radius + C.ATTACK_REACH;
  const newReach = (k) => C.HARVEST_REACH + RESOURCE_HIT[k].r; // 옆에서 잰 거리 (가운데까지)
  check('판정이 그림 크기만큼 넓어짐 (나무 · 돌 · 광석)', ['tree', 'rock', 'ore_vein', 'gold_vein'].every(k => newReach(k) > oldReach(k) + 5), ['tree', 'rock', 'ore_vein'].map(k => `${k} ${oldReach(k)}→${newReach(k)}`).join(' · '));
  check('나무 윗부분(그림)도 판정', RESOURCE_HIT.tree.up >= 30);

  const browser = await chromium.launch();
  try {
    // ── 채집 판정 ──
    await E2E.startServer(E2E.port(3375), { DEBUG_COMMANDS: '1', NO_NESTS: '1', DAY_SECONDS: '900' });
    const { ctx, A } = await open(browser, E2E.port(3375), { viewport: { width: 1280, height: 820 } });
    await dbg(A, { action: 'god' });
    // 주변에 다른 자원이 없는 나무
    const findTree = () => A.evaluate(() => {
      const all = []; window.__game.room.state.resources.forEach((n, id) => all.push({ id, x: n.x, y: n.y, kind: n.kind, alive: n.alive }));
      const me = window.__game.room.state.players.get(window.__game.room.sessionId);
      const ok = all.filter(n => n.kind === 'tree' && n.alive && all.every(o => o === n || Math.hypot(o.x - n.x, o.y - n.y) > 150));
      ok.sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y));
      return ok[0];
    });
    let tree = await findTree();
    check('혼자 있는 나무 찾음', !!tree, JSON.stringify(tree));
    const hp = () => A.evaluate((id) => window.__game.room.state.resources.get(id).hp, tree.id);
    /** (dx, dy) 자리에서 aim 으로 한 번 치기 → 나무 체력이 줄었나 */
    const hitFrom = async (dx, dy, aim) => {
      await dbg(A, { action: 'tp', x: tree.x + dx, y: tree.y + dy }); await sleep(350);
      const pos = await A.evaluate(() => { const r = window.__game.room; const p = r.state.players.get(r.sessionId); return { x: p.x, y: p.y }; });
      const h0 = await hp();
      await send(A, 'attack', { ax: aim[0], ay: aim[1] }); await sleep(450);
      const h1 = await hp();
      if (h1 <= 0 || h1 > h0) tree = await findTree(); // 나무가 쓰러지면 다른 나무로
      return { hit: h1 < h0, at: `${Math.round(pos.x - tree.x)},${Math.round(pos.y - tree.y)}` };
    };
    const far = oldReach('tree') + 8; // 예전에는 안 닿던 거리
    let r = await hitFrom(-far, 0, [1, 0]);
    check(`옆 ${far}px (예전 판정 ${oldReach('tree')}px 밖, 그림에는 닿음) → 캠`, r.hit, r.at);
    r = await hitFrom(0, -(RESOURCE_HIT.tree.up + 40), [0, 1]);
    check('나무 윗부분 쪽에서 쳐도 캠', r.hit, r.at);
    r = await hitFrom(-60, 0, [0.71, -0.71]);
    check('조준이 45° 빗나가도 앞쪽 가장 가까운 자원을 캠', r.hit, r.at);
    r = await hitFrom(-(newReach('tree') + C.HARVEST_LAG_SLACK - 4), 0, [1, 0]);
    check('화면보다 서버 위치가 조금 뒤처져도 (여유 18px) 캠', r.hit, r.at);
    r = await hitFrom(-60, 0, [-1, 0]);
    check('완전히 등진 방향이면 안 캠 (뒤쪽 자원은 안 노림)', !r.hit, r.at);
    r = await hitFrom(-(newReach('tree') + C.HARVEST_LAG_SLACK + 20), 0, [1, 0]);
    check('너무 멀면 안 캠', !r.hit, r.at);
    tree = await findTree(); // 쓰러졌을 수 있으니 살아 있는 나무로 다시
    // 화면: 그림 근처를 누르면 그 자원 (넉넉히) · 앞쪽 자동 조준
    const pick = await A.evaluate((t) => { const g = window.__game.game.scene.getScene('game'); return { side: g.resourceAtPoint(t.x + 24 + 18, t.y - 10, 22), top: g.resourceAtPoint(t.x, t.y - 34 - 24 - 15, 22), miss: g.resourceAtPoint(t.x + 24 + 40, t.y, 22) }; }, tree);
    check('폰 탭: 그림 가장자리 18px 바깥을 눌러도 그 나무', pick.side === tree.id && pick.top === tree.id, JSON.stringify(pick));
    check('폰 탭: 너무 먼 곳은 안 고름', !pick.miss);
    await dbg(A, { action: 'tp', x: tree.x - 60, y: tree.y }); await sleep(400);
    const auto = await A.evaluate((id) => { const g = window.__game.game.scene.getScene('game'); const t = g.findHarvestTarget({ x: 0.71, y: -0.71 }); return t && t.x !== undefined ? 'ok' : 'none'; }, tree.id);
    check('화면: 조준 방향 앞쪽 가장 가까운 자원 고르기', auto === 'ok');
    // 마우스로 나무 그림을 직접 누르면 캠
    const h0 = await hp();
    await A.evaluate((t) => { const g = window.__game.game.scene.getScene('game'); g.lastAttackAt = 0; g.tryAttack({ x: 0, y: -1 }); }, tree);
    await sleep(450);
    check('화면: 위쪽을 보고 쳐도 옆 나무를 자동으로 노려서 캠', (await hp()) < h0);
    await A.screenshot({ path: OUT + 'harvest.png' });
    await ctx.close();

    // ── 배고픔 ──
    check('회복식 1개 ≈ 하루치 (55단계: 쉬움 32 · 보통 40 · 어려움 52 · 악몽 64)', ['easy', 'normal', 'hard', 'nightmare'].map(d => H.hungerMealFill(d)).join(',') === '32,40,52,64', ['easy', 'normal', 'hard', 'nightmare'].map(d => H.hungerMealFill(d)).join(','));
    const daysTo20 = (d, dayMs) => (H.HUNGER.max - H.HUNGER.alertAt) / H.hungerPerMs(d, dayMs) / dayMs;
    check('55단계 배고픔 빠르기: 쉬움 ×0.8 · 보통 ×1 · 어려움 ×1.3 · 악몽 ×1.6 (하루 길이가 바뀌어도)', [300000, 40000].every(L => ['easy', 'normal', 'hard', 'nightmare'].map(d => Math.round(daysTo20('normal', L) / daysTo20(d, L) * 100) / 100).join(',') === '0.8,1,1.3,1.6') && H.HUNGER.drainMul.hard === 1.3);
    // 서버: 하루 = 20초 + 20초 → 보통은 1초에 1씩
    await E2E.startServer(E2E.port(3376), { DEBUG_COMMANDS: '1', NO_NESTS: '1', DAY_SECONDS: '20', NIGHT_SECONDS: '20' });
    const { ctx: c2, A: B } = await open(browser, E2E.port(3376), { viewport: { width: 1280, height: 820 } });
    await dbg(B, { action: 'god' });
    await dbg(B, { action: 'hunger', value: 100 }); await sleep(300);
    const g0 = await B.evaluate(() => { const r = window.__game.room; return r.state.players.get(r.sessionId).hunger; });
    await sleep(6000);
    const g1 = await B.evaluate(() => { const r = window.__game.room; return r.state.players.get(r.sessionId).hunger; });
    check('서버: 하루 40초 · 보통 → 6초에 약 6 줄어듦', g0 - g1 >= 4 && g0 - g1 <= 8, `${g0} → ${g1}`);
    const bar = await B.evaluate(() => { const f = document.getElementById('hunger-fill'); const cs = getComputedStyle(f); return { w: parseFloat(f.style.width), color: cs.backgroundColor, anim: cs.animationName, low: f.classList.contains('low') }; });
    check('🍙 배고픔 바가 실시간으로 줄어듦 (값과 같은 폭)', Math.abs(bar.w - g1) <= 2, `${bar.w}% (배고픔 ${g1})`);
    check('바 색: 주황빛 노랑 · 깜박임 없음', bar.color === 'rgb(255, 191, 71)' && (bar.anim === 'none' || !bar.anim) && !bar.low, JSON.stringify(bar));
    await dbg(B, { action: 'hunger', value: 15 }); await sleep(600);
    const low = await B.evaluate(() => { const f = document.getElementById('hunger-fill'); const cs = getComputedStyle(f); return { color: cs.backgroundColor, anim: cs.animationName, low: f.classList.contains('low') }; });
    const rgb = low.color.match(/\d+/g).map(Number);
    check('20 이하: 색만 조금 진하게 (빨강 아님, 깜박임 없음)', low.low && rgb[0] > 200 && rgb[1] > 120 && (low.anim === 'none' || !low.anim), JSON.stringify(low));
    const pc = await B.evaluate(() => { const a = document.querySelector('#hp .hp-bar').getBoundingClientRect(); const b = document.getElementById('hunger-row').getBoundingClientRect(); return { hpBottom: a.bottom, hTop: b.top, hLeft: b.left, aLeft: a.left }; });
    check('PC: 🍙 바가 체력바 바로 아래', pc.hTop >= pc.hpBottom - 0.5 && pc.hTop - pc.hpBottom < 8, JSON.stringify(pc));
    await B.screenshot({ path: OUT + 'hunger_pc.png', clip: { x: 0, y: 0, width: 520, height: 90 } });
    await c2.close();
    // 폰: 체력바와 겹치지 않음 · 아래 능력 줄과도 겹치지 않음
    const { ctx: c3, A: P } = await open(browser, E2E.port(3376), { ...devices['iPhone 13'] });
    await dbg(P, { action: 'hunger', value: 55 }); await sleep(600);
    await P.evaluate(() => { const r = document.getElementById('perk-row'); r.hidden = false; if (!r.children.length) { const s = document.createElement('span'); s.className = 'perk-chip'; s.textContent = '⚔️'; s.dataset.test = '1'; r.append(s); } });
    await sleep(200);
    const ph = await P.evaluate(() => {
      const R = (el) => { const r = el.getBoundingClientRect(); return { t: r.top, b: r.bottom, l: r.left, r: r.right }; };
      return { hp: R(document.querySelector('#hp .hp-bar')), hunger: R(document.getElementById('hunger-row')), box: R(document.getElementById('hp')), perk: R(document.getElementById('perk-row')), shown: getComputedStyle(document.getElementById('hunger-row')).display !== 'none' };
    });
    const over = (a, b) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
    check('폰: 🍙 바가 보이고 체력바와 겹치지 않음', ph.shown && !over(ph.hp, ph.hunger) && ph.hunger.t >= ph.hp.b - 0.5, JSON.stringify({ hp: ph.hp, hunger: ph.hunger }));
    check('폰: 체력 상자가 아래 능력 줄과 겹치지 않음', !over(ph.box, ph.perk), JSON.stringify({ box: ph.box, perk: ph.perk }));
    await P.screenshot({ path: OUT + 'hunger_phone.png' });
    await P.evaluate(() => document.querySelectorAll('#perk-row [data-test]').forEach(e => e.remove()));
    await c3.close();
  } catch (e) {
    console.log('ERROR', e); fails++;
  } finally {
    await browser.close();
  }
  check('페이지 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  console.log(fails ? `FAIL ${fails}` : '모두 통과');
  process.exit(fails ? 1 : 0);
})();
