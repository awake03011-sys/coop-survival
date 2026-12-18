// 36단계 8·13: AI 마을 땅에 건설 (AI 건물 바로 위·옆 1칸만 막음) + AI 사냥꾼·전사가 사정거리 안 플레이어·봇·우리 건물을 공격
// 생존(악몽 · 꼬마용 마을)과 모험(펭귄 마을) 모두
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3370), OUT = E2E.outDir('s36');
const T = 32;
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const clean = async (p) => { for (let i = 0; i < 12; i++) { const c = await p.$('#perk-later'); if (c && await c.isVisible()) { await c.click(); await sleep(150); } else break; } await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); }); await sleep(200); };
const hook = (p) => p.evaluate(() => { window.__ri = null; window.__err = []; const r = window.__game.room; r.onMessage('rivalInfo', (e) => (window.__ri = e)); r.onMessage('buildError', (e) => window.__err.push(e.reason)); });
const info = async (p) => { await p.evaluate(() => (window.__ri = null)); await dbg(p, { action: 'rivalInfo' }); await p.waitForFunction(() => window.__ri, null, { timeout: 5000 }); return p.evaluate(() => window.__ri); };
const teamMonsters = (p, team) => p.evaluate((team) => { const out = []; window.__game.room.state.monsters.forEach((m, id) => { if (m.team === team) out.push({ id, kind: m.kind, x: m.x, y: m.y, look: m.look }); }); return out; }, team);
const me = (p) => p.evaluate(() => { const r = window.__game.room; const q = r.state.players.get(r.sessionId); return { x: q.x, y: q.y, hp: q.hp, maxHp: q.maxHp, dead: q.dead }; });
const blds = (p) => p.evaluate(() => { const o = []; window.__game.room.state.buildings.forEach((b, id) => o.push({ id, kind: b.kind, tx: b.tx, ty: b.ty, hp: b.hp, maxHp: b.maxHp })); return o; });
const bot = (p) => p.evaluate(() => { let o = null; window.__game.room.state.bots.list.forEach((b, id) => { o = { id, role: b.role, x: b.x, y: b.y, hp: b.hp, maxHp: b.maxHp, dead: b.dead }; }); return o; });

async function mode(browser, label, url, key) {
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
  const A = await ctx.newPage();
  const errors = [];
  A.on('pageerror', e => errors.push(e.message));
  await A.addInitScript(() => localStorage.setItem('coop-survival.tutorialDone', '1'));
  await A.goto(url);
  await A.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
  await hook(A);
  await send(A, 'chooseClass', { cls: 'builder' }); await sleep(500); await clean(A);
  await dbg(A, { action: 'safeOff' });
  await dbg(A, { action: 'give', res: { wood: 500, stone: 500 } });
  let ri = await info(A);
  const v = ri.find(x => x.key === key) ?? ri[0];
  check(`${label}: AI 마을 있음`, !!v, JSON.stringify(ri.map(x => x.key)));
  if (!v) return ctx.close();
  // 가까이 가서 마을을 불러옴
  await dbg(A, { action: 'god' });
  await dbg(A, { action: 'tp', x: v.cx, y: v.cy + 380 }); await sleep(2500);
  let ms = await teamMonsters(A, v.team);
  const aiB = ms.filter(m => m.kind !== 'rv_ai');
  check(`${label}: 마을이 나타남 (건물·주민)`, aiB.length > 0 && ms.some(m => m.kind === 'rv_ai'), `건물 ${aiB.length} · 주민 ${ms.filter(m => m.kind === 'rv_ai').length}`);

  // ── [8] 건설: AI 건물 바로 옆은 막힘, 2칸 떨어진 AI 땅은 됨 ──
  const occ = new Set(aiB.map(b => `${Math.floor(b.x / T)},${Math.floor(b.y / T)}`));
  const near = (tx, ty, r) => { for (let dx = -r - 1; dx <= r + 1; dx++) for (let dy = -r - 1; dy <= r + 1; dy++) if (occ.has(`${tx + dx},${ty + dy}`)) return true; return false; };
  const hb = aiB[0];
  const htx = Math.floor(hb.x / T), hty = Math.floor(hb.y / T);
  // 바로 옆 칸 (건물 그림이 2칸일 수 있어 가장자리 근처 몇 칸을 시도)
  let adjErr = '';
  for (const [dx, dy] of [[2, 0], [-2, 0], [0, 2], [0, -2], [1, 0], [-1, 0]]) {
    await A.evaluate(() => (window.__err = []));
    const n0 = (await blds(A)).length;
    await send(A, 'build', { kind: 'wood_wall', tx: htx + dx, ty: hty + dy }); await sleep(300);
    const errs = await A.evaluate(() => window.__err);
    if ((await blds(A)).length === n0 && errs.some(e => e.includes('바로 옆'))) { adjErr = errs.join(','); break; }
  }
  check(`${label}: AI 건물 바로 옆은 못 지음 (알림)`, !!adjErr, adjErr);
  // AI 땅 안 (마을 가운데에서 가깝지만 AI 건물과 2칸 넘게 떨어진 곳)
  let spot = null;
  for (let r = 3; r < 14 && !spot; r++) for (let a = 0; a < 16 && !spot; a++) {
    const tx = Math.floor(v.cx / T + Math.cos(a / 16 * Math.PI * 2) * r), ty = Math.floor(v.cy / T + Math.sin(a / 16 * Math.PI * 2) * r);
    if (!near(tx, ty, 1)) spot = { tx, ty };
  }
  await A.evaluate(() => (window.__err = []));
  const nb0 = (await blds(A)).length;
  if (spot) { await dbg(A, { action: 'tp', x: (spot.tx + 0.5) * T, y: (spot.ty + 3.5) * T }); await sleep(300); await send(A, 'build', { kind: 'wood_wall', tx: spot.tx, ty: spot.ty }); await sleep(500); }
  const built = (await blds(A)).find(b => spot && b.tx === spot.tx && b.ty === spot.ty);
  check(`${label}: AI 마을 땅(옆 1칸 밖)에는 지을 수 있음`, !!built && (await blds(A)).length === nb0 + 1, JSON.stringify({ spot, err: await A.evaluate(() => window.__err) }));

  // ── [13] AI 공격: 사냥꾼·전사 사정거리 안 플레이어 ──
  await dbg(A, { action: 'god' }); // 무적 끄기 (토글)
  const hit = {};
  for (const cls of ['hunter', 'warrior']) {
    ms = await teamMonsters(A, v.team);
    const ai = ms.find(m => m.kind === 'rv_ai' && m.look === cls);
    if (!ai) { hit[cls] = 'AI 없음'; continue; }
    await dbg(A, { action: 'heal' });
    const h0 = (await me(A)).maxHp;
    let minHp = h0;
    const end = Date.now() + 8000;
    while (Date.now() < end) {
      const cur = (await teamMonsters(A, v.team)).find(m => m.id === ai.id);
      if (!cur) break;
      // 사냥꾼: 활 사거리 안 (마을 둘레 밖일 수 있게 조금 떨어져서) · 전사: 바로 옆
      const off = cls === 'hunter' ? 200 : 46;
      await dbg(A, { action: 'tp', x: cur.x + off, y: cur.y }); await sleep(450);
      const m = await me(A);
      if (m.dead) { minHp = 0; break; }
      minHp = Math.min(minHp, m.hp);
      if (minHp < h0) break;
    }
    hit[cls] = minHp < h0 ? `${h0}→${minHp}` : '';
    await dbg(A, { action: 'heal' });
  }
  check(`${label}: AI 사냥꾼이 사정거리 안 플레이어를 공격`, !!hit.hunter && hit.hunter !== 'AI 없음', hit.hunter);
  check(`${label}: AI 전사가 사정거리 안 플레이어를 공격`, !!hit.warrior && hit.warrior !== 'AI 없음', hit.warrior);
  await dbg(A, { action: 'god' }); // 다시 무적
  // 플레이어는 멀리, 봇과 우리 건물만 AI 옆에
  await dbg(A, { action: 'botsOwned', n: 1 }); await dbg(A, { action: 'botUnlock' });
  await send(A, 'botRoles', { roles: ['guard'] }); await sleep(1200);
  ms = await teamMonsters(A, v.team);
  const w = ms.find(m => m.kind === 'rv_ai' && m.look === 'warrior') ?? ms.find(m => m.kind === 'rv_ai');
  let b0 = await bot(A);
  let botHit = '';
  if (w && b0) {
    const end = Date.now() + 12000;
    while (Date.now() < end) {
      const cur = (await teamMonsters(A, v.team)).find(m => m.id === w.id) ?? w;
      await dbg(A, { action: 'botGoto', role: 'guard', x: cur.x + 40, y: cur.y, holdMs: 3000, tp: true }); await sleep(600);
      const b = await bot(A);
      if (b && (b.hp < b.maxHp || b.dead)) { botHit = `${b.maxHp}→${b.dead ? '쓰러짐' : b.hp}`; break; }
    }
  }
  check(`${label}: AI 가 사정거리 안 봇을 공격`, !!botHit, botHit || JSON.stringify(b0));
  // 우리 건물: AI 바로 근처(옆 1칸 밖)에 벽 → 맞아서 체력이 줄어듦
  await dbg(A, { action: 'tp', x: v.cx, y: v.cy + 1600 }); await sleep(300);
  let wallHit = '';
  // AI 가 일(채집 등)하러 벽에서 멀어질 때가 있어, 못 맞히면 지금 자리 옆에 다시 놓고 한 번 더 봄 (최대 2번)
  for (let attempt = 0; attempt < 2 && !wallHit; attempt++) {
    const cur = (await teamMonsters(A, v.team)).find(m => m.kind === 'rv_ai' && m.look === 'warrior') ?? (await teamMonsters(A, v.team)).find(m => m.kind === 'rv_ai');
    if (!cur) break;
    const ids0 = new Set((await blds(A)).map(b => b.id));
    for (const [dx, dy] of [[2, 0], [-2, 0], [0, 2], [0, -2], [3, 0], [-3, 0]]) {
      const tx = Math.floor(cur.x / T) + dx, ty = Math.floor(cur.y / T) + dy;
      if (near(tx, ty, 1)) continue;
      await dbg(A, { action: 'putBuilding', kind: 'wood_wall', tx, ty }); await sleep(200);
    }
    const mine = (await blds(A)).filter(b => !ids0.has(b.id));
    const end = Date.now() + 15000;
    while (Date.now() < end && mine.length) {
      await sleep(700);
      const now = await blds(A);
      const dmg = mine.find(b => { const n = now.find(x => x.id === b.id); return !n || n.hp < b.maxHp; });
      if (dmg) { const n = now.find(x => x.id === dmg.id); wallHit = n ? `${dmg.maxHp}→${n.hp}` : '부서짐'; break; }
    }
    if (!wallHit) console.log(`  (진단 ${attempt + 1}) 놓은 벽`, mine.length, 'AI', JSON.stringify(cur), '지금', JSON.stringify((await teamMonsters(A, v.team)).find(m => m.id === cur.id)));
  }
  check(`${label}: AI 가 사정거리 안 우리 건물을 공격`, !!wallHit, wallHit);
  await A.screenshot({ path: `${OUT}/ai_${label}.png` });
  check(`${label}: 페이지 오류 없음`, errors.length === 0, errors.slice(0, 2).join(' | '));
  await ctx.close();
}

(async () => {
  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1' });
  const browser = await chromium.launch();
  try {
    await mode(browser, '생존', `http://localhost:${PORT}/?debug=1&quick=1&diff=nightmare`, null);
    await mode(browser, '모험', `http://localhost:${PORT}/?debug=1&quick=1&adv=1`, 'penguin');
  } finally {
    await browser.close();
  }
  console.log(fails ? `FAILS ${fails}` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
