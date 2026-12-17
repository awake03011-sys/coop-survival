// 55단계 (9): 포탑(공격 건물)끼리는 붙여 지을 수 없음 (한 칸 띄우기)
//   ① 규칙 데이터: 포탑 종류 · 옆/대각선 칸 포탑이면 막힘 · 벽 등 다른 건물 옆은 됨 · 한 칸 띄우면 됨
//   ② 서버: 붙여 지으면 거절 · 한 칸 띄우면 지어짐 · 포탑 옆 벽은 됨
//   ③ 짓기 미리보기: 붙는 자리면 회색 X (빨강 아님) · 띄운 자리는 초록
//   ④ 배치도 편집기도 같은 규칙 (붙이면 안내 · 띄우면 놓임)
//   ⑤ 건축봇: 서버 짓기(botBuild)도 같은 검사 · 기본 배치도에는 붙은 포탑 없음
const E2E = require('./lib.cjs');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = 3463, OUT = E2E.outDir('t55f');
const BD = require(E2E.ROOT + '/server/dist/shared/src/data/buildings.js');
const PL = require(E2E.ROOT + '/server/dist/shared/src/placement.js');
const BP = require(E2E.ROOT + '/server/dist/shared/src/data/blueprints.js');
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const errors = [];

(async () => {
  // ══ ① 규칙 데이터 ══
  const reason = BD.TURRET_SPACING.reason;
  check('포탑 종류: 화살·대포·불꽃·얼음·마법 포탑 / 벽은 아님', ['arrow_turret', 'cannon_turret', 'magic_turret', 'frost_turret'].every(BD.isTurretKind) && !BD.isTurretKind('stone_wall') && !BD.isTurretKind('storage'));
  const one = (k, x, y) => (tx, ty) => (tx === x && ty === y ? k : undefined);
  check('옆 칸·대각선 칸 포탑이면 막힘', BD.turretTooClose('arrow_turret', 10, 10, one('cannon_turret', 11, 10)) && BD.turretTooClose('magic_turret', 10, 10, one('arrow_turret', 9, 9)));
  check('한 칸 띄우면 됨 · 벽 옆은 됨 · 포탑 아닌 건물은 상관없음', !BD.turretTooClose('arrow_turret', 10, 10, one('arrow_turret', 12, 10)) && !BD.turretTooClose('arrow_turret', 10, 10, one('stone_wall', 11, 10)) && !BD.turretTooClose('stone_wall', 10, 10, one('arrow_turret', 11, 10)));
  const ctx0 = { isOccupied: () => false, players: [], builder: { x: 10 * 32, y: 12 * 32 }, stock: { wood: 999, stone: 999, iron: 999, copper: 999, gold: 999, crystal: 999 }, completed: new Set(['workbench', 'furnace', 'blacksmith']), free: true, kindAt: one('arrow_turret', 11, 10) };
  check('짓기 검사(validatePlacement)가 같은 이유로 거절', PL.validatePlacement('arrow_turret', 10, 10, ctx0) === reason && PL.validatePlacement('arrow_turret', 9, 10, ctx0) === null, `${PL.validatePlacement('arrow_turret', 10, 10, ctx0)}`);

  // ══ ⑤ 기본 배치도 · 건축봇 ══
  let adj = [];
  for (const [id, b] of Object.entries(BP.BLUEPRINTS)) {
    b.parts.forEach((p, i) => {
      if (!BD.isTurretKind(p.kind)) return;
      const at = (x, y) => { const j = b.parts.findIndex((q, k) => k !== i && x >= q.dx && x < q.dx + (BD.BUILDINGS[q.kind].size ?? 1) && y >= q.dy && y < q.dy + (BD.BUILDINGS[q.kind].size ?? 1)); return j >= 0 ? b.parts[j].kind : undefined; };
      if (BD.turretTooClose(p.kind, p.dx, p.dy, at)) adj.push(`${id}:${p.kind}@${p.dx},${p.dy}`);
    });
  }
  check('기본 배치도에는 붙은 포탑 없음', adj.length === 0, adj.join(' '));
  const room = fs.readFileSync(path.join(E2E.ROOT, 'server/src/rooms/GameRoom.ts'), 'utf8');
  const botBuild = room.slice(room.indexOf('private botBuild('), room.indexOf('private botBuild(') + 2500);
  check('건축봇 짓기(botBuild)도 같은 검사 (kindAt 넘김)', /validatePlacement/.test(botBuild) && /kindAt/.test(botBuild));

  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1', DAY_SECONDS: '1200', NIGHT_SECONDS: '900' });
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 } });
    const A = await ctx.newPage();
    A.on('pageerror', e => errors.push(e.message));
    await A.addInitScript(() => localStorage.setItem('coop-survival.tutorialDone', '1'));
    await A.goto(`http://localhost:${PORT}/?debug=1&quick=1`);
    await A.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
    await send(A, 'chooseClass', { cls: 'builder' }); await sleep(500);
    await dbg(A, { action: 'god' }); await dbg(A, { action: 'bots', on: false });
    await send(A, 'botSet', { autoMerge: false });
    await dbg(A, { action: 'give', res: { wood: 900, stone: 900, iron: 300, copper: 100, gold: 100, crystal: 60 } });
    await A.evaluate(() => { window.__err = []; window.__game.room.onMessage('buildError', (e) => window.__err.push(e.reason)); });
    const me = await A.evaluate(() => { const r = window.__game.room; const q = r.state.players.get(r.sessionId); return { x: q.x, y: q.y }; });
    const T = { tx: Math.floor(me.x / 32), ty: Math.floor(me.y / 32) + 3 };
    await dbg(A, { action: 'putBuilding', kind: 'workbench', tx: T.tx - 6, ty: T.ty - 6 });
    await dbg(A, { action: 'putBuilding', kind: 'arrow_turret', tx: T.tx, ty: T.ty });
    await sleep(600);
    const count = () => A.evaluate(() => [...window.__game.room.state.buildings.values()].filter(b => b.kind.endsWith('_turret')).length);
    const n0 = await count();

    // ══ ② 서버 ══
    await send(A, 'build', { kind: 'arrow_turret', tx: T.tx + 1, ty: T.ty }); await sleep(500);
    check('서버: 옆에 붙여 지으면 거절 (이유 안내)', (await count()) === n0 && (await A.evaluate(() => window.__err)).includes(reason), JSON.stringify(await A.evaluate(() => window.__err)));
    await send(A, 'build', { kind: 'cannon_turret', tx: T.tx - 1, ty: T.ty + 1 }); await sleep(500);
    check('서버: 대각선도 거절 (다른 종류 포탑도)', (await count()) === n0);
    await send(A, 'build', { kind: 'arrow_turret', tx: T.tx + 2, ty: T.ty }); await sleep(500);
    check('서버: 한 칸 띄우면 지어짐', (await count()) === n0 + 1, JSON.stringify(await A.evaluate(() => window.__err)));
    const wall0 = await A.evaluate(() => [...window.__game.room.state.buildings.values()].filter(b => b.kind === 'wood_wall' || b.kind === 'stone_wall').length);
    await send(A, 'build', { kind: 'stone_wall', tx: T.tx, ty: T.ty - 1 }); await sleep(500);
    const wall1 = await A.evaluate(() => [...window.__game.room.state.buildings.values()].filter(b => b.kind === 'wood_wall' || b.kind === 'stone_wall').length);
    check('포탑 옆 벽은 지어짐', wall1 === wall0 + 1, JSON.stringify(await A.evaluate(() => window.__err)));

    // ══ ③ 미리보기 회색 X ══
    const preview = (kind, tx, ty) => A.evaluate(async ([kind, tx, ty]) => {
      const s = window.__game.game.scene.getScene('game');
      s.buildMode = true; s.selectedKind = kind; s.mouseActive = true; s.mouseTile = { tx, ty };
      await new Promise(r => setTimeout(r, 250));
      return { x: window.__previewX === true, xVis: s.previewX.visible, fill: s.preview.fillColor, text: s.previewText.text };
    }, [kind, tx, ty]);
    const pv1 = await preview('arrow_turret', T.tx + 1, T.ty + 1);
    check('미리보기: 붙는 자리면 회색 X (빨강 아님) + 이유 글', pv1.x && pv1.xVis && pv1.fill === 0x9a9a9a && pv1.text === reason, JSON.stringify(pv1));
    const pv2 = await preview('arrow_turret', T.tx - 2, T.ty + 2);
    check('미리보기: 띄운 자리는 X 없음', !pv2.x && !pv2.xVis && pv2.fill !== 0x9a9a9a, JSON.stringify(pv2));
    const pv3 = await preview('stone_wall', T.tx + 1, T.ty + 1);
    check('미리보기: 벽은 포탑 옆이어도 X 없음', !pv3.x && !pv3.xVis, JSON.stringify(pv3));
    await preview('arrow_turret', T.tx + 1, T.ty + 1);
    await A.screenshot({ path: `${OUT}t55f_preview.png` });
    await A.evaluate(() => { const s = window.__game.game.scene.getScene('game'); s.buildMode = false; s.mouseActive = false; });

    // ══ ④ 배치도 편집기 ══
    const B = await ctx.newPage();
    B.on('pageerror', e => errors.push(e.message));
    B.on('dialog', d => d.accept());
    await B.goto(`http://localhost:${PORT}/`);
    await B.waitForSelector('#title:not([hidden])', { timeout: 20000 });
    await B.click('[data-open-bp-editor]'); await sleep(400);
    const cell = (dx, dy) => B.evaluate(([dx, dy]) => window.__bpe.cellPos(dx, dy), [dx, dy]);
    const click = async (dx, dy) => { const c = await cell(dx, dy); await B.mouse.click(c.x, c.y); await sleep(100); };
    const parts = () => B.evaluate(() => window.__bpe.parts());
    await B.click('.bpe-palette button[data-kind="arrow_turret"]');
    await click(3, -4);
    await click(4, -4);
    const msg = await B.evaluate(() => document.querySelector('.bpe-msg').textContent);
    let ps = await parts();
    check('편집기: 포탑 옆에 포탑 놓기 → 안 놓이고 안내', ps.filter(p => p.kind === 'arrow_turret').length === 1 && msg.includes('포탑끼리'), `${msg} ${JSON.stringify(ps)}`);
    await click(5, -4);
    ps = await parts();
    check('편집기: 한 칸 띄우면 놓임', ps.filter(p => p.kind === 'arrow_turret').length === 2, JSON.stringify(ps));
    check('편집기 fits 검사도 같은 이유', (await B.evaluate(() => window.__bpe.fits({ kind: 'magic_turret', dx: 4, dy: -3 }))) === reason);
  } finally {
    await browser.close();
  }
  check('화면 오류 없음', errors.length === 0, errors.join(' | '));
  console.log(`fails=${fails}`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
