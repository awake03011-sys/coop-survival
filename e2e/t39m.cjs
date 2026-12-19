// 39단계 4: 히든 직업 아기 달토끼
//   해금 전엔 잠긴 "?" 칸 · 서버도 거절 · 해금하면 칸이 생기고 설명 "유니콘의 모든 능력 + 달토끼 능력"
//   떡 던지기(원거리 · 몬스터 2초 느려짐 · 아군은 체력 조금) · 보름달 점프(순간이동 + 주변 몬스터 재우기, 쿨타임 12초)
//   두 번째 스킬 = 유니콘 스킬(별똥별 비 · 모든 자원 +30) · 유니콘 능력 보유(오라 치유 · 개인 봇 · 밤빛 · 별 지팡이)
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3393), OUT = E2E.outDir('s39');
const C = require(E2E.ROOT + '/server/dist/shared/src/data/classes.js');
const Q = require(E2E.ROOT + '/server/dist/shared/src/data/equipment.js');
const P = require(E2E.ROOT + '/server/dist/shared/src/data/perks.js');
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const KEY = 'coop-survival.progress.v1';
const progress = (bots) => JSON.stringify({ version: 1, points: 0, levels: {}, totalEarned: 0, claimed: [], cosmetics: [], nameColor: '', petDeco: '', bots });

(async () => {
  // ── ① 데이터: 유니콘 능력 보유 표시 ──
  const mb = C.CLASSES.moonbunny, uni = C.CLASSES.unicorn;
  check('아기 달토끼 = 히든 · 유니콘 능력 보유', mb.hidden === true && C.hasUnicornPowers('moonbunny') && C.hasUnicornPowers('unicorn') && !C.hasUnicornPowers('warrior'));
  check('유니콘 능력 그대로: 오라 치유(초당 3~5) · 받는 피해 · 빠른 발', JSON.stringify(mb.aura) === JSON.stringify(uni.aura) && mb.aura.healMin === 3 && mb.aura.healMax === 5 && mb.damageTakenMul === uni.damageTakenMul && mb.speedMul === uni.speedMul);
  check('스킬 = 보름달 점프(12초) · 두 번째 스킬 = 유니콘 스킬(별똥별 비, 모든 자원 +30)', mb.skill.id === 'moon_jump' && mb.skill.cooldownMs === 12000 && mb.skill.sleepMs === 3000 && mb.skill.bossSleepMs === 1000 && mb.skill2.id === 'star_rain' && mb.skill2.grantEach === 30);
  check('기본 공격 = 떡 던지기 (빔 아님) · 2초 느려짐', !!mb.tteok && !mb.beam && mb.tteok.slowMs === 2000 && mb.tteok.allyHeal > 0);
  check('유니콘 전용 무기(별 지팡이)·능력도 받음', Q.canEquip({ b: 'wand' }, 'moonbunny') && !Q.canEquip({ b: 'wand' }, 'warrior') && P.PERK_IDS.filter(id => P.PERKS[id].classes?.includes('unicorn')).every(id => P.perkAllowed ? P.perkAllowed(id, 'moonbunny') : true));

  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1', DAY_SECONDS: '900', NIGHT_SECONDS: '900' });
  const browser = await chromium.launch();
  const errors = [];
  try {
    // ── ② 해금 안 한 사람: 칸 없음 · 서버도 거절 ──
    const ctxB = await browser.newContext({ viewport: { width: 1280, height: 820 } });
    const B = await ctxB.newPage();
    B.on('pageerror', e => errors.push(e.message));
    await B.addInitScript(() => localStorage.setItem('coop-survival.tutorialDone', '1'));
    await B.goto(`http://localhost:${PORT}/?debug=1&quick=1`);
    await B.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
    const code = await B.evaluate(() => window.__game.room.roomId);
    const cardsB = await B.evaluate(() => [...document.querySelectorAll('#class-cards .class-card:not(.locked)')].map(c => c.dataset.cls));
    const lockedB = await B.evaluate(() => !!document.querySelector('#class-cards .class-card.locked[data-cls="moonbunny"]'));
    check('해금 전: 아기 달토끼는 잠긴 "?" 칸', !cardsB.includes('moonbunny') && cardsB.length === 5 && lockedB, cardsB.join(','));
    await B.screenshot({ path: OUT + 'picker_locked.png' });
    await send(B, 'chooseClass', { cls: 'moonbunny' }); await sleep(500);
    const clsB = await B.evaluate(() => { const r = window.__game.room; const p = r.state.players.get(r.sessionId); return { cls: p.cls, picking: p.picking }; });
    check('해금 전: 서버도 아기 달토끼 거절', clsB.cls !== 'moonbunny' && clsB.picking, JSON.stringify(clsB));
    await send(B, 'chooseClass', { cls: 'warrior' }); await sleep(400);

    // ── ③ 해금한 사람 ──
    const ctxA = await browser.newContext({ viewport: { width: 1280, height: 820 } });
    const A = await ctxA.newPage();
    A.on('pageerror', e => errors.push(e.message));
    await A.addInitScript(([k, v]) => { localStorage.setItem('coop-survival.tutorialDone', '1'); localStorage.setItem(k, v); }, [KEY, progress(3)]);
    await A.goto(`http://localhost:${PORT}/?room=${code}&debug=1&quick=1`);
    await A.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
    // 39-4단계: 해금은 방(판)마다 — 테스트 명령으로 이 방을 해금 (업적 해금은 t55e)
    await A.evaluate(() => window.__game.room.send('debug', { action: 'hiddenOpen' }));
    await A.waitForFunction(() => !!document.querySelector('#class-cards .class-card:not(.locked)[data-cls="moonbunny"]'), null, { timeout: 5000 }).catch(() => {});
    // 41단계: 자세한 설명은 접힌 칸(.c-more)에 있어 textContent 로 읽음
    const card = await A.evaluate(() => { const c = document.querySelector('#class-cards .class-card:not(.locked)[data-cls="moonbunny"]'); return c ? c.textContent : ''; });
    check('해금 후: 직업 선택에 아기 달토끼 칸 · "유니콘의 모든 능력 + 달토끼 능력"', /아기 달토끼/.test(card) && /유니콘의 모든 능력 \+ 달토끼 능력/.test(card), card.replace(/\n/g, ' ').slice(0, 120));
    await A.screenshot({ path: OUT + 'picker_unlocked.png' });
    await A.click('#class-cards .class-card[data-cls="moonbunny"]'); await E2E.confirmPick(A); await sleep(700);
    const meA = () => A.evaluate(() => { const r = window.__game.room; const p = r.state.players.get(r.sessionId); return { id: r.sessionId, cls: p.cls, x: p.x, y: p.y, hp: p.hp, maxHp: p.maxHp, dark: p.dark, wood: r.state.wood }; });
    let a = await meA();
    check('아기 달토끼로 시작', a.cls === 'moonbunny', a.cls);
    const sprite = await A.evaluate(() => { const v = window.__game.game.scene.getScene('game').localView; return v.sprite?.texture?.key || v.spec?.base; });
    check('그림: moonbunny 걷기 띠', /moonbunny/.test(String(sprite)), String(sprite));
    for (const p of [A, B]) await p.evaluate(() => { const e = document.getElementById('bot-roles'); if (e) e.hidden = true; });
    await dbg(A, { action: 'god' });
    await A.evaluate(() => { window.__ev = []; const r = window.__game.room; for (const t of ['shot', 'skill', 'float', 'teleport']) r.onMessage(t, (e) => window.__ev.push([t, e])); });
    const evs = (t) => A.evaluate((t) => window.__ev.filter(([k]) => k === t).map(([, e]) => e), t);

    // ── ④ 유니콘 능력: 개인 봇 ──
    await sleep(1500);
    const mine = await A.evaluate(() => { const r = window.__game.room; let n = 0; r.state.bots.list.forEach(b => { if (b.owner === r.sessionId) n++; }); return n; });
    check('유니콘 봇 특권: 개인 봇 (산 봇 3개 → 내 봇 3)', mine === 3, `${mine}`);

    // 넓은 곳으로
    const fx = a.x + 1300, fy = a.y + 300;
    await dbg(A, { action: 'tp', x: fx, y: fy }); await sleep(600);
    a = await meA();

    // ── ⑤ 떡 던지기: 몬스터 느려짐 ──
    await dbg(A, { action: 'spawn', kind: 'troll', dx: 170, dy: 0 }); await sleep(250);
    const mon = () => A.evaluate(() => { const r = window.__game.room; const out = []; r.state.monsters.forEach((m, id) => out.push({ id, x: m.x, y: m.y, hp: m.hp, slowed: m.slowed, kind: m.kind })); return out; });
    const near = async () => { const me = await meA(); return (await mon()).filter(m => Math.hypot(m.x - me.x, m.y - me.y) < 320).sort((p, q) => Math.hypot(p.x - me.x, p.y - me.y) - Math.hypot(q.x - me.x, q.y - me.y)); };
    let m0 = (await near())[0];
    const me1 = await meA();
    const d = Math.hypot(m0.x - me1.x, m0.y - me1.y) || 1;
    await send(A, 'attack', { ax: (m0.x - me1.x) / d, ay: (m0.y - me1.y) / d }); await sleep(250);
    const shots = await evs('shot');
    const m1 = (await mon()).find(m => m.id === m0.id);
    check('떡 던지기: 떡 투사체 (원거리)', shots.some(s => s.kind === 'tteok' && Math.hypot(s.x2 - s.x1, s.y2 - s.y1) > 80), JSON.stringify(shots.slice(-1)));
    check('맞은 몬스터: 피해 + 느려짐', m1 && m1.hp < m0.hp && m1.slowed, JSON.stringify({ hp: `${m0.hp}→${m1?.hp}`, slowed: m1?.slowed }));
    await A.screenshot({ path: OUT + 'tteok.png' });

    // ── ⑥ 보름달 점프: 순간이동 + 주변 몬스터 재우기 (봇이 때려서 밀리지 않게 봇은 잠깐 끔) ──
    await dbg(A, { action: 'bots', on: false });
    await dbg(A, { action: 'nuke' }); await sleep(300);
    a = await meA();
    for (const [dx, dy] of [[190, 40], [200, -50], [240, 0]]) await dbg(A, { action: 'spawn', kind: 'zombie', dx, dy });
    await sleep(200);
    await A.evaluate(() => (window.__ev = []));
    await send(A, 'skill', { ax: 1, ay: 0 }); await sleep(300);
    const b4 = await meA();
    const sk = (await evs('skill')).find(e => e.skill === 'moon_jump');
    check('보름달 점프: 조준 방향으로 짧게 순간이동', b4.x - a.x > 100 && b4.x - a.x < 200, `${Math.round(b4.x - a.x)}px`);
    check('내려앉은 자리 주변 몬스터 재움 (💤)', sk && sk.zz && sk.zz.length >= 4, JSON.stringify(sk && sk.zz));
    check('쿨타임 12초', sk && Math.abs(sk.cooldownMs - 12000) < 1, String(sk && sk.cooldownMs));
    const zz = []; for (let i = 0; sk && i + 1 < sk.zz.length; i += 2) zz.push([sk.zz[i], sk.zz[i + 1]]);
    const z0 = (await near()).filter(m => zz.some(([x, y]) => Math.hypot(m.x - x, m.y - y) < 12));
    await sleep(1500);
    const z1 = await near();
    await A.screenshot({ path: OUT + 'moon_jump.png' });
    const moved = z0.map(m => { const n = z1.find(q => q.id === m.id); return n ? Math.hypot(n.x - m.x, n.y - m.y) : 0; });
    check('잠든 몬스터는 (3초 중) 1.5초 넘게 그대로', moved.length >= 2 && moved.every(v => v < 4), moved.map(v => v.toFixed(1)).join(','));
    await sleep(2200);
    const z2 = await near();
    const moved2 = z1.map(m => { const n = z2.find(q => q.id === m.id); return n ? Math.hypot(n.x - m.x, n.y - m.y) : 0; });
    check('3초 뒤엔 깨어나 움직임', moved2.some(v => v > 5), moved2.map(v => v.toFixed(1)).join(','));
    await send(A, 'skill', { ax: 1, ay: 0 }); await sleep(200);
    const again = await meA();
    check('쿨타임 동안 다시 못 씀', Math.abs(again.x - b4.x) < 60, `${Math.round(again.x - b4.x)}px`);

    await dbg(A, { action: 'bots', on: true });
    // ── ⑦ 두 번째 스킬 = 별똥별 비 (모든 자원 +30) ──
    await dbg(A, { action: 'nuke' }); await sleep(200);
    const w0 = (await meA()).wood;
    await send(A, 'skill2', { ax: 1, ay: 0 }); await sleep(400);
    const w1 = (await meA()).wood;
    const sk2 = (await evs('skill')).find(e => e.skill === 'star_rain' && e.slot === 2);
    check('두 번째 스킬 키(64단계부터 E) = 유니콘 별똥별 비 · 모든 자원 +30', !!sk2 && w1 - w0 === 30, `목재 ${w0}→${w1}`);
    const btn2 = await A.evaluate(() => { const b = document.getElementById('btn-skill2'); return b ? getComputedStyle(b).display !== 'none' && !b.hidden : false; });
    const cmd = await A.evaluate(() => { const b = [...document.querySelectorAll('#cmd-card .cmd-btn')].find(x => x.dataset.key === 'E'); return b ? !b.disabled : false; });
    check('두 번째 스킬 버튼판 칸 켜짐', cmd, `폰 버튼 ${btn2}`);

    // ── ⑧ 떡이 아군에게: 체력 조금 + 유니콘 오라 치유 ──
    await dbg(B, { action: 'tp', x: b4.x + 80, y: b4.y }); await sleep(400);
    await dbg(B, { action: 'safeOff' }); await dbg(B, { action: 'hurt', amount: 60 }); await sleep(300);
    await A.evaluate(() => (window.__ev = []));
    await sleep(800);
    await send(A, 'attack', { ax: 1, ay: 0 }); await sleep(400);
    const fl = await evs('float');
    const sh = (await evs('shot')).filter(s => s.kind === 'tteok');
    check('아군이 떡을 맞으면 체력이 조금 참', sh.length > 0 && fl.some(f => /^\+\d+$/.test(f.text) && Math.abs(f.x - (b4.x + 80)) < 40), JSON.stringify(fl.slice(-2)));
    const hb0 = await B.evaluate(() => { const r = window.__game.room; return r.state.players.get(r.sessionId).hp; });
    await sleep(2200);
    const hb1 = await B.evaluate(() => { const r = window.__game.room; return r.state.players.get(r.sessionId).hp; });
    check('유니콘 능력: 주변 아군 오라 치유', hb1 > hb0, `${hb0}→${hb1}`);

    // ── ⑨ 밤: 무지개빛 (유니콘 능력 보유) ──
    await dbg(A, { action: 'skipPhase' });
    await A.waitForFunction(() => window.__game.room.state.phase === 'night', null, { timeout: 8000 });
    await sleep(900);
    a = await meA();
    const bd = await B.evaluate(() => { const r = window.__game.room; return r.state.players.get(r.sessionId).dark; });
    check('밤: 아기 달토끼도 무지개빛 → 본인·옆 아군 패널티 없음', a.dark === false && bd === false, `${a.dark} ${bd}`);
    await A.screenshot({ path: OUT + 'moonbunny_night.png' });
  } catch (e) {
    fails++; console.log('❌ 예외', e);
  } finally {
    check('페이지 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
    await browser.close();
  }
  console.log(fails ? `\n❌ 실패 ${fails}` : '\n✅ 모두 통과');
  process.exit(fails ? 1 : 0);
})();
