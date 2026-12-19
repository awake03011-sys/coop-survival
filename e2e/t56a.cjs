// 56단계: 30일 히든 보스
//   ① 무한 30일째 밤 한가운데 등장 · 10초 전 여우신사 도발 (아래 대화창 · 한 글자씩 · 아무 키로 넘김 · 싸움은 안 멈춤)
//   ② 화면 위 1/3 머리·앞발 (카메라 따라감) · 보스 막대 · 미니맵·도감에 안 나옴
//   ③ 공격 (59단계): 추적 앞발 · 별빛 브레스 · 별똥 비 — 모두 노란 예고 (자세한 판정 · 포효 · 회피는 t59c)
//   ④ 앞발은 내려친 뒤 땅에 남아 때릴 수 있음 · 두 앞발 쓰러짐 → 머리가 내려와 약해짐 (받는 피해 ↑)
//   ⑤ 체력 50% 아래: 브레스 + 앞발 동시에 · 별똥 비가 계속 · 25% 아래 분노
//   ⑥ 이기면: 여우신사 당황 대사 · 환생 포인트 · 칭호 · 기록 (서버) · 같은 판 같은 회차는 한 번만 · 다시 들어와도 칭호
//   ⑦ 운영자 기능을 쓴 판: 보상·기록 없음 · ⑧ 지면: 여우신사 "그러니까…" + 응원 한 줄
//   ⑨ 빨간색 없음 (그림·불꽃·대화창)
//   ⑩ 30일 히든 보스 그림 (57단계): 줄인 그림 · LINEAR · 숨쉬기 · 눈 깜빡임 · 앞발 내려왔다 올라감 · 숨결 불꽃 · 맞으면 하얗게 (0.5초에 한 번) · 폰 반투명
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const fs = require('fs');
const crypto = require('crypto');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3561), OUT = E2E.outDir('t56a');
const KEY = 'k' + crypto.randomBytes(12).toString('hex');
const SD = require(E2E.ROOT + '/server/dist/shared/src/data/skyDragon.js');
const RS = require(E2E.ROOT + '/server/dist/shared/src/data/rebirthScore.js');
const { SKY, FOX_TAUNT } = SD;
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const S = (p, fn) => p.evaluate(fn);
const sky = (p) => p.evaluate(() => { const s = window.__game.room.state.run.sky; return { stage: s.stage, cycle: s.cycle, hp: s.hp, max: s.max, phase: s.phase, head: s.head, pawL: s.pawL, pawR: s.pawR, pawLDown: s.pawLDown, pawRDown: s.pawRDown, weak: s.weak }; });
const info = async (p, m = {}) => { await p.evaluate(() => (window.__si = null)); await dbg(p, { action: 'sky', ...m }); await sleep(250); return p.evaluate(() => window.__si); };
const msgs = (p, t) => p.evaluate((t) => window.__m.filter(m => m.t === t).map(m => ({ ...m.e, at: m.at })), t);
const fox = (p) => p.evaluate(() => { const b = document.getElementById('fox-taunt'); return { shown: !!b && !b.hidden, text: b?.querySelector('.ftaunt-text')?.textContent ?? '', cls: b?.className ?? '' }; });
const waitFor = async (fn, ms = 8000, step = 150) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await sleep(step); } return false; };
const errors = [];

async function open(browser, name, url, storage = {}) {
  const p = await (await browser.newContext({ viewport: { width: 1280, height: 820 } })).newPage();
  p.on('pageerror', e => errors.push(`${name}: ${e.message}`));
  await p.addInitScript(([name, storage]) => {
    if (sessionStorage.getItem('__init')) return;
    sessionStorage.setItem('__init', '1');
    localStorage.setItem('coop-survival.tutorialDone', '1');
    localStorage.setItem('coop-survival.name', name);
    for (const [k, v] of Object.entries(storage)) localStorage.setItem(k, v);
  }, [name, storage]);
  await p.goto(url);
  await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
  await p.evaluate(() => {
    window.__m = []; window.__si = null;
    const r = window.__game.room;
    for (const t of ['skyFox', 'skyArrive', 'skyFight', 'skyCast', 'skyPaw', 'skyLift', 'skyPawDown', 'skyWeak', 'skyPhase', 'skyMeteor', 'skyDown', 'skyWin', 'skyRecord', 'rebirthReward', 'notice', 'adminResult'])
      r.onMessage(t, (e) => window.__m.push({ t, e, at: performance.now() }));
    r.onMessage('skyInfo', (e) => (window.__si = e));
  });
  await send(p, 'chooseClass', { cls: 'warrior' }); await sleep(400);
  await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); });
  await dbg(p, { action: 'god' });
  return p;
}
const keep = (p) => p.evaluate(() => Object.fromEntries(Object.keys(localStorage).map((k) => [k, localStorage.getItem(k)])));

(async () => {
  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1', DAY_SECONDS: '1500', NIGHT_SECONDS: '900', ADMIN_KEY: KEY });
  const browser = await chromium.launch();
  const URL = `http://localhost:${PORT}/?debug=1&quick=1`;
  try {
    check('30일마다 (29일 0 · 30일 1 · 59일 0 · 60일 2)', SD.skyCycle(29) === 0 && SD.skyCycle(30) === 1 && SD.skyCycle(59) === 0 && SD.skyCycle(60) === 2);
    check('세기: 최종 보스의 5배 (혼자 2배, 60단계) · 회차마다 강해짐', SKY.hpMul.team === 5 && SKY.hpMul.solo === 2 && SD.skyHp(1, 1, 2) > SD.skyHp(1, 1, 1) && SD.skyHp(3, 1, 1) > SD.skyHp(1, 1, 1));
    check('대사 모음 (도발 3 · 이김 · 짐 · 응원)', FOX_TAUNT.intro.length === 3 && FOX_TAUNT.intro.every(l => l.includes('훗')) && FOX_TAUNT.win[0].includes('이번만') && FOX_TAUNT.lose[0].includes('그러니까') && FOX_TAUNT.cheer.length >= 1);

    const A = await open(browser, '용사냥', URL);
    const pidA = (await keep(A))['coop-survival.pid'];
    // 최종 보스 클리어 → 무한 생존 → 30일째 밤
    await dbg(A, { action: 'setDay', day: 15 }); await sleep(300);
    await dbg(A, { action: 'clearGame' }); await sleep(1200);
    await send(A, 'endlessChoice', { go: true }); await sleep(1000);
    await dbg(A, { action: 'endlessDay', n: 30 }); await sleep(300);
    await dbg(A, { action: 'skipPhase' }); await sleep(900);
    check('무한 30일째 밤', (await S(A, () => window.__game.room.state.phase)) === 'night' && (await S(A, () => window.__game.room.state.day - window.__game.room.state.endlessFrom)) === 30);
    const half = 900_000 * (1 - SKY.atNightFrac);
    // ① 한가운데 12초 전: 아직 아무것도 없음
    await dbg(A, { action: 'skipPhase', ms: half + 12_000 }); await sleep(600);
    check('① 한가운데 12초 전: 도발·등장 없음', (await msgs(A, 'skyFox')).length === 0 && (await sky(A)).stage === 0);
    await dbg(A, { action: 'skipPhase', ms: half + SKY.foxLeadMs - 200 });
    await waitFor(async () => (await msgs(A, 'skyFox')).length > 0, 3000);
    const fx = await msgs(A, 'skyFox');
    check('① 10초 전 여우신사 도발 (서버가 고른 줄)', fx.length === 1 && fx[0].kind === 'intro' && fx[0].line >= 0 && fx[0].line < 3, JSON.stringify(fx));
    check('① 아직 용은 없음', (await sky(A)).stage === 0);
    await sleep(500);
    const f1 = await fox(A);
    const line = FOX_TAUNT.intro[fx[0].line];
    check('① 아래 대화창 · 한 글자씩 (아직 다 안 나옴)', f1.shown && f1.text.length > 0 && f1.text.length < [...line].length && line.startsWith(f1.text), JSON.stringify(f1));
    check('① 나비넥타이 + "훗"', f1.cls.includes('smug'));
    const boxTop = await A.evaluate(() => document.getElementById('fox-taunt').getBoundingClientRect().top);
    check('① 화면 아래쪽', boxTop > 820 * 0.5, `top ${boxTop}`);
    await A.screenshot({ path: OUT + 'fox_intro.png' });
    const pl0 = await S(A, () => window.__game.room.state.phaseLeft);
    await A.keyboard.press('x'); await sleep(150);
    const f2 = await fox(A);
    check('① 아무 키 → 글자 한꺼번에', f2.shown && f2.text === line, JSON.stringify(f2));
    await A.keyboard.press('x'); await sleep(600);
    check('① 한 번 더 → 닫힘', !(await fox(A)).shown);
    check('① 싸움(시간)은 멈추지 않음', (await S(A, () => window.__game.room.state.phaseLeft)) < pl0 - 300);

    // 한가운데: 등장
    await dbg(A, { action: 'skipPhase', ms: half - 100 });
    // 62단계: 소용돌이(3.2초) 뒤 무대에서 등장
    await waitFor(async () => (await sky(A)).stage > 0, 7000);
    let s = await sky(A);
    const arr = await msgs(A, 'skyArrive');
    check('① 밤 한가운데 등장 (1회차)', s.stage === 1 && s.cycle === 1 && arr.length === 1 && arr[0].introMs === SKY.introMs, JSON.stringify({ s, arr }));
    const diffHp = 1; // 보통
    check('세기: 체력 = skyHp(1명)', s.max === Math.round(SD.skyHp(1, diffHp, 1)), `${s.max} vs ${SD.skyHp(1, diffHp, 1)}`);
    await sleep(1800);
    await A.screenshot({ path: OUT + 'sky_intro.png' });
    let si = await info(A, { hold: true });
    check('등장하는 동안 머리는 안 맞음', si.stage === 1);
    await waitFor(async () => (await sky(A)).stage === 2, 6000);
    check('연출 끝 → 싸움 시작 (skyFight)', (await sky(A)).stage === 2 && (await msgs(A, 'skyFight')).length === 1);
    await sleep(1200);
    // ② 화면 위 1/3
    const view = await A.evaluate(() => {
      const g = window.__game.game.scene.getScene('game');
      const v = g.skyView, cam = g.cameras.main.worldView;
      return { shown: v.shown, y: (v.head.root.y - cam.y) / cam.height, x: (v.head.root.x - cam.x) / cam.width, mons: [...window.__game.room.state.monsters.values()].filter(m => m.kind.startsWith('sky_')).length };
    });
    check('② 머리가 화면 위쪽 1/3 · 가운데', view.shown && view.y < 0.34 && view.x > 0.3 && view.x < 0.7, JSON.stringify(view));
    const bb = await A.evaluate(() => document.getElementById('boss-bar')?.textContent ?? '');
    check('② 보스 막대에 "별빛 용"', bb.includes(SKY.name), bb);
    const fillBg = await A.evaluate(() => getComputedStyle(document.getElementById('boss-fill')).backgroundImage);
    const rgb = [...fillBg.matchAll(/rgba?\((\d+), (\d+), (\d+)/g)].map(m => [+m[1], +m[2], +m[3]]);
    check('② 보스 막대도 빨강 없음 (보라·파랑·금색)', rgb.length > 0 && rgb.every(([r, g, b]) => !(r >= 170 && g < 110 && b < 110)), fillBg);
    check('② 용 몸은 몬스터 목록 안에 (서버 몸 1개 · 머리만)', view.mons === 1, String(view.mons));
    // 카메라 따라감: 걸어도 위쪽 1/3
    await A.keyboard.down('ArrowRight'); await sleep(1200); await A.keyboard.up('ArrowRight'); await sleep(300);
    const view2 = await A.evaluate(() => { const g = window.__game.game.scene.getScene('game'); const cam = g.cameras.main.worldView; return (g.skyView.head.root.y - cam.y) / cam.height; });
    check('② 움직여도 화면 위에 붙어 있음', view2 < 0.34, String(view2));
    await A.screenshot({ path: OUT + 'sky_fight.png' });
    // ⑩ 그림
    const art = await A.evaluate(() => {
      const g = window.__game.game.scene.getScene('game'); const v = g.skyView, cam = g.cameras.main.worldView;
      const tex = {};
      for (const k of ['boss30_head', 'boss30_paw_left', 'boss30_paw_right', 'boss30_breath']) { const t = g.textures.exists(k) ? g.textures.get(k) : null; tex[k] = t ? { w: t.source[0].width, f: t.source[0].scaleMode } : null; }
      const r = v.head.root;
      return { art: v.rig?.art, tex, linear: Phaser.Textures.FilterMode.LINEAR, rail: (r.y + 768 * r.scaleX - cam.y) / cam.height, face: (v.headScreen.y - cam.y) / cam.height, top: (r.y - cam.y) / cam.height, lids: v.rig?.lids.length };
    });
    check('⑩ 그림 파일로 그림 (코드 실루엣 아님)', art.art === true && art.lids === 2, JSON.stringify(art));
    check('⑩ 그림 4장 · 줄여 넣음 (머리 610px 이하) · 부드럽게(LINEAR)', Object.values(art.tex).every(t => t && t.f === art.linear) && art.tex.boss30_head.w <= 610 && art.tex.boss30_breath.w <= 300, JSON.stringify(art.tex));
    check('⑩ 그림 위쪽은 화면 위 가장자리 · 몸 아래 가로선은 화면 위쪽 (1/4~2/5)', art.top >= 0 && art.top < 0.15 && art.rail > 0.25 && art.rail < 0.42, `top ${art.top.toFixed(3)} rail ${art.rail.toFixed(3)}`);
    const br = await A.evaluate(() => new Promise(res => { const v = window.__game.game.scene.getScene('game').skyView; const ys = []; const t0 = performance.now(); const tick = () => { ys.push(v.rig.headInner.y); if (performance.now() - t0 < 1700) requestAnimationFrame(tick); else res({ min: Math.min(...ys), max: Math.max(...ys) }); }; tick(); }));
    check('⑩ 머리가 숨 쉬듯 위아래로 살짝', br.max - br.min > 8 && Math.max(Math.abs(br.min), Math.abs(br.max)) <= 14.01, JSON.stringify(br));
    const blinked = await A.evaluate(() => new Promise(res => { const v = window.__game.game.scene.getScene('game').skyView; const t0 = performance.now(); const tick = () => { if (v.rig.lids.some(l => l.scaleY > 0.5)) return res(Math.round(performance.now() - t0)); if (performance.now() - t0 < 8000) requestAnimationFrame(tick); else res(-1); }; tick(); }));
    check('⑩ 눈이 가끔 깜빡임 (반투명 눈꺼풀)', blinked >= 0, `${blinked}ms`);
    // 폰: 평소 반투명
    await A.evaluate(() => document.body.classList.add('touch')); await sleep(1500);
    const phA = await A.evaluate(() => window.__game.game.scene.getScene('game').skyView.head.root.alpha);
    await A.evaluate(() => document.body.classList.remove('touch')); await sleep(800);
    check('⑩ 폰: 평소 반투명 (약 50%)', Math.abs(phA - 0.5) < 0.06, phA.toFixed(2));

    // ③ 공격 4가지 (59단계: 추적 앞발 · 별빛 브레스 · 별똥 비 · 별의 포효 — 자세한 건 t59c)
    const castOf = async (p) => { const n0 = (await msgs(A, 'skyCast')).length; await info(A, { cast: p }); await sleep(300); return (await msgs(A, 'skyCast')).slice(n0); };
    let c = await castOf('breath');
    const br0 = c.find(e => e.p === 'breath');
    check('③ 별빛 브레스: 0.8초 노란 예고 · 틈 없는 굵은 광선', br0 && br0.warnMs === SKY.breath.warnMs && br0.width === SKY.breath.width && br0.tilts.length === 1, JSON.stringify(br0));
    // 광선이 지나가는 동안 숨결 그림 (입 + 광선) — 페이지 안에서 매 프레임 기록
    await A.evaluate(() => { const v = window.__game.game.scene.getScene('game').skyView; const r = window.__fb = { pool: 0, mouth: false, key: '' }; const t0 = performance.now(); const tick = () => { const vis = v.breathPool.filter(b => b.visible); r.pool = Math.max(r.pool, vis.length); r.mouth = r.mouth || !!v.rig.mouthBreath?.visible; if (vis[0]) r.key = vis[0].texture.key; if (performance.now() - t0 < 2600) requestAnimationFrame(tick); }; tick(); });
    await sleep(400);
    await A.screenshot({ path: OUT + 'warn_breath.png' });
    await sleep(1000);
    await A.screenshot({ path: OUT + 'breath.png' });
    await sleep(1400);
    const fb = await A.evaluate(() => window.__fb);
    check('⑩ 브레스: 숨결 그림을 늘여서 (입 + 광선)', fb.pool >= 1 && fb.mouth && fb.key === 'boss30_breath', JSON.stringify(fb));
    c = await castOf('meteor');
    const me = c.find(e => e.p === 'meteor');
    check('③ 별똥 비: 0.7초 전 떨어질 자리 원', me && me.warnMs === SKY.meteor.warnMs && me.spots.length >= SKY.meteor.count && me.r === SKY.meteor.radius, JSON.stringify(me));
    await sleep(300);
    await A.screenshot({ path: OUT + 'warn_meteor.png' });
    await waitFor(async () => (await msgs(A, 'skyMeteor')).length > 0, 3000);
    const mt = await msgs(A, 'skyMeteor');
    check('③ 예고 0.7초 뒤 떨어짐', mt.length === 1 && Math.abs(mt[0].at - c[0].at - SKY.meteor.warnMs) < 400, mt[0] ? String(Math.round(mt[0].at - c[0].at)) : '');
    await sleep(1000);
    // 추적 앞발: 양발 번갈아 4~6번
    const hits0 = (await info(A)).hits;
    c = await castOf('paws');
    await sleep(400);
    const wind = await A.evaluate(() => window.__game.game.scene.getScene('game').skyView.pawAnim.L.wind);
    check('⑩ 따라오는 동안 앞발이 살짝 들림', wind > 0.1, wind.toFixed(2));
    // 마지막 앞발까지 내려찍을 때까지 (마지막 두 발은 4.5초만 땅에 남으니 바로 확인)
    await waitFor(async () => { const n = (await msgs(A, 'skyPaw')).length; return n >= 4 && n === (await msgs(A, 'skyCast')).filter(e => e.p === 'track').length; }, 12000);
    await sleep(800);
    const tk = (await msgs(A, 'skyCast')).filter(e => e.p === 'track');
    const pc = (await msgs(A, 'skyCast')).filter(e => e.p === 'paw');
    const pw = await msgs(A, 'skyPaw');
    check('③ 추적 앞발: 양발 번갈아 4번 이상 · 노란 원 0.5초', tk.length >= 4 && pc.length === tk.length && pw.length === tk.length && tk.every((e, i) => e.side === (i % 2 ? 'R' : 'L')) && pc.every(e => e.warnMs === SKY.paws.lockMs && e.rings.length === 2), JSON.stringify(tk.map(e => e.side)));
    check('③ 따라오기 1초 + 예고 0.5초 뒤 내려찍기', Math.abs(pw[0].at - tk[0].at - SKY.paws.trackMs - SKY.paws.lockMs) < 450, String(Math.round(pw[0].at - tk[0].at)));
    si = await info(A);
    check('③ 가만히 있으면 맞음 (무적이라 숫자만)', si.hits > hits0, `hits ${hits0} → ${si.hits}`);
    s = await sky(A);
    check('④ 앞발이 땅에 남음 (때릴 수 있는 몸)', s.pawLDown && s.pawRDown && s.pawL && s.pawR && si.paws.L.ground && si.paws.R.ground, JSON.stringify(s));
    const pg = await A.evaluate(() => { const v = window.__game.game.scene.getScene('game').skyView; return ['L', 'R'].map(sd => ({ drop: v.pawAnim[sd].drop, sky: v.rig.paws[sd].visible, ground: !!v.groundPaw[sd], side: +v.rig.headSides[sd].alpha.toFixed(2) })); });
    await A.screenshot({ path: OUT + 'paws_ground.png' });
    check('⑩ 앞발 그림이 아래로 내려옴 (하늘 앞발 숨김 · 땅의 앞발 · 머리 옆 가장자리 부드럽게)', pg.every(p => p.drop > 0.95 && !p.sky && p.ground && p.side < 0.05), JSON.stringify(pg));
    // ④ 머리 받는 피해: 하늘에서는 절반
    let hp0 = (await info(A)).hp;
    await dbg(A, { action: 'nuke', id: s.head, amount: 1000 }); await sleep(300);
    let hp1 = (await info(A)).hp;
    check('④ 하늘의 머리는 피해 절반', hp0 - hp1 === Math.round(1000 * SKY.skyTakeMul), `${hp0 - hp1}`);
    // ⑩ 맞으면 하얗게 살짝 (0.5초에 한 번까지)
    const fl1 = await A.evaluate((id) => { const v = window.__game.game.scene.getScene('game').skyView; const f = v.rig.headFlash; return { at: v.flashAt.get(id), tint: f.tintTopLeft, fill: f.tintFill, blend: f.blendMode }; }, s.head);
    await dbg(A, { action: 'nuke', id: s.head, amount: 10 });
    const flA = await A.evaluate(() => new Promise(res => { const f = window.__game.game.scene.getScene('game').skyView.rig.headFlash; let mx = 0; const t0 = performance.now(); const tick = () => { mx = Math.max(mx, f.alpha); if (performance.now() - t0 < 1200) requestAnimationFrame(tick); else res(mx); }; tick(); }));
    const fl2a = await A.evaluate((id) => window.__game.game.scene.getScene('game').skyView.flashAt.get(id), s.head);
    check('⑩ 머리 맞으면 하얗게 살짝 빛남 (빨강 아님)', typeof fl1.at === 'number' && fl1.tint === 0xffffff && fl1.fill && flA > 0.1 && flA <= 0.35, JSON.stringify({ ...fl1, flA }));
    await dbg(A, { action: 'nuke', id: s.head, amount: 10 }); await sleep(180);
    const fl3 = await A.evaluate((id) => window.__game.game.scene.getScene('game').skyView.flashAt.get(id), s.head);
    await dbg(A, { action: 'nuke', id: s.head, amount: 10 }); await sleep(180);
    const fl4 = await A.evaluate((id) => window.__game.game.scene.getScene('game').skyView.flashAt.get(id), s.head);
    // 테스트 브라우저가 느려 두 번째 맞음이 0.5초 뒤에 닿을 수도 있음 → 그때는 간격만 봄
    check('⑩ 빛남은 0.5초에 한 번까지 (1초에 2번 이하)', fl3 > fl2a && (fl4 === fl3 || fl4 - fl3 >= 500), `${fl2a} → ${fl3} → ${fl4}`);
    // 앞발이 올라감 (붙잡기 전에)
    await waitFor(async () => { const k = await sky(A); return !k.pawLDown && !k.pawRDown; }, 9000);
    await sleep(900);
    const up = await A.evaluate(() => { const v = window.__game.game.scene.getScene('game').skyView; return ['L', 'R'].map(sd => ({ drop: +v.pawAnim[sd].drop.toFixed(2), sky: v.rig.paws[sd].visible, ground: !!v.groundPaw[sd], side: +v.rig.headSides[sd].alpha.toFixed(2) })); });
    check('⑩ 들어 올리면 앞발 그림이 다시 위로', (await msgs(A, 'skyLift')).length > 0 && up.every(p => p.drop < 0.1 && p.sky && !p.ground && p.side > 0.9), JSON.stringify(up));
    // 두 앞발 쓰러뜨림 → 약해짐 (땅에 4.5초만 남아서 테스트는 붙잡아 둠)
    await info(A, { ground: 'L', x: si.paws.L.x, y: si.paws.L.y });
    await info(A, { ground: 'R', x: si.paws.R.x, y: si.paws.R.y });
    s = await sky(A);
    await dbg(A, { action: 'nuke', id: s.pawL, amount: 999999 }); await sleep(300);
    check('④ 한 앞발만 쓰러지면 아직', !(await sky(A)).weak && (await msgs(A, 'skyPawDown')).length === 1);
    await dbg(A, { action: 'nuke', id: s.pawR, amount: 999999 }); await sleep(400);
    s = await sky(A);
    check('④ 두 앞발 쓰러짐 → 머리가 내려와 약해짐', s.weak && (await msgs(A, 'skyWeak')).length === 1);
    hp0 = (await info(A)).hp;
    await dbg(A, { action: 'nuke', id: s.head, amount: 1000 }); await sleep(300);
    hp1 = (await info(A)).hp;
    check('④ 약해진 머리는 피해 2배', hp0 - hp1 === Math.round(1000 * SKY.weakTakeMul), `${hp0 - hp1}`);
    await sleep(1200);
    const weakView = await A.evaluate(() => { const g = window.__game.game.scene.getScene('game'); const cam = g.cameras.main.worldView; return (g.skyView.headScreen.y - cam.y) / cam.height; });
    check('④ 약해지면 머리가 화면 아래로 내려옴', weakView > art.face + 0.1, `${weakView.toFixed(3)} (하늘 ${art.face.toFixed(3)})`);
    const wm = await A.evaluate(() => { const v = window.__game.game.scene.getScene('game').skyView; return { mask: !!v.rig.head.mask, lid: v.rig.lids[0].scaleY }; });
    check('⑩ 약해지면 얼굴 둘레만 부드럽게 · 눈 반쯤 감음', wm.mask && wm.lid > 0.3, JSON.stringify(wm));
    await A.screenshot({ path: OUT + 'sky_weak.png' });
    // 약해진 동안 공격 없음
    const n0 = (await msgs(A, 'skyCast')).length;
    await info(A, { hold: false }); await sleep(2500);
    // 63단계 안정화: 테스트 브라우저가 느리면 여기까지 오는 사이 약해짐(8초)이 끝나 공격이 다시 시작됨 → 약해진 동안 온 것만 셈
    const weakAt = (await msgs(A, 'skyWeak'))[0].at;
    const castW = (await msgs(A, 'skyCast')).slice(n0).filter(c => c.at < weakAt + SKY.weakMs);
    check('④ 약해진 동안 공격 안 함', castW.length === 0, JSON.stringify({ casts: castW.map(c => c.p), weak: (await sky(A)).weak }));

    // ⑤ 50% 아래: 빨라짐 · 섞임
    await info(A, { frac: 0.4 }); await sleep(300);
    check('⑤ 50% 아래 → 2단계 알림', (await sky(A)).phase === 1 && (await msgs(A, 'skyPhase')).some(e => e.phase === 1 && e.name === SKY.phases[1].name));
    const mixed = await waitFor(async () => { const cs = (await info(A)).casts; return (cs.mix ?? 0) > 0 && (cs.rain ?? 0) > 0; }, 40000, 800);
    si = await info(A);
    check('⑤ 브레스 + 앞발 동시에 · 별똥 비가 계속', mixed, JSON.stringify(si.casts));
    await info(A, { frac: 0.2, hold: true }); await sleep(300);
    check('⑤ 25% 아래 → 분노 (금빛 눈)', (await sky(A)).phase === 2 && (await msgs(A, 'skyPhase')).some(e => e.phase === 2 && e.rage === true));
    await A.screenshot({ path: OUT + 'sky_phase3.png' });

    // ⑥ 이김
    await sleep(6000); // 남은 공격 끝
    await A.evaluate(() => (window.__m = window.__m.filter(m => m.t !== 'skyFox')));
    await info(A, { frac: 0.0005 });
    s = await sky(A);
    await dbg(A, { action: 'nuke', id: s.head, amount: 999999 });
    await waitFor(async () => (await msgs(A, 'skyRecord')).length > 0, 6000);
    s = await sky(A);
    check('⑥ 이김 → 용 사라짐', s.stage === 0 && (await msgs(A, 'skyDown')).length === 1 && (await msgs(A, 'skyWin')).length === 1);
    const fw = await msgs(A, 'skyFox');
    check('⑥ 여우신사 당황 대사', fw.length === 1 && fw[0].kind === 'win');
    await sleep(800);
    const fw2 = await fox(A);
    check('⑥ 대화창 "…이, 이번만" · 당황한 모습', fw2.shown && fw2.cls.includes('flustered') && FOX_TAUNT.win[0].startsWith(fw2.text.slice(0, 3)), JSON.stringify(fw2));
    const diff = await S(A, () => window.__game.room.state.difficulty);
    const pts = SD.skyReward(RS.REBIRTH_SCORE.difficultyMul[diff] ?? 1, 1);
    let rw = (await msgs(A, 'rebirthReward')).filter(r => String(r.rewardId).startsWith('sky-'));
    check('⑥ 환생 포인트 (큰 보상)', rw.length === 1 && rw[0].total === pts && pts >= 300 && rw[0].bonus.includes(SKY.name), JSON.stringify(rw.map(r => [r.total, r.bonus])));
    const rec = (await msgs(A, 'skyRecord'))[0];
    check('⑥ 기록 · 칭호', rec?.first === true && rec.wins === 1 && rec.firstDay === 30 && rec.title === SKY.title, JSON.stringify(rec));
    check('⑥ 머리 위에 칭호', (await S(A, () => [...window.__game.room.state.players.values()][0].title)) === SKY.title);
    await sleep(2200);
    await A.screenshot({ path: OUT + 'sky_win.png' });
    const best = await (await fetch(`http://localhost:${PORT}/api/endless/best?pid=${pidA}`)).json();
    check('⑥ 서버 기록 ("별빛 용을 물리친 날")', best.sky?.wins === 1 && best.sky?.firstDay === 30, JSON.stringify(best.sky));
    check('⑥ 화면 쪽 기록 저장', !!(await keep(A))['coop-survival.skyRecord']);
    // 같은 판 같은 회차 다시 → 보상 없음
    await info(A, { spawn: 1, quick: true }); await sleep(2200);
    await waitFor(async () => (await sky(A)).stage === 2, 4000);
    await info(A, { frac: 0.0005, hold: true });
    await dbg(A, { action: 'nuke', id: (await sky(A)).head, amount: 999999 }); await sleep(1500);
    rw = (await msgs(A, 'rebirthReward')).filter(r => String(r.rewardId).startsWith('sky-'));
    check('⑥ 같은 판 같은 회차는 한 번만 (두 번째는 보상 없음)', rw.length === 1 && (await msgs(A, 'notice')).some(n => n.text.includes('이미 받았어요')), String(rw.length));
    // 다른 방에 들어와도 칭호
    const storeA = await keep(A);
    const A2 = await open(browser, '용사냥', URL, storeA); await sleep(1500);
    check('⑥ 다시 들어와도 칭호 (서버 기록)', (await S(A2, () => { const me = window.__game.room.state.players.get(window.__game.room.sessionId); return me?.title; })) === SKY.title);
    const lbl = await A2.evaluate(() => window.__game.game.scene.getScene('game').localView?.label?.text ?? '');
    check('⑥ 이름표에 칭호', lbl.includes(SKY.title), lbl);
    await A2.context().close();

    // ⑦ 운영자 판: 보상 없음
    const C = await open(browser, '운영자', URL);
    const pidC = (await keep(C))['coop-survival.pid'];
    await send(C, 'adminLogin', { key: KEY }); await sleep(500);
    await send(C, 'admin', { op: 'gotoDay', n: 3 }); await sleep(500);
    check('⑦ 운영자 사용 판', (await S(C, () => window.__game.room.state.adminUsed)) === true);
    await info(C, { spawn: 1, quick: true });
    await waitFor(async () => (await sky(C)).stage === 2, 5000);
    await info(C, { frac: 0.0005, hold: true });
    await dbg(C, { action: 'nuke', id: (await sky(C)).head, amount: 999999 }); await sleep(1800);
    check('⑦ 이겨도 환생 포인트·기록 없음', (await msgs(C, 'skyDown')).length === 1 && (await msgs(C, 'rebirthReward')).length === 0 && (await msgs(C, 'skyRecord')).length === 0 && (await msgs(C, 'notice')).some(n => n.text.includes('운영자')));
    const bestC = await (await fetch(`http://localhost:${PORT}/api/endless/best?pid=${pidC}`)).json();
    check('⑦ 서버 기록도 없음', !bestC.sky, JSON.stringify(bestC.sky));
    await C.context().close();

    // ⑧ 짐: 여우신사 "그러니까…" + 응원
    const L = await open(browser, '패배', URL);
    await dbg(L, { action: 'god' }); // 무적 끔
    await info(L, { spawn: 2, quick: true });
    await waitFor(async () => (await sky(L)).stage === 2, 5000);
    await dbg(L, { action: 'suicide' });
    await waitFor(async () => (await msgs(L, 'skyFox')).some(e => e.kind === 'lose'), 6000);
    const fl = (await msgs(L, 'skyFox')).find(e => e.kind === 'lose');
    check('⑧ 지면 여우신사 대사 + 응원 한 줄', !!fl && typeof fl.cheer === 'number' && (await sky(L)).stage === 0, JSON.stringify(fl));
    await sleep(800);
    const fl2 = await fox(L);
    check('⑧ 대화창에 "그러니까"', fl2.shown && fl2.text.startsWith('그러니까'), JSON.stringify(fl2));
    await L.screenshot({ path: OUT + 'sky_lose.png' });
    await L.context().close();

    // ⑨ 빨간색 없음
    const reds = [];
    const isRed = (r, g, b) => r >= 170 && g < 110 && b < 110;
    for (const f of ['client/src/scenes/SkyDragonArt.ts', 'client/src/scenes/SkyDragonView.ts', 'client/src/ui/foxTaunt.ts']) {
      const src = fs.readFileSync(E2E.ROOT + '/' + f, 'utf8');
      for (const m of src.matchAll(/0x([0-9a-fA-F]{6})\b|#([0-9a-fA-F]{6})\b/g)) { const h = m[1] || m[2]; const [r, g, b] = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); if (isRed(r, g, b)) reds.push(`${f}:${h}`); }
    }
    const css = fs.readFileSync(E2E.ROOT + '/client/src/style.css', 'utf8');
    const fcss = css.slice(css.indexOf('#fox-taunt {'));
    for (const m of fcss.matchAll(/#([0-9a-fA-F]{6})\b/g)) { const h = m[1]; const [r, g, b] = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); if (isRed(r, g, b)) reds.push(`css:${h}`); }
    for (const m of fcss.matchAll(/rgba?\((\d+),\s*(\d+),\s*(\d+)/g)) if (isRed(+m[1], +m[2], +m[3])) reds.push(`css:${m[0]}`);
    check('⑨ 빨간색 없음 (용 그림 · 불꽃 · 대화창)', reds.length === 0, reds.join(' '));
    check('페이지 에러 없음', errors.length === 0, errors.join(' | '));
  } catch (e) { fails++; console.log('ERROR', e); }
  finally { await browser.close(); }
  console.log(fails ? `FAIL ${fails}` : '모두 통과');
  process.exit(fails ? 1 : 0);
})();
