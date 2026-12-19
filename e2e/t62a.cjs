// 62단계 1: 수호자 4마리가 완전히 다른 보스 — 모습(크기·화남 그림) · 기술 3개+ · 고유 기믹 · 운영자 [보스] 탭 시험 버튼
//  불새: 화로 3개가 타는 동안 보호막 · 급강하 중엔 하늘(안 맞음) → 불 고리
//  거북: 등껍질 얼음을 다 깨기 전엔 머리(앞)만 체력이 깎임 · 얼음 바닥(65단계: 미끄러짐 → 느려짐)
//  덩굴 여왕: 분신 셋 — 가짜는 터지며 독, 진짜를 때리면 들킴
//  마법사: 빛(조명 · 빛 스킬) 밖에서는 안 맞음
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const fs = require('fs');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const KEY = 'k' + require('crypto').randomBytes(12).toString('hex');
const PORT = E2E.port(3391), BASE = `http://localhost:${PORT}/`;
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const me = (p) => p.evaluate(() => { const r = window.__game.room; const q = r.state.players.get(r.sessionId); return { id: r.sessionId, x: q.x, y: q.y }; });
const mons = (p) => p.evaluate(() => { const o = []; window.__game.room.state.monsters.forEach((m, id) => o.push({ id, kind: m.kind, x: m.x, y: m.y, hp: m.hp, maxHp: m.maxHp, nest: m.nest, gim: m.gim, shield: m.shield, air: m.air, phase: m.phase, face: m.face })); return o; });
const one = async (p, id) => (await mons(p)).find(m => m.id === id);
async function admin(p, op, extra = {}) {
  await p.evaluate(() => (window.__ar = null));
  await send(p, 'admin', { op, ...extra });
  await p.waitForFunction((op) => window.__ar && window.__ar.op === op, op, { timeout: 5000 });
  return p.evaluate(() => window.__ar);
}
async function spawnGuard(p, kind) {
  const r = await admin(p, 'bossSpawn', { which: kind, mul: 1, hp: 1 });
  await sleep(700);
  const m = await me(p);
  const list = (await mons(p)).filter(x => x.kind === kind && x.nest < 0).sort((a, b) => Math.hypot(a.x - m.x, a.y - m.y) - Math.hypot(b.x - m.x, b.y - m.y));
  return { r, g: list[0] };
}
const hit = (p, id, amount) => p.evaluate(([id, amount]) => window.__game.room.send('debug', { action: 'nuke', id, amount, by: window.__game.room.sessionId }), [id, amount]);
const msgs = (p, type) => p.evaluate((t) => window.__msgs.filter(m => m.t === t).map(m => m.e), type);
const clearMsgs = (p) => p.evaluate(() => (window.__msgs = []));

(async () => {
  const server = await E2E.startServer(PORT, { ADMIN_KEY: KEY, DEBUG_COMMANDS: '1' });
  const browser = await chromium.launch();
  const errors = [];
  try {
    const A = await browser.newPage({ viewport: { width: 1100, height: 760 } });
    A.on('pageerror', e => errors.push(e.message));
    await A.addInitScript(() => localStorage.setItem('coop-survival.tutorialDone', '1'));
    await A.goto(BASE + '?debug=1&quick=1');
    await A.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
    await send(A, 'chooseClass', { cls: 'hunter' }); await sleep(600);
    await dbg(A, { action: 'god' }); await dbg(A, { action: 'bots', on: false });
    await dbg(A, { action: 'altar', aggro: false, god: true });
    await A.evaluate(() => {
      window.__msgs = []; window.__ar = null;
      const r = window.__game.room;
      for (const t of ['bossGimmick', 'monsterHit', 'poison', 'bossCast', 'vineLash']) r.onMessage(t, (e) => window.__msgs.push({ t, e }));
      r.onMessage('adminResult', (e) => (window.__ar = e));
    });
    await send(A, 'adminLogin', { key: KEY }); await sleep(500);
    // 제단 불꽃(빛)에서 멀리
    const st = await A.evaluate(() => ({ w: window.__game.room.state.mapWidth, h: window.__game.room.state.mapHeight || window.__game.room.state.mapWidth }));
    await dbg(A, { action: 'tp', x: st.w / 2 + 1250, y: st.h / 2 + 900 }); await sleep(400);

    // ── 1) 불꽃 불새 ──
    let { r, g } = await spawnGuard(A, 'fire_guardian');
    check('운영자 [보스] 불꽃 불새 부르기', r.ok && !!g, r.text || r.reason);
    await sleep(900);
    let fg = await one(A, g.id);
    let braz = (await mons(A)).filter(m => m.kind === 'fire_brazier');
    check('불새: 화로 3개가 타고 보호막', fg.gim === 3 && fg.shield && braz.length === 3, `gim ${fg.gim} · shield ${fg.shield} · 화로 ${braz.length}`);
    await clearMsgs(A);
    let hp0 = (await one(A, g.id)).hp;
    await hit(A, g.id, 1000); await sleep(300);
    let hp1 = (await one(A, g.id)).hp;
    check('불새: 보호막 동안은 피해가 10%', hp0 - hp1 > 50 && hp0 - hp1 <= 110, `${hp0} → ${hp1}`);
    await dbg(A, { action: 'nuke', id: braz[0].id, amount: 99999 }); await sleep(500);
    fg = await one(A, g.id);
    check('불새: 화로 하나를 끄면 남은 화로 2', fg.gim === 2 && (await msgs(A, 'bossGimmick')).some(e => e.kind === 'brazierOut'), `gim ${fg.gim}`);
    r = await admin(A, 'guardGim', { g: 'brazierOff' }); await sleep(400);
    fg = await one(A, g.id);
    braz = (await mons(A)).filter(m => m.kind === 'fire_brazier');
    check('운영자 [🔥 불새 화로 모두 끄기] → 보호막 벗겨짐', r.ok && fg.gim === 0 && !fg.shield && braz.length === 0 && (await msgs(A, 'bossGimmick')).some(e => e.kind === 'brazierAll'), `${r.text || r.reason} · gim ${fg.gim} · 화로 ${braz.length}`);
    hp0 = (await one(A, g.id)).hp;
    await hit(A, g.id, 1000); await sleep(300);
    hp1 = (await one(A, g.id)).hp;
    check('불새: 화로가 다 꺼지면 피해가 그대로', hp0 - hp1 >= 990, `${hp0} → ${hp1}`);
    await clearMsgs(A);
    r = await admin(A, 'guardCast', { p: 'fire_guardian|불새 급강하' });
    await sleep(250);
    fg = await one(A, g.id);
    hp0 = fg.hp;
    await hit(A, g.id, 1000); await sleep(250);
    hp1 = (await one(A, g.id)).hp;
    check('불새 급강하: 하늘에 떠 있는 동안은 안 맞음', r.ok && fg.air && hp1 === hp0 && (await msgs(A, 'monsterHit')).some(e => e.gim === 'air'), `${r.text || r.reason} · air ${fg.air} · ${hp0} → ${hp1}`);
    await sleep(1600);
    fg = await one(A, g.id);
    const fire = (await msgs(A, 'poison')).filter(e => e.kind === 'fire');
    check('불새 급강하: 내려앉고 불 고리 (불 장판 8개)', !fg.air && fire.length === 8, `air ${fg.air} · 불 ${fire.length}`);

    // ── 2) 얼음 거북 대장 ──
    ({ r, g } = await spawnGuard(A, 'frost_guardian'));
    check('운영자 [보스] 얼음 거북 대장 부르기', r.ok && !!g, r.text || r.reason);
    await sleep(800);
    let tg = await one(A, g.id);
    check('거북: 등껍질 얼음 100%', tg.gim === 100, `gim ${tg.gim}`);
    // 뒤에서 때리기: 바라보는 쪽 반대편으로 붙어서
    {
      const a = (tg.face / 256) * Math.PI * 2;
      await dbg(A, { action: 'tp', x: tg.x - Math.cos(a) * 110, y: tg.y - Math.sin(a) * 110 }); await sleep(120);
      hp0 = (await one(A, g.id)).hp;
      await clearMsgs(A);
      await hit(A, g.id, 1500); await sleep(250);
      tg = await one(A, g.id);
      check('거북: 뒤에서 때리면 체력은 그대로 · 등껍질만 깎임', tg.hp === hp0 && tg.gim < 100 && (await msgs(A, 'monsterHit')).some(e => e.gim === 'shell'), `체력 ${hp0} → ${tg.hp} · 등껍질 ${tg.gim}%`);
      const b = (tg.face / 256) * Math.PI * 2;
      await dbg(A, { action: 'tp', x: tg.x + Math.cos(b) * 110, y: tg.y + Math.sin(b) * 110 }); await sleep(120);
      hp0 = (await one(A, g.id)).hp;
      await hit(A, g.id, 1500); await sleep(250);
      tg = await one(A, g.id);
      check('거북: 머리(앞)에서 때리면 체력이 깎임 (약점)', hp0 - tg.hp >= 1400, `${hp0} → ${tg.hp}`);
    }
    r = await admin(A, 'guardGim', { g: 'shellBreak' }); await sleep(400);
    tg = await one(A, g.id);
    check('운영자 [❄️ 거북 등껍질 깨기] → 얼음 0', r.ok && tg.gim === 0 && (await msgs(A, 'bossGimmick')).some(e => e.kind === 'shellBreak'), `${r.text || r.reason} · gim ${tg.gim}`);
    {
      const a = (tg.face / 256) * Math.PI * 2;
      await dbg(A, { action: 'tp', x: tg.x - Math.cos(a) * 110, y: tg.y - Math.sin(a) * 110 }); await sleep(120);
      hp0 = (await one(A, g.id)).hp;
      await hit(A, g.id, 1500); await sleep(250);
      hp1 = (await one(A, g.id)).hp;
      check('거북: 등껍질이 깨진 뒤엔 뒤에서도 맞음', hp0 - hp1 >= 1400, `${hp0} → ${hp1}`);
    }
    await clearMsgs(A);
    r = await admin(A, 'guardCast', { p: 'frost_guardian|얼음 바닥' }); await sleep(300);
    const ice = (await msgs(A, 'poison')).filter(e => e.kind === 'ice');
    check('거북 얼음 바닥: 발밑 + 둘레에 얼음판', r.ok && ice.length >= 5, `${r.text || r.reason} · 얼음 ${ice.length}`);
    // 65단계: 얼음 바닥 위에서는 미끄러지지 않고 느려짐 (이동 속도 × iceSpeedMul)
    {
      const myIce = ice[0];
      const walk = async () => { const a = await me(A); await A.keyboard.down('ArrowRight'); await sleep(500); await A.keyboard.up('ArrowRight'); await sleep(150); const b = await me(A); await sleep(400); const c = await me(A); return { d: b.x - a.x, slide: Math.hypot(c.x - b.x, c.y - b.y) }; };
      await dbg(A, { action: 'tp', x: myIce.x - 55, y: myIce.y }); await sleep(1300);
      const onIce = await A.evaluate(() => { const r = window.__game.room; return r.state.players.get(r.sessionId).onIce; });
      const iceW = await walk();
      const far = [[0, 700], [0, -700], [700, 0], [-700, 0], [700, 700]].map(([dx, dy]) => ({ x: myIce.x - 55 + dx, y: myIce.y + dy })).find(q => ice.every(e => Math.hypot(e.x - q.x, e.y - q.y) > (e.radius ?? 80) + 160));
      await dbg(A, { action: 'tp', x: far.x, y: far.y }); await sleep(400);
      const offW = await walk();
      check('거북 얼음 바닥: 위에 서면 onIce', onIce === true, String(onIce));
      check('거북 얼음 바닥: 위에서는 약 40% 느려짐', iceW.d > 10 && iceW.d / offW.d > 0.45 && iceW.d / offW.d < 0.75, `얼음 ${Math.round(iceW.d)}px · 바깥 ${Math.round(offW.d)}px`);
      check('거북 얼음 바닥: 손을 떼면 바로 멈춤 (미끄러지지 않음)', iceW.slide < 4, `${Math.round(iceW.slide)}px`);
    }

    // ── 3) 가시덩굴 여왕 ──
    await dbg(A, { action: 'tp', x: st.w / 2 + 1250, y: st.h / 2 + 900 }); await sleep(300);
    ({ r, g } = await spawnGuard(A, 'venom_guardian'));
    check('운영자 [보스] 가시덩굴 여왕 부르기', r.ok && !!g, r.text || r.reason);
    await sleep(800);
    await clearMsgs(A);
    r = await admin(A, 'guardGim', { g: 'clones' }); await sleep(500);
    let clones = (await mons(A)).filter(m => m.kind === 'venom_clone');
    let vg = await one(A, g.id);
    check('운영자 [🌿 분신 부르기] → 가짜 2 + 진짜 1 (같은 체력 표시)', r.ok && clones.length === 2 && clones.every(c => c.hp === vg.hp && c.maxHp === vg.maxHp), `${r.text || r.reason} · 가짜 ${clones.length}`);
    const view = await A.evaluate((ids) => { const s = window.__game.game.scene.getScene('game'); return ids.map(id => ({ id, key: s.monsters.get(id)?.spriteKey ?? '' })); }, [g.id, ...clones.map(c => c.id)]);
    check('분신은 진짜와 같은 그림', view.every(v => v.key.startsWith('venom_guardian')), view.map(v => v.key).join(','));
    hp0 = vg.hp;
    await hit(A, clones[0].id, 500); await sleep(400);
    let clones2 = (await mons(A)).filter(m => m.kind === 'venom_clone');
    check('가짜를 때리면 터지며 독 웅덩이 (진짜 체력 그대로)', clones2.length === 1 && (await one(A, g.id)).hp === hp0 && (await msgs(A, 'monsterHit')).some(e => e.gim === 'fake') && (await msgs(A, 'poison')).length >= 1, `남은 가짜 ${clones2.length}`);
    await hit(A, g.id, 500); await sleep(400);
    clones2 = (await mons(A)).filter(m => m.kind === 'venom_clone');
    vg = await one(A, g.id);
    check('진짜를 때리면 들킴 (분신 사라짐 · 피해 들어감)', clones2.length === 0 && hp0 - vg.hp >= 490 && (await msgs(A, 'bossGimmick')).some(e => e.kind === 'caught'), `가짜 ${clones2.length} · ${hp0} → ${vg.hp}`);
    await clearMsgs(A);
    r = await admin(A, 'guardCast', { p: 'venom_guardian|덩굴 채찍' }); await sleep(1700);
    const vc = (await msgs(A, 'bossCast')).find(e => e.pattern === 'vines');
    check('덩굴 채찍: 5갈래 선 예고 → 휙', r.ok && vc && vc.lines.length === 5 && (await msgs(A, 'vineLash')).length === 1, `${r.text || r.reason} · ${vc ? vc.lines.length : 0}갈래`);

    // ── 4) 그림자 마법사 ──
    await dbg(A, { action: 'tp', x: st.w / 2 - 1250, y: st.h / 2 + 900 }); await sleep(300);
    ({ r, g } = await spawnGuard(A, 'shadow_guardian'));
    check('운영자 [보스] 그림자 마법사 부르기', r.ok && !!g, r.text || r.reason);
    await sleep(900);
    let sg = await one(A, g.id);
    await clearMsgs(A);
    hp0 = sg.hp;
    await hit(A, g.id, 800); await sleep(300);
    sg = await one(A, g.id);
    check('마법사: 빛 밖(어둠)에서는 안 맞음', sg.gim === 1 && sg.hp === hp0 && (await msgs(A, 'monsterHit')).some(e => e.gim === 'dark'), `gim ${sg.gim} · ${hp0} → ${sg.hp}`);
    // 빛 스킬: 마법사 곁에서 스킬을 쓰면 잠깐 밝아짐
    await dbg(A, { action: 'tp', x: sg.x + 70, y: sg.y }); await sleep(150);
    await send(A, 'skill', { ax: -1, ay: 0 }); await sleep(150);
    hp0 = (await one(A, g.id)).hp;
    await hit(A, g.id, 800); await sleep(300);
    sg = await one(A, g.id);
    check('마법사: 곁에서 스킬을 쓰면 빛 → 맞음', hp0 - sg.hp >= 790, `${hp0} → ${sg.hp} · gim ${sg.gim}`);
    await sleep(5600);
    sg = await one(A, g.id);
    await dbg(A, { action: 'tp', x: sg.x + 60, y: sg.y + 60 }); await sleep(200);
    r = await admin(A, 'guardLight'); await sleep(600);
    sg = await one(A, g.id);
    hp0 = sg.hp;
    await hit(A, g.id, 800); await sleep(300);
    hp1 = (await one(A, g.id)).hp;
    check('운영자 [💡 내 옆에 조명탑] → 마법사가 빛 안 · 맞음', r.ok && hp0 - hp1 >= 790, `${r.text || r.reason} · gim ${sg.gim} · ${hp0} → ${hp1}`);

    // ── 5) 모든 기술 바로 쓰기 (운영자 [보스] 탭 목록) ──
    const names = {
      fire_guardian: ['불새 급강하', '불꽃 깃털', '화염 운석', '불꽃 소용돌이'],
      frost_guardian: ['등껍질 회전', '얼음 바닥', '눈꽃 고리', '서리 파동'],
      venom_guardian: ['덩굴 채찍', '독 웅덩이', '독 늪 장판', '분신 셋', '독가루 파동'],
      shadow_guardian: ['그림자 걸음', '암흑 구슬', '그림자 손', '어둠 폭발'],
    };
    const bad = [];
    for (const [k, list] of Object.entries(names)) for (const n of list) {
      const rr = await admin(A, 'guardCast', { p: `${k}|${n}` });
      if (!rr.ok) bad.push(`${k}|${n}: ${rr.reason}`);
      await sleep(150);
    }
    check('운영자 [✨ 고른 기술 바로 쓰기] — 수호자 기술 17개 모두', bad.length === 0, bad.join(' / '));

    // ── 6) 체력 50% 아래: 화남 그림 ──
    r = await admin(A, 'bossHalf'); await sleep(1200);
    const rage = await A.evaluate(() => { const s = window.__game.game.scene.getScene('game'); const o = []; window.__game.room.state.monsters.forEach((m, id) => { if (m.kind.endsWith('_guardian') && m.nest < 0) o.push({ kind: m.kind, phase: m.phase, key: s.monsters.get(id)?.spriteKey ?? '' }); }); return o; });
    check('체력 50% 아래: 네 수호자 모두 화남 그림 (_rage)', rage.length === 4 && rage.every(x => x.phase >= 1 && x.key.includes('_rage')), rage.map(x => `${x.kind}:${x.phase}:${x.key}`).join(' '));

    // ── 7) 운영자 패널 버튼 ──
    await A.evaluate(() => document.getElementById('admin-btn')?.click()); await sleep(400);
    const btns = await A.evaluate(() => ['guardCast', 'guardLight'].concat(['brazierOff', 'shellBreak', 'clones'].map(g => `guardGim:${g}`)).map(k => { const [op, g] = k.split(':'); return !!document.querySelector(g ? `[data-op="${op}"][data-g="${g}"]` : `[data-op="${op}"]`); }));
    check('운영자 [보스] 탭에 수호자 시험 버튼 5개', btns.every(Boolean), btns.join(','));
    await A.screenshot({ path: E2E.outDir('t62a') + 'guardians.png' });
    check('화면 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  } catch (e) {
    fails++;
    console.log('❌ 예외', e.message);
  } finally {
    await browser.close();
    server.kill();
  }
  console.log(fails ? `FAIL ${fails}` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
