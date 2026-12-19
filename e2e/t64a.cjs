// 64단계 ①~⑤·⑦: 직업 다듬기
//   ① 스킬 키 Q·E·R · 상호작용 G (합치기 H · 모험 순간이동 C) · 옛 저장 키가 새 기본과 겹치면 정리
//   ② 직업별 최대 체력 (전사 > 건축가 > 채집가·사냥꾼 > 유니콘)
//   ③ 사냥꾼 화살비 아이콘 🌧️ · (바람걸음 · 풍요의 손 · 장인의 손길 · 거인의 분노 오라는 t61b·t61c·t61e)
//      운영자 [금빛 포탑 모두 빼기]
//   ④ 스킬 설명에 숫자 (shared 데이터에서 자동) — 직업 고르기 화면 · 스킬 버튼 설명
//   ⑤ 레벨업 능력에서 "약초 채집" · "따뜻한 손길" 빠짐
//   ⑦ 환생 상점 효과 ×1.5
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3641), OUT = E2E.outDir('t64a');
const KEY = 'k' + require('crypto').randomBytes(12).toString('hex');
const D = E2E.ROOT + '/server/dist/shared/src/';
const C = require(D + 'data/classes.js');
const H = require(D + 'data/hotkeys.js');
const P = require(D + 'data/perks.js');
const RB = require(D + 'rebirth.js');
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const errors = [];

async function open(browser, name, url, opts = {}) {
  const p = await (await browser.newContext({ viewport: { width: 1280, height: 820 } })).newPage();
  p.on('pageerror', e => errors.push(`${name}: ${e.message}`));
  await p.addInitScript(([name, keys]) => {
    if (sessionStorage.getItem('__init')) return;
    sessionStorage.setItem('__init', '1');
    localStorage.setItem('coop-survival.tutorialDone', '1');
    localStorage.setItem('coop-survival.name', name);
    if (keys) localStorage.setItem('coop-survival.keys.v1', JSON.stringify(keys));
  }, [name, opts.keys ?? null]);
  await p.goto(url);
  await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
  return p;
}

(async () => {
  // ── ① 키 (데이터)
  const code = (id) => H.KEY_ACTION_BY_ID[id]?.code;
  check('① 기본 키: 스킬 Q · 스킬2 E · 궁극기 R · 상호작용 G', code('skill') === 'KeyQ' && code('skill2') === 'KeyE' && code('ult') === 'KeyR' && code('interact') === 'KeyG', JSON.stringify(['skill', 'skill2', 'ult', 'interact'].map(code)));
  check('① 합치기 H · 모험 순간이동 C', code('merge') === 'KeyH' && code('advWarp') === 'KeyC', `${code('merge')} · ${code('advWarp')}`);
  check('① 기본 키끼리 겹치는 것 없음', H.allClashes({}).length === 0, JSON.stringify(H.allClashes({})));

  // ── ② 체력
  const hp = (id) => 100 + (C.CLASSES[id].hpBonus ?? 0);
  const rows = C.CLASS_IDS.map(id => `${C.CLASSES[id].icon}${C.CLASSES[id].name} ${hp(id)}`).join(' · ');
  console.log('   최대 체력:', rows);
  check('② 전사 > 건축가 > 채집가·사냥꾼 > 유니콘', hp('warrior') > hp('builder') && hp('builder') > hp('hunter') && hp('hunter') === hp('gatherer') && hp('gatherer') > hp('unicorn'), rows);
  check('② 수치: 전사 160 · 건축가 130 · 사냥꾼/채집가 115 · 유니콘 80', hp('warrior') === 160 && hp('builder') === 130 && hp('hunter') === 115 && hp('gatherer') === 115 && hp('unicorn') === 80);
  check('② 숨은 친구: 달토끼 90 · 상자 고양이 135 · 화가 115 · 여우신사 115', hp('moonbunny') === 90 && hp('boxcat') === 135 && hp('painter') === 115 && hp('gentfox') === 115);

  // ── ③ 아이콘
  check('③ 화살비 아이콘 🌧️ (우산 아님)', C.CLASSES.hunter.skill2?.icon === '🌧️', C.CLASSES.hunter.skill2?.icon);

  // ── ④ 숫자 설명
  const all = [];
  for (const id of C.CLASS_IDS) for (const s of [C.CLASSES[id].skill, C.CLASSES[id].skill2, C.CLASSES[id].skill3, C.CLASSES[id].ult]) if (s) all.push(s);
  const bad = all.filter(s => !/\d/.test(C.skillStatsText(s)));
  check('④ 모든 스킬에 숫자 설명', bad.length === 0, bad.map(s => s.id).join(','));
  const gr = C.CLASSES.warrior.ult;
  const gt = C.skillStatsText(gr);
  console.log('   거인의 분노:', gt);
  check('④ 거인의 분노: 지속 20초 · 쿨타임 120초 · 범위', /20초/.test(gt) && /120초|2분/.test(gt) && new RegExp(String(gr.radius)).test(gt), gt);
  // 데이터를 바꾸면 설명도 바뀜
  const fake = { ...gr, durationMs: 33000 };
  check('④ 데이터를 바꾸면 설명도 바뀜 (33초)', /33초/.test(C.skillStatsText(fake)), C.skillStatsText(fake));
  const bt = C.skillStatsText(C.CLASSES.gatherer.ult);
  check('④ 풍요의 손: 게이지 (한 번에 0.5%)', /0\.5%/.test(bt), bt);
  const unicorn = C.skillStatsText(C.CLASSES.unicorn.skill);
  check('④ 유니콘 무지개 질주: 이동 속도 +30%', /이동 속도 \+30%/.test(unicorn), unicorn);
  check('④ 반짝 방패: 방어 받는 피해 -30%', /방어 받는 피해 -30%/.test(C.skillStatsText(C.CLASSES.unicorn.skill2)), C.skillStatsText(C.CLASSES.unicorn.skill2));

  // ── ⑤ 능력
  check('⑤ 약초 채집 · 따뜻한 손길: 고를 수 없음 (retired)', P.PERKS.herbal_gather.retired && P.PERKS.healer_heart.retired);
  let seen = 0;
  for (let i = 0; i < 2000; i++) {
    const cls = C.CLASS_IDS[i % C.CLASS_IDS.length];
    const r = P.rollPerks(new Array(P.PERK_IDS.length).fill(0), cls);
    if (r.includes('herbal_gather') || r.includes('healer_heart')) seen++;
  }
  check('⑤ 2000번 뽑아도 안 나옴', seen === 0, `${seen}`);
  const st = new Array(P.PERK_IDS.length).fill(0); st[P.PERK_IDS.indexOf('healer_heart')] = 2; st[P.PERK_IDS.indexOf('herbal_gather')] = 3;
  const ps = P.perkStats(st);
  check('⑤ 옛 저장에 있어도 효과 없음', !(ps.gatherHeal > 0) && !(ps.skillHeal > 0), JSON.stringify({ gatherHeal: ps.gatherHeal, skillHeal: ps.skillHeal }));

  // ── ⑦ 환생: 효과는 64단계 이전 값 · 가격이 올라감 (65단계)
  check('⑦ 배율 없음 (64단계 ×1.5 되돌림)', RB.REBIRTH_BOOST === undefined);
  check('⑦ 체력: 레벨마다 +10', RB.maxHpFor(1) - RB.maxHpFor(0) === 10 && RB.maxHpFor(4) - RB.maxHpFor(0) === 40, `${RB.maxHpFor(1) - RB.maxHpFor(0)}`);
  check('⑦ 채집: 레벨마다 +20%', Math.abs(RB.gatherMultiplier(1) - 1.2) < 1e-9, `${RB.gatherMultiplier(1)}`);
  check('⑦ 이동 속도: 레벨마다 +3%', Math.abs(RB.speedFor(2) / RB.speedFor(0) - 1.06) < 1e-6, `${RB.speedFor(2) / RB.speedFor(0)}`);
  check('⑦ 가격 ×1.5 · 단계마다 +30%', RB.nextCost('hp', 0) === 2 && RB.nextCost('speed', 0) === 3 && RB.nextCost('hp', 1) === 4 && RB.nextCost('hp', 9) === 55, [0, 1, 9].map((l) => RB.nextCost('hp', l)).join(','));
  check('⑦ 레벨이 높을수록 한 단계 비용이 더 많이 늘어남', RB.nextCost('hp', 8) - RB.nextCost('hp', 7) > RB.nextCost('hp', 2) - RB.nextCost('hp', 1));
  const txt = RB.STATS.hp.value(2);
  check('⑦ 환생 상점 글씨도 되돌린 수치 (체력 2레벨 = 기본 +20)', txt === String(RB.maxHpFor(0) + 20), txt);

  // ── 화면
  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1', DAY_SECONDS: '1500', NIGHT_SECONDS: '900', ADMIN_KEY: KEY });
  const browser = await chromium.launch();
  try {
    // 옛 저장: 상호작용 = E (이제 스킬2 기본 키와 겹침) → 새 기본 G 로
    const A = await open(browser, '키확인', `http://localhost:${PORT}/?debug=1&quick=1`, { keys: { interact: 'KeyE' } });
    const binds = await A.evaluate(() => JSON.parse(localStorage.getItem('coop-survival.keys.v1') || '{}'));
    const lab = await A.evaluate(() => ({ i: document.querySelector('#btn-interact .key')?.textContent, s1: document.querySelector('#btn-skill .key')?.textContent, s2: document.querySelector('#btn-skill2 .key')?.textContent, u: document.querySelector('#btn-ult .key')?.textContent }));
    check('① 옛 저장 키 (상호작용 E) 가 새 기본과 겹치면 정리 → G', lab.i === 'G', JSON.stringify({ lab, binds }));
    check('① 버튼 글자 Q · E · R', lab.s1 === 'Q' && lab.s2 === 'E' && lab.u === 'R', JSON.stringify(lab));
    // 직업 고르기 화면: 📊 숫자 줄 · 체력
    const cards = await A.evaluate(() => [...document.querySelectorAll('#class-cards .class-card:not(.locked)')].map(c => ({ cls: c.dataset.cls, stats: [...c.querySelectorAll('.c-stats')].map(e => e.textContent) })));
    const noStats = cards.filter(c => c.stats.length < 2);
    check('④ 직업 카드마다 📊 숫자 줄 (스킬마다)', cards.length >= 5 && noStats.length === 0, JSON.stringify(noStats));
    const w = cards.find(c => c.cls === 'warrior');
    check('④ 전사 카드: 시작 체력 160 · 거인의 분노 숫자', !!w && w.stats.some(s => /160/.test(s)) && w.stats.some(s => s.includes(gt.slice(0, 6))), JSON.stringify(w));
    await A.hover('#class-cards .class-card[data-cls="warrior"]').catch(() => {});
    await sleep(300);
    await A.screenshot({ path: OUT + 'picker_stats.png' });
    await A.click('#class-cards .class-card[data-cls="warrior"]'); await E2E.confirmPick(A);
    await sleep(800);
    await A.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); });
    await dbg(A, { action: 'bots', on: false });
    const me = await A.evaluate(() => { const r = window.__game.room; const m = r.state.players.get(r.sessionId); return { cls: m.cls, maxHp: m.maxHp }; });
    check('② 전사로 시작하면 최대 체력 160', me.cls === 'warrior' && me.maxHp === 160, JSON.stringify(me));
    await sleep(500);
    const tips = await A.evaluate(() => ['btn-skill', 'btn-skill2', 'btn-ult'].map(id => document.getElementById(id)?.title || ''));
    check('④ 스킬 버튼 설명에 📊 숫자', tips.every(t => t.includes('📊') && /\d/.test(t)), JSON.stringify(tips));

    // ③ 운영자 [금빛 포탑 모두 빼기]
    await send(A, 'adminLogin', { key: KEY }); await sleep(400);
    await A.evaluate(() => { window.__ar = []; window.__game.room.onMessage('adminResult', (e) => window.__ar.push(e)); });
    await send(A, 'admin', { op: 'setClass', cls: 'builder' }); await sleep(400);
    const T = require(D + 'constants.js').TILE_SIZE;
    const p0 = await A.evaluate(() => { const r = window.__game.room; const m = r.state.players.get(r.sessionId); return { x: m.x, y: m.y }; });
    const tt = Math.floor(p0.x / T) + 2, tty = Math.floor(p0.y / T) - 3;
    await dbg(A, { action: 'putBuilding', kind: 'arrow_turret', tx: tt, ty: tty }); await sleep(300);
    await A.evaluate(() => { window.__se = []; window.__game.room.onMessage('skillError', (e) => window.__se.push(e)); });
    await dbg(A, { action: 'finishBuilds' }); await sleep(300);
    await send(A, 'ult', { ax: 0, ay: -1, d: Math.round(Math.hypot((tt + 0.5) * T - p0.x, (tty + 0.5) * T - p0.y)) }); await sleep(500);
    const bAt = () => A.evaluate(([tx, ty]) => { let o = null; window.__game.room.state.buildings.forEach((b, id) => { if (b.tx === tx && b.ty === ty) o = { id, fx: b.fx }; }); return o; }, [tt, tty]);
    const g1 = await bAt();
    check('③ 장인의 손길로 금빛 포탑 (fx 4)', g1 && (g1.fx & 4), JSON.stringify(g1));
    await send(A, 'admin', { op: 'goldClear' }); await sleep(500);
    const g2 = await bAt();
    const ar = await A.evaluate(() => window.__ar.find(e => e.op === 'goldClear'));
    check('③ 운영자 [금빛 포탑 모두 빼기]', ar?.ok && g2 && !(g2.fx & 4), JSON.stringify({ ar, g2 }));
    check('페이지 오류 없음', errors.length === 0, errors.join(' | '));
  } catch (e) {
    fails++; console.log('❌ 예외', e.stack || e);
  } finally {
    await browser.close();
  }
  console.log(fails ? `❌ ${fails}개 실패` : '✅ 모두 통과');
  process.exit(fails ? 1 : 0);
})();
