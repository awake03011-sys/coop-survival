// 30단계 2부: 건축봇 막힌 자리 — 자원 캐서 치우기 · 배치도에 없는 우리 건물 철거(100% 환불) · 잠김/본진 핵심/쓰는 중/설정 끔 → 건너뜀
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3191), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('s29');
const SAVES = OUT + 'saves_b';
fs.rmSync(SAVES, { recursive: true, force: true });
const BP = require(E2E.ROOT + '/server/dist/shared/src/data/blueprints.js');
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const clean = async (p) => { for (let i = 0; i < 12; i++) { const c = await p.$('#perk-later'); if (c && await c.isVisible()) { await c.click(); await sleep(150); } else break; } await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); }); await sleep(200); };
const inGame = async (p) => { await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 }); await p.evaluate(() => { const r = window.__game.room; r.send('debug', { action: 'safeOff' }); r.send('debug', { action: 'botsOwned', n: 3 }); r.send('debug', { action: 'botUnlock' }); }); await new Promise(r => setTimeout(r, 700)); await p.evaluate(() => { const e = document.getElementById('bot-roles'); if (e) e.hidden = true; }); };
const hook = (p) => p.evaluate(() => { window.__bi = null; window.__game.room.onMessage('botInfo', (e) => (window.__bi = e)); });
const info = async (p) => { await p.evaluate(() => (window.__bi = null)); await dbg(p, { action: 'botInfo' }); await p.waitForFunction(() => window.__bi, null, { timeout: 5000 }); return p.evaluate(() => window.__bi); };
const bot = async (p, role) => (await info(p)).bots.find(b => b.role === role);
const st = (p) => p.evaluate(() => { const s = window.__game.room.state; return { wood: s.wood, stone: s.stone, ore: s.ore, phase: s.phase }; });
const me = (p) => p.evaluate(() => { const r = window.__game.room; const m = r.state.players.get(r.sessionId); return { id: r.sessionId, x: m.x, y: m.y }; });
const waitFor = async (fn, ms = 20000, step = 300) => { const t = Date.now(); let v; while (Date.now() - t < ms) { v = await fn(); if (v) return v; await sleep(step); } return v; };
const monsters = (p) => p.evaluate(() => { const o = []; window.__game.room.state.monsters.forEach((m, id) => o.push({ id, kind: m.kind, x: m.x, y: m.y, hp: m.hp, maxHp: m.maxHp })); return o; });


async function join(ctx, url, cls, errors) {
  const P = await ctx.newPage();
  P.on('pageerror', e => errors.push(e.message));
  await P.addInitScript(() => localStorage.setItem('coop-survival.tutorialDone', '1'));
  await P.goto(BASE + url); await inGame(P);
  if (cls) { await send(P, 'chooseClass', { cls }); await sleep(500); await clean(P); }
  await hook(P);
  return P;
}
const queue = (p) => p.evaluate(() => JSON.parse(window.__game.room.state.bots.queue || '[]'));
const bldAt = (p, tile) => p.evaluate((tile) => { let o = null; window.__game.room.state.buildings.forEach((b, id) => { if (b.tx === tile.tx && b.ty === tile.ty) o = { id, kind: b.kind, lock: b.botLock }; }); return o; }, tile);

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const server = spawn('node', ['server/dist/server/src/index.js'], { cwd: E2E.ROOT, env: { ...process.env, DEBUG_COMMANDS: '1', PORT: String(PORT), SAVE_DIR: SAVES }, stdio: ['ignore', 'ignore', 'inherit'] });
  for (let i = 0; i < 50; i++) { try { await fetch(BASE + 'health'); break; } catch { await sleep(200); } }
  const browser = await chromium.launch();
  const errors = [];
  try {
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
    const A = await join(ctx, '?debug=1&quick=1', 'warrior', errors);
    await dbg(A, { action: 'god' });
    await send(A, 'botRoles', { roles: ['builder', 'builder', 'guard'] }); await sleep(300);
    await send(A, 'botSet', { allowUp: false, allowMerge: false }); await sleep(200);
    await dbg(A, { action: 'coins', n: 9999 });
    const t = await A.evaluate(() => ({ bx: window.__game.room.state.bots.bx, by: window.__game.room.state.bots.by }));
    const parts = BP.BLUEPRINTS.ring_wall.parts;
    const tile = { tx: t.bx + parts[0].dx, ty: t.by + parts[0].dy };
    await dbg(A, { action: 'tp', x: tile.tx * 32 + 16, y: tile.ty * 32 + 90 }); await sleep(500);
    const fresh = async () => {
      for (const e of await queue(A)) await send(A, 'bpCtl', { op: 'cancel', u: e.u });
      await sleep(200);
      await send(A, 'bpBuy', { id: 'ring_wall' }); await sleep(300);
    };
    const zero = () => dbg(A, { action: 'give', res: { wood: -99999, stone: -99999, ore: -99999 } });
    const cancel = async () => { for (const e of await queue(A)) await send(A, 'bpCtl', { op: 'cancel', u: e.u }); await sleep(200); };
    const setup = async (kind) => {
      await cancel();
      if (await bldAt(A, tile)) { await send(A, 'demolish', { tx: tile.tx, ty: tile.ty }); await sleep(300); }
      const x = await place(kind);
      await send(A, 'bpBuy', { id: 'ring_wall' }); await sleep(300);
      return x;
    };
    const place = async (kind) => {
      await dbg(A, { action: 'give', res: { wood: 100, stone: 100 } });
      await send(A, 'build', { kind, tx: tile.tx, ty: tile.ty }); await sleep(300);
      await dbg(A, { action: 'finishBuilds' }); await sleep(300);
      await zero(); await sleep(200);
      return bldAt(A, tile);
    };
    // 58단계: 말풍선이 한 번 생각(0.25초)만 보일 때도 놓치지 않게 — 화면에서 30ms마다 말풍선을 모아 둠
    await A.evaluate(() => {
      window.__says = [];
      setInterval(() => window.__game.room.state.bots.list.forEach((b) => { if (b.say && window.__says[window.__says.length - 1] !== b.say) window.__says.push(b.say); }), 30);
    });
    const sayHas = async (s, ms = 40000) => {
      await A.evaluate(() => (window.__says = []));
      return waitFor(async () => { const hit = await A.evaluate((s) => window.__says.find((x) => x.includes(s)), s); return hit ? { say: hit } : null; }, ms, 200);
    };

    // 1. 나무가 자리를 막음 → 캐서 치움
    await zero();
    await fresh();
    A.evaluate(() => { window.__node = null; window.__game.room.onMessage('nodeAt', (e) => (window.__node = e.id)); });
    await dbg(A, { action: 'nodeAt', tx: tile.tx, ty: tile.ty, kind: 'tree' }); await sleep(300);
    const nid = await A.evaluate(() => window.__node);
    const s1 = await sayHas('자리 정리 중: ');
    check('나무가 막으면 말풍선 "자리 정리 중: … 캐기"', !!s1 && s1.say.includes('캐기'), s1?.say ?? JSON.stringify(await info(A)));
    const gone = await waitFor(async () => A.evaluate((id) => { const n = window.__game.room.state.resources.get(id); return !n || !n.alive; }, nid), 40000, 300);
    const st1 = await st(A);
    check('나무를 캐서 치움 (자원은 창고로)', !!gone && st1.wood > 0, JSON.stringify(st1));
    await A.screenshot({ path: OUT + 'clear_tree.png' });

    // 2. 잠긴 건물 → 건너뜀
    let b = await setup('wood_wall');
    check('막는 건물 놓음', !!b, JSON.stringify(b));
    await send(A, 'botLock', { id: b.id }); await sleep(300);
    const s2 = await sayHas('잠긴 건물');
    check('🔒 잠긴 건물은 철거하지 않고 건너뜀', !!s2 && !!(await bldAt(A, tile)), s2?.say);
    await send(A, 'botLock', { id: b.id }); await sleep(300);

    // 3. 사람이 창을 연 건물 → 건너뜀
    await fresh(); await zero();
    await send(A, 'usingBld', { id: b.id }); await sleep(200);
    const s3 = await sayHas('사람이 쓰는 중');
    check('창이 열린 건물은 건너뜀', !!s3 && !!(await bldAt(A, tile)), s3?.say ?? JSON.stringify({ b: await bldAt(A, tile), bots: (await info(A)).bots.map((x) => [x.role, x.say, x.task, x.claim, Math.round(x.x), Math.round(x.y)]), tile }));
    await send(A, 'usingBld', { id: '' }); await sleep(200);

    // 4. 설정에서 철거를 끔 → 예전처럼 "막혀서 나중에"
    await cancel();
    await send(A, 'botSet', { allowClear: false }); await sleep(200);
    await fresh(); await dbg(A, { action: 'give', res: { wood: 300, stone: 300 } });
    const s4 = await sayHas('막혀서');
    check('"막힌 건물 철거 허용" 끄면 철거 안 함', !!s4 && !!(await bldAt(A, tile)), s4?.say ?? JSON.stringify({ b: await bldAt(A, tile), bots: (await info(A)).bots.map((x) => [x.role, x.say, x.task, x.claim, Math.round(x.x), Math.round(x.y)]), tile }));
    await send(A, 'botSet', { allowClear: true }); await sleep(200);

    // 5. 철거: 말풍선 → 철거 → 재료 100% 돌려받음 → 그 자리에 지음
    await cancel(); await fresh(); await zero(); await sleep(300);
    const w0 = (await st(A)).wood;
    const s5 = await sayHas('철거');
    check('철거 전 말풍선 "자리 정리 중: 성벽 철거"', !!s5 && s5.say === '자리 정리 중: 성벽 철거', s5?.say);
    await A.screenshot({ path: OUT + 'clear_wall.png' });
    const gone2 = await waitFor(async () => { const x = await bldAt(A, tile); return !x || x.id !== b.id; }, 10000, 100);
    const w1 = (await st(A)).wood;
    check('철거하고 재료 100% 돌려받음 (나무 벽 5)', !!gone2 && w1 - w0 >= 5, `wood ${w0} → ${w1}`);
    await dbg(A, { action: 'give', res: { wood: 200, stone: 200 } });
    const built = await waitFor(async () => { const x = await bldAt(A, tile); return x && x.kind === parts[0].kind ? x : null; }, 40000, 300);
    check('그 자리에 배치도 건물(문)을 지음', !!built, JSON.stringify(await bldAt(A, tile)));

    // 6. 본진 핵심 건물(작업대) → 건너뜀
    b = await setup('workbench');
    console.log('placed', JSON.stringify(b));
    const s6 = await sayHas('본진 핵심 건물');
    check('작업대(본진 핵심)는 철거하지 않고 건너뜀', !!s6 && (await bldAt(A, tile))?.kind === 'workbench', s6?.say ?? JSON.stringify(b));

    // 7. 설정 창에 체크 상자
    await A.keyboard.press('k'); await sleep(500);
    const cb = await A.evaluate(() => { const i = document.querySelector('.bp-set input[data-set="allowClear"]'); return i ? { checked: i.checked, text: i.parentElement.textContent } : null; });
    check('봇 설정에 "막힌 건물 철거 허용" (기본 켜짐)', !!cb && cb.checked && cb.text.includes('막힌 건물 철거 허용'), JSON.stringify(cb));
    await A.evaluate(() => document.querySelector('.bp-set input[data-set="allowClear"]').click()); await sleep(400);
    const off = await A.evaluate(() => window.__game.room.state.bots.allowClear);
    check('체크 해제하면 서버 설정도 꺼짐', off === false, String(off));
    await A.screenshot({ path: OUT + 'clear_setting.png' });
    // 저장
    await dbg(A, { action: 'saveNow' }); await sleep(800);
    const code = await A.evaluate(() => window.__game.room.state.code || window.__game.room.roomId);
    const files = fs.readdirSync(SAVES).filter(f => f.endsWith('.save.json'));
    let saved = null;
    for (const f of files) { let raw = fs.readFileSync(SAVES + '/' + f, 'utf8'); if (raw.startsWith('z1:')) raw = require('zlib').inflateRawSync(Buffer.from(raw.slice(3), 'base64')).toString(); const j = JSON.parse(raw); const s = JSON.stringify(j); if (s.includes('allowClear')) saved = s.match(/"allowClear":(true|false)/)?.[1]; }
    check('설정 저장 (allowClear)', saved === 'false', String(saved) + ' ' + files.join(','));
    check('페이지 에러 없음', errors.length === 0, errors.join(' | '));
  } catch (e) { fails++; console.log('ERROR', e); }
  finally { await browser.close(); server.kill(); }
  console.log(fails ? `FAIL ${fails}` : '모두 통과');
  process.exit(fails ? 1 : 0);
})();
