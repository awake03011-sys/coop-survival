// 55단계 (9) → 58단계에서 되돌림: 포탑(공격 건물)끼리도 바로 옆에 붙여 지을 수 있음 (다른 건물과 같은 규칙)
//   ① 규칙 데이터: 포탑 간격 규칙 없음 · 짓기 검사(validatePlacement)는 포탑 옆 포탑도 통과
//   ② 서버: 옆 칸 · 대각선 칸에 붙여 지어도 지어짐
//   ③ 짓기 미리보기: 포탑 옆 자리도 초록 (회색 X 없음)
//   ④ 배치도 편집기: 포탑 옆에 포탑 놓임
//   ⑤ 건축봇: 서버 짓기(botBuild)에 포탑 간격 검사 없음
const E2E = require('./lib.cjs');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3463), OUT = E2E.outDir('t55f');
const BD = require(E2E.ROOT + '/server/dist/shared/src/data/buildings.js');
const PL = require(E2E.ROOT + '/server/dist/shared/src/placement.js');
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const errors = [];

(async () => {
  // ══ ① 규칙 데이터 ══
  check('포탑 간격 규칙 없음 (TURRET_SPACING · turretTooClose 사라짐)', BD.TURRET_SPACING === undefined && BD.turretTooClose === undefined);
  check('포탑 종류 구분은 그대로 (화살·대포·마법·얼음 / 벽은 아님)', ['arrow_turret', 'cannon_turret', 'magic_turret', 'frost_turret'].every(BD.isTurretKind) && !BD.isTurretKind('stone_wall'));
  const occ = new Set(['11,10']);
  const ctx0 = { isOccupied: (x, y) => occ.has(`${x},${y}`), players: [], builder: { x: 10 * 32, y: 12 * 32 }, stock: { wood: 999, stone: 999, iron: 999, copper: 999, gold: 999, crystal: 999 }, completed: new Set(['workbench', 'furnace', 'blacksmith']), free: true };
  check('짓기 검사: 포탑 옆 칸도 통과 · 같은 칸만 막힘', PL.validatePlacement('arrow_turret', 10, 10, ctx0) === null && PL.validatePlacement('arrow_turret', 11, 10, ctx0) === '이미 건물이 있어요', `${PL.validatePlacement('arrow_turret', 10, 10, ctx0)}`);
  const room = fs.readFileSync(path.join(E2E.ROOT, 'server/src/rooms/GameRoom.ts'), 'utf8');
  check('⑤ 서버·건축봇 짓기에 포탑 간격 검사 없음', !/kindAt|turretTooClose|TURRET_SPACING/.test(room));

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
    check('② 서버: 옆에 붙여 지어도 지어짐', (await count()) === n0 + 1, JSON.stringify(await A.evaluate(() => window.__err)));
    await send(A, 'build', { kind: 'arrow_turret', tx: T.tx - 1, ty: T.ty + 1 }); await sleep(500);
    check('② 서버: 대각선에 붙여도 지어짐', (await count()) === n0 + 2, JSON.stringify(await A.evaluate(() => window.__err)));
    check('② 거절 안내 없음', (await A.evaluate(() => window.__err)).length === 0);

    // ══ ③ 미리보기 ══
    const preview = (kind, tx, ty) => A.evaluate(async ([kind, tx, ty]) => {
      const s = window.__game.game.scene.getScene('game');
      s.buildMode = true; s.selectedKind = kind; s.mouseActive = true; s.mouseTile = { tx, ty };
      await new Promise(r => setTimeout(r, 250));
      return { xVis: s.previewX.visible, fill: s.preview.fillColor, text: s.previewText.text };
    }, [kind, tx, ty]);
    const pv1 = await preview('arrow_turret', T.tx + 1, T.ty + 1);
    check('③ 미리보기: 포탑 옆 자리도 초록 (X 없음 · 안내 글 없음)', !pv1.xVis && pv1.fill === 0x5cff5c && !pv1.text.includes('포탑끼리'), JSON.stringify(pv1));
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
    let ps = await parts();
    check('④ 편집기: 포탑 옆에 포탑 놓임', ps.filter(p => p.kind === 'arrow_turret').length === 2, JSON.stringify(ps));
    check('④ 편집기 fits 검사도 통과', (await B.evaluate(() => window.__bpe.fits({ kind: 'magic_turret', dx: 4, dy: -3 }))) === '');
  } finally {
    await browser.close();
  }
  check('화면 오류 없음', errors.length === 0, errors.join(' | '));
  console.log(`fails=${fails}`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
