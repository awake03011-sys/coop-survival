// 36단계 3·5·6·7·10·14: 봇 4역할(화살봇) · 호위봇 도발 💢 · 화살봇 원거리 · 전사 가시 함성(X) · 건물 정보 체력 · 배고픔
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3371), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('s36');
const D = E2E.ROOT + '/server/dist/shared/src/data/';
const BOTS = require(D + 'bots.js');
const { HUNGER, hungerMealFill, hungerPerDay } = require(D + 'hunger.js');
const T = 32;
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const clean = async (p) => { for (let i = 0; i < 12; i++) { const c = await p.$('#perk-later'); if (c && await c.isVisible()) { await c.click(); await sleep(150); } else break; } await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); }); await sleep(200); };
const me = (p) => p.evaluate(() => { const r = window.__game.room; const q = r.state.players.get(r.sessionId); return { x: q.x, y: q.y, hp: q.hp, maxHp: q.maxHp, dead: q.dead, hunger: q.hunger }; });
const bots = (p) => p.evaluate(() => { const o = []; window.__game.room.state.bots.list.forEach((b, id) => o.push({ id, role: b.role, x: b.x, y: b.y, hp: b.hp, maxHp: b.maxHp, dead: b.dead, hunger: b.hunger })); return o; });
const mons = (p) => p.evaluate(() => { const o = []; window.__game.room.state.monsters.forEach((m, id) => { if (!m.team) o.push({ id, kind: m.kind, x: m.x, y: m.y, hp: m.hp, maxHp: m.maxHp }); }); return o; });
const vis = (p, sel) => p.evaluate((sel) => { const e = document.querySelector(sel); if (!e || e.hidden) return false; const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; }, sel);
const txt = (p, sel) => p.evaluate((sel) => document.querySelector(sel)?.textContent ?? '', sel);
/** 화면에 보이는 💢 수 */
const angry = (p) => p.evaluate(() => { const g = window.__game.game.scene.getScene('game'); let n = 0; const walk = (list) => { for (const o of list) { if (o.list) { if (o.visible) walk(o.list); } else if (o.type === 'Text' && o.text === '💢' && o.visible) n++; } }; walk(g.children.list); return n; });

(async () => {
  // ── 자동 역할 순서 (공용 계산) ──
  const auto = (h) => BOTS.botRolesFor(h, 4 - h.length).join(',');
  check('자동: 전사 혼자 → 건축·채집·화살', auto(['warrior']) === 'builder,gatherer,archer', auto(['warrior']));
  check('자동: 사냥꾼 혼자 → 건축·채집·호위', auto(['hunter']) === 'builder,gatherer,guard', auto(['hunter']));
  check('자동: 전투 직업 없음 → 호위 먼저, 그다음 화살', auto(['builder']) === 'gatherer,guard,archer' && auto(['gatherer']) === 'builder,guard,archer', auto(['builder']) + ' / ' + auto(['gatherer']));
  check('자동: 전사+사냥꾼 → 건축·채집', auto(['warrior', 'hunter']) === 'builder,gatherer', auto(['warrior', 'hunter']));

  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1' });
  const browser = await chromium.launch();
  const errors = [];
  try {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 } });
    const A = await ctx.newPage();
    A.on('pageerror', e => errors.push(e.message));
    await A.addInitScript(() => localStorage.setItem('coop-survival.tutorialDone', '1'));
    await A.goto(BASE + '?debug=1&quick=1');
    await A.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
    await A.evaluate(() => { window.__sk = []; window.__game.room.onMessage('skill', (e) => window.__sk.push(e)); });
    await send(A, 'chooseClass', { cls: 'warrior' }); await sleep(500); await clean(A);
    await dbg(A, { action: 'safeOff' }); await dbg(A, { action: 'god' });

    // ── [3] 봇 4역할 · 역할 선택 창 ──
    await dbg(A, { action: 'botsOwned', n: 3 }); await dbg(A, { action: 'botUnlock' }); await sleep(1200);
    let bl = await bots(A);
    check('봇 3개 · 전사 혼자면 자동으로 건축·채집·화살', bl.map(b => b.role).sort().join(',') === 'archer,builder,gatherer', bl.map(b => b.role).join(','));
    // 봇 설정(K 창)의 "역할 바꾸기" → 역할 선택 창
    await A.evaluate(() => { const e = document.getElementById('bot-roles'); if (e) e.hidden = true; });
    await A.keyboard.press('k'); await sleep(400);
    await A.click('#bp-panel .bp-roles-btn'); await sleep(300);
    const picker = await vis(A, '#bot-roles');
    const btns = await A.evaluate(() => [...document.querySelectorAll('#bot-roles .br-slot')].map(s => [...s.querySelectorAll('button')].map(b => b.dataset.role).join(',')));
    check('역할 선택 창: 봇마다 4가지 (건축·채집·호위·화살)', picker && btns.length === 3 && btns.every(r => r === 'builder,gatherer,guard,archer'), JSON.stringify(btns));
    // 같은 역할 여러 개: 화살 · 화살 · 호위
    if (picker) {
      await A.click('#bot-roles .br-slot[data-slot="0"] button[data-role="archer"]');
      await A.click('#bot-roles .br-slot[data-slot="1"] button[data-role="archer"]');
      await A.click('#bot-roles .br-slot[data-slot="2"] button[data-role="guard"]');
      await A.click('#bot-roles .br-ok'); await sleep(900);
    }
    bl = await bots(A);
    check('같은 역할 여러 개 가능 (화살 2 · 호위 1)', bl.map(b => b.role).sort().join(',') === 'archer,archer,guard', bl.map(b => b.role).join(','));
    const guard = bl.find(b => b.role === 'guard'), archer = bl.find(b => b.role === 'archer');
    check('[5] 호위봇 체력 3배 (화살봇 대비)', guard && archer && guard.maxHp >= archer.maxHp * 2.9, `${guard?.maxHp} vs ${archer?.maxHp}`);
    check('[14] 봇은 배고픔 없음', bl.every(b => b.hunger === undefined));
    await A.screenshot({ path: OUT + '/bots_roles.png' });

    // ── [5] 호위봇 도발: 플레이어가 더 가까워도 몬스터가 호위봇을 노림 + 💢 ──
    await dbg(A, { action: 'nuke' }); await sleep(300);
    let P = await me(A);
    await dbg(A, { action: 'botGoto', role: 'guard', x: P.x + 150, y: P.y, holdMs: 15000, tp: true });
    await dbg(A, { action: 'botGoto', role: 'archer', x: P.x - 900, y: P.y, holdMs: 15000, tp: true });
    await sleep(500);
    // 플레이어 바로 옆(40px)에 좀비 4마리 — 무적을 끄고, 누가 맞는지 봄 (도발이면 호위봇만 맞음)
    await dbg(A, { action: 'god' }); await dbg(A, { action: 'heal' });
    for (const [dx, dy] of [[40, 0], [0, 40], [0, -40], [-40, 0]]) await dbg(A, { action: 'spawn', kind: 'zombie', dx, dy });
    const pH0 = (await me(A)).hp, gH0 = (await bots(A)).find(b => b.role === 'guard').hp;
    await sleep(3000);
    const pH1 = (await me(A)).hp, gH1 = (await bots(A)).find(b => b.role === 'guard').hp;
    await dbg(A, { action: 'god' }); await dbg(A, { action: 'heal' });
    check('도발: 플레이어 바로 옆 몬스터도 호위봇을 노림 (플레이어는 안 맞음)', gH1 < gH0 && pH1 >= pH0, `호위봇 ${gH0}→${gH1} · 플레이어 ${pH0}→${pH1}`);
    check('호위봇 머리 위 💢', (await angry(A)) >= 1, String(await angry(A)));
    await A.screenshot({ path: OUT + '/bots_taunt.png' });

    // ── [6] 화살봇: 멀리서 쏨 (사거리 안에서 맞히고, 가까이 오면 물러남) ──
    await dbg(A, { action: 'nuke' }); await sleep(300);
    await dbg(A, { action: 'botGoto', role: 'guard', x: P.x + 1600, y: P.y, holdMs: 15000, tp: true });
    await dbg(A, { action: 'tp', x: P.x, y: P.y - 700 }); await sleep(300);
    await dbg(A, { action: 'botGoto', role: 'archer', x: P.x, y: P.y, holdMs: 300, tp: true }); await sleep(400);
    // 화살봇 둘 중 하나를 기준으로 (다른 하나는 멀리)
    await dbg(A, { action: 'spawn', kind: 'zombie', dx: 0, dy: 700 + 300 }); await sleep(200);
    z = (await mons(A))[0];
    const zh0 = z?.hp;
    let shot = '', minD = 9999;
    for (let i = 0; i < 16; i++) {
      await sleep(300);
      const cur = (await mons(A)).find(m => m.id === z?.id);
      const a = (await bots(A)).filter(b => b.role === 'archer');
      if (cur) for (const b of a) minD = Math.min(minD, Math.hypot(cur.x - b.x, cur.y - b.y));
      if (!cur) { shot = '쓰러뜨림'; break; }
      if (cur.hp < zh0) shot = `${zh0}→${cur.hp}`;
    }
    check('화살봇이 멀리서 쏴서 맞힘', !!shot && minD > 80, `${shot} · 가장 가까웠던 거리 ${Math.round(minD)}px`);

    // ── [7] 전사 가시 함성 (61단계: Q 스킬1 · X 는 회오리 베기) ──
    await dbg(A, { action: 'nuke' }); await sleep(300);
    for (const role of ['archer', 'guard']) await dbg(A, { action: 'botGoto', role, x: P.x + 2000, y: P.y + 2000, holdMs: 20000, tp: true });
    await dbg(A, { action: 'tp', x: P.x, y: P.y }); await sleep(300);
    check('X 버튼(폰)·두 번째 스킬 아이콘 보임', await vis(A, '#btn-skill2'), await txt(A, '#btn-skill2'));
    await A.keyboard.press('q'); await sleep(500);
    const sk = await A.evaluate(() => window.__sk.filter(e => e.slot === 1));
    check('Q: 가시 함성 발동 (쿨 15초)', sk.length === 1 && sk[0].skill === 'thorn_roar' && sk[0].cooldownMs === 15000, JSON.stringify(sk));
    check('가시 함성 중 머리 위 💢', (await angry(A)) >= 1);
    // 함성 중에는 받는 피해 -50%
    await dbg(A, { action: 'god' }); await dbg(A, { action: 'heal' });
    let m0 = await me(A);
    await dbg(A, { action: 'hurt', amount: 40 }); await sleep(250);
    let m1 = await me(A);
    const roarLoss = m0.hp - m1.hp;
    await sleep(5200);
    await dbg(A, { action: 'heal' }); await sleep(200);
    m0 = await me(A);
    await dbg(A, { action: 'hurt', amount: 40 }); await sleep(250);
    m1 = await me(A);
    const normalLoss = m0.hp - m1.hp;
    check('함성 중 받는 피해 절반', roarLoss > 0 && roarLoss <= Math.ceil(normalLoss * 0.5) + 1, `함성 중 ${roarLoss} · 평소 ${normalLoss}`);
    await dbg(A, { action: 'heal' }); await dbg(A, { action: 'god' });
    await A.keyboard.press('q'); await sleep(300);
    check('쿨타임 중 다시 누르면 다시 안 나감', (await A.evaluate(() => window.__sk.filter(e => e.slot === 1).length)) === 1);
    // 끌어오기: 함성 반경 안 몬스터가 전사에게 옴 (다음 쿨까지 기다리지 않고 새 판에서 볼 수 있게, 몬스터가 다가오는지만)
    await A.screenshot({ path: OUT + '/thorn_roar.png' });

    // ── [10] 건물 정보: 체력(숫자+막대) · 방어력 · 레벨 ──
    P = await me(A);
    const wtx = Math.floor(P.x / T) + 3, wty = Math.floor(P.y / T);
    await dbg(A, { action: 'putBuilding', kind: 'wood_wall', tx: wtx, ty: wty }); await sleep(300);
    await A.keyboard.press('b'); await sleep(300);
    // 58단계: 가리키기만 해서는 창이 안 뜸 → 그 건물을 고름 (E·클릭과 같음)
    await A.evaluate(([tx, ty]) => { const s = window.__game.game.scene.getScene('game'); s.inspectBuilding(tx, ty); }, [wtx, wty]); await sleep(500);
    const info = await txt(A, '#upgrade-info');
    const bar = await A.evaluate(() => !!document.querySelector('#upgrade-info .bhp-bar span'));
    check('건물 정보: ❤️ 체력 현재/최대 + 막대', /체력 \d+\/\d+/.test(info) && bar, info.slice(0, 120));
    check('건물 정보: 🛡️ 방어력 · ⭐ 레벨', info.includes('방어력') && /레벨 \d+\/\d+/.test(info));
    await A.screenshot({ path: OUT + '/building_hp.png' });
    await A.keyboard.press('Escape'); await sleep(200);

    // ── [14] 배고픔 ──
    await dbg(A, { action: 'hunger', value: 15 }); await sleep(500);
    check('배고픔 20 이하: 체력바 옆 🍙', await vis(A, '#hunger-icon'));
    const note = await A.evaluate(() => { const e = document.getElementById('soft-notice'); return e && !e.hidden ? { t: e.textContent, c: getComputedStyle(e).color, bg: getComputedStyle(e).backgroundColor, anim: getComputedStyle(e).animationName } : null; });
    check('위쪽 노란 알림 "🍙 배가 고파요! 뭔가 먹어요" (빨강·깜박임 없음)', !!note && note.t.includes('배가 고파요! 뭔가 먹어요') && !/rgb\(2[0-5]\d, [0-6]?\d, [0-6]?\d\)/.test(note.bg) && !/blink|flash|pulse/i.test(note.anim || ''), JSON.stringify(note));
    await A.screenshot({ path: OUT + '/hunger_alert.png' });
    // 0: 체력이 천천히 닳지만 1 까지만
    await dbg(A, { action: 'nuke' }); await dbg(A, { action: 'god' }); // 무적 끄기
    await dbg(A, { action: 'heal' }); await dbg(A, { action: 'hunger', value: 0 }); await sleep(200);
    const s0 = await me(A);
    await sleep(HUNGER.starveEveryMs * 2 + 600);
    const s1 = await me(A);
    check('배고픔 0: 체력이 천천히 닳음 (보통: 3초에 1)', s0.hp - s1.hp >= 1 && s0.hp - s1.hp <= 3, `${s0.hp} → ${s1.hp}`);
    await dbg(A, { action: 'hurt', amount: s1.hp - 2 }); await sleep(HUNGER.starveEveryMs * 2 + 600);
    const s2 = await me(A);
    check('배고픔으로는 체력 1 까지만 (죽지 않음)', s2.hp === 1 && !s2.dead, JSON.stringify(s2));
    // 먹으면 참
    await dbg(A, { action: 'give', res: { meal: 3 } }); await sleep(200);
    await send(A, 'eat', {}); await sleep(400);
    const s3 = await me(A);
    check('회복식을 먹으면 배가 참 (37단계: 대략 하루치)', s3.hunger >= hungerMealFill('normal'), `배고픔 ${s3.hunger}`);
    await sleep(400);
    check('배가 차면 🍙 사라짐', !(await vis(A, '#hunger-icon')));
    check('쉬움은 느리게 (하루당 쉬움 < 보통 < 악몽)', hungerPerDay('easy') < hungerPerDay('normal') && hungerPerDay('normal') < hungerPerDay('nightmare'), JSON.stringify(HUNGER.drainMul));
    check('페이지 오류 없음', errors.length === 0, errors.slice(0, 2).join(' | '));
  } finally {
    await browser.close();
  }
  console.log(fails ? `FAILS ${fails}` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
