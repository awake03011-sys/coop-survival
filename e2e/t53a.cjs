// 53단계 1: 채집봇이 창고가 꽉 찬 자원은 안 캠
//   ① 목재가 꽉 참(storageCap) → 채집봇은 나무를 캐지 않고 다른 자원을 캠 (목재는 한도를 넘지 않음)
//   ② 캐는 도중에 그 자원이 꽉 참 → 바로 다른 자원으로 바꿈
//   ③ 모든 자원이 꽉 참 → 창고 근처에서 쉬고 머리 위에 "📦 창고 꽉 참" (말풍선 기본 색 · 빨강 아님) · 들고 있던 짐은 버리지 않음
//   ④ 자리가 나면 다시 일하고, 들고 있던 짐을 넣음
//   ⑤ 사람 플레이어는 꽉 찬 자원도 지금처럼 캘 수 있음 (한도를 넘는 양만 안 들어감)
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3453), OUT = E2E.outDir('s53');
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const RES = ['wood', 'stone', 'ore', 'copper_ore', 'gold_ore', 'crystal_ore'];

(async () => {
  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1', DAY_SECONDS: '1500' });
  const browser = await chromium.launch();
  const errors = [];
  try {
    const A = await (await browser.newContext({ viewport: { width: 1280, height: 820 } })).newPage();
    A.on('pageerror', e => errors.push(e.message));
    await A.addInitScript(() => localStorage.setItem('coop-survival.tutorialDone', '1'));
    await A.goto(`http://localhost:${PORT}/?debug=1&quick=1`);
    await A.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
    await dbg(A, { action: 'safeOff' }); await dbg(A, { action: 'botsOwned', n: 1 }); await dbg(A, { action: 'botUnlock' }); await dbg(A, { action: 'god' });
    await sleep(800);
    await send(A, 'chooseClass', { cls: 'gatherer' }); await sleep(500);
    await A.evaluate(() => { const e = document.getElementById('bot-roles'); if (e) e.hidden = true; for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); });
    // 봇 채집 기록 (by = 봇 id)
    await send(A, 'botRoles', { roles: ['gatherer'] }); await sleep(800);
    await A.evaluate(() => { window.__hv = []; window.__game.room.onMessage('harvest', (e) => window.__hv.push(e)); });
    const st = () => A.evaluate((RES) => {
      const s = window.__game.room.state; let g = null;
      s.bots.list.forEach((b, id) => { if (b.role === 'gatherer') g = { id, x: b.x, y: b.y, task: b.task, say: b.say, carry: b.carry, dead: b.dead }; });
      const stock = {}; for (const r of RES) stock[r] = s[r];
      return { cap: s.storageCap, stock, g, bx: s.bots.bx * 32 + 16, by: s.bots.by * 32 + 16 };
    }, RES);
    await A.waitForFunction(() => { let ok = false; window.__game.room.state.bots.list.forEach((b) => { if (b.role === 'gatherer' && !b.dead) ok = true; }); return ok; }, null, { timeout: 15000 }).catch(() => undefined);
    let s0 = await st();
    check('채집봇 있음', !!s0.g, JSON.stringify(s0.g));
    const cap = s0.cap;
    const setStock = async (want) => { const cur = (await st()).stock; const res = {}; for (const [k, v] of Object.entries(want)) res[k] = v - cur[k]; await dbg(A, { action: 'give', res }); };
    const botHarvests = async (gid, since) => A.evaluate(([gid, since]) => window.__hv.slice(since).filter(e => e.by === gid).map(e => e.resource), [gid, since]);

    // ══ ① 목재 꽉 참 ══
    await setStock({ wood: cap, stone: 0, ore: 0, copper_ore: 0, gold_ore: 0, crystal_ore: 0 });
    let mark = await A.evaluate(() => window.__hv.length);
    await sleep(14000);
    let hv = await botHarvests(s0.g.id, mark);
    let s1 = await st();
    check('① 목재가 꽉 차면 채집봇은 나무를 안 캠', hv.length > 0 && !hv.includes('wood'), `캔 것 ${JSON.stringify([...new Set(hv)])} ×${hv.length}`);
    check('① 목재는 한도를 넘지 않음', s1.stock.wood <= cap, `${s1.stock.wood}/${cap}`);

    // ══ ② 캐는 도중에 꽉 참 → 다른 자원으로 ══
    // 지금 캐는 자원 하나 빼고 모두 꽉 → 그 자원도 꽉 채움 → 남은 자원(돌 또는 광석)으로 바뀜
    const now1 = [...new Set(hv)].pop();
    const other = RES.find(r => r !== 'wood' && r !== now1 && ['stone', 'ore'].includes(r)) || 'stone';
    await setStock({ [now1]: cap, [other]: 0 });
    mark = await A.evaluate(() => window.__hv.length);
    await sleep(12000);
    hv = await botHarvests(s0.g.id, mark);
    const after = hv.slice(Math.min(2, hv.length));
    check(`② 캐던 자원(${now1})이 꽉 차면 바로 다른 자원으로`, after.length > 0 && !after.includes(now1) && !after.includes('wood'), `캔 것 ${JSON.stringify([...new Set(hv)])} ×${hv.length}`);

    // ══ ③ 모두 꽉 참 → 창고 근처에서 쉼 + 표시 ══
    const all = {}; for (const r of RES) all[r] = cap;
    const carry0 = (await st()).g.carry;
    await setStock(all);
    let rest = null;
    for (let i = 0; i < 40; i++) { await sleep(500); const s = await st(); if (s.g.say === '📦 창고 꽉 참') { rest = s; break; } }
    check('③ 모두 꽉 차면 머리 위에 "📦 창고 꽉 참"', !!rest, JSON.stringify((await st()).g));
    mark = await A.evaluate(() => window.__hv.length);
    await sleep(6000);
    const s3 = await st();
    hv = await botHarvests(s0.g.id, mark);
    check('③ 그동안 캐지 않음', hv.length === 0, `${hv.length}`);
    const view = await A.evaluate((gid) => { const v = window.__game.game.scene.getScene('game').botViews.get(gid); return v ? { text: v.speechText, color: v.speech?.style.color, bg: v.speech?.style.backgroundColor } : null; }, s0.g.id);
    check('③ 머리 위 말풍선 "📦 창고 꽉 참" · 빨간색 아님 (기본 노란 말풍선)', view && view.text === '📦 창고 꽉 참' && !/^#?(ff|e[0-9a-f]|d[0-9a-f])[0-4][0-9a-f][0-4][0-9a-f]/i.test(view.bg || '') && !/red/i.test(String(view.color) + view.bg), JSON.stringify(view));
    const drop = await A.evaluate(() => { const s = window.__game.room.state; let best = { x: s.bots.bx * 32 + 16, y: s.bots.by * 32 + 16 }; return best; });
    const dist = Math.hypot(s3.g.x - drop.x, s3.g.y - drop.y);
    // 창고(본진 또는 가까운 창고 건물) 근처 — 본진에서 넉넉히 400px 안
    check('③ 창고 근처에서 쉼', dist < 400, `본진에서 ${Math.round(dist)}px · ${s3.g.task}`);
    await A.screenshot({ path: OUT + 'bot_full.png' });
    const carryFull = s3.g.carry;

    // ══ ④ 자리가 나면 다시 일함 · 짐 넣음 ══
    // 58단계: 봇이 들고 있던 돌(최대 60)을 넣고도 자리가 남게 — 돌 창고를 비움
    await setStock({ stone: 0 });
    let back = null;
    for (let i = 0; i < 40; i++) { await sleep(500); const s = await st(); if (s.g.say !== '📦 창고 꽉 참') { back = s; break; } }
    mark = await A.evaluate(() => window.__hv.length);
    // 54단계: 짐을 넣고 바위까지 걸어가느라 8초를 넘길 때가 있어서 — 캘 때까지 최대 20초
    for (let i = 0; i < 40; i++) { await sleep(500); hv = await botHarvests(s0.g.id, mark); if (hv.length >= 2) break; }
    check('④ 자리가 나면 다시 일함 (꽉 참 표시 사라짐 · 돌을 캠)', !!back && hv.includes('stone') && hv.every(r => r === 'stone'), `${back?.g.task} · ${JSON.stringify([...new Set(hv)])}×${hv.length}`);
    // 58단계: 꽉 차기 직전에 들고 있던 짐보다 줄지 않음 (넣을 자리가 없으니 버리지 않고 들고 쉼)
    check('③ 들고 있던 짐은 버리지 않음 (넣을 자리가 없어도 들고 쉼)', carryFull >= carry0, `carry ${carry0} → ${carryFull}`);

    // ══ ⑤ 사람은 그대로 캘 수 있음 ══
    await setStock({ wood: cap });
    const me = await A.evaluate(() => { const s = window.__game.room.state; const p = s.players.get(window.__game.room.sessionId); let best = null, bd = 1e9; s.resources.forEach((n, id) => { if (n.kind === 'tree' && n.alive) { const d = Math.hypot(n.x - p.x, n.y - p.y); if (d < bd) { bd = d; best = { id, x: n.x, y: n.y }; } } }); return best; });
    await dbg(A, { action: 'tp', x: me.x - 30, y: me.y });
    await sleep(400);
    mark = await A.evaluate(() => window.__hv.length);
    const sid = await A.evaluate(() => window.__game.room.sessionId);
    for (let i = 0; i < 6; i++) { await send(A, 'attack', { ax: 1, ay: 0 }); await sleep(450); }
    hv = await A.evaluate(([since, sid]) => window.__hv.slice(since).filter(e => e.by === sid), [mark, sid]);
    const s5 = await st();
    check('⑤ 사람은 꽉 찬 자원(나무)도 캘 수 있음 · 한도는 그대로', hv.length > 0 && s5.stock.wood <= cap, `${hv.length}번 · 목재 ${s5.stock.wood}/${cap}`);
    check('페이지 오류 없음', errors.length === 0, errors.slice(0, 2).join(' | '));
  } catch (e) {
    fails++; console.log('❌ 예외', e.stack || e.message);
  } finally {
    await browser.close();
    console.log(fails ? `❌ ${fails}개 실패` : '✅ 모두 통과');
    process.exit(fails ? 1 : 0);
  }
})();
