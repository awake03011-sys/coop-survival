// 59단계 (2): 운영자 도구 넓히기 (🛠 탭 7개)
//   ① 탭 7개 · 버튼 44px 이상 · 폰 화면에서 창이 스크롤됨
//   ② 읽기만 하는 명령(업적 보기 · 코드 확인)은 "운영자 사용" 아님 · 운영자가 아니면 거절
//   ③ [보스] 고른 보스 바로 부르기 (세기·체력) · 반으로 · 다음 페이즈 · 모두 없애기 · 최종·무한·30일 히든 보스 · 결투 1·2번째
//   ④ [몹] n마리 부르기 · 멈추기/풀기 · 대규모 습격(낮이면 밤으로) · 모두 없애기
//   ⑤ [시간] 시간 멈추기 · ×5 · 무한 n일째 (무한 생존 중에만)
//   ⑥ [나] 무적 · 한 방 · 빠른 이동 · 쿨타임 없음 · 배고픔 끄기 · 순간이동(지도) · 직업 바꾸기(숨은 친구) · 펫
//   ⑦ [마을] 자원 0/가득 · 최고 레벨 · 건물 체력 반 · 재단 반/회복 · 미스터리 상자 · 봇
//   ⑧ [기록] 숨은 친구 해금/잠금 시험 (이 판에서만 · 기록 저장 안 함)
const E2E = require('./lib.cjs');
const crypto = require('crypto');
const { chromium } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PK = E2E.port(3593), OUT = E2E.outDir('t59b');
const KEY = 'k' + crypto.randomBytes(12).toString('hex');
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const S = (p, fn, a) => p.evaluate(fn, a);
const admin = async (p, m, wait = 500) => { const n0 = await p.evaluate(() => window.__ar.length); await send(p, 'admin', m); await sleep(wait); return p.evaluate(([n0, op]) => window.__ar.slice(n0).find(r => r.op === op || r.op === 'denied') || null, [n0, m.op]); };
const mons = (p) => S(p, () => [...window.__game.room.state.monsters.entries()].map(([id, m]) => ({ id, kind: m.kind, hp: m.hp, maxHp: m.maxHp, x: m.x, y: m.y, phase: m.phase })));
const me = (p) => S(p, () => { const s = window.__game.room.state; const q = s.players.get(window.__game.room.sessionId); return { x: q.x, y: q.y, cls: q.cls, hunger: q.hunger, fast: q.fast, unlocked: q.unlocked }; });
const st = (p) => S(p, () => { const s = window.__game.room.state; return { day: s.day, phase: s.phase, phaseLeft: s.phaseLeft, adminUsed: s.adminUsed, wood: s.wood, stone: s.stone, altarHp: s.run.altarHp, altarMax: s.run.altarMax, endlessFrom: s.endlessFrom, bots: s.bots.list.size }; });
const errors = [];

async function go(p, room = '') {
  await p.goto(`http://localhost:${PK}/?${room ? `room=${room}&` : ''}debug=1&quick=1`);
  await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
  await p.evaluate(() => {
    window.__ar = []; window.__ev = { skillError: 0, raid: 0, duel: [] };
    const r = window.__game.room;
    r.onMessage('adminResult', (e) => window.__ar.push(e));
    r.onMessage('skillError', () => window.__ev.skillError++);
    r.onMessage('raid', () => window.__ev.raid++);
    r.onMessage('duelInfo', (e) => window.__ev.duel.push(e));
  });
  await sleep(900);
}

(async () => {
  await E2E.startServer(PK, { DEBUG_COMMANDS: '1', NO_NESTS: '1', ADMIN_KEY: KEY });
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 } });
    await ctx.addInitScript(() => { localStorage.setItem('coop-survival.tutorialDone', '1'); localStorage.setItem('coop-survival.name', '운영'); });
    const A = await ctx.newPage();
    A.on('pageerror', e => errors.push(e.message));
    A.on('dialog', d => d.accept());
    await go(A);
    const code = await S(A, () => window.__game.room.roomId);
    const ctxB = await browser.newContext({ viewport: { width: 1000, height: 700 } });
    await ctxB.addInitScript(() => { localStorage.setItem('coop-survival.tutorialDone', '1'); localStorage.setItem('coop-survival.name', '친구'); });
    const B = await ctxB.newPage();
    B.on('pageerror', e => errors.push(e.message));
    await go(B, code);
    await send(A, 'debug', { action: 'bots', on: false });
    // 부른 보스에게 판이 끝나지 않게 (A 는 운영자 무적을 따로 시험하므로 디버그 무적은 B · 재단만)
    await send(B, 'debug', { action: 'god' });
    await send(A, 'debug', { action: 'altar', god: true });

    // 운영자가 아니면 거절
    const deny = await admin(B, { op: 'bossSpawn', which: 'fire_guardian' });
    check('운영자가 아니면 새 명령도 거절', deny && !deny.ok && deny.op === 'denied', JSON.stringify(deny));

    await S(A, () => { document.getElementById('settings-modal').hidden = false; });
    await A.fill('#set-admin-key', KEY);
    await A.click('#set-admin-go'); await sleep(700);
    await S(A, () => { document.getElementById('settings-modal').hidden = true; });

    // ══ ① 탭 7개 · 버튼 크기 ══
    await A.click('#admin-btn'); await sleep(300);
    const tabs = await S(A, () => [...document.querySelectorAll('#admin-panel [data-tab]')].map(b => ({ k: b.dataset.tab, t: b.textContent.trim(), h: b.getBoundingClientRect().height })));
    check('① 탭 7개 (보스·몹·시간·나·마을·기록·서버)', tabs.map(t => t.k).join() === 'boss,mob,time,me,town,rec,server' && tabs.every(t => t.h >= 44), JSON.stringify(tabs));
    const seen = {};
    for (const t of tabs) {
      await A.click(`#admin-panel [data-tab="${t.k}"]`); await sleep(120);
      seen[t.k] = await S(A, () => [...document.querySelectorAll('#admin-panel button[data-op]')].filter(b => b.offsetParent).map(b => ({ t: b.textContent.trim(), h: Math.round(b.getBoundingClientRect().height) })));
    }
    const need = {
      boss: ['고른 보스 바로 부르기', '보스 체력 반으로', '보스 다음 페이즈로', '보스 모두 없애기'],
      mob: ['몹 부르기', '대규모 습격 지금 시작', '몬스터 모두 없애기', '몹 멈추기/풀기'],
      time: ['밤/낮 바꾸기', 'n일째로 가기', '무한 n일째로 가기', '×1', '×2', '×5', '시간 멈추기'],
      me: ['무적', '한 방에 쓰러뜨리기', '빠른 이동', '쿨타임 없음 (궁극기 포함)', '궁극기 바로 충전', '순간이동', '직업 바꾸기', '펫 받기', '배고픔 끄기'],
      town: ['자원 가득', '자원 0', '모든 건물 바로 완성', '모든 건물 최고 레벨', '건물 체력 반으로', '재단 체력 회복', '재단 체력 반으로', '미스터리 상자 놓기', '봇 n대 추가'],
      rec: ['업적 진행도 보기', '해금 시험', '잠금 시험', '이어받기 코드 확인'],
      server: ['플레이어 목록', '지금 열린 방 목록', '서버 틱·몹 수', '모두에게 공지 보내기'],
    };
    const miss = Object.entries(need).flatMap(([k, ns]) => ns.filter(n => !(seen[k] || []).some(b => b.t.includes(n))).map(n => `${k}:${n}`));
    const small = Object.values(seen).flat().filter(b => b.h < 44);
    check('① 탭마다 버튼 · 모두 44px 이상', miss.length === 0 && small.length === 0, JSON.stringify({ miss, small }));
    const bossOpts = await S(A, () => [...document.querySelectorAll('#admin-boss option')].map(o => o.value));
    check('① [보스] 목록: 수호자 4 · 최종 · 30일 히든 · 무한 · 결투 1·2', ['fire_guardian', 'frost_guardian', 'venom_guardian', 'shadow_guardian', 'final', 'sky', 'endless_golem', 'endless_lich', 'duel1', 'duel2'].every(v => bossOpts.includes(v)), JSON.stringify(bossOpts));
    await A.screenshot({ path: OUT + 't59b_panel.png' });

    // 폰 화면: 창이 화면 안 · 스크롤됨
    const phone = await browser.newContext({ viewport: { width: 360, height: 460 }, hasTouch: true, isMobile: true });
    await phone.addInitScript(() => { localStorage.setItem('coop-survival.tutorialDone', '1'); localStorage.setItem('coop-survival.name', '폰'); });
    const P = await phone.newPage();
    P.on('pageerror', e => errors.push(e.message));
    P.on('dialog', d => d.accept());
    await go(P, code);
    await S(P, () => { document.getElementById('settings-modal').hidden = false; });
    await P.fill('#set-admin-key', KEY);
    await P.tap('#set-admin-go'); await sleep(700);
    await S(P, () => { document.getElementById('settings-modal').hidden = true; });
    await P.tap('#admin-btn'); await sleep(300);
    await P.tap('#admin-panel [data-tab="town"]'); await sleep(200);
    const ph = await S(P, () => {
      const c = document.querySelector('#admin-panel .admin-card'); const r = c.getBoundingClientRect();
      const before = c.scrollTop; c.scrollTop = 9999; const after = c.scrollTop;
      const tabs = document.querySelector('#admin-panel .admin-tabs');
      return { fit: r.top >= -1 && r.bottom <= innerHeight + 1 && r.width <= innerWidth, scroll: c.scrollHeight > c.clientHeight, moved: after > before, tabsScroll: tabs.scrollWidth >= tabs.clientWidth, ta: getComputedStyle(c).touchAction };
    });
    check('① 폰: 창이 화면 안 · 세로 스크롤 · 터치로 밀기', ph.fit && ph.scroll && ph.moved && /pan-y/.test(ph.ta), JSON.stringify(ph));
    await P.screenshot({ path: OUT + 't59b_phone.png' });
    await phone.close();

    // ══ ② 읽기만 하는 명령 ══
    const ach = await admin(A, { op: 'ach' }, 800);
    check('② 업적 진행도 (숨은 친구 4) · 화면 표시', ach?.ok && ach.ach?.length === 4 && ach.ach.every(a => typeof a.line === 'string') && (await S(A, () => document.querySelectorAll('#admin-rec-out .admin-row-p').length)) === 4, JSON.stringify(ach));
    const c0 = await admin(A, { op: 'code' }, 800);
    const c1 = await admin(A, { op: 'code', code: 'ABCD-EFGH-JKLM' }, 800);
    check('② 이어받기 코드 확인 (없음 · 틀린 코드)', c0?.ok && c0.code?.has === false && c1 && !c1.ok, JSON.stringify([c0, c1]));
    check('② 읽기만 하면 "운영자 사용" 아님', (await st(A)).adminUsed === false);

    // ══ ③ [보스] ══ (보스 시험 동안 A 도 무적)
    await admin(A, { op: 'god', on: true }, 300);
    const b1 = await admin(A, { op: 'bossSpawn', which: 'fire_guardian', mul: 2, hp: 0.5 }, 800);
    let fg = (await mons(A)).find(m => m.kind === 'fire_guardian');
    check('③ 수호자 부르기 (세기 ×2 · 체력 50%) · 운영자 사용', b1?.ok && fg && Math.abs(fg.hp / fg.maxHp - 0.5) < 0.02 && (await st(A)).adminUsed, JSON.stringify({ b1, fg }));
    const hp0 = fg.hp;
    await admin(A, { op: 'bossHalf' }, 500);
    fg = (await mons(A)).find(m => m.kind === 'fire_guardian');
    check('③ 보스 체력 반으로', fg && Math.abs(fg.hp - Math.floor(hp0 / 2)) <= 2, JSON.stringify({ hp0, hp: fg?.hp }));
    await admin(A, { op: 'bossKill' }, 600);
    await admin(A, { op: 'bossSpawn', which: 'frost_guardian', mul: 1, hp: 1 }, 800);
    let frg = (await mons(A)).find(m => m.kind === 'frost_guardian');
    const ph0 = frg?.phase;
    const nx = await admin(A, { op: 'bossNext' }, 500);
    frg = (await mons(A)).find(m => m.kind === 'frost_guardian');
    check('③ 보스 다음 페이즈로', nx?.ok && frg && frg.phase > ph0, JSON.stringify({ nx, ph0, ph: frg?.phase }));
    for (const w of ['final', 'endless_golem', 'sky']) {
      const r = await admin(A, { op: 'bossSpawn', which: w, mul: 1, hp: 1 }, 900);
      check(`③ 부르기: ${w}`, r?.ok, JSON.stringify(r));
    }
    /* 65단계: 62단계부터 30일 히든 보스는 무대로 옮겨 가는 연출 뒤에 나옴 → 나올 때까지 (최대 15초) 기다림 */
    let kinds = [];
    for (let i = 0; i < 30; i++) { await sleep(500); kinds = (await mons(A)).map(m => m.kind); if (kinds.includes('sky_head')) break; }
    check('③ 최종 보스 · 무한 보스 · 30일 히든 보스가 나옴', kinds.includes('overlord') && kinds.includes('golem') && kinds.includes('sky_head'), JSON.stringify(kinds));
    const kill = await admin(A, { op: 'bossKill' }, 900);
    await sleep(600);
    const left = (await mons(A)).filter(m => ['fire_guardian', 'frost_guardian', 'overlord', 'golem', 'sky_head', 'sky_paw'].includes(m.kind));
    check('③ 보스 모두 없애기', kill?.ok && left.length === 0, JSON.stringify(left.map(m => m.kind)));

    // ══ ④ [몹] ══
    await admin(A, { op: 'killAll' }, 500);
    const mb = await admin(A, { op: 'mobs', kind: 'wolf', n: 12, at: 'me' }, 700);
    const p0 = await me(A);
    const wolves = (await mons(A)).filter(m => m.kind === 'wolf');
    check('④ 몹 12마리 내 주변에', mb?.ok && wolves.length === 12 && wolves.every(w => Math.hypot(w.x - p0.x, w.y - p0.y) < 500), JSON.stringify({ mb, n: wolves.length }));
    const bad = await admin(A, { op: 'mobs', kind: 'wolf', n: 5000 });
    check('④ 너무 많으면 거절 (서버가 다시 확인)', bad && !bad.ok, JSON.stringify(bad));
    const fz = await admin(A, { op: 'freeze', on: true }, 400);
    const w0 = (await mons(A)).filter(m => m.kind === 'wolf');
    await sleep(2600);
    const w1 = (await mons(A)).filter(m => m.kind === 'wolf');
    const moved = w0.filter(a => { const b = w1.find(x => x.id === a.id); return b && Math.hypot(a.x - b.x, a.y - b.y) > 4; }).length;
    check('④ 몹 멈추기 (2.6초 동안 그대로)', fz?.ok && fz.frozen === true && moved === 0, JSON.stringify({ moved }));
    await admin(A, { op: 'freeze', on: false }, 400);
    await sleep(1500);
    const w2 = (await mons(A)).filter(m => m.kind === 'wolf');
    const moved2 = w1.filter(a => { const b = w2.find(x => x.id === a.id); return b && Math.hypot(a.x - b.x, a.y - b.y) > 4; }).length;
    check('④ 풀면 다시 움직임', moved2 > 0, JSON.stringify({ moved2 }));
    await admin(A, { op: 'killAll' }, 600);
    check('④ 몬스터 모두 없애기', (await mons(A)).filter(m => m.kind === 'wolf').length === 0);
    const day0 = await st(A);
    const rd = await admin(A, { op: 'raid' }, 500);
    await sleep(Math.max(0, 1000));
    const ev = await S(A, () => window.__ev.raid);
    check('④ 대규모 습격 지금 (낮이면 밤으로)', rd?.ok && day0.phase === 'day' && (await st(A)).phase === 'night', JSON.stringify({ rd, ev }));
    await admin(A, { op: 'killAll' }, 500);

    // ══ ⑤ [시간] ══
    await admin(A, { op: 'timeScale', x: 0 }, 300);
    const t0 = (await st(A)).phaseLeft; await sleep(1200);
    const t1 = (await st(A)).phaseLeft;
    check('⑤ 시간 멈추기', t0 === t1, JSON.stringify({ t0, t1 }));
    await admin(A, { op: 'timeScale', x: 5 }, 100);
    const t2 = (await st(A)).phaseLeft; await sleep(1000);
    const t3 = (await st(A)).phaseLeft;
    check('⑤ 시간 ×5 (1초에 약 5초)', t2 - t3 > 3500 && t2 - t3 < 7000, JSON.stringify({ d: t2 - t3 }));
    await admin(A, { op: 'timeScale', x: 1 }, 100);
    const eg = await admin(A, { op: 'endlessGoto', n: 10 });
    check('⑤ 무한 n일째: 무한 생존 중에만', eg && !eg.ok && /무한/.test(eg.reason), JSON.stringify(eg));

    // ══ ⑥ [나] ══
    await admin(A, { op: 'god', on: false }, 300);
    await A.click('#admin-panel [data-tab="me"]'); await sleep(100);
    await A.click('#admin-panel button[data-op="god"]'); await sleep(500);
    check('⑥ 무적 켜기 (버튼에 켜짐 표시)', await S(A, () => document.querySelector('#admin-panel button[data-op="god"]').classList.contains('on')));
    await A.click('#admin-panel button[data-op="god"]'); await sleep(400);
    // 한 방: 체력 많은 몹을 1 피해로 때려도 쓰러짐
    await admin(A, { op: 'mobs', kind: 'troll', n: 1, at: 'me' }, 500);
    const troll = (await mons(A)).find(m => m.kind === 'troll');
    await admin(A, { op: 'oneHit', on: true }, 300);
    const sid = await S(A, () => window.__game.room.sessionId);
    await send(A, 'debug', { action: 'nuke', amount: 1, id: troll.id, by: sid }); await sleep(500);
    check('⑥ 한 방에 쓰러뜨리기', !(await mons(A)).some(m => m.id === troll.id));
    await admin(A, { op: 'oneHit', on: false }, 300);
    // 빠른 이동: 같은 시간 더 멀리
    const walk = async () => { const a = await me(A); await A.keyboard.down('KeyD'); await sleep(800); await A.keyboard.up('KeyD'); await sleep(300); const b = await me(A); return Math.hypot(b.x - a.x, b.y - a.y); };
    await A.click('#admin-panel [data-admin-close]'); await sleep(200);
    await send(A, 'debug', { action: 'tp', x: 900, y: 1500 }); await sleep(300);
    const d1 = await walk();
    await admin(A, { op: 'fast', on: true }, 300);
    await send(A, 'debug', { action: 'tp', x: 900, y: 1500 }); await sleep(300);
    const d2 = await walk();
    check('⑥ 빠른 이동 (Player.fast · 더 멀리)', (await me(A)).fast === true && d2 > d1 * 1.4, JSON.stringify({ d1: Math.round(d1), d2: Math.round(d2) }));
    await admin(A, { op: 'fast', on: false }, 300);
    // 스킬 쿨타임 없음
    const e0 = await S(A, () => window.__ev.skillError);
    await send(A, 'skill', { ax: 1, ay: 0 }); await sleep(200); await send(A, 'skill', { ax: 1, ay: 0 }); await sleep(300);
    const e1 = await S(A, () => window.__ev.skillError);
    await admin(A, { op: 'noCd', on: true }, 300);
    await send(A, 'skill', { ax: 1, ay: 0 }); await sleep(200); await send(A, 'skill', { ax: 1, ay: 0 }); await sleep(300);
    const e2 = await S(A, () => window.__ev.skillError);
    check('⑥ 스킬 쿨타임 없음 (연속으로 써짐)', e1 > e0 && e2 === e1, JSON.stringify({ e0, e1, e2 }));
    await admin(A, { op: 'noCd', on: false }, 200);
    // 61단계: 궁극기 바로 충전 (쓰고 → 쿨타임 → 충전 → 다시 씀)
    const ult0 = await S(A, () => window.__ev.skillError);
    await send(A, 'ult', { ax: 1, ay: 0 }); await sleep(200); await send(A, 'ult', { ax: 1, ay: 0 }); await sleep(300);
    const ult1 = await S(A, () => window.__ev.skillError);
    const uc = await admin(A, { op: 'ultCharge' }, 300);
    await send(A, 'ult', { ax: 1, ay: 0 }); await sleep(300);
    const ult2 = await S(A, () => window.__ev.skillError);
    check('⑥ 궁극기 바로 충전 (쿨타임 중에도 다시 써짐)', ult1 === ult0 + 1 && uc?.ok && ult2 === ult1, JSON.stringify({ ult0, ult1, ult2, uc }));
    // 배고픔 끄기
    await admin(A, { op: 'noHunger', on: true }, 200);
    await send(A, 'debug', { action: 'hunger', value: 5 }); await sleep(400);
    check('⑥ 배고픔 끄기 (항상 가득)', (await me(A)).hunger === 100, JSON.stringify(await me(A)));
    await admin(A, { op: 'noHunger', on: false }, 200);
    // 순간이동: 큰 지도에서 누른 곳
    await A.click('#admin-btn'); await sleep(200);
    await A.click('#admin-panel [data-tab="me"]'); await sleep(100);
    await A.click('#admin-panel button[data-op="tpArm"]'); await sleep(500);
    const mm = await S(A, () => { const r = document.getElementById('minimap').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, big: document.getElementById('minimap').classList.contains('big'), map: window.__game.room.state.mapWidth }; });
    await A.mouse.click(mm.x + mm.w * 0.25, mm.y + mm.h * 0.75); await sleep(600);
    const pt = await me(A);
    check('⑥ 순간이동 (큰 지도에서 누른 곳)', mm.big && Math.abs(pt.x - mm.map * 0.25) < mm.map * 0.03 && Math.abs(pt.y - mm.map * 0.75) < mm.map * 0.03, JSON.stringify({ mm, pt }));
    // 직업 바꾸기 (숨은 친구도 해금 없이)
    const locked = ((await me(A)).unlocked & 4) === 0;
    const sc = await admin(A, { op: 'setClass', cls: 'painter' }, 500);
    check('⑥ 직업 바꾸기 (숨은 친구 · 해금 없이)', sc?.ok && (await me(A)).cls === 'painter', JSON.stringify({ sc, locked }));
    const pt2 = await admin(A, { op: 'pet', kind: 'pet_jelly' }, 500);
    check('⑥ 펫 받기', pt2?.ok && (await S(A, () => [...window.__game.room.state.pets.values()].some(p => p.kind === 'pet_jelly'))));

    // ══ ⑦ [마을] ══
    await admin(A, { op: 'resZero' }, 300);
    const r0 = await st(A);
    await admin(A, { op: 'fillRes' }, 300);
    const r1 = await st(A);
    check('⑦ 자원 0 · 가득', r0.wood === 0 && r0.stone === 0 && r1.wood > 0, JSON.stringify({ r0: r0.wood, r1: r1.wood }));
    const mp = await me(A);
    for (let k = 0; k < 4; k++) await send(A, 'debug', { action: 'putBuilding', kind: 'stone_wall', tx: Math.floor(mp.x / 32) + 3 + k, ty: Math.floor(mp.y / 32) + 3 });
    await sleep(300);
    const ml = await admin(A, { op: 'maxLevel' }, 500);
    const walls = await S(A, () => [...window.__game.room.state.buildings.values()].filter(b => b.kind === 'stone_wall').map(b => ({ lv: b.level, hp: b.hp, max: b.maxHp })));
    check('⑦ 모든 건물 최고 레벨', ml?.ok && walls.length && walls.every(w => w.lv >= 5), JSON.stringify({ ml, walls }));
    await admin(A, { op: 'bldHalf' }, 400);
    const walls2 = await S(A, () => [...window.__game.room.state.buildings.values()].filter(b => b.kind === 'stone_wall').map(b => b.hp));
    check('⑦ 건물 체력 반으로', walls2[0] <= Math.ceil(walls[0].hp / 2), JSON.stringify(walls2));
    await admin(A, { op: 'altar', to: 'half' }, 300);
    const a1 = await st(A);
    await admin(A, { op: 'altar', to: 'full' }, 300);
    const a2 = await st(A);
    check('⑦ 재단 체력 반으로 · 회복', a1.altarHp === Math.floor(a1.altarMax / 2) && a2.altarHp === a2.altarMax, JSON.stringify({ a1: a1.altarHp, a2: a2.altarHp, max: a2.altarMax }));
    const my = await admin(A, { op: 'mystery', roll: 'res' }, 500);
    const evs = await S(A, () => new Promise(res => { const r = window.__game.room; r.onMessage('eventInfo', res); r.send('debug', { action: 'eventInfo' }); }));
    check('⑦ 미스터리 상자 놓기', my?.ok && evs.events.some(e => e.type === 'mystery'), JSON.stringify(evs.events));
    const bt = await admin(A, { op: 'bots', n: 2 }, 900);
    await send(A, 'debug', { action: 'bots', on: true }); await sleep(800);
    check('⑦ 봇 n대 추가', bt?.ok && (await st(A)).bots > 0, JSON.stringify({ bt, bots: (await st(A)).bots }));
    await send(A, 'debug', { action: 'bots', on: false });

    // ══ ⑧ [기록] 숨은 친구 시험 ══
    const h1 = await admin(A, { op: 'hidden', k: 'fox', on: true }, 400);
    const u1 = (await me(A)).unlocked;
    const h2 = await admin(A, { op: 'hidden', k: 'fox', on: false }, 400);
    const u2 = (await me(A)).unlocked;
    const ach2 = await admin(A, { op: 'ach' }, 800);
    check('⑧ 숨은 친구 해금/잠금 시험 · 진짜 기록은 그대로', h1?.ok && h2?.ok && (u1 & 8) !== 0 && (u2 & 8) === 0 && ach2.ach.find(a => a.k === 'fox')?.have === false, JSON.stringify({ u1, u2 }));

    // ══ ③-2 결투 (세상이 멈추므로 마지막) ══
    const dno = await admin(A, { op: 'bossSpawn', which: 'duel1', kind: 'frost_guardian' });
    check('③ 결투: 여우신사가 아니면 안내', dno && !dno.ok && /여우신사/.test(dno.reason), JSON.stringify(dno));
    await admin(A, { op: 'setClass', cls: 'gentfox' }, 400);
    const d1r = await admin(A, { op: 'bossSpawn', which: 'duel1', kind: 'frost_guardian' }, 900);
    await send(A, 'debug', { action: 'duel', op: 'info' }); await sleep(400);
    const di1 = await S(A, () => window.__ev.duel.at(-1));
    check('③ 결투 1번째 바로 시작', d1r?.ok && di1?.active && di1.round === 1 && di1.kind === 'frost_guardian', JSON.stringify({ d1r, round: di1?.round }));
    await send(A, 'debug', { action: 'duel', op: 'set', skipIntro: true, foxHp: 0 });
    for (let i = 0; i < 30; i++) {
      await sleep(500);
      await send(A, 'debug', { action: 'duel', op: 'info' }); await sleep(150);
      if (!(await S(A, () => window.__ev.duel.at(-1)?.active))) break;
    }
    await admin(A, { op: 'bossKill' }, 600);
    const d2r = await admin(A, { op: 'bossSpawn', which: 'duel2', kind: 'fire_guardian' }, 900);
    await send(A, 'debug', { action: 'duel', op: 'info' }); await sleep(400);
    const di2 = await S(A, () => window.__ev.duel.at(-1));
    check('③ 결투 2번째 바로 시작', d2r?.ok && di2?.active && di2.round === 2, JSON.stringify({ d2r, round: di2?.round }));
    await A.screenshot({ path: OUT + 't59b_duel.png' });

    check('운영자 사용 표시', await S(A, () => !document.getElementById('admin-used-badge').hidden));
    check('화면 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  } catch (e) {
    fails++;
    console.log('❌ 예외', e.stack || e.message);
  } finally {
    await browser.close();
  }
  console.log(fails ? `❌ ${fails}개 실패` : '✅ 모두 통과');
  process.exit(fails ? 1 : 0);
})();
