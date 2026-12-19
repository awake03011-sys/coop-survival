// 43-2단계: 히든 캐릭터는 히든답게 (네 숨은 친구 강화 + 공통 보너스)
//   ① 데이터: 값은 데이터 파일 한곳 · 세 번째 스킬(C) · 밤마다 1번 규칙 · 복권/할인/봇 상한 계산 · README (비밀 방법 없음)
//   ② 🐰 떡방아 잔치: 반경 안 아군 + 봇 배고픔 100 · 체력 40% · 빨라짐 · 낮 쿨 90초 · 밤 1번
//   ③ 🎩 여우신사: 집사 봇(나비넥타이 · 상한 8) · 지휘(봇 체력 ×1.5) · 반짝 인사 팬 💕 · 티타임(무적 + 50%) · 복권 좋은 상품 +10%p
//   ④ 🎁 상자 고양이: 깜짝 상자(대상 안 됨 · 무적 아님 · 다시 누르면/4초 뒤 "짠!") · 3D라서(투사체 30% 비껴감)
//   ⑤ 🌟 숨은 친구 보너스 +20% (점수 내역 한 줄) · 일반 직업은 없음
//   ⑥ 폰: 세 번째 스킬 버튼이 부채꼴 안에서 안 겹침 · 누르면 스킬 · 튜토리얼 말풍선 넓게 (미니맵과 안 겹침)
const E2E = require('./lib.cjs');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3416), OUT = E2E.outDir('s43b');
const D = E2E.ROOT + '/server/dist/shared/src';
const { CLASSES } = require(D + '/data/classes.js');
const HP = require(D + '/data/hiddenPlus.js');
const GF = require(D + '/data/gentfox.js');
const PT = require(D + '/data/painter.js');
const BOTS = require(D + '/data/bots.js');
const HK = require(D + '/data/hotkeys.js');

(async () => {
  // ══ ① 데이터 ══
  const C = CLASSES;
  check('궁극기(61단계): 달토끼 떡방아 잔치 (90초 · 밤마다 1번)', C.moonbunny.ult?.id === 'tteok_party' && C.moonbunny.ult.cooldownMs === 90000 && C.moonbunny.ult.nightOnce === true);
  check('61단계: 상자 고양이 깜짝 상자는 스킬2 (20초) · 시점 비틀기가 궁극기', C.boxcat.skill2?.id === 'surprise_box' && C.boxcat.skill2.cooldownMs === 20000 && !C.boxcat.skill2.nightOnce && C.boxcat.ult?.id === 'paper_tilt');
  check('궁극기(61단계): 여우신사 티타임 (60초 · 밤마다 1번)', C.gentfox.ult?.id === 'tea_time' && C.gentfox.ult.cooldownMs === 60000 && C.gentfox.ult.nightOnce === true);
  check('61단계: 옛 세 번째 · 네 번째 스킬 칸 없음 · 화가 궁극기 = 명화 낙하', Object.values(C).every(c => !c.skill3 && !c.skill4) && C.painter.ult?.id === 'masterpiece_drop');
  const T = HP.TTEOK_PARTY;
  check('떡방아 값: 반경 300 · 배고픔 100 · 40% · +15% 10초', T.radius === 300 && T.hunger === 100 && T.healPct === 0.4 && T.speedMul === 1.15 && T.speedMs === 10000);
  check('깜짝 상자 값: 4초 · "짠!" · 3D라서 30% "슉~"', HP.SURPRISE_BOX.hideMs === 4000 && HP.SURPRISE_BOX.text === '짠!' && HP.SURPRISE_BOX.damage > 0 && HP.BOX_DEFLECT.chance === 0.3 && HP.BOX_DEFLECT.text === '슉~');
  check('숨은 친구 보너스 +20% (계산)', HP.HIDDEN_BONUS.pct === 20 && HP.hiddenBonusOf(50) === 10 && HP.hiddenBonusOf(0) === 0 && HP.HIDDEN_BONUS.label === '🌟 숨은 친구 보너스');
  const nr = (o) => HP.nightOnceReady({ night: false, day: 3, usedNightDay: -1, readyAt: 1000, now: 0, ...o });
  check('밤마다 1번 규칙: 밤엔 쿨타임 무시 1번 · 낮엔 쿨타임', nr({ night: true }) && !nr({ night: true, usedNightDay: 3 }) && nr({ night: true, usedNightDay: 2 }) && !nr({}) && nr({ now: 1000 }));
  check('화가 강화: 30초 · 45초 · 2마리 · 70% / 50% · 액자 +50%', C.painter.skill.cooldownMs === 30000 && PT.PAINT_SUMMON.lifeMs === 45000 && PT.PAINT_SUMMON.max === 2 && PT.PAINT_SUMMON.power === 0.7 && PT.PAINT_SUMMON.guardianPower === 0.5 && PT.PAINT_FRAME.dps === 12);
  check('오늘의 영감 50 / 15 / 35', PT.INSPIRE_GROUP_CHANCE.good === 0.5 && PT.INSPIRE_GROUP_CHANCE.bad === 0.15 && PT.INSPIRE_GROUP_CHANCE.odd === 0.35);
  check('여우신사 강화 값: 지목 +40% · 5마리 · 팬 10초 · 티타임 3초 50% · 지휘 260 ×1.5 · 할인 20%', GF.FOX_POINT.markMul === 1.4 && GF.FOX_POINT.maxMarks === 5 && GF.FOX_FAN.lifeMs === 10000 && GF.FOX_FAN.label === '🎩 팬' && GF.FOX_FAN.heart === '💕' && GF.FOX_TEA.invulnMs === 3000 && GF.FOX_TEA.healPct === 0.5 && GF.FOX_COMMAND.radius === 260 && GF.FOX_COMMAND.hpMul === 1.5 && GF.FOX_COMMAND.dmgMul === 1.5 && GF.FOX_EYE.shopDiscount === 0.2 && GF.FOX_EYE.goodBonus === 0.1 && GF.FOX_BUTLER.name === '🤵 집사 봇');
  check('상점 할인: 여우신사만 20%', GF.foxPrice(100, 'gentfox') === 80 && GF.foxPrice(100, 'warrior') === 100 && GF.foxPrice(1, 'gentfox') >= 1);
  const pz = (b) => { const ps = PT.lotteryPrizes(b); const tot = ps.reduce((a, p) => a + p.weight, 0); const g = ps.find(p => p.id === 'gear').weight / tot; return { g, tot, none: ps.find(p => p.id === 'none').weight }; };
  const z0 = pz(0), z1 = pz(0.1);
  check('복권: 좋은 상품 +10%p (합은 그대로)', Math.abs(z1.g - z0.g - 0.1) < 1e-9 && Math.abs(z1.tot - z0.tot) < 1e-9 && z1.none < z0.none, JSON.stringify({ z0, z1 }));
  const bp = BOTS.botPlan(8, 2, [3], 1);
  check('봇 상한: 집사 봇 포함 방 전체 8', bp.butlers === 1 && bp.total <= 8, JSON.stringify(bp));
  check('키: R = 궁극기 · 고급 요리 L · 겹치는 키 없음', HK.KEY_ACTION_BY_ID.ult?.code === 'KeyR' && HK.KEY_ACTION_BY_ID.advCook?.code === 'KeyL' && HK.SHADOWABLE.has('ult') && !HK.KEY_ACTION_BY_ID.skill3);
  const clashes = HK.allClashes({});
  check('키 충돌 없음', clashes.length === 0, JSON.stringify(clashes).slice(0, 200));
  check('명령 버튼판 15칸 · 궁극기 들어감', HK.COMMAND_CARD.self.length === 15 && HK.COMMAND_CARD.self.some(c => c.id === 'ult'));
  const readme = fs.readFileSync(path.join(E2E.ROOT, 'README.md'), 'utf8');
  const sec = readme.split('## 43-2단계')[1]?.split('\n## ')[0] ?? '';
  check('README 43-2단계 · 비밀 방법 없음', sec.length > 100 && !/넥타이|7\s*번|일곱|3\s*초 안|구석[^\n]{0,20}누르|버전 글씨/.test(sec));
  const newSrc = ['shared/src/data/hiddenPlus.ts', 'shared/src/data/gentfox.ts', 'shared/src/data/classes.ts', 'client/src/audio/sfx.ts'].map(f => fs.readFileSync(path.join(E2E.ROOT, f), 'utf8')).join('\n');
  check('새 글에 윈도우 10 에서 깨지는 이모지 없음', !/[\u{1FA70}-\u{1FAFF}\u{1F9A5}-\u{1F9AA}\u{1F9AE}-\u{1F9AF}\u{1F971}\u{1F97B}\u{1F7E0}-\u{1F7EB}\u{1F90D}-\u{1F90F}]/u.test(newSrc));

  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1', DAY_SECONDS: '900', NIGHT_SECONDS: '900' });
  const browser = await chromium.launch();
  const errors = [];
  const open = async (ctxOpts = {}, room = '', tut = false) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, ...ctxOpts });
    const p = await ctx.newPage();
    p.on('pageerror', e => errors.push(e.message));
    await p.addInitScript((tut) => { if (!tut) localStorage.setItem('coop-survival.tutorialDone', '1'); }, tut);
    await p.goto(`http://localhost:${PORT}/?${room ? `room=${room}&` : ''}debug=1&quick=1`);
    await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
    await sleep(500);
    await p.evaluate(() => {
      const r = window.__game.room;
      window.__ev = { skill: [], err: [], tea: [], pop: [], dodge: [], bye: [], reb: [], lot: null, hi: null };
      r.onMessage('skill', e => window.__ev.skill.push(e)); r.onMessage('skillError', e => window.__ev.err.push(e));
      r.onMessage('teaTime', e => window.__ev.tea.push(e)); r.onMessage('boxPop', e => window.__ev.pop.push(e));
      r.onMessage('boxDodge', e => window.__ev.dodge.push(e)); r.onMessage('fanBye', e => window.__ev.bye.push(e));
      r.onMessage('rebirthReward', e => window.__ev.reb.push(e)); r.onMessage('lotteryOdds', e => (window.__ev.lot = e));
      r.onMessage('hiddenInfo', e => (window.__ev.hi = e));
    });
    return p;
  };
  const dbg = (p, o) => p.evaluate((o) => window.__game.room.send('debug', o), o);
  const send = (p, t, o) => p.evaluate(([t, o]) => window.__game.room.send(t, o), [t, o]);
  const ev = (p, k) => p.evaluate((k) => window.__ev[k], k);
  const clr = (p, k) => p.evaluate((k) => (window.__ev[k] = []), k);
  const me = (p) => p.evaluate(() => { const r = window.__game.room; const m = r.state.players.get(r.sessionId); return { id: r.sessionId, cls: m.cls, hp: m.hp, maxHp: m.maxHp, x: m.x, y: m.y, hunger: m.hunger, paint: m.paint, xp: m.xp, lv: m.level }; });
  const info = async (p) => {
    await p.evaluate(() => (window.__ev.hi = null));
    await dbg(p, { action: 'hiddenInfo' });
    await p.waitForFunction(() => window.__ev.hi, null, { timeout: 5000 });
    return p.evaluate(() => window.__ev.hi);
  };
  const pick = async (p, cls, touch = false) => {
    await p.locator(`#class-cards .class-card[data-cls="${cls}"]`).click(); await E2E.confirmPick(p); await sleep(300);
    if (touch) await E2E.confirmPick(p);
    await sleep(900);
  };
  const btn3 = (p, id = 'btn-ult') => p.evaluate(([id]) => { const b = document.getElementById(id); const r = b.getBoundingClientRect(); return { hidden: b.hidden, vis: r.width > 0 && getComputedStyle(b).display !== 'none', icon: b.querySelector('.icon')?.textContent, text: b.querySelector('.cd-text')?.textContent, on: b.classList.contains('on') }; }, [id]);

  try {
    // ══ ② 🐰 떡방아 잔치 ══
    const P = await open();
    const room = await P.evaluate(() => window.__game.room.roomId);
    for (const k of [undefined, 'box', 'admin', 'fox']) await dbg(P, { action: 'hiddenOpen', k });
    await sleep(600);
    await pick(P, 'moonbunny');
    const Q = await open({}, room);
    await pick(Q, 'warrior');
    const p0 = await me(P);
    await dbg(Q, { action: 'tp', x: p0.x + 120, y: p0.y });
    for (const x of [P, Q]) { await dbg(x, { action: 'safeOff' }); await dbg(x, { action: 'hurt', amount: 60 }); await dbg(x, { action: 'hunger', value: 10 }); }
    await dbg(P, { action: 'botsOwned', n: 2 }); await sleep(1500);
    let hi = await info(P);
    for (const b of hi.bots) await dbg(P, { action: 'botGoto', role: b.role, x: p0.x - 100, y: p0.y + 60, holdMs: 8000, tp: true });
    await sleep(600);
    const b3 = await btn3(P);
    check('PC: 궁극기 버튼 🍡 (R)', !b3.hidden && b3.vis && b3.icon === '🍡', JSON.stringify(b3));
    const a0 = await me(P), q0 = await me(Q);
    await P.keyboard.press('KeyR'); await sleep(700);
    const a1 = await me(P), q1 = await me(Q);
    const tk = (await ev(P, 'skill')).find(e => e.skill === 'tteok_party');
    check('R 키로 떡방아 잔치 (slot 3)', !!tk && tk.slot === 3 && tk.r === 300, JSON.stringify(tk));
    check('나 · 동료: 배고픔 100 · 체력 40% 회복', a1.hunger === 100 && q1.hunger === 100 && a1.hp - a0.hp === Math.min(a0.maxHp - a0.hp, Math.round(a0.maxHp * 0.4)) && q1.hp - q0.hp === Math.min(q0.maxHp - q0.hp, Math.round(q0.maxHp * 0.4)), JSON.stringify({ a0, a1, q0, q1 }));
    check('떡 표시(빨라짐) 켜짐', (a1.paint & PT.PAINT_BIT.tteok) && (q1.paint & PT.PAINT_BIT.tteok), `${a1.paint} ${q1.paint}`);
    hi = await info(P);
    const botIds = hi.bots.map(b => b.id);
    check('봇도 받음', botIds.length > 0 && tk.ids.some(id => botIds.includes(id)), JSON.stringify({ ids: tk.ids, botIds }));
    check('낮 쿨타임 90초', hi.skill3 > 85000 && hi.skill3 <= 90000, String(hi.skill3));
    await P.screenshot({ path: `${OUT}t43b_tteok.png` });
    await send(P, 'skill3', {}); await sleep(400);
    check('쿨타임 중엔 못 씀', (await ev(P, 'err')).some(e => /초 뒤/.test(e.reason)));
    // 밤: 쿨타임과 상관없이 1번
    await dbg(P, { action: 'god' }); await dbg(Q, { action: 'god' });
    await dbg(P, { action: 'skipPhase' }); await sleep(800);
    hi = await info(P);
    check('밤이 됨', hi.phase === 'night', hi.phase);
    await clr(P, 'skill'); await clr(P, 'err');
    await P.keyboard.press('KeyR'); await sleep(500);
    const nt = (await ev(P, 'skill')).find(e => e.skill === 'tteok_party');
    check('밤: 쿨타임 중이어도 1번 씀', !!nt && nt.night === hi.day, JSON.stringify(nt));
    await send(P, 'skill3', {}); await sleep(500);
    check('밤: 두 번째는 "이미 썼어요"', (await ev(P, 'err')).some(e => /이미 썼어요/.test(e.reason)) && (await ev(P, 'skill')).filter(e => e.skill === 'tteok_party').length === 1);
    const bn = await btn3(P);
    check('버튼에 🌙 (오늘 밤은 썼음)', bn.text === '🌙', JSON.stringify(bn));
    await dbg(P, { action: 'skipPhase' }); await sleep(800);
    await dbg(P, { action: 'nuke' });
    await Q.context().close();
    await P.context().close();

    // ══ ③ 🎩 여우신사 ══
    const F = await open();
    const room2 = await F.evaluate(() => window.__game.room.roomId);
    await dbg(F, { action: 'hiddenOpen', k: 'fox' }); await sleep(500);
    await pick(F, 'gentfox');
    const W = await open({}, room2);
    await pick(W, 'warrior');
    await sleep(1500);
    hi = await info(F);
    const fid = (await me(F)).id;
    const butler = hi.bots.filter(b => b.name === GF.FOX_BUTLER.name && b.owner === fid);
    check('봇을 안 사도 🤵 집사 봇 1개 (호위봇 · 주인 = 여우신사)', butler.length === 1 && butler[0].role === 'guard', JSON.stringify(hi.bots));
    const tie = await F.evaluate((id) => window.__game.game.scene.getScene('game').botViews.get(id)?.hasBowtie, butler[0]?.id);
    check('집사 봇은 나비넥타이', tie === true, String(tie));
    await dbg(F, { action: 'botsOwned', n: 8 }); await dbg(W, { action: 'botsOwned', n: 8 }); await sleep(1500);
    hi = await info(F);
    check('방 전체 봇 상한 8 (집사 봇 포함)', hi.bots.length <= 8 && hi.bots.some(b => b.name === GF.FOX_BUTLER.name), String(hi.bots.length));
    // 지휘: 반경 260 안의 봇 체력 ×1.5
    const f0 = await me(F);
    const other = hi.bots.find(b => b.name !== GF.FOX_BUTLER.name && b.role !== 'guard') || hi.bots.find(b => b.name !== GF.FOX_BUTLER.name);
    await dbg(F, { action: 'botGoto', role: other.role, x: f0.x + 1500, y: f0.y, holdMs: 20000, tp: true }); await sleep(1500);
    hi = await info(F);
    const far = hi.bots.find(b => b.id === other.id);
    await dbg(F, { action: 'botGoto', role: other.role, x: f0.x + 80, y: f0.y + 40, holdMs: 20000, tp: true }); await sleep(1500);
    hi = await info(F);
    const near = hi.bots.find(b => b.id === other.id);
    check('지휘: 가까운 봇 체력 ×1.5 · 멀면 그대로', far && near && !hi.cmd.commanded.includes('x') && hi.cmd.commanded.includes(other.id) && Math.abs(near.maxHp - Math.round(far.maxHp * 1.5)) <= 1, JSON.stringify({ far: far?.maxHp, near: near?.maxHp, cmd: hi.cmd.commanded.length }));
    await dbg(F, { action: 'botsOwned', n: 0 }); await dbg(W, { action: 'botsOwned', n: 0 }); await sleep(800);

    // 반짝 인사 → 팬
    await dbg(F, { action: 'god' }); await dbg(W, { action: 'god' });
    await dbg(F, { action: 'bots', on: false });
    for (const [dx, dy] of [[90, 0], [-90, 0], [0, 90]]) await dbg(F, { action: 'spawn', kind: 'zombie', dx, dy });
    await sleep(400);
    await send(F, 'skill2', { ax: 1, ay: 0 }); await sleep(500);
    const wv = (await ev(F, 'skill')).find(e => e.skill === 'sparkle_wave');
    hi = await info(F);
    const fan = hi.allies.find(a => a.fan);
    check('반짝 인사: 멈춘 몬스터 1마리가 팬 (우리 편)', !!wv?.fan && fan?.id === wv.fan && fan.owner === fid && !wv.waved.includes(wv.fan), JSON.stringify({ wv, fan }));
    await sleep(400);
    const lab = await F.evaluate((id) => { const v = window.__game.game.scene.getScene('game').monsters.get(id); return { fan: v?.isFan, label: v?.allyLabelText }; }, wv?.fan);
    check('머리 위 이름표 "🎩 팬 …" · 💕', lab.fan === true && /^🎩 팬 /.test(lab.label || ''), JSON.stringify(lab));
    await F.screenshot({ path: `${OUT}t43b_fan.png` });
    const x0 = await me(F);
    await sleep(Math.max(0, fan ? fan.left - 1200 : 8000));
    await sleep(2500);
    const x1 = await me(F);
    const bye = await ev(F, 'bye');
    check('10초 뒤 하트를 날리며 사라짐 · 경험치 줌', bye.some(e => e.id === wv?.fan) && (x1.lv > x0.lv || x1.xp > x0.xp), JSON.stringify({ bye: bye.length, x0: [x0.lv, x0.xp], x1: [x1.lv, x1.xp] }));
    await dbg(F, { action: 'nuke' });
    await dbg(F, { action: 'bots', on: true }); await sleep(1500);

    // 티타임: 무적 3초 + 50% 회복 (봇 포함)
    await dbg(F, { action: 'god' }); await dbg(W, { action: 'god' }); // 끄기
    const fx = await me(F);
    await dbg(W, { action: 'tp', x: fx.x + 100, y: fx.y });
    for (const x of [F, W]) { await dbg(x, { action: 'safeOff' }); await dbg(x, { action: 'hurt', amount: 80 }); }
    await sleep(300);
    const t0 = await me(F), w0 = await me(W);
    check('궁극기 버튼 ☕', (await btn3(F)).icon === '☕');
    await F.keyboard.press('KeyR');
    await F.waitForFunction(() => window.__ev.tea.length > 0, null, { timeout: 4000 }).catch(() => {});
    const tea = (await ev(F, 'tea'))[0];
    const t1 = await me(F), w1 = await me(W);
    check('차를 따른 뒤 티타임 (나 · 동료 · 집사 봇)', !!tea && tea.ids.includes(fid) && tea.ids.includes(w1.id) && tea.ids.some(id => id.startsWith('bot:')), JSON.stringify(tea));
    const near5 = (a, b) => Math.abs(a - b) <= 5; // 자연 회복 몇 점은 봐줌
    check('최대 체력의 50% 회복', near5(t1.hp - t0.hp, Math.min(t0.maxHp - t0.hp, Math.round(t0.maxHp * 0.5))) && near5(w1.hp - w0.hp, Math.min(w0.maxHp - w0.hp, Math.round(w0.maxHp * 0.5))), JSON.stringify({ t0: t0.hp, t1: t1.hp, w0: w0.hp, w1: w1.hp }));
    await F.screenshot({ path: `${OUT}t43b_tea.png` });
    await dbg(F, { action: 'hurt', amount: 30 }); await sleep(200);
    check('3초 동안 무적', (await me(F)).hp >= t1.hp, String((await me(F)).hp));
    await sleep(3200);
    await dbg(F, { action: 'hurt', amount: 30 }); await sleep(200);
    check('3초 뒤엔 다시 피해', (await me(F)).hp < t1.hp);
    // 복권: 좋은 상품 +10%p
    await dbg(F, { action: 'lotteryOdds', n: 20000 }); await dbg(W, { action: 'lotteryOdds', n: 20000 });
    await F.waitForFunction(() => window.__ev.lot, null, { timeout: 5000 }); await W.waitForFunction(() => window.__ev.lot, null, { timeout: 5000 });
    const lf = await ev(F, 'lot'), lw = await ev(W, 'lot');
    const gf = (lf.counts.gear || 0) / lf.n, gw = (lw.counts.gear || 0) / lw.n;
    check('그림 복권: 여우신사는 좋은 장비 약 15% · 다른 직업 약 5%', gf > 0.13 && gf < 0.17 && gw > 0.035 && gw < 0.065, `${gf.toFixed(3)} / ${gw.toFixed(3)}`);
    await W.context().close();
    await F.context().close();

    // ══ ④ 🎁 상자 고양이 ══
    const B = await open();
    await dbg(B, { action: 'hiddenOpen', k: 'box' }); await sleep(500);
    await pick(B, 'boxcat');
    await dbg(B, { action: 'bots', on: false }); await dbg(B, { action: 'safeOff' }); await sleep(300);
    check('스킬2 버튼 🎁 (X)', (await btn3(B, 'btn-skill2')).icon === '🎁');
    await B.keyboard.press('KeyE'); await sleep(300);
    await dbg(B, { action: 'spawn', kind: 'zombie', dx: 110, dy: 0 }); await sleep(300);
    const zid = await B.evaluate(() => [...window.__game.room.state.monsters.entries()].find(([, m]) => m.kind === 'zombie')?.[0]);
    const zpos = () => B.evaluate(([id]) => { const r = window.__game.room; const m = r.state.monsters.get(id); const me = r.state.players.get(r.sessionId); return m ? { d: Math.hypot(m.x - me.x, m.y - me.y), hp: m.hp } : null; }, [zid]);
    const zA = await zpos();
    hi = await info(B);
    const bid = (await me(B)).id;
    check('상자 속 (상자 표시 · 버튼 켜짐)', hi.players[bid].box > 2500 && ((await me(B)).paint & PT.PAINT_BIT.box) && (await btn3(B, 'btn-skill2')).on, JSON.stringify(hi.players[bid]));
    await B.screenshot({ path: `${OUT}t43b_box.png` });
    await sleep(1800);
    const zB = await zpos();
    check('상자 속이면 몬스터가 다가오지 않음', zA && zB && zB.d >= zA.d - 30, JSON.stringify({ zA, zB }));
    const h0 = (await me(B)).hp;
    await dbg(B, { action: 'hurt', amount: 10 }); await sleep(200);
    check('무적은 아님 (피해는 받음)', (await me(B)).hp < h0);
    await B.keyboard.press('KeyE'); await sleep(500);
    const pop = (await ev(B, 'pop'))[0];
    const zC = await zpos();
    check('다시 누르면 "짠!" · 주변 몬스터 밀쳐 내고 피해', !!pop && pop.hit.includes(zid) && zC && zC.d > zB.d + 60 && zC.hp < zB.hp, JSON.stringify({ pop, zB, zC }));
    check('상자에서 나옴', !((await me(B)).paint & PT.PAINT_BIT.box) && !(await btn3(B, 'btn-skill2')).on);
    await dbg(B, { action: 'nuke' });
    await dbg(B, { action: 'skillReset' }); await clr(B, 'pop');
    await send(B, 'skill2', {}); await sleep(4600);
    check('4초가 지나면 저절로 "짠!"', (await ev(B, 'pop')).length === 1);
    // 3D라서: 몬스터 투사체 30% 비껴감
    await dbg(B, { action: 'god' });
    const bm = await me(B);
    for (let i = 0; i < 120; i++) { await dbg(B, { action: 'foxShot', x: bm.x, y: bm.y, dmg: 1 }); await sleep(40); }
    await sleep(1500);
    const dodge = (await ev(B, 'dodge')).length;
    check('3D라서: 투사체 약 30% 비껴감 "슉~"', dodge / 120 > 0.15 && dodge / 120 < 0.45, `${dodge}/120`);
    await B.context().close();

    // ══ ⑤ 숨은 친구 보너스 ══
    const R = await open();
    const room3 = await R.evaluate(() => window.__game.room.roomId);
    await dbg(R, { action: 'hiddenOpen', k: 'admin' }); await sleep(400);
    await pick(R, 'painter');
    const S = await open({}, room3);
    await pick(S, 'warrior');
    await dbg(R, { action: 'god' }); await dbg(S, { action: 'god' });
    for (let i = 0; i < 6; i++) { await dbg(R, { action: 'skipPhase' }); await sleep(500); }
    await dbg(R, { action: 'nuke' });
    await dbg(R, { action: 'suicide' }); await dbg(S, { action: 'suicide' });
    await R.waitForFunction(() => window.__ev.reb.length, null, { timeout: 8000 }).catch(() => {});
    await S.waitForFunction(() => window.__ev.reb.length, null, { timeout: 8000 }).catch(() => {});
    const rr = (await ev(R, 'reb'))[0], rs = (await ev(S, 'reb'))[0];
    check('숨은 친구(화가)로 끝난 판: 환생 포인트 +20%', rr && rr.hiddenBonus > 0 && rr.hiddenBonus === HP.hiddenBonusOf(rr.total - rr.hiddenBonus), JSON.stringify(rr && { total: rr.total, hb: rr.hiddenBonus }));
    check('일반 직업은 보너스 없음', rs && !rs.hiddenBonus, JSON.stringify(rs && { total: rs.total, hb: rs.hiddenBonus }));
    await sleep(800);
    const line = await R.evaluate(() => document.querySelector('#reward .hidden-bonus')?.textContent || '');
    check('점수 내역에 "🌟 숨은 친구 보너스 +20%"', /🌟 숨은 친구 보너스 \+20%/.test(line), line);
    await R.screenshot({ path: `${OUT}t43b_bonus.png` });
    await S.context().close();
    await R.context().close();

    // ══ ⑥ 폰 ══
    for (const [name, vp] of [['폰', { width: 390, height: 844 }], ['작은폰', { width: 360, height: 740 }], ['폰가로', { width: 844, height: 390 }]]) {
      const M = await open({ viewport: vp, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
      await dbg(M, { action: 'hiddenOpen', k: 'fox' }); await sleep(500);
      await pick(M, 'gentfox', true);
      await sleep(600);
      const lay = await M.evaluate(() => {
        const ids = ['btn-action', 'btn-skill', 'btn-dash', 'btn-interact', 'btn-skill2', 'btn-ult', 'btn-build'];
        const rs = ids.map(id => { const e = document.getElementById(id); const r = e?.getBoundingClientRect(); return { id, r, vis: !!e && !e.hidden && r.width > 0 && getComputedStyle(e).display !== 'none' }; }).filter(x => x.vis);
        const inter = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
        const s3 = rs.find(x => x.id === 'btn-ult');
        const over = s3 ? rs.filter(x => x !== s3 && inter(x.r, s3.r) > 1).map(x => x.id) : ['missing'];
        const c = s3 ? { x: s3.r.x + s3.r.width / 2, y: s3.r.y + s3.r.height / 2 } : null;
        return { has: !!s3, over, inView: !!s3 && s3.r.left >= 0 && s3.r.top >= 0 && s3.r.right <= innerWidth && s3.r.bottom <= innerHeight, top: c ? document.elementFromPoint(c.x, c.y)?.closest('#btn-ult') !== null : false, c, w: s3?.r.width };
      });
      check(`${name}: 궁극기 버튼이 부채꼴에서 안 겹침 · 화면 안`, lay.has && lay.over.length === 0 && lay.inView && lay.top && lay.w >= 34, JSON.stringify(lay));
      if (lay.c) { await M.touchscreen.tap(lay.c.x, lay.c.y); await sleep(1400); }
      const ts = (await ev(M, 'skill')).find(e => e.slot === 3);
      check(`${name}: 누르면 티타임`, !!ts && ts.skill === 'tea_time', JSON.stringify(ts));
      await M.screenshot({ path: `${OUT}t43b_${name}.png` });
      await M.context().close();
    }
    for (const [name, vp, old] of [['폰', { width: 390, height: 844 }, 111], ['작은폰', { width: 360, height: 740 }, 90]]) {
      const M = await open({ viewport: vp, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }, '', true);
      await pick(M, 'warrior', true);
      await sleep(800);
      const tb = await M.evaluate(() => {
        const t = document.getElementById('tutorial'); const b = t.querySelector('.tut-bubble').getBoundingClientRect(); const mm = document.getElementById('minimap').getBoundingClientRect();
        const inter = Math.max(0, Math.min(b.right, mm.right) - Math.max(b.left, mm.left)) * Math.max(0, Math.min(b.bottom, mm.bottom) - Math.max(b.top, mm.top));
        return { hidden: t.hidden, bw: Math.round(b.width), right: Math.round(b.right), mmLeft: Math.round(mm.left), inter, vw: innerWidth };
      });
      // 예전(43단계) 보이는 말풍선 폭: 폰 111px · 작은 폰 90px → 1.3배 넘게 · 미니맵과 안 겹침 · 화면 안
      check(`${name}: 튜토리얼 말풍선이 넓어짐 · 미니맵과 안 겹침`, !tb.hidden && tb.bw >= old * 1.3 && tb.inter === 0 && tb.right <= tb.vw, JSON.stringify(tb));
      await M.screenshot({ path: `${OUT}t43b_tutorial_${name}.png` });
      await M.context().close();
    }

    check('페이지 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  } catch (e) {
    check('예외 없이 끝남', false, e.stack);
  }
  await browser.close();
  console.log(fails ? `❌ 실패 ${fails}` : '모두 통과');
  process.exit(fails ? 1 : 0);
})();
