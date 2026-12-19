// 70단계 8: 내 캐릭터의 공격 사거리 원
//  - 연한 하늘색 반투명 원 (빨강 없음 · 깜빡임 없음) · 내 캐릭터를 따라다님
//  - 근접 = 몸 + 손 닿는 거리 + 몬스터 반지름 · 활 = 활 사거리 (매의 눈 포함) · 빔 = 빔 사거리 · 숨은 화가는 없음
//  - 설정에서 켜기/끄기 (기본 켜짐) · 운영자 [공격 사거리 원 켜기/끄기]
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const KEY = 'k' + require('crypto').randomBytes(12).toString('hex');
const PORT = E2E.port(3707), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('t70g');
const K = require(E2E.ROOT + '/server/dist/shared/src/constants.js');
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const ring = (p) => p.evaluate(() => {
  const s = window.__game.game.scene.getScene('game');
  const rr = s.rangeRing; const g = rr && rr['g'];
  const v = s['localView']?.container;
  return rr ? { r: rr.radius, vis: g.visible, x: g.x, y: g.y, px: v?.x, py: v?.y, depth: g.depth } : null;
});
const errors = [];

(async () => {
  const server = await E2E.startServer(PORT, { ADMIN_KEY: KEY, DEBUG_COMMANDS: '1', NO_NESTS: '1' });
  const browser = await chromium.launch();
  try {
    const p = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
    p.on('pageerror', e => errors.push(e.message));
    await p.addInitScript(() => { localStorage.setItem('coop-survival.tutorialDone', '1'); });
    await p.goto(BASE + '?debug=1&quick=1');
    await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
    await p.waitForSelector('#class-cards .class-card', { timeout: 15000 }); await sleep(300);
    await p.click('#class-cards .class-card[data-cls="warrior"]'); await E2E.confirmPick(p); await sleep(800);
    await dbg(p, { action: 'bots', on: false });
    check('설정: [내 공격 사거리 원] 기본 켜짐', await p.evaluate(() => document.getElementById('set-range').checked));
    let r = await ring(p);
    const melee = K.PLAYER_RADIUS + K.ATTACK_REACH + 14;
    check(`전사(근접): 원 반지름 ${melee} · 보임`, r && r.vis && r.r === melee, JSON.stringify(r));
    check('원이 내 캐릭터를 따라다님', r && Math.abs(r.x - r.px) < 1 && Math.abs(r.y - r.py) < 1);
    await p.screenshot({ path: OUT + 'warrior.png' });
    const C = K.CLASSES;
    check('데이터: 사냥꾼 활 300 · 유니콘 빔 280 · 숨은 화가 공격 없음', C.hunter.bow.range === 300 && C.unicorn.beam.range === 280 && C.painter.noAttack === true);
    // 설정 끄기 → 원 사라짐
    await p.evaluate(() => { const b = document.getElementById('set-range'); b.checked = false; b.dispatchEvent(new Event('change')); });
    await sleep(200);
    r = await ring(p);
    check('설정에서 끄면 원이 사라짐', r && !r.vis && r.r === 0, JSON.stringify(r));
    await p.evaluate(() => { const b = document.getElementById('set-range'); b.checked = true; b.dispatchEvent(new Event('change')); });
    await sleep(200);
    check('다시 켜면 보임', (await ring(p)).vis);
    // 색: 빨강 아님 · 연함
    const col = await p.evaluate(() => { const g = window.__game.game.scene.getScene('game').rangeRing['g']; return g.commandBuffer.filter(v => typeof v === 'number' && v > 255).concat(g.commandBuffer.filter(v => typeof v === 'number' && v > 0 && v < 1)); });
    const rgb = col.find(v => v > 255);
    const alphas = col.filter(v => v < 1);
    const R = (rgb >> 16) & 255, G = (rgb >> 8) & 255, B = rgb & 255;
    check('연한 하늘색 (빨강 아님) · 반투명 (채우기 ≤ 0.1)', B >= R && G >= R && alphas.length > 0 && Math.min(...alphas) <= 0.1, `#${rgb?.toString(16)} · ${alphas.join(',')}`);
    const p2 = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
    p2.on('pageerror', e => errors.push(e.message));
    await p2.addInitScript(() => { localStorage.setItem('coop-survival.tutorialDone', '1'); });
    await p2.goto(BASE + '?debug=1&quick=1');
    await p2.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
    await p2.waitForSelector('#class-cards .class-card', { timeout: 15000 }); await sleep(300);
    await p2.click('#class-cards .class-card[data-cls="hunter"]'); await E2E.confirmPick(p2); await sleep(800);
    r = await ring(p2);
    check('사냥꾼: 원 반지름 = 활 사거리 300', r && r.vis && r.r === 300, JSON.stringify(r));
    await dbg(p2, { action: 'setPerk', id: 'eagle_eye', n: 2 }); await sleep(400);
    r = await ring(p2);
    check('매의 눈 2단계: 300 × 1.3 = 390', r && r.r === 390, JSON.stringify(r));
    await p2.screenshot({ path: OUT + 'hunter.png' });
    // 운영자 버튼 (내 화면 설정)
    await send(p2, 'adminLogin', { key: KEY }); await sleep(600);
    await p2.evaluate(() => document.querySelector('[data-local="rangeRing"]').click()); await sleep(200);
    check('운영자 [공격 사거리 원 켜기/끄기] → 꺼짐', !(await ring(p2)).vis && !(await p2.evaluate(() => document.getElementById('set-range').checked)));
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
