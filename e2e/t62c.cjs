// 62단계 3: 싸움 봇(호위·화살)이 12시 AI 마을(건물·AI 팀)도 침 — 몹·보스보다 뒤 (우선순위 가장 낮음)
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const crypto = require('crypto');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3393), BASE = `http://localhost:${PORT}/`;
const KEY = 'k' + crypto.randomBytes(12).toString('hex');
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const clean = async (p) => { for (let i = 0; i < 12; i++) { const c = await p.$('#perk-later'); if (c && await c.isVisible()) { await c.click(); await sleep(150); } else break; } await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); for (const id of ['bot-roles']) { const e = document.getElementById(id); if (e) e.hidden = true; } }); await sleep(200); };
const bots = (p) => p.evaluate(() => { const o = []; window.__game.room.state.bots.list.forEach((b, id) => o.push({ id, role: b.role, x: b.x, y: b.y, dead: b.dead })); return o; });
/** 봇이 때린 것 (monsterHit · by = 봇 id) → 맞은 몬스터가 AI 마을(team > 0)인지 */
const botHits = (p) => p.evaluate(() => window.__bh);
const resetHits = (p) => p.evaluate(() => (window.__bh = []));

(async () => {
  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1', ADMIN_KEY: KEY, DAY_SECONDS: '1500', NIGHT_SECONDS: '900' });
  const browser = await chromium.launch();
  const errors = [];
  try {
    const A = await (await browser.newContext({ viewport: { width: 1280, height: 820 } })).newPage();
    A.on('pageerror', e => errors.push(e.message));
    await A.addInitScript(() => localStorage.setItem('coop-survival.tutorialDone', '1'));
    await A.goto(BASE + '?debug=1&quick=1&diff=nightmare');
    await A.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
    await send(A, 'chooseClass', { cls: 'builder' }); await sleep(500); await clean(A);
    await dbg(A, { action: 'god' });
    await A.evaluate(() => {
      window.__bh = []; window.__ar = null;
      const r = window.__game.room;
      r.onMessage('monsterHit', (e) => { if (r.state.bots.list.has(e.by)) { const m = r.state.monsters.get(e.id); window.__bh.push({ by: e.by, id: e.id, team: m ? m.team : -1, kind: m ? m.kind : '' }); } });
      r.onMessage('adminResult', (e) => (window.__ar = e));
    });
    const rivals = await A.evaluate(() => { let n = 0; window.__game.room.state.monsters.forEach((m) => { if (m.team > 0) n++; }); return n; });
    check('악몽: 12시 AI 마을이 있음', rivals > 0, `AI 마을 몬스터 ${rivals}`);
    // 봇 3개: 호위 · 화살 · 화살
    await dbg(A, { action: 'botsOwned', n: 3 }); await dbg(A, { action: 'botUnlock' }); await sleep(1200);
    await send(A, 'botRoles', { roles: ['guard', 'archer', 'archer'] }); await sleep(900); await clean(A);
    const bl = await bots(A);
    check('싸움 봇 3대 (호위 1 · 화살 2)', bl.map(b => b.role).sort().join(',') === 'archer,archer,guard', bl.map(b => b.role).join(','));
    // 운영자 버튼: 나 + 싸움 봇을 AI 마을 앞으로
    await send(A, 'adminLogin', { key: KEY }); await sleep(500);
    await A.evaluate(() => (window.__ar = null));
    await send(A, 'admin', { op: 'rivalFront' });
    await A.waitForFunction(() => window.__ar && window.__ar.op === 'rivalFront', null, { timeout: 4000 });
    const ar = await A.evaluate(() => window.__ar);
    check('운영자 [🏰 나와 싸움 봇을 AI 마을 앞으로]', ar.ok, ar.text || ar.reason);
    // 들판 몹만 치움 (AI 마을은 남김)
    for (const id of await A.evaluate(() => { const o = []; window.__game.room.state.monsters.forEach((m, id) => { if (!m.team) o.push(id); }); return o; })) await dbg(A, { action: 'nuke', id });
    // 1) 몹이 없으면 봇이 AI 마을을 침
    await resetHits(A);
    let h = [];
    for (let i = 0; i < 30; i++) { await sleep(500); h = await botHits(A); if (h.some(x => x.team > 0)) break; }
    const rh = h.filter(x => x.team > 0);
    check('몹이 없으면 싸움 봇이 AI 마을(건물·AI 팀)을 침', rh.length > 0, `봇 타격 ${h.length} · AI 마을 ${rh.length} (${[...new Set(rh.map(x => x.kind))].join(',')})`);
    // 2) 몹이 나타나면 몹 먼저 (AI 마을은 뒤로)
    const P = await A.evaluate(() => { const r = window.__game.room; const q = r.state.players.get(r.sessionId); return { x: q.x, y: q.y }; });
    for (const [dx, dy] of [[60, 60], [-60, 60], [0, 90], [90, 0], [-90, 0]]) await dbg(A, { action: 'spawn', kind: 'zombie', dx, dy, elite: true });
    await sleep(600);
    await resetHits(A);
    await sleep(2500);
    h = await botHits(A);
    const mob = h.filter(x => x.team === 0 && x.kind === 'zombie').length, riv = h.filter(x => x.team > 0).length;
    check('몹이 사거리 안에 있으면 몹 먼저 (AI 마을은 우선순위 가장 낮음)', mob > 0 && mob >= riv * 3, `몹 ${mob} · AI 마을 ${riv} · 나 (${Math.round(P.x)}, ${Math.round(P.y)})`);
    check('화면 오류 없음', errors.length === 0, errors.join(' | '));
  } catch (e) {
    fails++;
    console.log('❌ 예외', e.message);
  } finally {
    await browser.close();
    console.log(fails === 0 ? '모두 통과' : `실패 ${fails}`);
    process.exit(fails ? 1 : 0);
  }
})();
