// 45단계: 여우신사 "신사의 결투" (격투 화면 전환)
//   ① 계산 (서버가 쓰는 DuelSim 그대로): 커맨드 기술 · 넉넉한 판정 · 왼쪽 보면 반대 · 장풍 상쇄 · 리본 3연타 · 잡기는 막기 불가 ·
//      필살기 난무 · 응원 게이지 → 관중의 함성 · 시간 끝 판정 · 값은 데이터 파일
//   ② 결투 신청: 🧤 버튼 · J 키 · 보스 이름표 🧤×2 · 결투 화면 전환 · 보스 곡 · 바깥 세상 멈춤
//   ③ 결투 화면: 키보드 커맨드(↓ → + J 만 넣어도 땅장풍) · 관중 응원 (0.5초 1번 · 관중석에 폴짝)
//   ④ 결과: 이김 → 수호자 50% 피해 · 30초 기다림 · 짐 → 5초 기절 (못 움직임) · 보스마다 2번 · 두 번 이기면 수호자 쓰러짐 · 끝판왕 25% → 50%
const E2E = require('./lib.cjs');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3418), OUT = E2E.outDir('s45');
const D = E2E.ROOT + '/server/dist/shared/src';
const { DuelSim, matchCommand, DIR_BIT } = require(D + '/duel.js');
const DD = require(D + '/data/duel.js');
const { DUEL, FOX_DUEL, BOSS_DUEL } = DD;
const HK = require(D + '/data/hotkeys.js');

const U = DIR_BIT.up, DN = DIR_BIT.down, L = DIR_BIT.left, R = DIR_BIT.right;
/** 방향 → 비트 (오른쪽 보는 기준 숫자판) */
const NUM = { 1: DN | L, 2: DN, 3: DN | R, 4: L, 5: 0, 6: R, 7: U | L, 8: U, 9: U | R };
const mirror = (n) => ({ 1: 3, 3: 1, 4: 6, 6: 4, 7: 9, 9: 7 }[n] ?? n);

function fightSim(kind = 'fire_guardian', ai = 'off') {
  const s = new DuelSim(kind, () => 0.5);
  s.ai = ai;
  s.step(DUEL.introMs);
  s.fx = [];
  return s;
}
const run = (s, ms) => { for (let t = 0; t < ms; t += 50) s.step(50); };
/** 방향 여러 개를 30ms 씩 넣고 마지막에 버튼 */
function cmd(s, dirs, btn, face = 1) {
  for (let i = 0; i < dirs.length; i++) {
    const n = face < 0 ? mirror(dirs[i]) : dirs[i];
    s.input('fox', NUM[n], i === dirs.length - 1 ? [btn] : []);
    s.step(30);
  }
  s.input('fox', 0, []);
}
const fxOf = (s, e) => s.fx.filter(f => f.e === e);

(async () => {
  // ══ ① 계산 ══
  {
    // 값은 모두 데이터 파일
    check('값은 데이터 파일 (반경 300 · 2번 · 30초 · 60초 · 막기 20% · 게이지 3칸 · 커맨드 0.5초 · 응원 0.5초 · 함성 5초 +30%)',
      DUEL.range === 300 && DUEL.perBoss === 2 && DUEL.againMs === 30000 && DUEL.fightMs === 60000 && DUEL.chipMul === 0.2 && DUEL.gaugeBars === 3 &&
      DUEL.cmdWindowMs === 500 && DUEL.cheerEveryMs === 500 && DUEL.roarMs === 5000 && DUEL.roarAtkMul === 1.3 && DUEL.loseStunMs === 5000 &&
      DUEL.winGuardian === 0.5 && DUEL.winFinal === 0.25 && DUEL.doubleWinFinalCap === 0.5);
    check('보스 6종 결투 데이터 (장풍 1개 + 기술 1~2개 + AI)', DD.DUEL_BOSSES.every(k => {
      const b = BOSS_DUEL[k]; return b && b.moves.proj?.proj && b.moves.skill1 && b.ai && b.ai.thinkMs > 0;
    }) && BOSS_DUEL.moon.moves.superMove?.proj?.kind === 'lullaby');
    const colors = JSON.stringify(DD.BOSS_DUEL) + JSON.stringify(FOX_DUEL) + fs.readFileSync(path.join(E2E.ROOT, 'client/src/scenes/DuelScene.ts'), 'utf8') + fs.readFileSync(path.join(E2E.ROOT, 'client/src/style.css'), 'utf8').split('45단계: 신사의 결투')[1];
    check('빨간색 없음 (결투 데이터 · 화면 · CSS)', !/0xff0000|#ff0000|#f00\b|0xff2020|0xe02020|\bred\b/i.test(colors));
    // 커맨드 (오른쪽 볼 때 · 0.5초 안)
    const h = (list, gap = 40) => list.map((n, i) => ({ d: n, t: i * gap }));
    const m = (list, btn, face = 1, gap = 40) => matchCommand(h(list.map(n => face < 0 ? mirror(n) : n), gap), face, btn, (list.length - 1) * gap + 10);
    check('커맨드: ↓↘→+J = 나비 땅장풍', m([2, 3, 6], 'lp') === 'butterfly');
    check('넉넉한 판정: ↓→+J 만 넣어도 땅장풍', m([2, 6], 'lp') === 'butterfly');
    check('왼쪽을 보면 A·D 반대 (↓↙← 로 땅장풍)', m([2, 3, 6], 'lp', -1) === 'butterfly' && matchCommand(h([2, 1, 4]), -1, 'lp', 90) === 'butterfly');
    check('커맨드: →↓↘+J 또는 K = 모자 올려치기', m([6, 2, 3], 'lp') === 'uppercut' && m([6, 2, 3], 'hp') === 'uppercut');
    check('커맨드: ↓↙←+J = 리본 (↓← 도 인정)', m([2, 1, 4], 'lp') === 'ribbon' && m([2, 4], 'lp') === 'ribbon');
    check('커맨드: →↘↓↙←+K = 신사의 악수 (→↓← 도 인정)', m([6, 3, 2, 1, 4], 'hp') === 'handshake' && m([6, 2, 4], 'hp') === 'handshake');
    check('커맨드: ↓↘→↘↓↙←+I = 필살기 (↓→↓← 도 인정)', m([2, 3, 6, 3, 2, 1, 4], 'super') === 'super' && m([2, 6, 2, 4], 'super') === 'super');
    check('0.5초 넘게 느리면 기술 아님', m([2, 3, 6], 'lp', 1, 300) === null);
    check('앞으로 걷다가 ↓↘→+J 는 올려치기가 아니라 땅장풍', m([6, 6, 2, 3, 6], 'lp') === 'butterfly');
    check('방향 없이 J 는 그냥 찌르기 (기술 아님)', m([], 'lp') === null);

    // 실제 입력 → 장풍 나감
    let s = fightSim();
    cmd(s, [2, 6], 'lp');
    run(s, 300);
    check('입력 ↓ → + J → 나비 땅장풍이 나감 (낮게 기어감)', fxOf(s, 'tech').some(f => f.tech === 'butterfly') && s.projs.some(p => p.owner === 'fox' && p.kind === 'butterfly' && p.y < 40), JSON.stringify(s.info().projs));

    // 장풍 상쇄
    s = fightSim('fire_guardian', 'shoot');
    let hp0 = [s.fox.hp, s.boss.hp];
    for (let i = 0; i < 60 && !s.projs.some(p => p.owner === 'boss'); i++) s.step(50);
    const bossShot = s.projs.some(p => p.owner === 'boss');
    s.ai = 'off';
    cmd(s, [2, 3, 6], 'lp');
    let clash = false;
    for (let i = 0; i < 80 && !clash; i++) { s.step(50); clash = fxOf(s, 'clash').length > 0; }
    run(s, 100);
    check('장풍 상쇄: 서로 부딪히면 둘 다 사라짐 · 아무도 안 맞음', bossShot && clash && s.projs.length === 0 && s.fox.hp === hp0[0] && s.boss.hp === hp0[1], JSON.stringify({ bossShot, clash, projs: s.projs.length, hp: [s.fox.hp, s.boss.hp] }));

    // 리본 3연타
    s = fightSim();
    s.boss.x = s.fox.x + 80;
    const hits = [];
    for (let k = 0; k < 3; k++) {
      cmd(s, [2, 1, 4], 'lp');
      for (let i = 0; i < 20 && s.fx.filter(f => f.e === 'hit').length <= k; i++) s.step(30);
    }
    for (const f of fxOf(s, 'hit')) hits.push(f.move);
    run(s, 200);
    check('리본 3연타: 같은 커맨드를 다시 → 2타 · 3타 · 3타는 넘어뜨림', hits.join() === 'ribbon1,ribbon2,ribbon3' && s.boss.act === 'down', JSON.stringify({ hits, act: s.boss.act }));
    const s1 = fightSim(); s1.boss.x = s1.fox.x + 80;
    cmd(s1, [2, 1, 4], 'lp'); run(s1, 1600); cmd(s1, [2, 1, 4], 'lp'); run(s1, 400);
    check('리본: 한참 뒤에 넣으면 다시 1타부터', fxOf(s1, 'hit').map(f => f.move).join() === 'ribbon1,ribbon1', fxOf(s1, 'hit').map(f => f.move).join());

    // 막기 · 잡기
    s = fightSim('fire_guardian', 'guard');
    s.boss.x = s.fox.x + 70;
    run(s, 200);
    s.input('fox', 0, ['lp']); run(s, 400);
    const blk = fxOf(s, 'hit')[0];
    const chipOk = blk && blk.blocked && blk.dmg === Math.max(1, Math.round(FOX_DUEL.moves.lp.damage * DUEL.chipMul));
    run(s, 600); s.fx = [];
    const bHp = s.boss.hp;
    cmd(s, [6, 3, 2, 1, 4], 'hp');
    run(s, 700);
    const grab = fxOf(s, 'hit').find(f => f.move === 'handshake');
    check('막기: 피해 20% 만 (찌르기)', !!chipOk, JSON.stringify(blk));
    check('신사의 악수: 막고 있어도 잡혀서 던져짐 (막기 불가)', grab && !grab.blocked && fxOf(s, 'throw').length === 1 && bHp - s.boss.hp === FOX_DUEL.moves.handshake.damage, JSON.stringify({ grab, d: bHp - s.boss.hp }));
    const far = fightSim('fire_guardian', 'guard'); far.boss.x = far.fox.x + 260; run(far, 200);
    cmd(far, [6, 3, 2, 1, 4], 'hp'); run(far, 700);
    check('악수는 가까이서만 (멀면 헛손질)', !fxOf(far, 'throw').length && far.boss.hp === far.boss.maxHp);

    // 필살기
    s = fightSim(); s.fox.gauge = DUEL.gaugeBar; s.boss.x = s.fox.x + 160;
    cmd(s, [2, 3, 6, 3, 2, 1, 4], 'super');
    let locked = false;
    for (let i = 0; i < 120 && s.phase === 'fight' && !fxOf(s, 'superFinish').length; i++) { s.step(50); locked ||= !!s.lock; }
    check('필살기: 게이지 1칸 · 돌진 → 화면 멈춤 · 9연타 · 마무리', fxOf(s, 'superStart').length === 1 && locked && fxOf(s, 'superHit').length === FOX_DUEL.superRush.hits && fxOf(s, 'superFinish').length === 1 && s.fox.gauge < DUEL.gaugeBar,
      JSON.stringify({ hits: fxOf(s, 'superHit').length, g: s.fox.gauge }));
    const ms = fightSim(); ms.fox.gauge = 0;
    cmd(ms, [2, 3, 6, 3, 2, 1, 4], 'super'); run(ms, 300);
    check('게이지가 없으면 필살기 안 나감', !fxOf(ms, 'superStart').length);
    const mm = fightSim(); mm.fox.gauge = DUEL.gaugeBar; mm.fox.x = 100; mm.boss.x = 900;
    cmd(mm, [2, 3, 6, 3, 2, 1, 4], 'super'); run(mm, 2000);
    check('필살기가 빗나가면 틈 (superMiss)', fxOf(mm, 'superMiss').length === 1);

    // 게이지 · 응원
    s = fightSim(); s.boss.x = s.fox.x + 70;
    s.input('fox', 0, ['lp']); run(s, 500);
    check('때리면 게이지가 참', s.fox.gauge > 0 && s.boss.gauge > 0, JSON.stringify([s.fox.gauge, s.boss.gauge]));
    const normal = fxOf(s, 'hit')[0]?.dmg;
    s = fightSim(); s.boss.x = s.fox.x + 70;
    let roar = false;
    for (let i = 0; i < 9; i++) roar ||= s.addCheer(DUEL.cheerGain);
    const before = roar;
    roar = s.addCheer(DUEL.cheerGain);
    s.input('fox', 0, ['lp']); run(s, 500);
    const boosted = fxOf(s, 'hit')[0]?.dmg;
    check('응원 게이지: 10번에 가득 → "관중의 함성!" 5초', !before && roar && fxOf(s, 'roar').length === 1 && s.cheer === 0 && s.roarLeft > 4000);
    check('관중의 함성: 공격력 +30%', normal > 0 && boosted === Math.round(normal * DUEL.roarAtkMul), `${normal} → ${boosted}`);
    run(s, DUEL.roarMs + 200);
    check('함성은 5초 뒤 끝남', s.roarLeft === 0);

    // 결과
    s = fightSim(); s.boss.hp = 1; s.boss.x = s.fox.x + 70;
    s.input('fox', 0, ['lp']); run(s, 600);
    check('보스 체력 0 → K.O. 이김', s.result?.win === true && s.result.reason === 'ko' && fxOf(s, 'ko')[0]?.win === true);
    s = fightSim(); s.fox.hp = FOX_DUEL.hp * 0.9; s.boss.hp = s.boss.maxHp * 0.5; s.timeLeft = 100; run(s, 200);
    check('시간 끝: 체력 비율이 높은 쪽이 이김 (여우 90% vs 보스 50%)', s.result?.win === true && s.result.reason === 'time');
    s = fightSim(); s.fox.hp = FOX_DUEL.hp * 0.4; s.timeLeft = 100; run(s, 200);
    check('시간 끝: 여우 40% vs 보스 100% → 짐', s.result?.win === false && s.result.reason === 'time');
    run(s, DUEL.outroMs + 100);
    check('끝나면 K.O./TIME 연출 뒤 done', s.phase === 'done');

    // 보스 AI (켜 두면 다가오고 · 공격 · 장풍)
    const ai = new DuelSim('moon', Math.random); ai.step(DUEL.introMs);
    const x0 = ai.boss.x; run(ai, 8000);
    const kinds = new Set(ai.fx.filter(f => f.e === 'cast' && f.who === 'boss').map(f => f.move));
    check('보스 AI: 움직이고 기술을 씀 (달님)', ai.boss.x !== x0 && kinds.size >= 1, [...kinds].join());
    // 키 설정
    const duelKeys = HK.KEY_ACTIONS.filter(a => a.group === 'duel').map(a => `${a.id}=${a.code}`).join();
    check('결투 키: W 점프 · A·D · S · J · K · U 대시 · I 필살 · 응원 키 (키 설정 "결투" 묶음)', ['duelUp=KeyW', 'duelLeft=KeyA', 'duelDown=KeyS', 'duelRight=KeyD', 'duelLight=KeyJ', 'duelHeavy=KeyK', 'duelDash=KeyU', 'duelSuper=KeyI'].every(k => duelKeys.includes(k)) && !!HK.KEY_GROUP_NAMES.duel && HK.KEY_ACTION_BY_ID.duelChallenge?.group === 'basic', duelKeys);
  }

  // ══ ② ~ ④ 실제 방 ══
  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1', DAY_SECONDS: '900', NIGHT_SECONDS: '900' });
  const browser = await chromium.launch();
  const errors = [];
  const open = async (room = '', vp = { width: 1280, height: 800 }) => {
    const ctx = await browser.newContext({ viewport: vp });
    const p = await ctx.newPage();
    p.on('pageerror', e => errors.push(e.message));
    await p.addInitScript(() => localStorage.setItem('coop-survival.tutorialDone', '1'));
    await p.goto(`http://localhost:${PORT}/?${room ? `room=${room}&` : ''}debug=1&quick=1`);
    await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
    await sleep(500);
    return p;
  };
  const dbg = (p, o) => p.evaluate((o) => window.__game.room.send('debug', o), o);
  const info = (p) => p.evaluate(() => new Promise((res) => { const r = window.__game.room; const off = r.onMessage('duelInfo', (m) => { off(); res(m); }); r.send('debug', { action: 'duel', op: 'info' }); setTimeout(() => res(null), 3000); }));
  const duelSet = (p, o) => dbg(p, { action: 'duel', op: 'set', ...o });
  const store = (p) => p.evaluate(() => { const s = window.__duel.store; return { active: s.active, ph: s.snap?.ph, end: s.end, start: s.start }; });
  const monster = (p, id) => p.evaluate((id) => { const m = window.__game.room.state.monsters.get(id); return m ? { hp: m.hp, maxHp: m.maxHp, x: m.x, y: m.y, gloves: m.gloves, wait: m.gloveWait, kind: m.kind } : null; }, id);
  const meState = (p) => p.evaluate(() => { const r = window.__game.room; const m = r.state.players.get(r.sessionId); return { id: r.sessionId, x: m.x, y: m.y, dazed: m.dazed, cls: m.cls }; });
  const spawnBoss = async (p, kind, dx = 200) => {
    const before = await p.evaluate(() => [...window.__game.room.state.monsters.keys()]);
    await dbg(p, { action: 'spawn', kind, dx, dy: 0 });
    await sleep(400);
    return p.evaluate(([before, kind]) => { let id = null; window.__game.room.state.monsters.forEach((m, k) => { if (!before.includes(k) && m.kind === kind) id = k; }); return id; }, [before, kind]);
  };
  const waitEnd = (p, ms = 15000) => p.waitForFunction(() => !window.__duel.store.active, null, { timeout: ms }).then(() => true, () => false);
  const lastErr = (p) => p.evaluate(() => window.__errs?.slice(-1)[0] ?? '');
  const shot = (p, n) => p.screenshot({ path: path.join(OUT, n) });

  try {
    const F = await open();
    const room = await F.evaluate(() => window.__game.room.roomId);
    await dbg(F, { action: 'hiddenOpen', k: 'fox' }); await sleep(600);
    await F.click('#class-cards .class-card[data-cls="gentfox"]'); await E2E.confirmPick(F); await sleep(800);
    await dbg(F, { action: 'god' });
    await F.evaluate(() => { window.__errs = []; window.__fx = []; window.__ends = []; window.__cheers = []; const r = window.__game.room; r.onMessage('buildError', e => window.__errs.push(e.reason)); r.onMessage('duelFx', l => window.__fx.push(...l)); r.onMessage('duelEnd', e => window.__ends.push(e)); r.onMessage('duelCheer', e => window.__cheers.push(e)); });
    const S = await open(room);
    await S.click('#class-cards .class-card[data-cls="warrior"]'); await E2E.confirmPick(S); await sleep(800);
    await dbg(S, { action: 'god' });
    await S.evaluate(() => { window.__cheers = []; window.__game.room.onMessage('duelCheer', e => window.__cheers.push(e)); });
    const sId = (await meState(S)).id;

    // 바깥 세상 확인용 몬스터 (멀리)
    await dbg(F, { action: 'spawn', kind: 'zombie', dx: -600, dy: 300 });
    const boss = await spawnBoss(F, 'fire_guardian', 180);
    await sleep(1400);
    const b0 = await monster(F, boss);
    const tag = await F.evaluate((id) => window.__game.game.scene.getScene('game').monsters.get(id)?.gloveTag?.text ?? '', boss);
    const btn = await F.evaluate(() => { const b = document.getElementById('btn-duel'); return { hidden: b.hidden, text: b.textContent, disabled: b.disabled }; });
    const bar = await F.evaluate(() => document.getElementById('boss-name')?.textContent ?? '');
    check('모서리 수호자 근처: 🧤 결투 버튼 (J) · 머리 위 🧤×2 · 보스 이름표 🧤×2', b0?.gloves === 2 && !btn.hidden && !btn.disabled && /결투/.test(btn.text) && /J/.test(btn.text) && tag === '🧤×2' && /🧤×2/.test(bar), JSON.stringify({ b0, btn, tag, bar }));
    const sBtn = await S.evaluate(() => document.getElementById('btn-duel').hidden);
    check('여우신사가 아니면 결투 버튼 없음', sBtn === true);
    await S.evaluate((id) => window.__game.room.send('duelStart', { id }), boss); await sleep(400);
    check('여우신사가 아니면 서버가 결투를 안 열어 줌', !(await info(F))?.active);
    await dbg(F, { action: 'tp', x: b0.x - 1400, y: b0.y }); await sleep(300);
    await F.evaluate((id) => window.__game.room.send('duelStart', { id }), boss); await sleep(400);
    check('반경 300 밖이면 결투 안 됨', !(await info(F))?.active && /가까이/.test(await lastErr(F)), await lastErr(F));
    await dbg(F, { action: 'tp', x: b0.x - 180, y: b0.y }); await sleep(900);
    await shot(F, '1_glove_button.png');

    // 세상 상태 (결투 전)
    const world = async () => {
      const w = await F.evaluate(() => { const s = window.__game.room.state; const ms = []; s.monsters.forEach((m, k) => { if (m.kind === 'zombie') ms.push([k, Math.round(m.x), Math.round(m.y)]); }); return { phaseLeft: s.phaseLeft, ms }; });
      return { ...w, now: (await info(F))?.now };
    };
    // ② J 키로 결투 신청
    await F.keyboard.press('KeyJ');
    let started = await F.waitForFunction(() => window.__duel.store.active, null, { timeout: 4000 }).then(() => true, () => false);
    for (let i = 0; !started && i < 2; i++) {
      // 54단계: 보스가 움직여 300 밖이 되거나 키 입력이 씹히면 다시 가까이 가서 한 번 더 (원인을 남김)
      console.log('   J 재시도', await lastErr(F));
      const bb = await F.evaluate((id) => { const m = window.__game.room.state.monsters.get(id); return m ? { x: m.x, y: m.y } : null; }, boss);
      if (bb) await dbg(F, { action: 'tp', x: bb.x - 180, y: bb.y });
      await sleep(900); await F.bringToFront();
      await F.keyboard.press('KeyJ');
      started = await F.waitForFunction(() => window.__duel.store.active, null, { timeout: 4000 }).then(() => true, () => false);
    }
    const w0 = await world();
    await sleep(700);
    const view = await F.evaluate(() => { const g = window.__game.game; return { duel: g.scene.isActive('duel'), gameCam: g.scene.getScene('game').cameras.main.visible, ui: !document.getElementById('duel-ui').hidden, hud: getComputedStyle(document.getElementById('hud')).visibility, cls: document.body.classList.contains('duel-on'), fox: document.getElementById('duel-ui').classList.contains('is-fox') }; });
    check('J → 결투 시작: 격투 화면(Scene "duel") · 바깥 화면 숨김 · 결투 글자판', started && view.duel && !view.gameCam && view.ui && view.hud === 'hidden' && view.fox, JSON.stringify(view));
    const sView = await S.evaluate(() => ({ duel: window.__game.game.scene.isActive('duel'), ui: !document.getElementById('duel-ui').hidden, fox: document.getElementById('duel-ui').classList.contains('is-fox'), fan: !!document.getElementById('duel-cheer-btn').offsetParent }));
    check('관중(같은 방 다른 사람)도 결투 화면을 봄 · 📣 응원 버튼', sView.duel && sView.ui && !sView.fox && sView.fan, JSON.stringify(sView));
    await sleep(500);
    const big = await F.evaluate(() => document.getElementById('duel-big').textContent);
    check('"신사의 결투!" 큰 글씨', /신사의 결투/.test(big), big);
    await shot(F, '2_intro.png');
    await F.waitForFunction(() => window.__duel.store.snap?.ph === 'fight', null, { timeout: 6000 }).catch(() => {});
    await sleep(250);
    const fightUi = await F.evaluate(() => ({ big: document.getElementById('duel-big').textContent, help: !document.getElementById('duel-help').hidden, helpText: document.getElementById('duel-help').textContent, time: document.getElementById('duel-time').textContent, pips: document.querySelectorAll('#duel-gauge .pip').length }));
    check('"FIGHT!" · 커맨드 표 3초 · 60초 시계 · 게이지 3칸', fightUi.big === 'FIGHT!' && fightUi.help && /나비 땅장풍/.test(fightUi.helpText) && /필살/.test(fightUi.helpText) && Number(fightUi.time) >= 58 && fightUi.pips === 3, JSON.stringify(fightUi));
    const mood = await F.evaluate(() => { const g = window.__game.game.scene.getScene('game'); g.updateMusic(); return window.__game.music.currentMood; });
    check('결투 중 배경음은 보스 곡', mood === 'boss', mood);
    await shot(F, '3_fight_help.png');
    await sleep(DUEL.helpMs);
    check('커맨드 표는 3초 뒤 사라짐', await F.evaluate(() => document.getElementById('duel-help').hidden));

    // 세상 멈춤
    const w1 = await world();
    check('결투 중 바깥 세상 멈춤 (게임 시간 · 낮/밤 시계 · 몬스터 위치)', w0.now === w1.now && w0.phaseLeft === w1.phaseLeft && JSON.stringify(w0.ms) === JSON.stringify(w1.ms) && w0.ms.length > 0, JSON.stringify({ w0, w1 }));
    // 바깥 키는 막힘 (평소 공격/이동 안 감)
    const p0 = await meState(F);
    await F.keyboard.down('ArrowLeft'); await sleep(400); await F.keyboard.up('ArrowLeft');
    const p1 = await meState(F);
    check('결투 중엔 바깥 캐릭터가 안 움직임', p0.x === p1.x && p0.y === p1.y);

    // ③ 키보드 커맨드: ↓ → + J (넉넉한 판정)
    await dbg(F, { action: 'duel', op: 'ai', mode: 'off' });
    await dbg(F, { action: 'duel', op: 'hazards', on: false }); // 48단계 무대 기술이 기술 확인 중에 끼어들지 않게
    await duelSet(F, { foxX: 300, bossX: 700, reset: true }); await sleep(200);
    await F.evaluate(() => (window.__fx = []));
    await F.keyboard.down('KeyS'); await sleep(40);
    await F.keyboard.down('KeyD'); await sleep(30);
    await F.keyboard.up('KeyS'); await sleep(30);
    await F.keyboard.press('KeyJ'); await sleep(30);
    await F.keyboard.up('KeyD');
    await sleep(500);
    const fx1 = await F.evaluate(() => window.__fx.filter(f => f.e === 'tech').map(f => f.tech));
    const proj = await F.evaluate(() => window.__duel.store.snap.p.map(p => p[1]));
    check('키보드 S·D(↓ →) + J → 나비 땅장풍 (↘ 없이도)', fx1.includes('butterfly') && (proj.includes('butterfly') || (await F.evaluate(() => window.__fx.some(f => f.e === 'hit')))), JSON.stringify({ fx1, proj }));
    await shot(F, '4_butterfly.png');
    // 폰 기술 버튼 (리본)
    await duelSet(F, { foxX: 400, bossX: 480, reset: true }); await sleep(150);
    await F.evaluate(() => (window.__fx = []));
    await F.evaluate(() => document.body.classList.add('touch'));
    const padShown = await F.evaluate(() => !!document.querySelector('#duel-pad .duel-techs button[data-tech="ribbon"]').offsetParent && document.querySelectorAll('#duel-pad .duel-techs button').length === 5 && document.querySelectorAll('#duel-pad .duel-btns button').length === 4);
    await shot(F, '5_phone_pad.png');
    // 앞 기술이 끝나고 이어 넣기 시간(700ms) 안에 다시 누름 — 앞 기술 도중 누른 것은 버려질 수 있어 3타가 나올 때까지 (최대 8번)
    for (let k = 0; k < 8; k++) {
      await F.dispatchEvent('#duel-pad .duel-techs button[data-tech="ribbon"]', 'pointerdown');
      await sleep(300);
      const hits = await F.evaluate(() => window.__fx.filter(f => f.e === 'hit').map(f => f.move));
      if (hits.includes('ribbon3')) break;
    }
    await sleep(400);
    await F.evaluate(() => document.body.classList.remove('touch'));
    const rib = await F.evaluate(() => window.__fx.filter(f => f.e === 'hit').map(f => f.move));
    check('폰: 방향 버튼 · 4버튼 · 기술 버튼 5개 → 리본 3연타가 이어짐', padShown && rib.filter(m => m.startsWith('ribbon')).join() === 'ribbon1,ribbon2,ribbon3', JSON.stringify({ padShown, rib }));

    // 응원 (관중)
    await sleep(300);
    const ch0 = (await info(F)).sim.cheer;
    await S.evaluate(() => (window.__cheers = []));
    await S.keyboard.press('Space'); await sleep(600);
    await S.keyboard.press('Space'); await sleep(600);
    await S.keyboard.press('Space'); await sleep(650);
    // 0.5초 안에 여러 번 (서버도 막음)
    await S.evaluate(() => { for (let i = 0; i < 5; i++) window.__game.room.send('duelCheer'); });
    await sleep(500);
    const mine = await S.evaluate((id) => window.__cheers.filter(c => c.id === id).length, sId);
    check('📣 응원: 관중 키(Space) · 0.5초에 1번까지', mine === 4, `${mine}번 (3 + 몰아서 5번 중 1번)`);
    const fans = await F.evaluate((id) => { const d = window.__game.game.scene.getScene('duel'); const f = d.fans.get(id); return { has: !!f, n: d.fans.size }; }, sId);
    check('응원하는 사람이 관중석에 작게 나옴', fans.has, JSON.stringify(fans));
    await S.click('.duel-emotes button[data-emote="emote_heart"]'); await sleep(400);
    await shot(S, '6_spectator.png');
    // 함성: 응원 게이지를 채움
    const nBefore = await S.evaluate((id) => window.__cheers.filter(c => c.id === id).length, sId);
    for (let i = 0; i < 12; i++) { await S.evaluate(() => window.__game.room.send('duelCheer')); await sleep(560); }
    const nAfter = await S.evaluate((id) => window.__cheers.filter(c => c.id === id).length, sId);
    const ci = (await info(F))?.sim;
    const roarSeen = await F.evaluate(() => window.__fx.some(f => f.e === 'roar'));
    const roarUi = await F.evaluate(() => document.getElementById('duel-cheer-label').textContent);
    check('응원 게이지가 가득 → "관중의 함성!" (공격력 +30% · 5초)', roarSeen && /관중의 함성/.test(roarUi), JSON.stringify({ ch0, roarUi, nBefore, nAfter, cheer: ci?.cheer, roar: ci?.roarLeft, phase: ci?.phase }));
    await shot(F, '7_roar.png');
    const pauseTbl = await F.evaluate(() => { const d = document.getElementById('pause-duel-cmds'); return d ? d.textContent : ''; });
    check('일시정지 메뉴에도 커맨드 표', /나비넥타이 난무/.test(pauseTbl) && /신사의 악수/.test(pauseTbl));

    // ④ 이김 → 50% 피해
    await duelSet(F, { bossHp: 1, foxX: 560, bossX: 640, reset: true }); await sleep(150);
    await F.keyboard.press('KeyJ');
    const ended1 = await waitEnd(F);
    const e1 = await F.evaluate(() => window.__ends.slice(-1)[0]);
    await sleep(400);
    const b1 = await monster(F, boss);
    const back = await F.evaluate(() => ({ duel: window.__game.game.scene.isActive('duel'), cam: window.__game.game.scene.getScene('game').cameras.main.visible, ui: document.getElementById('duel-ui').hidden, cls: document.body.classList.contains('duel-on') }));
    check('이김: K.O.! → 원래 화면 · 수호자 최대 체력 50% 피해', ended1 && e1?.win && e1.effect === 'hp50' && Math.abs(b0.hp - b1.hp - b0.maxHp * 0.5) <= b0.maxHp * 0.03 && !back.duel && back.cam && back.ui && !back.cls, JSON.stringify({ e1, b0: b0.hp, b1: b1?.hp, back }));
    const w2 = await world();
    check('결투가 끝나면 세상이 다시 움직임', w2.now > w1.now, `${w1.now} → ${w2.now}`);
    // 30초 기다림
    await F.evaluate(() => (window.__errs = []));
    await sleep(1200);
    const b1b = await monster(F, boss);
    const tag2 = await F.evaluate((id) => window.__game.game.scene.getScene('game').monsters.get(id)?.gloveTag?.text ?? '', boss);
    await F.keyboard.press('KeyJ'); await sleep(500);
    check('두 번째 결투는 30초 뒤부터 (🧤×1 · 남은 초 표시)', !(await info(F)).active && b1b.gloves === 1 && b1b.wait > 25 && /초/.test(tag2), JSON.stringify({ b1b, tag2, err: await lastErr(F) }));
    // 기다림 건너뛰기 → 두 번째: 짐 (시간 끝)
    await dbg(F, { action: 'duel', op: 'cool' }); await sleep(1200);
    // 55단계: 수호자가 돌진(불 = 돌진형)으로 자리를 옮길 수 있어 다시 옆으로 감
    { const m = await monster(F, boss); await dbg(F, { action: 'tp', x: m.x - 150, y: m.y }); await sleep(300); }
    await F.keyboard.press('KeyJ');
    await F.waitForFunction(() => window.__duel.store.active, null, { timeout: 4000 }).catch(() => {});
    const i2 = await info(F);
    await duelSet(F, { skipIntro: true }); await dbg(F, { action: 'duel', op: 'ai', mode: 'off' }); await sleep(200);
    await duelSet(F, { foxHp: 300, time: 300 });
    const ended2 = await waitEnd(F);
    const e2 = await F.evaluate(() => window.__ends.slice(-1)[0]);
    const b2 = await monster(F, boss);
    await sleep(300);
    const m1 = await meState(F);
    await F.keyboard.down('ArrowRight'); await sleep(900); await F.keyboard.up('ArrowRight');
    const m2 = await meState(F);
    const dazedTag = await F.evaluate(() => !!window.__game.game.scene.getScene('game').localView.dazeFx);
    check('짐 (시간 끝 · 체력 비율 낮음): 여우신사 기절 💫 · 못 움직임 · 보스 체력 그대로', i2.round === 2 && ended2 && e2 && !e2.win && e2.reason === 'time' && e2.effect === 'stun' && m1.dazed && dazedTag && Math.hypot(m2.x - m1.x, m2.y - m1.y) < 2 && b2.hp >= b1.hp - b1.maxHp * 0.03, JSON.stringify({ round: i2.round, e2, m1, m2, b1: b1.hp, b2: b2.hp }));
    await shot(F, '8_dazed.png');
    await sleep(DUEL.loseStunMs - 1000);
    const m3 = await meState(F);
    await F.keyboard.down('ArrowRight'); await sleep(700); await F.keyboard.up('ArrowRight');
    const m4 = await meState(F);
    check('5초 뒤 기절이 풀리고 다시 움직임', !m3.dazed && Math.hypot(m4.x - m3.x, m4.y - m3.y) > 20, JSON.stringify({ m3, m4 }));
    // 세 번째: 보스마다 2번
    await dbg(F, { action: 'duel', op: 'cool' }); await sleep(1200);
    await F.evaluate(() => (window.__errs = []));
    { const m = await monster(F, boss); await dbg(F, { action: 'tp', x: m.x - 150, y: m.y }); await sleep(300); }
    await F.evaluate((id) => window.__game.room.send('duelStart', { id }), boss); await sleep(500);
    const b3 = await monster(F, boss);
    const btn3 = await F.evaluate(() => document.getElementById('btn-duel').textContent);
    check('보스마다 한 판에 2번까지 (🧤×0 · 세 번째는 안 열림)', !(await info(F)).active && b3.gloves === 0 && /두 번/.test(await lastErr(F)), JSON.stringify({ b3, btn3, err: await lastErr(F) }));

    // 두 번 다 이기면: 수호자는 쓰러짐
    const boss2 = await spawnBoss(F, 'frost_guardian', 160);
    await dbg(F, { action: 'stunAll', ms: 60000 });
    await sleep(1300);
    const near = async (id) => { const m = await monster(F, id); if (m) await dbg(F, { action: 'tp', x: m.x - 150, y: m.y }); await sleep(300); };
    const winOnce = async (id) => {
      await F.evaluate(() => { window.__errs = []; window.__ends = []; });
      await near(id);
      await F.evaluate((id) => window.__game.room.send('duelStart', { id }), id);
      const ok = await F.waitForFunction(() => window.__duel.store.active, null, { timeout: 4000 }).then(() => true, () => false);
      if (!ok) console.log('  (결투 안 열림)', id, await lastErr(F));
      await duelSet(F, { skipIntro: true }); await dbg(F, { action: 'duel', op: 'ai', mode: 'off' });
      for (let i = 0; i < 20; i++) { const st = await info(F); if (st?.sim?.phase === 'fight' && st.sim.ai === 'off') break; await sleep(100); }
      await duelSet(F, { bossHp: 1, foxX: 560, bossX: 640, reset: true }); await sleep(100);
      await F.evaluate(() => window.__game.room.send('duelInput', { h: 0, p: ['lp'] }));
      if (!(await waitEnd(F))) { const st = await info(F); console.log('  (안 끝남)', JSON.stringify({ act: st?.active, ph: st?.sim?.phase, ai: st?.sim?.ai, fox: st?.sim?.fox, boss: st?.sim?.boss, res: st?.sim?.result, store: await store(F) })); }
      await sleep(400);
      return F.evaluate(() => window.__ends.slice(-1)[0]);
    };
    const f1 = await winOnce(boss2);
    await dbg(F, { action: 'duel', op: 'cool' }); await sleep(1200);
    const f2 = await winOnce(boss2);
    const gone = await monster(F, boss2);
    check('같은 수호자에게 두 번 다 이기면 쓰러짐', f1?.win && f2?.win && f2.effect === 'down' && (!gone || gone.hp <= 0), JSON.stringify({ f1: f1?.effect, f2: f2?.effect, gone }));
    // 끝판왕: 25% → 두 번째 이기면 50% 까지
    const ov = await spawnBoss(F, 'overlord', 160);
    await dbg(F, { action: 'stunAll', ms: 60000 });
    await sleep(1300);
    const o0 = await monster(F, ov);
    const g1 = await winOnce(ov);
    const o1 = await monster(F, ov);
    await dbg(F, { action: 'duel', op: 'cool' }); await sleep(1200);
    const g2 = await winOnce(ov);
    const o2 = await monster(F, ov);
    check('끝판왕: 이기면 25% 피해 · 두 번 다 이기면 최대 체력 50% 까지', g1?.effect === 'hp25' && Math.abs(o0.hp - o1.hp - o0.maxHp * 0.25) <= o0.maxHp * 0.03 && g2?.effect === 'half' && Math.abs(o2.hp - o0.maxHp * 0.5) <= o0.maxHp * 0.03, JSON.stringify({ g1: g1?.effect, g2: g2?.effect, o0: o0?.hp, o1: o1?.hp, o2: o2?.hp, max: o0?.maxHp }));
    check('페이지 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  } catch (e) {
    check('예외 없이 끝남', false, e.stack);
  }
  await browser.close();
  console.log(fails ? `❌ 실패 ${fails}` : '모두 통과');
  process.exit(fails ? 1 : 0);
})();
