// 48단계: 결투 보스 무대 기술 + 숨은 화가 "명화 낙하"
//   ① 계산 (서버가 쓰는 DuelSim 그대로): 보스 6종 무대 기술 · 떨어지기 1초 전 그림자 · 피하면 안 맞음 · 얼음 미끄러짐 1초 ·
//      독 웅덩이 5초 · 그림자 마법사 어둠 2초 · 달님 초승달 칼날 (단계마다 수·속도 증가) · 체력이 줄수록 자주 · 난이도별 양 · 승률
//   ② 결투 화면: 그림자 · 독 웅덩이 그림 (스크린샷)
//   ③ 명화 낙하: F 키 · 광석 모자람 안내 · 자리 고르기(취소 Esc/우클릭) · 모두의 화면 컷인 · 무지개 표적 원 + 남은 초 ·
//      10초 뒤 펑 (일반 몬스터 쓰러짐 · 보스 30% · 끝판왕 15% · 아군/봇/건물 안 다침) · 물감 바닥 느려짐 · 쿨타임 3분 · 한 판 5번
//   ④ 폰: 부채꼴 버튼 (안 겹침) · 탭으로 자리 찍기 · 취소 버튼
const E2E = require('./lib.cjs');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3420), OUT = E2E.outDir('s48');
const D = E2E.ROOT + '/server/dist/shared/src';
const { DuelSim } = require(D + '/duel.js');
const { DUEL, DUEL_STAGE, STAGE_HAZARDS } = require(D + '/data/duel.js');
const { CLASSES } = require(D + '/data/classes.js');
const PT = require(D + '/data/painter.js');
const HK = require(D + '/data/hotkeys.js');

function rng(seed = 7) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function fightSim(kind, diff = 'normal') {
  const s = new DuelSim(kind, rng(), { diff });
  s.ai = 'off';
  s.hazardsOn = false;
  s.step(DUEL.introMs);
  s.fx = [];
  return s;
}
const run = (s, ms) => { for (let t = 0; t < ms; t += 50) s.step(50); };

(async () => {
  // ══ ① 데이터 · 계산 ══
  const kinds = ['fire_guardian', 'frost_guardian', 'venom_guardian', 'shadow_guardian', 'overlord', 'moon'];
  check('무대 기술: 보스 6종 모두 (값은 데이터 파일)', kinds.every(k => STAGE_HAZARDS[k]?.drop?.damage > 0), Object.keys(STAGE_HAZARDS).join());
  check('그림자는 떨어지기 1초 전', DUEL_STAGE.warnMs === 1000);
  const fc = STAGE_HAZARDS.fire_guardian.drop.color ?? STAGE_HAZARDS.fire_guardian.color;
  const red = (c) => { const r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255; return r > 180 && g < 110 && b < 110; };
  check('불꽃 비는 주황·노랑 (빨간색 아님)', typeof fc === 'number' && !red(fc), fc?.toString(16));
  check('독 웅덩이 5초 · 초록·보라', STAGE_HAZARDS.venom_guardian.puddle?.ms === 5000 && STAGE_HAZARDS.venom_guardian.puddle.colors.length === 2);
  check('얼음 미끄러짐 1초 · 그림자 마법사 어둠 2초', STAGE_HAZARDS.frost_guardian.slip?.ms === 1000 && STAGE_HAZARDS.shadow_guardian.darkMs === 2000);
  check('난이도별 양: 쉬움 < 보통 < 어려움', DUEL_STAGE.diff.easy.count < DUEL_STAGE.diff.normal.count && DUEL_STAGE.diff.normal.count < DUEL_STAGE.diff.hard.count);

  {
    // 그림자 1초 · 가만히 있으면 맞음
    const s = fightSim('fire_guardian');
    const hp0 = s.fox.hp;
    s.castHazard();
    const snap0 = s.snapshot();
    const first = s.drops[0];
    check('무대 기술 시작: 첫 개는 여우신사 자리 · 화면에 그림자(hd)', first && Math.abs(first.x - s.fox.x) <= first.w + 1 && (snap0.hd?.length ?? 0) >= 1, JSON.stringify(snap0.hd?.slice(0, 2)));
    check('"불꽃 비!" 알림 fx', s.fx.some(f => f.e === 'hazard'));
    run(s, 500);
    check('0.5초 뒤: 아직 안 맞음 (그림자만)', s.fox.hp === hp0, `${s.fox.hp}/${hp0}`);
    s.fx = [];
    run(s, 600);
    check('1초쯤 뒤 떨어져서 맞음 (막기 불가)', s.fox.hp < hp0 && s.fx.some(f => f.e === 'land'), `${s.fox.hp}/${hp0}`);
    // 피하면 안 맞음
    const t = fightSim('fire_guardian');
    t.castHazard();
    const xs = t.drops.map(d => d.x);
    let safe = DUEL.wall + 30;
    for (let x = DUEL.wall + 30; x < DUEL.stageW - DUEL.wall - 30; x += 10) if (xs.every(dx => Math.abs(dx - x) > 80)) { safe = x; break; }
    t.fox.x = safe;
    const hp1 = t.fox.hp;
    run(t, 1600);
    check('그림자 밖으로 피하면 안 맞음', t.fox.hp === hp1, JSON.stringify({ safe, xs }));
  }
  {
    const s = fightSim('frost_guardian');
    s.castHazard();
    s.drops = s.drops.slice(0, 1);
    run(s, 1100);
    const slipFx = s.fx.some(f => f.e === 'slip');
    check('얼음 비: 맞으면 미끄러짐 (조작 안 됨)', slipFx && s.fox.slip > 0, JSON.stringify({ slip: s.fox.slip, stun: s.fox.stun }));
    run(s, 1200);
    check('얼음 미끄러짐은 1초 뒤 끝', s.fox.slip <= 0 && s.fox.stun <= 0, JSON.stringify({ slip: s.fox.slip }));
  }
  {
    const s = fightSim('venom_guardian');
    s.castHazard();
    run(s, 1600);
    const pd = s.snapshot().pd ?? [];
    check('독가시 비: 떨어진 자리에 독 웅덩이 (화면 pd)', s.puddles.length >= 1 && pd.length >= 1, JSON.stringify(pd));
    s.fox.x = s.puddles[0].x; s.fox.inv = 0;
    const hp = s.fox.hp;
    run(s, 1200);
    check('독 웅덩이 위에 서 있으면 조금씩 피해', s.fox.hp < hp, `${s.fox.hp}/${hp}`);
    run(s, 5000);
    check('독 웅덩이는 5초 뒤 사라짐', s.puddles.length === 0);
  }
  {
    const s = fightSim('shadow_guardian');
    s.castHazard();
    const dk = s.fx.find(f => f.e === 'dark');
    check('그림자 마법사 어둠 조각 비: 화면 가장자리 어두워짐 2초', dk?.ms === 2000 && s.drops.length >= 5, JSON.stringify(dk));
  }
  {
    const s = fightSim('moon');
    const n1 = s.dropCount(), b1 = s.bladeCount();
    s.castHazard();
    const bl = s.projs.filter(p => p.kind === 'blade');
    const v1 = Math.abs(bl[0]?.vx ?? 0);
    const s3 = fightSim('moon');
    s3.boss.hp = Math.round(s3.boss.maxHp * 0.2);
    const n3 = s3.dropCount(), b3 = s3.bladeCount();
    s3.castHazard();
    const v3 = Math.abs(s3.projs.find(p => p.kind === 'blade')?.vx ?? 0);
    check('달님: 별똥별 비 + 옆에서 초승달 칼날', bl.length >= 1 && s.drops.length >= 1 && (s.snapshot().pr ?? s.snapshot().projs ?? [1]).length >= 0, JSON.stringify({ blades: bl.length, drops: s.drops.length }));
    check('달님: 단계가 오를수록 수·속도 증가', n3 > n1 && b3 >= b1 && v3 > v1, JSON.stringify({ n1, n3, b1, b3, v1, v3 }));
  }
  {
    const s = fightSim('fire_guardian');
    const gFull = s.hazardGap();
    s.boss.hp = s.boss.maxHp * 0.2;
    const gLow = s.hazardGap();
    check('보스 체력이 줄수록 더 자주', gLow < gFull * 0.7, JSON.stringify({ gFull, gLow }));
    const e = fightSim('fire_guardian', 'easy'), n = fightSim('fire_guardian', 'normal'), h = fightSim('fire_guardian', 'hard');
    check('난이도: 쉬움은 적게 · 어려움은 많이 · 쉬움은 덜 자주', e.dropCount() < n.dropCount() && n.dropCount() < h.dropCount() && e.hazardGap() > n.hazardGap(), JSON.stringify([e.dropCount(), n.dropCount(), h.dropCount()]));
    // 자동으로 켜짐 (hazardsOn 기본)
    const a = new DuelSim('fire_guardian', rng(), { diff: 'normal' });
    a.ai = 'off';
    a.step(DUEL.introMs);
    run(a, DUEL_STAGE.firstMs + 200);
    check('결투가 시작되면 첫 무대 기술 (3.5초쯤)', a.hazardCount === 1, `${a.hazardCount}`);
  }
  // 승률 (자동 여우 봇 · 보통 실력)
  try {
    const out = execFileSync('node', [path.join(__dirname, 'duel_winrate.cjs'), '8', 'easy,normal', '--skill=avg'], { encoding: 'utf8', timeout: 600000 });
    const line = out.split('\n').find(l => l.startsWith('WINRATE'));
    const wr = JSON.parse(line.slice(8));
    const ez = wr.easy.avg / 100, nm = wr.normal.avg / 100;
    check('승률 (보통 실력 자동 봇): 보통은 충분히 어려움 · 쉬움은 쉬움', nm < 0.8 && nm > 0.15 && ez > nm, JSON.stringify({ easy: ez.toFixed(2), normal: nm.toFixed(2) }));
  } catch (e) {
    check('승률 시험 실행', false, String(e.message).slice(0, 300));
  }

  // 명화 낙하 데이터 · 키
  const M = PT.MASTER_DROP;
  check('명화 낙하 값: 광석마다 1000 · 10초 · 반경 350 · 보스 30% · 끝판왕 15% · 물감 바닥 10초 · 쿨 3분 · 한 판 5번 · 컷인 0.8초',
    M.cost === 1000 && M.delayMs === 10000 && M.radius === 350 && M.bossFrac === 0.3 && M.finalFrac === 0.15 && M.puddleMs === 10000 && M.cooldownMs === 180000 && M.perRun === 5 && M.cutinMs === 800);
  check('광석 종류 모두 (철·구리·금·수정)', ['ore', 'copper_ore', 'gold_ore', 'crystal_ore'].every(o => M.ores.includes(o)));
  check('숨은 화가 궁극기(61단계) = 명화 낙하 · 다른 직업은 아님', CLASSES.painter.ult?.id === 'masterpiece_drop' && CLASSES.painter.ult.name === '명화 낙하' && Object.keys(CLASSES).filter(k => k !== 'painter').every(k => CLASSES[k].ult?.id !== 'masterpiece_drop'));
  check('키: R = 궁극기 · 고급 강화는 M · 겹치는 키 없음', HK.KEY_ACTION_BY_ID.ult?.code === 'KeyR' && HK.KEY_ACTION_BY_ID.advForge?.code === 'KeyM' && HK.allClashes({}).length === 0, JSON.stringify(HK.allClashes({})).slice(0, 200));
  const readme = fs.readFileSync(path.join(E2E.ROOT, 'README.md'), 'utf8');
  check('README 48단계', /## 48단계/.test(readme) && /명화 낙하/.test(readme));
  const newSrc = ['shared/src/data/duel.ts', 'shared/src/data/painter.ts', 'shared/src/data/classes.ts', 'client/src/scenes/DuelScene.ts', 'client/src/scenes/GameScene.ts', 'client/index.html'].map(f => fs.readFileSync(path.join(E2E.ROOT, f), 'utf8')).join('\n');
  check('새 글에 윈도우 10 에서 깨지는 이모지 없음', !/[\u{1FA70}-\u{1FAFF}\u{1F9A5}-\u{1F9AA}\u{1F9AE}-\u{1F9AF}\u{1F971}\u{1F97B}\u{1F7E0}-\u{1F7EB}\u{1F90D}-\u{1F90F}]/u.test(newSrc));

  // ══ ② ~ ④ 실제 방 ══
  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1', DAY_SECONDS: '900', NIGHT_SECONDS: '900' });
  const browser = await chromium.launch();
  const errors = [];
  const open = async (room = '', ctxOpts = {}) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, ...ctxOpts });
    const p = await ctx.newPage();
    p.on('pageerror', e => errors.push(e.message));
    await p.addInitScript(() => localStorage.setItem('coop-survival.tutorialDone', '1'));
    await p.goto(`http://localhost:${PORT}/?${room ? `room=${room}&` : ''}debug=1&quick=1`);
    await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
    await sleep(500);
    await p.evaluate(() => {
      const r = window.__game.room;
      window.__ev = { skill: [], err: [], drop: [], boom: [], mi: null };
      r.onMessage('skill', e => window.__ev.skill.push(e)); r.onMessage('skillError', e => window.__ev.err.push(e));
      r.onMessage('masterDrop', e => window.__ev.drop.push(e)); r.onMessage('masterBoom', e => window.__ev.boom.push(e));
      r.onMessage('masterInfo', e => (window.__ev.mi = e));
    });
    return p;
  };
  const dbg = (p, o) => p.evaluate((o) => window.__game.room.send('debug', o), o);
  const ev = (p, k) => p.evaluate((k) => window.__ev[k], k);
  const shot = (p, n) => p.screenshot({ path: path.join(OUT, n) });
  const me = (p) => p.evaluate(() => { const r = window.__game.room; const m = r.state.players.get(r.sessionId); return { id: r.sessionId, x: m.x, y: m.y, hp: m.hp, cls: m.cls }; });
  const ores = (p) => p.evaluate(() => { const s = window.__game.room.state; return { ore: s.ore, copper_ore: s.copper_ore, gold_ore: s.gold_ore, crystal_ore: s.crystal_ore }; });
  const giveOres = (p, n = 1000) => dbg(p, { action: 'give', res: { ore: n, copper_ore: n, gold_ore: n, crystal_ore: n } });
  const mInfo = async (p) => { await p.evaluate(() => (window.__ev.mi = null)); await dbg(p, { action: 'masterInfo' }); await p.waitForFunction(() => window.__ev.mi, null, { timeout: 4000 }); return ev(p, 'mi'); };
  const spawn = async (p, kind, dx, dy) => {
    const before = await p.evaluate(() => [...window.__game.room.state.monsters.keys()]);
    await dbg(p, { action: 'spawn', kind, dx, dy });
    await sleep(400);
    return p.evaluate(([before, kind]) => { let id = null; window.__game.room.state.monsters.forEach((m, k) => { if (!before.includes(k) && m.kind === kind) id = k; }); return id; }, [before, kind]);
  };
  const mon = (p, id) => p.evaluate((id) => { const m = window.__game.room.state.monsters.get(id); return m ? { hp: m.hp, maxHp: m.maxHp, slowed: m.slowed, x: m.x, y: m.y } : null; }, id);
  const btn4 = (p) => p.evaluate(() => { const b = document.getElementById('btn-ult'); const r = b.getBoundingClientRect(); return { hidden: b.hidden, vis: r.width > 0 && getComputedStyle(b).display !== 'none', icon: b.querySelector('.icon')?.textContent, key: b.querySelector('.key')?.textContent, text: b.querySelector('.cd-text')?.textContent, on: b.classList.contains('on'), r: [r.left, r.top, r.right, r.bottom] }; });
  const toScreen = (p, wx, wy) => p.evaluate(([wx, wy]) => { const c = window.__game.game.scene.getScene('game').cameras.main; const cv = window.__game.game.canvas.getBoundingClientRect(); const sx = cv.width / window.__game.game.scale.width; return { x: cv.left + (wx - c.worldView.x) * c.zoom * sx, y: cv.top + (wy - c.worldView.y) * c.zoom * sx }; }, [wx, wy]);
  const aiming = (p) => p.evaluate(() => !!document.getElementById('md-aim-bar'));

  try {
    // ══ ② 결투 화면: 무대 기술 그림 ══
    {
      const F = await open();
      await dbg(F, { action: 'hiddenOpen', k: 'fox' }); await sleep(600);
      await F.click('#class-cards .class-card[data-cls="gentfox"]'); await E2E.confirmPick(F); await sleep(800);
      await dbg(F, { action: 'god' });
      const boss = await spawn(F, 'venom_guardian', 180, 0);
      await sleep(600);
      await F.evaluate((id) => window.__game.room.send('duelStart', { id }), boss);
      await F.waitForFunction(() => window.__duel.store.active, null, { timeout: 5000 });
      await dbg(F, { action: 'duel', op: 'set', skipIntro: true }); await dbg(F, { action: 'duel', op: 'ai', mode: 'off' });
      await dbg(F, { action: 'duel', op: 'hazards', on: false });
      await sleep(600);
      await dbg(F, { action: 'duel', op: 'hazard' });
      await sleep(350);
      const hd = await F.evaluate(() => window.__duel.store.snap?.hd ?? []);
      check('결투 화면: 떨어지기 전 바닥 그림자 (서버 → 화면)', hd.length >= 2, JSON.stringify(hd.slice(0, 3)));
      await shot(F, '1_duel_shadow.png');
      await sleep(1400);
      const pd = await F.evaluate(() => window.__duel.store.snap?.pd ?? []);
      check('결투 화면: 독 웅덩이 (초록·보라)', pd.length >= 1, JSON.stringify(pd));
      await shot(F, '2_duel_puddle.png');
      await F.context().close();
    }

    // ══ ③ 명화 낙하 (PC) ══
    const P = await open();
    const room = await P.evaluate(() => window.__game.room.roomId);
    await dbg(P, { action: 'hiddenOpen', k: 'admin' }); await sleep(600);
    await P.click('#class-cards .class-card[data-cls="painter"]'); await E2E.confirmPick(P); await sleep(900);
    const Q = await open(room);
    await Q.click('#class-cards .class-card[data-cls="warrior"]'); await E2E.confirmPick(Q); await sleep(900);
    await dbg(P, { action: 'god' }); await dbg(Q, { action: 'god' });
    await dbg(P, { action: 'safeOff' });
    const b0 = await btn4(P);
    check('숨은 화가: 궁극기 버튼 🖼️ (R)', !b0.hidden && b0.vis && b0.icon === '🖼️' && b0.key === 'R', JSON.stringify(b0));
    check('다른 직업 궁극기 버튼은 명화 낙하가 아님', (await btn4(Q)).icon !== '🖼️');

    // 광석 모자람
    const o0 = await ores(P);
    await giveOres(P, -100000); await sleep(300);
    await P.keyboard.press('KeyR'); await sleep(300);
    const toast = await P.evaluate(() => document.getElementById('toast')?.textContent ?? '');
    check('광석이 모자라면 F 눌러도 자리 고르기 안 함 · 모자란 양 안내', !(await aiming(P)) && /광석이 모자라요/.test(toast) && /1000개/.test(toast), toast.slice(0, 160));
    await P.evaluate(() => { const r = window.__game.room; const m = r.state.players.get(r.sessionId); r.send('skill4', { x: m.x + 100, y: m.y }); }); await sleep(400);
    const err0 = (await ev(P, 'err')).slice(-1)[0];
    check('서버도 막음: 모자란 광석 4종과 양', err0?.slot === 4 && err0.short?.length === 4 && err0.short.every(s => s.need === 1000) && /광석이 모자라요/.test(err0.reason), JSON.stringify(err0));

    await giveOres(P, 1000); await sleep(300);
    // 자리 고르기 · 취소
    await P.keyboard.press('KeyR'); await sleep(250);
    const b1 = await btn4(P);
    check('F → 자리 고르기 (안내 막대 · 버튼 반짝)', await aiming(P) && b1.on, JSON.stringify(b1));
    await shot(P, '3_aim.png');
    await P.keyboard.press('Escape'); await sleep(200);
    check('Esc 로 취소', !(await aiming(P)));
    await P.keyboard.press('KeyR'); await sleep(200);
    const pm = await me(P);
    let sp = await toScreen(P, pm.x + 120, pm.y + 40);
    await P.mouse.click(sp.x, sp.y, { button: 'right' }); await sleep(250);
    check('우클릭으로 취소 (아무것도 안 떨어짐)', !(await aiming(P)) && (await ev(P, 'drop')).length === 0);
    await P.keyboard.press('KeyR'); await sleep(200);
    await P.click('#md-aim-bar button'); await sleep(200);
    check('[취소] 버튼으로 취소', !(await aiming(P)) && (await ev(P, 'drop')).length === 0);

    // 표적: 일반 몬스터 · 보스 · 끝판왕 · 반경 밖 몬스터 · 아군 · 건물
    await dbg(P, { action: 'bots', on: false });
    const tx = pm.x + 260, ty = pm.y;
    const z1 = await spawn(P, 'zombie', 260, 60);
    // 62단계: 불새는 화로 보호막(피해 ×0.1)이 있어서, 기믹 없는 보스(바위곰 대왕)로 30% 를 잼
    const zb = await spawn(P, 'golem', 300, -40);
    const zf = await spawn(P, 'overlord', 200, 0);
    const zfar = await spawn(P, 'zombie', 260 + 520, 0);
    await dbg(P, { action: 'stunAll', ms: 60000 });
    await dbg(Q, { action: 'tp', x: tx + 40, y: ty + 30 });
    const ttx = Math.floor((tx - 60) / 32), tty = Math.floor((ty + 90) / 32);
    await dbg(P, { action: 'putBuilding', kind: 'wood_wall', tx: ttx, ty: tty }); await sleep(400);
    const bld = () => P.evaluate(([tx, ty]) => { let r = null; window.__game.room.state.buildings.forEach((b) => { if (b.tx === tx && b.ty === ty) r = { hp: b.hp, kind: b.kind }; }); return r; }, [ttx, tty]);
    const bots = () => P.evaluate(() => { const o = {}; window.__game.room.state.bots.list.forEach((b, k) => (o[k] = b.hp)); return o; });
    const before = { z1: await mon(P, z1), zb: await mon(P, zb), zf: await mon(P, zf), zfar: await mon(P, zfar), q: (await me(Q)).hp, bld: await bld(), bots: await bots() };
    const oBefore = await ores(P);

    await P.keyboard.press('KeyR'); await sleep(200);
    sp = await toScreen(P, tx, ty);
    await P.mouse.click(sp.x, sp.y); await sleep(250);
    const cutP = await P.evaluate(() => !!document.querySelector('.md-cutin .md-eyes'));
    const cutQ = await Q.evaluate(() => !!document.querySelector('.md-cutin .md-eyes'));
    await shot(P, '4_cutin.png');
    await shot(Q, '4b_cutin_other.png');
    const d0 = (await ev(P, 'drop'))[0];
    const dQ = (await ev(Q, 'drop'))[0];
    check('클릭한 자리에 명화 낙하 (자리 고르기 끝남)', d0 && Math.abs(d0.x - tx) < 40 && Math.abs(d0.y - ty) < 40 && !(await aiming(P)), JSON.stringify(d0));
    check('방 안 모든 사람 화면에 컷인 (화가 눈 부분 띠)', cutP && cutQ && !!dQ, JSON.stringify({ cutP, cutQ }));
    await sleep(900);
    check('컷인은 0.8초 뒤 사라짐', !(await P.evaluate(() => !!document.querySelector('.md-cutin'))));
    const o1 = await ores(P);
    check('광석 종류마다 1000개 씀', ['ore', 'copper_ore', 'gold_ore', 'crystal_ore'].every(k => oBefore[k] - o1[k] === 1000), JSON.stringify({ oBefore, o1, o0 }));
    const mi1 = await mInfo(P);
    check('쿨타임 3분 · 1번 씀 · 10초 뒤 떨어짐', mi1.used === 1 && mi1.ready > 170000 && mi1.drops.length === 1 && mi1.drops[0].in > 5000 && Math.abs((180000 - mi1.ready) - (10000 - mi1.drops[0].in)) < 300, JSON.stringify(mi1));
    const ring = () => P.evaluate(() => { const g = window.__game.game.scene.getScene('game'); const v = [...g.mdViews.values()][0]; return v ? { n: v.num.text, big: parseInt(v.num.style.fontSize) } : null; });
    const r1 = await ring();
    await sleep(3000);
    const r2 = await ring();
    const qRing = await Q.evaluate(() => window.__game.game.scene.getScene('game').mdViews.size);
    check('무지개 표적 원 + 남은 초 크게 (줄어듦) · 다른 사람 화면에도', r1 && r2 && Number(r2.n) < Number(r1.n) && r1.big >= 60 && qRing === 1, JSON.stringify({ r1, r2, qRing }));
    const b2 = await btn4(P);
    check('버튼에 쿨타임 (분:초)', /^\d:\d\d$/.test(b2.text), b2.text);
    await shot(P, '5_target.png');
    // 다시 쓰면 쿨타임
    await giveOres(P, 1000); await sleep(200);
    await P.evaluate(() => window.__game.room.send('skill4', { x: window.__game.room.state.players.get(window.__game.room.sessionId).x, y: window.__game.room.state.players.get(window.__game.room.sessionId).y }));
    await sleep(300);
    check('쿨타임 중엔 못 씀', /초 뒤/.test((await ev(P, 'err')).slice(-1)[0]?.reason ?? ''), (await ev(P, 'err')).slice(-1)[0]?.reason);

    await P.waitForFunction(() => window.__ev.boom.length > 0, null, { timeout: 12000 }).catch(() => {});
    await sleep(300);
    await shot(P, '6_boom.png');
    const boom = (await ev(P, 'boom'))[0];
    const after = { z1: await mon(P, z1), zb: await mon(P, zb), zf: await mon(P, zf), zfar: await mon(P, zfar), q: (await me(Q)).hp, bld: await bld(), bots: await bots() };
    check('10초 뒤 "펑!"', !!boom && boom.hits >= 3, JSON.stringify(boom));
    check('일반 몬스터는 쓰러짐', !after.z1 || after.z1.hp === 0, JSON.stringify(after.z1));
    const lossB = before.zb && after.zb ? (before.zb.hp - after.zb.hp) / before.zb.maxHp : -1;
    const lossF = before.zf && after.zf ? (before.zf.hp - after.zf.hp) / before.zf.maxHp : -1;
    check('보스는 최대 체력 30%', lossB > 0.28 && lossB < 0.33, `${lossB.toFixed(3)} ${JSON.stringify([before.zb, after.zb])}`);
    check('끝판왕은 15%', lossF > 0.13 && lossF < 0.17, `${lossF.toFixed(3)} ${JSON.stringify([before.zf, after.zf])}`);
    check('범위 밖 몬스터는 안 맞음', after.zfar && after.zfar.hp === before.zfar.hp, JSON.stringify([before.zfar, after.zfar]));
    check('아군 · 건물 · 봇은 안 다침', after.q === before.q && before.bld && after.bld?.hp === before.bld.hp && JSON.stringify(after.bots) === JSON.stringify(before.bots), JSON.stringify({ q: [before.q, after.q], bld: [before.bld, after.bld] }));
    const fl = await P.evaluate(() => window.__game.game.scene.getScene('game').mdFloors.length);
    const zs = await spawn(P, 'zombie', 260, -30);
    await sleep(900);
    const zsM = await mon(P, zs);
    check('터진 자리에 물감 바닥 · 그 위 몬스터는 느려짐', fl === 1 && zsM?.slowed === true, JSON.stringify({ fl, zsM }));
    await shot(P, '7_paint_floor.png');
    const mi2 = await mInfo(P);
    check('물감 바닥 10초 (서버)', mi2.drops.length === 1 && mi2.drops[0].boomed && mi2.drops[0].left > 2000 && Math.abs(mi2.drops[0].left - mi2.drops[0].in - 10000) < 300, JSON.stringify(mi2.drops));

    // 한 판 5번
    let lastLeft = null;
    for (let i = 0; i < 4; i++) {
      await dbg(P, { action: 'skillReset' }); await giveOres(P, 1000); await sleep(200);
      await P.evaluate(([x, y]) => window.__game.room.send('skill4', { x, y }), [pm.x + 100, pm.y + 200]); await sleep(300);
      lastLeft = (await ev(P, 'skill')).filter(e => e.slot === 4).slice(-1)[0]?.left;
    }
    const mi3 = await mInfo(P);
    await dbg(P, { action: 'skillReset' }); await giveOres(P, 1000); await sleep(200);
    await P.evaluate(([x, y]) => window.__game.room.send('skill4', { x, y }), [pm.x + 100, pm.y + 200]); await sleep(300);
    const e5 = (await ev(P, 'err')).slice(-1)[0]?.reason ?? '';
    await sleep(300);
    const b5 = await btn4(P);
    check('한 판에 5번까지 (6번째 막힘 · 버튼 ✖)', mi3.used === 5 && lastLeft === 0 && /5번까지/.test(e5) && b5.text === '✖', JSON.stringify({ used: mi3.used, lastLeft, e5, t: b5.text }));
    await P.context().close();
    await Q.context().close();

    // ══ ④ 폰 ══
    const T = await open('', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
    await dbg(T, { action: 'hiddenOpen', k: 'admin' }); await sleep(600);
    await T.tap('#class-cards .class-card[data-cls="painter"]'); await E2E.confirmPick(T); await sleep(300);
    await E2E.confirmPick(T); await sleep(900);
    await dbg(T, { action: 'god' });
    const fan = await T.evaluate(() => ['btn-action', 'btn-skill', 'btn-dash', 'btn-interact', 'btn-skill2', 'btn-ult', 'btn-build'].map(id => { const b = document.getElementById(id); const r = b.getBoundingClientRect(); return { id, vis: !b.hidden && r.width > 0 && getComputedStyle(b).display !== 'none', r: [r.left, r.top, r.right, r.bottom] }; }).filter(b => b.vis));
    const f4 = fan.find(b => b.id === 'btn-ult');
    const over = fan.filter(b => b.id !== 'btn-ult' && f4 && b.r[0] < f4.r[2] - 1 && b.r[2] > f4.r[0] + 1 && b.r[1] < f4.r[3] - 1 && b.r[3] > f4.r[1] + 1).map(b => b.id);
    check('폰: 부채꼴에 명화 낙하 버튼 · 다른 버튼과 안 겹침', !!f4 && over.length === 0 && f4.r[2] <= 391 && f4.r[3] <= 845, JSON.stringify({ f4, over }));
    await giveOres(T, 1000); await sleep(300);
    await T.tap('#btn-ult'); await sleep(300);
    check('폰: 버튼 탭 → 자리 고르기 (취소 버튼)', await aiming(T));
    await shot(T, '8_phone_aim.png');
    await T.tap('#md-aim-bar button'); await sleep(250);
    check('폰: 취소 버튼으로 취소', !(await aiming(T)));
    await T.tap('#btn-ult'); await sleep(300);
    const tm = await me(T);
    const ts = await toScreen(T, tm.x + 60, tm.y - 160);
    await T.touchscreen.tap(ts.x, ts.y); await sleep(500);
    const td = (await ev(T, 'drop'))[0];
    check('폰: 땅을 탭하면 그 자리에 명화 낙하', td && Math.abs(td.x - (tm.x + 60)) < 50 && Math.abs(td.y - (tm.y - 160)) < 50 && !(await aiming(T)), JSON.stringify({ td, want: [tm.x + 60, tm.y - 160] }));
    await sleep(2500);
    await shot(T, '9_phone_target.png');
    await T.context().close();
  } catch (e) {
    fails++;
    console.log('❌ 예외', e.stack || e);
  }
  check('페이지 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
  console.log(fails ? `\n❌ ${fails}개 실패` : '\n✅ 모두 통과');
  process.exit(fails ? 1 : 0);
})();
