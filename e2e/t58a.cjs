// 58-1단계: 포탑은 자동 합치기에서 빼기
//   ① 데이터: 합치는 건물에 포탑 없음 (창고·화로·농장·채집기만) · 예전에 합친 포탑은 저장에서 살림
//   ② 포탑 10개는 자동 합치기가 켜져 있어도 그대로 · 손으로 합치기도 안 됨 · 창고 10개는 그대로 합침
//   ③ 예전에 합친 포탑(×10)이 저장에 남아 있으면 이어하기 때 그대로 (단계 유지 · 더 합치지 않음)
const E2E = require('./lib.cjs');
const fs = require('fs');
const zlib = require('zlib');
const { chromium } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3581), OUT = E2E.outDir('t58a');
const BASE = `http://localhost:${PORT}/`;
const C = require(E2E.ROOT + '/server/dist/shared/src/constants.js');
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const blds = (p, kind) => p.evaluate((kind) => { const out = []; window.__game.room.state.buildings.forEach((b, id) => { if (!kind || b.kind === kind) out.push({ id, kind: b.kind, tx: b.tx, ty: b.ty, merged: b.merged }); }); return out; }, kind);
const waitFor = async (fn, ms = 8000, step = 200) => { const t = Date.now(); let v; while (Date.now() - t < ms) { v = await fn(); if (v) return v; await sleep(step); } return v; };
const errors = [];

async function open(browser, url, ls) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 } });
  const p = await ctx.newPage();
  p.on('pageerror', e => errors.push(e.message));
  await p.addInitScript((ls) => { if (sessionStorage.getItem('__i')) return; sessionStorage.setItem('__i', '1'); localStorage.setItem('coop-survival.tutorialDone', '1'); localStorage.setItem('coop-survival.name', '포탑'); for (const [k, v] of Object.entries(ls || {})) localStorage.setItem(k, v); }, ls);
  await p.goto(url);
  await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
  await p.evaluate(() => { window.__err = []; window.__merged = []; window.__ev = { savedExit: [] }; const r = window.__game.room; r.onMessage('buildError', (e) => window.__err.push(e.reason)); r.onMessage('merged', (e) => window.__merged.push(e)); r.onMessage('savedExit', (e) => window.__ev.savedExit.push(e)); });
  return p;
}

(async () => {
  // ══ ① 데이터 ══
  const M = C.MERGE;
  const TURRETS = ['arrow_turret', 'cannon_turret', 'flame_turret', 'frost_turret', 'magic_turret'];
  check('① 합치는 건물: 창고·화로·농장·채집기 (포탑 없음)', M.kinds.join() === 'storage,furnace,farm,auto_harvester' && TURRETS.every(k => !C.canMerge(k)), M.kinds.join());
  check('① 예전에 합친 포탑은 저장에서 단계 살림 (keepsMerged)', TURRETS.every(k => C.keepsMerged(k)) && !C.keepsMerged('stone_wall'));

  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1', DAY_SECONDS: '1200', NIGHT_SECONDS: '600' });
  const browser = await chromium.launch();
  try {
    const A = await open(browser, BASE + '?debug=1&quick=1');
    await send(A, 'chooseClass', { cls: 'builder' }); await sleep(500);
    await A.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); });
    await dbg(A, { action: 'god' }); await dbg(A, { action: 'bots', on: false });
    const code = await A.evaluate(() => window.__game.room.roomId);
    const me = await A.evaluate(() => { const r = window.__game.room; const q = r.state.players.get(r.sessionId); return { tx: Math.floor(q.x / 32), ty: Math.floor(q.y / 32) }; });
    check('자동 합치기 켜짐', await A.evaluate(() => window.__game.room.state.bots.autoMerge) === true);

    // ══ ② 포탑 10개 (붙여서) → 그대로 ══
    for (let i = 0; i < 10; i++) await dbg(A, { action: 'putBuilding', kind: 'arrow_turret', tx: me.tx - 5 + i, ty: me.ty + 6 });
    for (let i = 0; i < 10; i++) await dbg(A, { action: 'putBuilding', kind: 'magic_turret', tx: me.tx - 5 + i, ty: me.ty + 8 });
    // 창고 10개는 그대로 합침 (합치기 자체는 살아 있음)
    for (let i = 0; i < 10; i++) await dbg(A, { action: 'putBuilding', kind: 'storage', tx: me.tx - 5 + i, ty: me.ty + 11 });
    const st = await waitFor(async () => { const l = await blds(A, 'storage'); return l.length === 1 && l[0].merged === 1 ? l : null; }, 7000);
    check('② 창고 10개는 그대로 자동으로 합침 (×10)', !!st, JSON.stringify(await blds(A, 'storage')));
    await sleep(1500);
    const ar = await blds(A, 'arrow_turret'), mg = await blds(A, 'magic_turret');
    check('② 화살 포탑 10개 · 마법 포탑 10개 → 자동 합치기 켜져 있어도 그대로', ar.length === 10 && mg.length === 10 && [...ar, ...mg].every(t => !t.merged), `${ar.length} ${mg.length}`);
    check('② 합치기 알림에 포탑 없음', (await A.evaluate(() => window.__merged.map(m => m.kind))).every(k => !k.includes('turret')));
    await send(A, 'merge', { id: ar[0].id }); await sleep(400);
    const err = await A.evaluate(() => window.__err.slice(-1)[0] ?? '');
    check('② 손으로 합치기도 안 됨 (안내: 포탑 빼고)', err.includes('합칠 수 없는') && !err.includes('포탑'), err);
    check('② 포탑 그대로 10개', (await blds(A, 'arrow_turret')).length === 10);

    // ══ ③ 예전에 합친 포탑 (저장에 ×10) → 이어하기 ══
    for (let i = 0; i < 10; i++) await dbg(A, { action: 'putBuilding', kind: 'cannon_turret', tx: me.tx - 5 + i, ty: me.ty - 6, merged: 1 });
    await dbg(A, { action: 'putBuilding', kind: 'flame_turret', tx: me.tx + 7, ty: me.ty - 9, merged: 2 });
    await sleep(2500);
    check('③ (준비) ×10 대포 포탑 10개 · ×100 불꽃 포탑 1개', (await blds(A, 'cannon_turret')).filter(t => t.merged === 1).length === 10 && (await blds(A, 'flame_turret'))[0]?.merged === 2);
    const ls = await A.evaluate(() => Object.fromEntries(Object.keys(localStorage).map(k => [k, localStorage.getItem(k)])));
    await send(A, 'saveAndExit', {});
    await A.waitForFunction(() => window.__ev.savedExit.length > 0, null, { timeout: 8000 }).catch(() => {});
    await A.context().close(); await sleep(1500);
    let raw = fs.readFileSync(E2E.outDir(`saves_${PORT}`) + `${code}.save.json`, 'utf8');
    if (raw.startsWith('z1:')) raw = zlib.inflateRawSync(Buffer.from(raw.slice(3), 'base64')).toString('utf8');
    const save = JSON.parse(raw);
    check('③ 저장에 합친 포탑 단계', save.buildings.filter(b => b.kind === 'cannon_turret' && b.merged === 1).length === 10 && save.buildings.some(b => b.kind === 'flame_turret' && b.merged === 2));
    const P = await open(browser, BASE + `?room=${code}&debug=1&quick=1`, ls);
    await sleep(1500);
    let cn = await blds(P, 'cannon_turret');
    check('③ 이어하기: ×10 대포 포탑 10개 단계 그대로', cn.length === 10 && cn.every(t => t.merged === 1), JSON.stringify(cn.map(t => t.merged)));
    check('③ 이어하기: ×100 불꽃 포탑 그대로', (await blds(P, 'flame_turret'))[0]?.merged === 2);
    await sleep(3500);
    cn = await blds(P, 'cannon_turret');
    check('③ 같은 단계 10개라도 더 합치지 않음 (×100 안 됨)', cn.length === 10 && cn.every(t => t.merged === 1), String(cn.length));
    const tier = await P.evaluate((id) => window.__game.game.scene.getScene('game').buildings?.get?.(id)?.merged ?? null, cn[0].id);
    check('③ 화면에도 합친 단계 표시 그대로', tier === null || tier === 1, String(tier));
    check('페이지 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  } catch (e) { fails++; console.log('❌ 예외', e); }
  finally { await browser.close(); console.log(`fails=${fails}`); process.exit(fails ? 1 : 0); }
})();
