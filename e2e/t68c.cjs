// 68단계 ③: 30일 히든 보스 맞히기 확인 (머리 · 앞발 × 근접 · 원거리 · 스킬)
//   - 머리는 화면 위쪽(카메라 기준)에 그려지고, 서버 판정 자리는 "살아 있는 사람들 가운데에서 위로 250px"
//     → 혼자일 땐 거의 같지만, 여럿이 떨어져 있으면 그림과 판정이 어긋났음.
//     고침: 그려진 머리를 누르면 판정 자리 쪽으로 조준 (기본 공격 · 스킬 모두)
//   - 하늘에 든 앞발은 일부러 안 맞음 → 반투명 + "지금은 안 맞아요" · 땅에 내려온 앞발은 근접 · 원거리 모두 맞음
//   - 근접만 있는 직업이 하늘 머리를 치면 "근접은 안 닿아요 · 별가루를 던져요" 안내
//   - 결과 표 (PR 용): e2e/out/t68c/hit_table.json
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const fs = require('fs');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3683), OUT = E2E.outDir('t68c');
const KEY = 'k' + require('crypto').randomBytes(12).toString('hex');
const errors = [];
const table = [];
const dbg = (p, m) => p.evaluate((m) => window.__game.room.send('debug', m), m);

async function open(browser, name, url, cls) {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  await ctx.addInitScript((name) => { localStorage.setItem('coop-survival.tutorialDone', '1'); localStorage.setItem('coop-survival.name', name); localStorage.setItem('coop-survival.skyHintSeen', '1'); }, name);
  const p = await ctx.newPage();
  p.on('pageerror', e => errors.push(`${name}: ${e.message}`));
  p.on('dialog', (d) => d.accept());
  await p.goto(url);
  await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
  await p.waitForSelector('#class-cards .class-card', { timeout: 15000 }); await sleep(400);
  await p.click(`#class-cards .class-card[data-cls="${cls}"]`); await E2E.confirmPick(p); await sleep(800);
  await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); });
  await dbg(p, { action: 'god' }); await dbg(p, { action: 'bots', on: false });
  return p;
}

// 하늘 용 상태 · 그려진 자리 · 판정 자리 (세상 좌표 + 화면 CSS 좌표)
const S = (p) => p.evaluate(() => {
  const g = window.__game.game.scene.getScene('game');
  const v = g.skyView, r = v.rig, sky = window.__game.room.state.run.sky;
  const cam = g.cameras.main, wv = cam.worldView, cr = g.game.canvas.getBoundingClientRect();
  const sx = cr.width / g.scale.width, sy = cr.height / g.scale.height;
  const toS = (x, y) => ({ x: cr.left + (cam.x + (x - wv.x) * cam.zoom) * sx, y: cr.top + (cam.y + (y - wv.y) * cam.zoom) * sy });
  const me = g.localView.container;
  const head = v.host.monsterPos(sky.head);
  const pb = (s) => { const b = r.paws[s].getBounds(); return { c: toS(b.centerX, b.centerY), alpha: r.paws[s].alpha }; };
  const tag = (k) => { const t = v.noHitTag[k]; return t && t.visible ? t.text : ''; };
  return {
    stage: sky.stage, hp: sky.hp, max: sky.max, pawL: sky.pawLHp, pawR: sky.pawRHp, pawLDown: sky.pawLDown, desc: v.desc,
    me: { x: me.x, y: me.y }, head, drawn: { ...v.headScreen }, headS: toS(v.headScreen.x, v.headScreen.y),
    off: head ? Math.round(Math.hypot(head.x - v.headScreen.x, head.y - v.headScreen.y)) : -1,
    hb: (() => { const b = r.head.getBounds(); const a = toS(b.x, b.y), c = toS(b.right, b.bottom); return { l: Math.round(a.x), t: Math.round(a.y), r: Math.round(c.x), b: Math.round(c.y) }; })(),
    paws: { L: pb('L'), R: pb('R') }, tags: { L: tag('L'), R: tag('R'), head: tag('head') },
  };
});
// 마우스로 그 화면 자리를 누르고 있기 (기본 공격)
async function hold(p, at, ms = 900) {
  await p.mouse.move(at.x, at.y); await sleep(100);
  await p.mouse.move(at.x + 1, at.y); await sleep(100);
  await p.mouse.down(); await sleep(ms); await p.mouse.up(); await sleep(400);
}

(async () => {
  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1', DAY_SECONDS: '1500', NIGHT_SECONDS: '900', ADMIN_KEY: KEY });
  const browser = await chromium.launch();
  const URL = `http://localhost:${PORT}/?debug=1&quick=1`;
  try {
    const A = await open(browser, '사냥꾼', URL, 'hunter');
    await dbg(A, { action: 'nuke' });
    await dbg(A, { action: 'sky', spawn: 1, quick: true, hold: true });
    await A.waitForFunction(() => window.__game.room.state.run.sky.stage === 1 && !!window.__game.game.scene.getScene('game').skyView.rig, null, { timeout: 10000 }).catch(() => {});
    await sleep(300);
    // 등장 중: 머리 "지금은 안 맞아요"
    let s = await S(A);
    check('등장 연출 중: 머리 아래 "지금은 안 맞아요"', s.stage === 1 && s.tags.head === '지금은 안 맞아요', JSON.stringify({ stage: s.stage, tags: s.tags }));
    await A.waitForFunction(() => { const g = window.__game.game.scene.getScene('game'); return window.__game.room.state.run.sky.stage === 2 && g.skyView.desc > 0.99; }, null, { timeout: 25000 }).catch(() => {});
    await sleep(800);
    s = await S(A);
    check('혼자: 그려진 머리와 판정 자리 차이', s.off >= 0, `${s.off}px (판정 반지름 70)`);

    // ① 원거리(사냥꾼 활): 그려진 머리를 누름 → 맞음
    let hp0 = s.hp;
    await hold(A, s.headS);
    s = await S(A);
    const r1 = s.hp < hp0;
    check('① 혼자 · 사냥꾼 활로 그려진 머리를 누름 → 머리 맞음', r1, `${hp0} → ${s.hp}`);
    table.push({ who: '혼자', part: '머리(하늘)', how: '원거리 기본 공격(활)', hit: r1 });

    // ② 하늘에 든 앞발: 반투명 + "지금은 안 맞아요" · 눌러도 안 맞음
    check('② 하늘 앞발: 반투명 + "지금은 안 맞아요"', s.tags.L === '지금은 안 맞아요' && s.tags.R === '지금은 안 맞아요' && s.paws.L.alpha < 0.7 && s.paws.R.alpha < 0.7, JSON.stringify({ tags: s.tags, a: [s.paws.L.alpha, s.paws.R.alpha] }));
    await A.screenshot({ path: OUT + 't68c_sky_nohit.png' });
    const pl0 = s.pawL;
    await hold(A, s.paws.L.c);
    s = await S(A);
    check('② 하늘 앞발을 눌러도 앞발 체력 그대로 (일부러 안 맞음)', s.pawL === pl0, `${pl0} → ${s.pawL}`);
    table.push({ who: '혼자', part: '앞발(하늘)', how: '원거리 기본 공격(활)', hit: s.pawL < pl0 });

    // ③ 스킬(사냥꾼 Q 화살 세례): 그려진 머리 쪽으로 → 맞음
    hp0 = s.hp;
    await A.mouse.move(s.headS.x, s.headS.y); await sleep(150);
    await A.mouse.move(s.headS.x + 1, s.headS.y); await sleep(150);
    await A.keyboard.press('KeyQ'); await sleep(900);
    s = await S(A);
    const r3 = s.hp < hp0;
    check('③ 사냥꾼 스킬(화살 세례)을 그려진 머리 쪽으로 → 맞음', r3, `${hp0} → ${s.hp}`);
    table.push({ who: '혼자', part: '머리(하늘)', how: '스킬 (화살 세례 Q)', hit: r3 });

    // ④ 땅에 내려온 앞발: 원거리 → 맞음
    // 운영자 [보스] 탭: 앞발 하나 내 옆 땅으로
    await A.evaluate(() => { window.__ar = []; window.__game.room.onMessage('adminResult', (e) => window.__ar.push(e)); document.getElementById('settings-modal').hidden = false; });
    await A.fill('#set-admin-key', KEY); await A.click('#set-admin-go'); await sleep(600);
    await A.evaluate(() => { document.getElementById('settings-modal').hidden = true; });
    await A.click('#admin-btn'); await sleep(300);
    await A.click('#admin-panel [data-tab="boss"]'); await sleep(200);
    await A.click('#admin-panel button[data-op="skyPaw"]'); await sleep(700);
    await A.evaluate(() => { document.getElementById('admin-panel').hidden = true; });
    check('운영자 [보스] 탭 [앞발 하나 내 옆 땅으로]', await A.evaluate(() => window.__ar.some(a => a.op === 'skyPaw' && a.ok)), JSON.stringify(await A.evaluate(() => window.__ar.map(a => a.op + ':' + a.ok))));
    s = await S(A);
    check('④ 땅에 내려온 앞발: "안 맞아요" 글자 없음', s.pawLDown && !s.tags.L, JSON.stringify(s.tags));
    const gpos = await A.evaluate(() => { const g = window.__game.game.scene.getScene('game'); const sky = window.__game.room.state.run.sky; const p = g.skyView.host.monsterPos(sky.pawL); const cam = g.cameras.main, wv = cam.worldView, cr = g.game.canvas.getBoundingClientRect(); return p && { x: cr.left + (cam.x + (p.x - wv.x) * cam.zoom) * cr.width / g.scale.width, y: cr.top + (cam.y + (p.y - wv.y) * cam.zoom) * cr.height / g.scale.height }; });
    let pg0 = s.pawL;
    await hold(A, gpos);
    s = await S(A);
    const r4 = s.pawL < pg0;
    check('④ 땅 앞발을 사냥꾼 활로 → 맞음', r4, `${pg0} → ${s.pawL} · 누른 곳 ${JSON.stringify(gpos)} · 머리 그림 상자 ${JSON.stringify(s.hb)}`);
    table.push({ who: '혼자', part: '앞발(땅)', how: '원거리 기본 공격(활)', hit: r4 });

    // ⑤ 근접(전사): 땅 앞발 → 맞음 · 하늘 머리 → 안 닿음(안내)
    const code = await A.evaluate(() => window.__game.room.roomId);
    const B = await open(browser, '전사', `${URL}&room=${code}`, 'warrior');
    const aPos = s.me;
    await dbg(B, { action: 'tp', x: aPos.x - 110 + 60, y: aPos.y });
    await sleep(900);
    let b = await S(B);
    pg0 = b.pawL;
    const gB = await B.evaluate(() => { const g = window.__game.game.scene.getScene('game'); const sky = window.__game.room.state.run.sky; const p = g.skyView.host.monsterPos(sky.pawL); const cam = g.cameras.main, wv = cam.worldView, cr = g.game.canvas.getBoundingClientRect(); return p && { x: cr.left + (cam.x + (p.x - wv.x) * cam.zoom) * cr.width / g.scale.width, y: cr.top + (cam.y + (p.y - wv.y) * cam.zoom) * cr.height / g.scale.height }; });
    await hold(B, gB);
    b = await S(B);
    const r5 = b.pawL < pg0;
    check('⑤ 전사 근접으로 땅 앞발 → 맞음', r5, `${pg0} → ${b.pawL}`);
    table.push({ who: '둘', part: '앞발(땅)', how: '근접 기본 공격(전사)', hit: r5 });
    hp0 = b.hp;
    await hold(B, b.headS);
    b = await S(B);
    check('⑤ 전사 근접으로 하늘 머리 → 안 닿음 (일부러) · "근접은 안 닿아요" 안내', b.hp === hp0 && /근접은 안 닿아요/.test(b.tags.head), `${hp0} → ${b.hp} · ${b.tags.head}`);
    table.push({ who: '둘', part: '머리(하늘)', how: '근접 기본 공격(전사)', hit: b.hp < hp0 });
    await B.screenshot({ path: OUT + 't68c_melee_hint.png' });

    // ⑥ 둘이 떨어져 있으면 판정 자리는 가운데 위 → 그려진 머리(내 화면 가운데 위)와 어긋남. 그래도 누르면 맞음 (조준 고침)
    await dbg(B, { action: 'tp', x: aPos.x + 700, y: aPos.y });
    await sleep(2500); // 머리가 새 가운데로 따라감 (220px/초)
    s = await S(A);
    check('⑥ 둘이 700px 떨어짐: 그려진 머리와 판정 자리가 크게 어긋남', s.off > 150, `${s.off}px`);
    hp0 = s.hp;
    await hold(A, s.headS);
    s = await S(A);
    const r6 = s.hp < hp0;
    check('⑥ 그래도 그려진 머리를 누르면 머리 맞음 (판정 자리로 조준)', r6, `${hp0} → ${s.hp}`);
    table.push({ who: '둘 (700px 떨어짐)', part: '머리(하늘)', how: '원거리 기본 공격(활) — 그려진 머리를 누름', hit: r6 });
  } catch (e) {
    fails++;
    console.log('❌ 예외', e.message);
  } finally {
    fs.writeFileSync(OUT + 'hit_table.json', JSON.stringify(table, null, 1));
    console.log('표', JSON.stringify(table));
    check('페이지 오류 없음', errors.length === 0, errors.join(' | '));
    await browser.close();
    console.log(fails ? `\n실패 ${fails}개` : '\n모두 통과');
    process.exit(fails ? 1 : 0);
  }
})();
