// 70단계 1: 궁극기
//  - 모든 궁극기: 컷인 + 화면 가장자리 금빛 테두리 + 큰 소리 · 쓰는 동안 몸 빛 맥박(1초에 2번 이하 · 금빛) · 발밑 남은 시간 고리 · 끝나면 "궁극기 끝"
//  - 전사 거인의 분노 동안 한 번에 받는 피해 최대 10
//  - 능력 "집중" 쿨타임 감소가 궁극기 쿨타임에도
//  - 운영자 [큰 피해 1번 맞기] · [궁극기 연출 보기]
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const KEY = 'k' + require('crypto').randomBytes(12).toString('hex');
const PORT = E2E.port(3701), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('t70a');
const D = E2E.ROOT + '/server/dist/shared/src/';
const C = require(D + 'data/classes.js');
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const isRed = (c) => { const m = (c.match(/\d+(\.\d+)?/g) || []).map(Number); return m.length >= 3 && m[0] >= 170 && m[1] < 110 && m[2] < 110 && (m[3] === undefined || m[3] > 0.1); };
async function admin(p, op, extra = {}) {
  await p.evaluate(() => (window.__ar = null));
  await send(p, 'admin', { op, ...extra });
  await p.waitForFunction((op) => window.__ar && window.__ar.op === op, op, { timeout: 5000 });
  return p.evaluate(() => window.__ar);
}
const fx = (p) => p.evaluate(() => window.__game.game.scene.getScene('game').ultFxInfo());
const floats = (p) => p.evaluate(() => window.__game.game.scene.getScene('game').children.list.filter(o => o.type === 'Text' && o.visible).map(o => o.text));

(async () => {
  const server = await E2E.startServer(PORT, { ADMIN_KEY: KEY, DEBUG_COMMANDS: '1', NO_NESTS: '1' });
  const browser = await chromium.launch();
  const errors = [];
  try {
    check('데이터: 맥박 한 번 ≥ 500ms (1초에 2번 이하) · 금빛', C.ULT_FX.pulseMs >= 500 && C.ULT_FX.color === 0xffd76a);
    check('데이터: 거인의 분노 hitCap 10', C.CLASSES.warrior.ult.hitCap === 10);
    const p = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
    p.on('pageerror', e => errors.push(e.message));
    await p.addInitScript(() => { localStorage.setItem('coop-survival.tutorialDone', '1'); });
    await p.goto(BASE + '?debug=1&quick=1');
    await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
    await send(p, 'chooseClass', { cls: 'warrior' }); await sleep(700);
    await dbg(p, { action: 'bots', on: false });
    await p.evaluate(() => {
      window.__ar = null; window.__sk = [];
      const r = window.__game.room;
      r.onMessage('adminResult', (e) => (window.__ar = e));
      r.onMessage('skill', (e) => window.__sk.push(e));
      window.__edges = [];
      new MutationObserver(() => { const e = document.getElementById('ult-edge'); if (e) window.__edges.push({ cls: e.className, border: getComputedStyle(e).borderTopColor, shadow: getComputedStyle(e).boxShadow }); }).observe(document.body, { childList: true });
    });
    await send(p, 'adminLogin', { key: KEY }); await sleep(400);
    await dbg(p, { action: 'safeOff' });

    // ── 거인의 분노 전: 큰 피해 그대로 ──
    const h0 = await admin(p, 'bigHit');
    check('평소: 큰 피해 100 은 크게 받음', h0.ok && h0.lost > 10, h0.text);
    await dbg(p, { action: 'heal' }).catch(() => {});
    // ── 궁극기 + 집중 3 (쿨타임 -45%) ──
    await dbg(p, { action: 'setPerk', id: 'focus', n: 3 }); await sleep(200);
    await admin(p, 'ultCharge');
    await send(p, 'ult', { ax: 1, ay: 0 });
    await p.waitForFunction(() => window.__sk.some(e => e.slot === 3), null, { timeout: 4000 }).catch(() => {});
    const ev = await p.evaluate(() => window.__sk.find(e => e.slot === 3));
    const want = Math.round(C.CLASSES.warrior.ult.cooldownMs * (1 - 0.45));
    check('능력 "집중" 3단계 → 궁극기 쿨타임도 -45%', ev && Math.abs(ev.cooldownMs - want) <= 50, `${ev?.cooldownMs} (원래 ${C.CLASSES.warrior.ult.cooldownMs} → ${want})`);
    await sleep(350);
    const edges = await p.evaluate(() => window.__edges);
    const cut = await p.evaluate(() => !!document.querySelector('.ult-cutin'));
    check('쓸 때: 컷인 + 화면 가장자리 금빛 테두리', cut && edges.length > 0 && /255, 2\d\d, 1\d\d/.test(edges[0].border), JSON.stringify(edges[0]));
    check('테두리에 빨강 없음 · 부드러운 화면(기본)이면 연하게', edges.every(e => !isRed(e.border) && !isRed(e.shadow)) && /soft/.test(edges[0].cls));
    let f = await fx(p);
    const mine = f.find(x => x.total >= 19000);
    check('쓰는 동안 몸 빛 + 발밑 고리 (거인의 분노 20초)', !!mine && mine.left > 15000 && mine.tint === 0xffd76a, JSON.stringify(f));
    check('맥박: 한 번(밝아짐+어두워짐) ≥ 500ms → 1초에 2번 이하', mine && mine.pulseMs * 2 >= 500, `${mine?.pulseMs * 2}ms`);
    // 빛이 실제로 밝아졌다 어두워짐
    const al = [];
    for (let i = 0; i < 8; i++) { al.push((await fx(p)).find(x => x.total >= 19000)?.alpha ?? 0); await sleep(150); }
    check('몸 빛이 밝아졌다 어두워짐 (맥박)', Math.max(...al) - Math.min(...al) > 0.05, al.map(a => a.toFixed(2)).join(','));
    await p.screenshot({ path: OUT + 'ult_giant.png' });
    // ── 거인의 분노 동안: 어떤 공격이든 최대 10 ──
    const h1 = await admin(p, 'bigHit');
    check('거인의 분노 동안: 큰 피해 100 → 10 이하', h1.ok && h1.lost <= 10 && h1.lost > 0, h1.text);
    const before = await p.evaluate(() => { const r = window.__game.room; return r.state.players.get(r.sessionId).hp; });
    await dbg(p, { action: 'spawn', kind: 'golem', dx: 30, dy: 0 }); await sleep(2500);
    const after = await p.evaluate(() => { const r = window.__game.room; return r.state.players.get(r.sessionId).hp; });
    check('몬스터에게 맞아도 한 대에 10 이하', before - after <= 10 * 3, `${before} → ${after} (2.5초)`);
    // ── 운영자 [궁극기 연출 보기] → 6초 뒤 "궁극기 끝" ──
    await dbg(p, { action: 'nuke' }).catch(() => {});
    const btn = await p.evaluate(() => !!document.querySelector('[data-local="ultFx"]') && !!document.querySelector('[data-op="bigHit"]'));
    check('운영자 창에 [궁극기 연출 보기] · [큰 피해 1번 맞기]', btn);
    await p.evaluate(() => window.dispatchEvent(new CustomEvent('admin-ult-fx', { detail: 1500 })));
    await sleep(300);
    f = await fx(p);
    check('연출 보기: 고리 1.5초', f.some(x => x.total === 1500));
    let sawEnd = false;
    for (let i = 0; i < 20 && !sawEnd; i++) { await sleep(150); sawEnd = (await floats(p)).some(t => t.includes('궁극기 끝')); }
    check('끝나면 "궁극기 끝" 작은 글자 · 빛 · 고리 사라짐', sawEnd && !(await fx(p)).some(x => x.total === 1500));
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
