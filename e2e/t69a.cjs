// 69단계 1: 수호자 보상 장비
//  - 수호자를 잡으면 그 판에 있는 모두가 장비를 받음 (잡은 사람과 멀리 있던 사람 모두) + 금빛 상자 연출
//  - 등급은 맵 난이도: 쉬움·보통 = 희귀, 어려움 = 영웅, 악몽·헬 = 전설
//  - 같은 장비(같은 종류·등급)가 또 나오면 +1강 (최대 +5강, 그 뒤엔 재료로) · 강화하면 능력치가 오름
//  - 장비는 그 판에서만: 새 판이 되면 사라지고 브라우저에도 저장하지 않음
//  - 운영자 [수호자 보상 받기]
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const KEY = 'k' + require('crypto').randomBytes(12).toString('hex');
const PORT = E2E.port(3691), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('t69a');
const D = E2E.ROOT + '/server/dist/shared/src/';
const G = require(D + 'data/guardians.js');
const EQ = require(D + 'data/equipment.js');
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const S = (p, path) => p.evaluate((path) => path.split('.').reduce((o, k) => o?.[k], window.__game.room.state), path);
const mons = (p) => p.evaluate(() => { const o = []; window.__game.room.state.monsters.forEach((m, id) => o.push({ id, kind: m.kind, hp: m.hp, nest: m.nest })); return o; });
const gg = (p) => p.evaluate(() => window.__gg.slice());
const gs = (p) => p.evaluate(() => window.__gs);
async function waitFor(fn, ms = 5000) {
  const end = Date.now() + ms;
  while (Date.now() < end) { const v = await fn(); if (v) return v; await sleep(150); }
  return null;
}
async function admin(p, op, extra = {}) {
  await p.evaluate(() => (window.__ar = null));
  await send(p, 'admin', { op, ...extra });
  await p.waitForFunction((op) => window.__ar && window.__ar.op === op, op, { timeout: 5000 });
  return p.evaluate(() => window.__ar);
}
async function open(browser, url, soft) {
  const p = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  await p.addInitScript((soft) => {
    localStorage.setItem('coop-survival.tutorialDone', '1');
    localStorage.setItem('coop-survival.settings', JSON.stringify({ softScreen: soft }));
    // 예전 판에서 가져가던 장비 (지금은 가져가지 않아야 함)
    localStorage.setItem('coop-survival.gear.v1', JSON.stringify({ eq: [{ b: 'ring', r: 0, s: [['coin', 3]] }], bag: [] }));
  }, soft);
  await p.goto(url);
  await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
  await p.evaluate(() => {
    window.__gg = []; window.__gs = null; window.__ar = null;
    const r = window.__game.room;
    r.onMessage('guardianGear', (e) => window.__gg.push(e));
    r.onMessage('gearState', (e) => (window.__gs = e));
    r.onMessage('adminResult', (e) => (window.__ar = e));
  });
  return p;
}
const allItems = (g) => [...Object.values(g?.eq ?? {}).filter(Boolean), ...(g?.bag ?? [])];

(async () => {
  const server = await E2E.startServer(PORT, { ADMIN_KEY: KEY, DEBUG_COMMANDS: '1' });
  const browser = await chromium.launch();
  const errors = [];
  try {
    // ── 0) 데이터 ──
    check('데이터: 난이도별 등급 (쉬움·보통 희귀 · 어려움 영웅 · 악몽·헬 전설)', EQ.GUARDIAN_GEAR.rarity.easy === 2 && EQ.GUARDIAN_GEAR.rarity.normal === 2 && EQ.GUARDIAN_GEAR.rarity.hard === 3 && EQ.GUARDIAN_GEAR.rarity.nightmare === 4 && EQ.GUARDIAN_GEAR.rarity.hell === 4);
    check('데이터: 최대 +5강 · 장비는 판이 끝나면 사라짐이 기본', EQ.ENHANCE.max === 5 && EQ.GEAR_CARRY_BETWEEN_RUNS === false, `1강 +${EQ.ENHANCE.perLevel * 100}%`);
    check('데이터: 강화 값 계산 (+5강 = 기본 × (1 + 5 × 1강))', EQ.enhancedValue(100, 5) === Math.round(100 * (1 + 5 * EQ.ENHANCE.perLevel)) && EQ.enhancedValue(100, 0) === 100);
    check('데이터: 이름에 +N 표시 · 잘못된 강화는 버림', /^\+3 /.test(EQ.gearName({ b: 'helm', r: 2, s: [['hp', 10]], e: 3 })) && (() => { const { id, ...it } = EQ.makeGear('x', 1, { base: 'ring' }); return EQ.sanitizeGear({ ...it, e: 9 }) === null && EQ.sanitizeGear({ ...it, e: 2 })?.e === 2 && EQ.sanitizeGear(it) && !('e' in EQ.sanitizeGear(it)); })());

    const A = await open(browser, BASE + '?debug=1&quick=1', true);
    A.on('pageerror', e => errors.push(e.message));
    const code = await A.evaluate(() => window.__game.room.roomId);
    const B = await open(browser, `${BASE}?debug=1&quick=1&room=${code}`, false);
    B.on('pageerror', e => errors.push(e.message));
    await send(A, 'chooseClass', { cls: 'warrior' }); await send(B, 'chooseClass', { cls: 'hunter' }); await sleep(700);
    for (const p of [A, B]) { await dbg(p, { action: 'god' }); }
    await dbg(A, { action: 'bots', on: false });
    await sleep(400);
    const g0 = await gs(A);
    check('예전에 브라우저에 저장된 장비는 가져오지 않음 (판마다 새로)', allItems(g0).length === 0, JSON.stringify(g0?.eq));

    // ── 1) 1시 수호자 처치 → 둘 다 받음 ──
    const fi = G.NESTS.findIndex(n => n.guardian === 'frost_guardian');
    const nest = G.NESTS[fi];
    await dbg(A, { action: 'tp', x: nest.x - 200, y: nest.y + 200 }); await sleep(800);
    const g = (await mons(A)).find(m => m.kind === 'frost_guardian' && m.nest >= 0);
    check('1시 둥지에 수호자', !!g);
    if (g) {
      for (let k = 0; k < 6 && (await mons(A)).some(m => m.id === g.id && m.hp > 0); k++) {
        await A.evaluate(([id]) => window.__game.room.send('debug', { action: 'nuke', id, amount: 999999, by: window.__game.room.sessionId }), [g.id]);
        await sleep(500);
      }
    }
    await waitFor(async () => (await gg(A)).length && (await gg(B)).length, 8000);
    const ea = (await gg(A))[0], eb = (await gg(B))[0];
    check('잡은 사람(A)이 보상 장비를 받음 (보통 = 희귀)', !!ea && ea.index === fi && ea.item.r === 2, JSON.stringify(ea));
    check('멀리 있던 사람(B)도 받음', !!eb && eb.index === fi && eb.item.r === 2, JSON.stringify(eb));
    const ga = await gs(A), gb = await gs(B);
    check('A 의 장비 목록에 들어감 (빈 칸이면 바로 장착)', allItems(ga).some(it => it.b === ea?.item.b && it.r === 2) && (!ea?.equipped || ga.eq[EQ.slotOf(ea.item.b)]?.b === ea.item.b));
    check('B 의 장비 목록에도 들어감 · 무기면 자기 직업 무기', allItems(gb).some(it => it.b === eb?.item.b) && (EQ.slotOf(eb.item.b) !== 'weapon' || eb.item.b === 'bow'));
    // 연출: 상자 → 장비 솟아오름 (부드러운 화면 A = 빛 없음, B = 금빛)
    await A.waitForFunction(() => { const el = document.getElementById('gg-reward'); return el && !el.hidden && el.classList.contains('open'); }, null, { timeout: 6000 }).catch(() => {});
    await sleep(1300);
    const popA = await A.evaluate(() => { const el = document.getElementById('gg-reward'); return el && { shown: !el.hidden, open: el.classList.contains('open'), soft: el.classList.contains('soft'), text: el.textContent.replace(/\s+/g, ' ').trim(), chest: !!el.querySelector('.gg-chest .gg-lid'), icon: !!el.querySelector('.gg-item img'), rays: getComputedStyle(el.querySelector('.gg-rays')).display }; });
    check('화면: 상자가 열리며 장비 아이콘 (A)', popA?.shown && popA.open && popA.chest && popA.icon, JSON.stringify(popA));
    check('부드러운 화면이면 반짝이는 빛 없음', popA?.soft && popA.rays === 'none');
    await A.screenshot({ path: OUT + 'reward_soft.png' });
    await B.screenshot({ path: OUT + 'reward_gold.png' });
    await B.waitForFunction(() => { const el = document.getElementById('gg-reward'); return el && !el.hidden && el.classList.contains('open'); }, null, { timeout: 6000 }).catch(() => {});
    await sleep(1300);
    const popB = await B.evaluate(() => { const el = document.getElementById('gg-reward'); return el && { shown: !el.hidden, soft: el.classList.contains('soft'), rays: getComputedStyle(el.querySelector('.gg-rays')).opacity, border: getComputedStyle(el).borderTopColor }; });
    check('부드러운 화면 끔(B): 금빛 빛 · 금빛 테두리', popB?.shown && !popB.soft && Number(popB.rays) > 0.5 && /255, 215, 106/.test(popB.border), JSON.stringify(popB));
    // 빨강 없음: 연출 안의 모든 글자·테두리·배경 색에 빨강 계열(빨강이 크고 초록이 작음)이 없음
    const reds = await B.evaluate(() => {
      const bad = [];
      const isRed = (c) => { const m = c.match(/rgba?\((\d+), (\d+), (\d+)/); return m && +m[1] > 180 && +m[2] < 110 && +m[3] < 110; };
      for (const el of document.querySelectorAll('#gg-reward, #gg-reward *')) {
        const cs = getComputedStyle(el);
        for (const c of [cs.color, cs.borderTopColor, cs.backgroundColor]) if (isRed(c)) bad.push(el.className + ' ' + c);
      }
      return bad;
    });
    check('연출에 빨간색 없음', reds.length === 0, reds.join(' | '));

    // ── 2) 운영자 [수호자 보상 받기] → 같은 장비면 +1강 … +5강 → 재료 ──
    await send(A, 'adminLogin', { key: KEY }); await sleep(400);
    await A.click('#admin-btn').catch(() => {});
    await A.click('[data-tab=boss]').catch(() => {});
    const btns = await A.evaluate(() => [...document.querySelectorAll('[data-op="guardianGear"]')].map(b => b.textContent));
    check('운영자 창에 [수호자 보상 받기] 버튼', btns.some(t => t.includes('수호자 보상 받기')), btns.join(' / '));
    await A.evaluate(() => (window.__gg = []));
    const helmEs = [];
    for (let k = 0; k < 8; k++) {
      const r = await admin(A, 'guardianGear', { b: 'helm' });
      if (!r.ok) { check('운영자 보상 실패', false, r.reason); break; }
      await sleep(120);
    }
    await waitFor(async () => (await gg(A)).length >= 8, 4000);
    const evs = await gg(A);
    for (const e of evs) helmEs.push(e.salvaged ? 'S' : (e.item.e ?? 0));
    check('투구를 계속 받으면 +1강씩 오름', evs.filter(e => e.enhanced).length >= 5 && evs.some(e => e.enhanced && e.item.e === 5), helmEs.join(','));
    check('+5강이 최대 · 그 뒤로는 재료로 바뀜', evs.filter(e => (e.item.e ?? 0) > 5).length === 0 && evs.some(e => e.salvaged && e.salvage && Object.keys(e.salvage).length > 0), helmEs.join(','));
    check('강화 알림 글에 "+5" 이름', evs.some(e => /^\+5 /.test(e.name)), evs.map(e => e.name).slice(-3).join(' / '));
    const ga2 = await gs(A);
    const helm = allItems(ga2).find(it => it.b === 'helm' && it.e === 5);
    check('장비 목록의 투구가 +5강 (가방·장착 중 하나)', !!helm, JSON.stringify(helm));
    if (helm) {
      const main = helm.s[0];
      const want = EQ.enhancedValue(main[1], 5);
      const totals = EQ.gearTotals([helm]);
      check('+5강 능력치 = 기본 × (1 + 5 × 1강)', totals[main[0]] === Math.min(EQ.GEAR_STAT_DEFS[main[0]].cap ?? 1e9, want) && want > main[1], `${main[0]} ${main[1]} → ${want}`);
    }

    // ── 3) 난이도가 높을수록 좋은 장비 ──
    const rOf = async () => { await A.evaluate(() => (window.__gg = [])); await admin(A, 'guardianGear', { b: 'ring' }); await waitFor(async () => (await gg(A)).length, 3000); return (await gg(A))[0]?.item.r; };
    await admin(A, 'setDiff', { d: 'easy' });
    const rEasy = await rOf();
    await admin(A, 'setDiff', { d: 'hard' });
    const rHard = await rOf();
    await admin(A, 'setDiff', { d: 'hell' });
    const rHell = await rOf();
    check('쉬움 희귀 · 어려움 영웅 · 헬 전설', rEasy === 2 && rHard === 3 && rHell === 4, `${rEasy}/${rHard}/${rHell}`);

    // ── 4) 판이 끝나면 사라짐 · 브라우저에 저장 안 함 ──
    const stored = await A.evaluate(() => JSON.parse(localStorage.getItem('coop-survival.gear.v1') ?? 'null'));
    check('브라우저 저장은 건드리지 않음 (예전 것 그대로, 새 장비는 저장 안 함)', !!stored && stored.eq.length === 1 && stored.eq[0].b === 'ring' && stored.eq[0].r === 0, JSON.stringify(stored));
    for (const p of [A, B]) await dbg(p, { action: 'suicide' });
    await waitFor(() => S(A, 'gameOver'), 6000);
    check('전멸 → 판 끝', (await S(A, 'gameOver')) === true);
    const host = await S(A, 'run.host');
    const H = host === (await A.evaluate(() => window.__game.room.sessionId)) ? A : B;
    await send(H, 'overChoice', { go: 'restart' });
    await waitFor(async () => (await S(A, 'gameOver')) === false, 6000);
    await sleep(800);
    const gNew = await gs(A), gNewB = await gs(B);
    check('새 판: 장비가 모두 사라짐 (A·B)', allItems(gNew).length === 0 && allItems(gNewB).length === 0, `${allItems(gNew).length}/${allItems(gNewB).length}`);
    check('화면 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  } catch (e) {
    fails++;
    console.log('❌ 예외', e);
  } finally {
    await browser.close();
    server.kill();
  }
  console.log(fails ? `\n실패 ${fails}` : '\n모두 통과');
  process.exit(fails ? 1 : 0);
})();
