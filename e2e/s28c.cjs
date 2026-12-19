// 25단계 3부: 최종 보스 잠꾸러기 달님 — 깨어남 · 큰 체력바 · 기술 예고 · 저장 체력 · 도망쳐도 유지 · 페이즈 1~3 · 엔딩 · 모자
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const zlib = require('zlib');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3172), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('s28');
const SAVES = OUT + 'saves_c';
fs.mkdirSync(OUT, { recursive: true });
fs.rmSync(SAVES, { recursive: true, force: true });
const ROOT = E2E.ROOT + '/server/dist/shared/src/data/';
const MOONM = require(ROOT + 'moon.js');
const DIFF = require(ROOT + 'difficulty.js');
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const clean = async (p) => { for (let i = 0; i < 12; i++) { const c = await p.$('#perk-later'); if (c && await c.isVisible()) { await c.click(); await sleep(150); } else break; } await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); }); await sleep(200); };
// 28단계: 입장 10초 무적은 피해 측정에 방해 → 끄기
const inGame = async (p) => { await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 }); await p.evaluate(() => window.__game.room.send('debug', { action: 'safeOff' })); };
const hook = (p) => p.evaluate(() => {
  window.__mi = null; window.__ev = []; window.__perf = null;
  const r = window.__game.room;
  r.onMessage('moonInfo', (e) => (window.__mi = e));
  r.onMessage('perf', (e) => (window.__perf = e));
  for (const t of ['moonWake', 'moonSleep', 'moonPhase', 'moonCast', 'moonEnding', 'moonBlast']) r.onMessage(t, (e) => window.__ev.push({ t, e }));
});
const minfo = async (p) => { await p.evaluate(() => (window.__mi = null)); await dbg(p, { action: 'moonInfo' }); await p.waitForFunction(() => window.__mi, null, { timeout: 5000 }); return p.evaluate(() => window.__mi); };
const me = (p) => p.evaluate(() => { const r = window.__game.room; const m = r.state.players.get(r.sessionId); return { x: m.x, y: m.y, hp: m.hp, maxHp: m.maxHp, dead: m.dead, chilled: m.chilled, coins: r.state.coins, name: m.name }; });
const ev = (p, t) => p.evaluate((t) => window.__ev.filter(e => e.t === t), t);
const scene = (p, fn, arg) => p.evaluate(([fn, arg]) => new Function('g', 'arg', fn)(window.__game.game.scene.getScene('game'), arg), [fn, arg]);
const bar = (p) => p.evaluate(() => { const b = document.getElementById('boss-bar'); return { hidden: b.hidden, cls: b.className, name: document.getElementById('boss-name').textContent, hp: document.getElementById('boss-hp').textContent, w: document.getElementById('boss-fill').style.width }; });
const readSave = () => {
  const f = fs.readdirSync(SAVES).find(n => n.endsWith('.save.json'));
  const raw = fs.readFileSync(SAVES + '/' + f, 'utf8');
  const txt = raw.startsWith('z1:') ? zlib.inflateRawSync(Buffer.from(raw.slice(3), 'base64')).toString() : raw;
  return JSON.parse(txt);
};
const waitAlive = async (p) => { for (let i = 0; i < 40; i++) { const m = await me(p); if (!m.dead) return m; await sleep(300); } return me(p); };

(async () => {
  const server = spawn('node', ['server/dist/server/src/index.js'], { cwd: E2E.ROOT, env: { ...process.env, DEBUG_COMMANDS: '1', PORT: String(PORT), SAVE_DIR: SAVES }, stdio: ['ignore', 'ignore', 'inherit'] });
  for (let i = 0; i < 50; i++) { try { await fetch(BASE + 'health'); break; } catch { await sleep(200); } }
  const browser = await chromium.launch();
  const errors = [];
  try {
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
    const A = await ctx.newPage();
    A.on('pageerror', e => errors.push(e.message));
    await A.addInitScript(() => localStorage.setItem('coop-survival.tutorialDone', '1'));
    await A.goto(BASE + '?debug=1&quick=1&adv=1'); await inGame(A); await hook(A);
    await send(A, 'chooseClass', { cls: 'hunter' }); await sleep(500); await clean(A);

    // ── 처음: 가득 찬 체력 (끝판왕의 수천 배) ──
    let mi = await minfo(A);
    console.log('moon', JSON.stringify({ hp: mi.hp, lair: [mi.lairX, mi.lairY] }));
    const ratio = mi.max / DIFF.MONSTERS.overlord.hp;
    check('체력 = 끝판왕의 수천 배', ratio >= 1000 && mi.hp === mi.max, `×${ratio}`);
    check('처음엔 잠들어 있음 (체력바 없음)', !mi.awake && !mi.body && (await bar(A)).hidden);

    // ── 다가가면 깨어남 ──
    await dbg(A, { action: 'god' });
    await dbg(A, { action: 'tp', x: mi.lairX, y: mi.lairY + 520 }); await sleep(2000);
    mi = await minfo(A);
    let b = await bar(A);
    check('가까이 가면 깨어남 + 몸', mi.awake && !!mi.body && (await ev(A, 'moonWake')).length === 1);
    check('화면 위 큰 체력바 (남은 % · 페이즈)', !b.hidden && b.cls.includes('moon') && b.hp.includes('100%') && b.name.includes('1페이즈 쿨쿨'), JSON.stringify(b));
    const arena = await A.evaluate(([x, y]) => { let n = 0; window.__game.room.state.resources.forEach((r) => { if (Math.hypot(r.x - x, r.y - y) < 20 * 32) n++; }); return n; }, [mi.lairX, mi.lairY]);
    check('둥지 둘레 빈 터 (자원 없음)', arena === 0, `${arena}`);
    const sk1 = await scene(A, 'const v = g.monsters.get(arg); return v ? v.spriteKey : null', mi.body);
    check('1페이즈 그림 moon_p1', String(sk1).startsWith('moon_p1'), sk1);

    // ── 1페이즈 기술: 예고가 먼저 ──
    await sleep(1500);
    mi = await minfo(A); await dbg(A, { action: 'tp', x: Math.round(mi.x + 250), y: Math.round(mi.y + 60) }); await clean(A); await sleep(400);
    await dbg(A, { action: 'moonCast', skill: 'star' }); await sleep(200);
    await A.screenshot({ path: OUT + 'moon_p1_star_warn.png' });
    await sleep(700);
    const shots1 = await scene(A, 'return g.moon.activeShots');
    await clean(A); await A.screenshot({ path: OUT + 'moon_p1_stars.png' });
    check('별 탄막: 보라 고리 예고 → 원형 발사', shots1 >= 12, `${shots1}`);
    await dbg(A, { action: 'moonCast', skill: 'pillow' }); await sleep(350);
    await clean(A); await A.screenshot({ path: OUT + 'moon_p1_pillow.png' });
    const casts = await ev(A, 'moonCast');
    const pil = casts.find(c => c.e.skill === 'pillow');
    check('베개 폭탄: 떨어질 곳 노란 원 (내 자리 포함)', pil && pil.e.spots.length >= 3 && pil.e.warnMs >= 600);
    await sleep(900);
    check('베개 터짐', (await ev(A, 'moonBlast')).some(e => e.e.fx === 'pillow'));
    // 졸음 방울: 맞으면 느려지고 아픔 (무적 끄고, 저절로 쓰는 기술은 잠깐 멈춤)
    await dbg(A, { action: 'moonHold', on: true }); await sleep(4000);
    await dbg(A, { action: 'god' });
    // 35단계: 가끔 방울을 쓰기 직전에 다른 공격으로 쓰러져 있어서(0→0) 실패 → 살아 있고 체력 가득일 때까지 최대 3번
    let before, after;
    for (let tryN = 0; tryN < 4; tryN++) {
      mi = await minfo(A);
      await waitAlive(A);
      // 54단계: 방금 부활했으면 부활 무적(10초)이 남아 맞아도 안 아픔 → 순간이동·회복 뒤에 무적 끄기
      await dbg(A, { action: 'tp', x: Math.round(mi.x), y: Math.round(mi.y + 230) }); await dbg(A, { action: 'heal' }); await sleep(300);
      await dbg(A, { action: 'safeOff' }); await sleep(100);
      before = await me(A);
      if (before.dead || before.hp < before.maxHp * 0.9) { console.log('zzz retry (before)', before.hp, before.dead); continue; }
      await dbg(A, { action: 'moonCast', skill: 'zzz' }); await sleep(450);
      if (tryN === 0) await A.screenshot({ path: OUT + 'moon_p1_zzz_warn.png' });
      // 54단계: 방울 3개가 다 맞으면 1레벨은 쓰러질 수 있어서 — 첫 방울에 맞은 순간을 봄
      after = null;
      // 66단계: 다른 공격(쿠션 등)이 먼저 닿으면 그 순간엔 아직 안 느려짐 → 느려진(방울에 맞은) 순간까지 조금 더 봄
      let firstHit = null;
      for (let t = 0; t < 60 && !after; t++) { const m = await me(A); if (m.hp < before.hp && m.chilled) after = m; else { if (m.hp < before.hp && !firstHit) firstHit = m; await sleep(40); } }
      after = after ?? firstHit ?? await me(A);
      console.log('zzz', before.hp, '->', after.hp, 'chilled', after.chilled, 'maxHp', after.maxHp);
      if (after.chilled && before.hp - after.hp >= after.maxHp * 0.2 && !after.dead) break;
    }
    await dbg(A, { action: 'god' });
    check('졸음 방울에 맞으면 느려지고 아픔 (먼 구석이라 한 대가 큼)', after && after.chilled && before.hp - after.hp >= after.maxHp * 0.2 && !after.dead, `${before?.hp}->${after?.hp}/${after?.maxHp}`);
    await dbg(A, { action: 'moonHold', on: false });
    await waitAlive(A);
    mi = await minfo(A); await dbg(A, { action: 'tp', x: Math.round(mi.x), y: Math.round(mi.y + 300) }); await sleep(300);

    // ── 자연스럽게 쉴 새 없이: 6초 동안 기술 수 ──
    const c0 = (await minfo(A)).casts;
    await sleep(6000);
    const c1 = (await minfo(A)).casts;
    const n1 = Object.values(c1).reduce((a, b) => a + b, 0) - Object.values(c0).reduce((a, b) => a + b, 0);
    check('1페이즈: 6초에 기술 5번 이상 (쉴 새 없이)', n1 >= 5, `${n1} ${JSON.stringify(c1)}`);

    // ── 원거리로 깎기 · 체력 저장 ──
    mi = await minfo(A);
    let hp0 = mi.hp;
    await dbg(A, { action: 'moonHold', on: true }); await sleep(2500);
    mi = await minfo(A); hp0 = mi.hp;
    for (let i = 0; i < 8; i++) {
      if (i % 2 === 0) { const m2 = await minfo(A); await dbg(A, { action: 'tp', x: Math.round(m2.x), y: Math.round(m2.y + 280) }); await sleep(150); }
      await A.evaluate(() => { const r = window.__game.room; const q = r.state.players.get(r.sessionId); const m = r.state.monsters.get(r.state.moon.body); if (!m) return; const dx = m.x - q.x, dy = m.y - q.y, d = Math.hypot(dx, dy); r.send('attack', { ax: dx / d, ay: dy / d }); });
      await sleep(500);
    }
    await sleep(600);
    mi = await minfo(A);
    const shot = hp0 - mi.hp;
    if (shot <= 0) console.log('bow debug', JSON.stringify(await me(A)), JSON.stringify({ x: mi.x, y: mi.y, awake: mi.awake, body: mi.body }));
    check('활로 멀리서 맞히면 체력이 깎임', shot > 0, `-${shot}`);
    await dbg(A, { action: 'moonHold', on: false });
    await dbg(A, { action: 'nuke', amount: 99999 }); await sleep(400);
    mi = await minfo(A);
    const hpCut = mi.hp;
    check('큰 피해도 1억 체력에선 아주 조금', mi.frac > 0.998 && mi.frac < 1, mi.frac.toFixed(5));
    b = await bar(A);
    check('체력바 % 소수 넷째 자리', /99\.\d{4}%/.test(b.hp), b.hp);
    mi = await minfo(A); await dbg(A, { action: 'tp', x: Math.round(mi.x + 250), y: Math.round(mi.y + 60) }); await clean(A); await sleep(400);
    await clean(A); await A.screenshot({ path: OUT + 'moon_p1_bar.png' });

    // ── 도망치면 잠들지만 깎은 체력 유지 ──
    const vx = await A.evaluate(() => window.__game.room.state.villageX), vy = await A.evaluate(() => window.__game.room.state.villageY);
    await dbg(A, { action: 'tp', x: vx, y: vy + 80 });
    await A.waitForFunction(() => window.__ev.some(e => e.t === 'moonSleep'), null, { timeout: 25000 }).catch(() => {});
    mi = await minfo(A);
    check('모두 멀어지면 잠듦 (몸 사라짐)', !mi.awake && !mi.body);
    check('도망쳐도 깎은 체력 그대로', Math.abs(mi.hp - hpCut) <= 2, `${hpCut} → ${mi.hp}`);
    await dbg(A, { action: 'saveNow' }); await sleep(1200);
    const sv = readSave();
    check('체력이 저장됨', sv.adventure.moon && Math.abs(sv.adventure.moon.hp - hpCut) <= 2 && sv.adventure.moon.at > 0, JSON.stringify(sv.adventure.moon));
    const day = MOONM.moonRegen(hpCut, 24 * 3600 * 1000) - hpCut;
    check('회복은 아주 천천히 (하루 0.3% 미만)', day > 0 && day / MOONM.MOON.hp < 0.003, `${(day / MOONM.MOON.hp * 100).toFixed(3)}%/일`);

    // ── 2페이즈 ──
    await dbg(A, { action: 'tp', x: mi.lairX, y: mi.lairY + 480 }); await sleep(2000);
    mi = await minfo(A);
    check('다시 오면 다시 깨어남 (체력 거의 그대로 — 자는 동안 아주 조금 회복)', mi.awake && mi.hp >= hpCut && mi.hp - hpCut < 200, `${hpCut} → ${mi.hp}`);
    await dbg(A, { action: 'moonSet', frac: 0.6 }); await sleep(600);
    mi = await minfo(A);
    b = await bar(A);
    const ph2 = await ev(A, 'moonPhase');
    const sk2 = await scene(A, 'const v = g.monsters.get(arg); return v ? v.spriteKey : null', mi.body);
    check('2페이즈 뒤척뒤척 (알림 · 그림 · 체력바)', mi.phase === 1 && ph2.length === 1 && String(sk2).startsWith('moon_p2') && b.name.includes('2페이즈'), `${sk2} ${b.name}`);
    check('페이즈 전환 중 잠깐 무적', b.name.includes('무적'));
    await sleep(2400);
    mi = await minfo(A); await dbg(A, { action: 'tp', x: Math.round(mi.x + 250), y: Math.round(mi.y + 60) }); await clean(A); await sleep(400);
    await dbg(A, { action: 'moonCast', skill: 'meteor' }); await sleep(250);
    await dbg(A, { action: 'moonCast', skill: 'crescent' }); await sleep(250);
    await A.screenshot({ path: OUT + 'moon_p2_meteor_warn.png' });
    await sleep(500);
    await clean(A); await A.screenshot({ path: OUT + 'moon_p2_crescent.png' });
    const cc = (await ev(A, 'moonCast'));
    const met = cc.filter(c => c.e.skill === 'meteor').pop();
    check('별똥별 비: 떨어질 곳 노란 예고', met && met.e.spots.length >= 4 && met.e.warnMs >= 800);
    check('초승달 칼날 부메랑 (나갔다 돌아옴)', cc.some(c => c.e.skill === 'crescent' && c.e.dirs.length >= 3));
    await sleep(1200);
    check('별똥별 떨어짐', (await ev(A, 'moonBlast')).some(e => e.e.fx === 'meteor'));

    // ── 3페이즈 ──
    await dbg(A, { action: 'moonSet', frac: 0.3 }); await sleep(2600);
    mi = await minfo(A);
    b = await bar(A);
    const sk3 = await scene(A, 'const v = g.monsters.get(arg); return v ? v.spriteKey : null', mi.body);
    check('3페이즈 버럭 (그림 · 체력바)', mi.phase === 2 && String(sk3).startsWith('moon_p3') && b.name.includes('3페이즈 버럭'), `${sk3} ${b.name}`);
    mi = await minfo(A); await dbg(A, { action: 'tp', x: Math.round(mi.x + 250), y: Math.round(mi.y + 60) }); await clean(A); await sleep(400);
    await dbg(A, { action: 'moonCast', skill: 'beam' }); await sleep(300);
    await A.screenshot({ path: OUT + 'moon_p3_beam_warn.png' });
    await sleep(1300);
    const beams = await scene(A, 'return g.moon.activeBeams');
    await clean(A); await A.screenshot({ path: OUT + 'moon_p3_beam.png' });
    check('회전하는 달빛 광선 (예고 선 → 광선)', beams >= 1);
    const mons0 = await A.evaluate(() => window.__game.room.state.monsters.size);
    await dbg(A, { action: 'moonCast', skill: 'summon' }); await sleep(1200);
    const mons1 = await A.evaluate(() => window.__game.room.state.monsters.size);
    check('주변 몬스터 소환', mons1 >= mons0 + 3, `${mons0} → ${mons1}`);
    // 3페이즈 자연 속도 + 성능
    const c2 = (await minfo(A)).casts;
    await A.evaluate(() => { window.__fps = []; });
    for (let i = 0; i < 6; i++) { await sleep(1000); await A.evaluate(() => window.__fps.push(window.__game.game.loop.actualFps)); }
    const c3 = (await minfo(A)).casts;
    const n3 = Object.values(c3).reduce((a, b) => a + b, 0) - Object.values(c2).reduce((a, b) => a + b, 0);
    check('3페이즈: 1페이즈보다 더 자주', n3 > n1, `${n3} vs ${n1}`);
    mi = await minfo(A); await dbg(A, { action: 'tp', x: Math.round(mi.x + 250), y: Math.round(mi.y + 60) }); await clean(A); await sleep(400);
    await sleep(800); await clean(A); await A.screenshot({ path: OUT + 'moon_p3_chaos.png' });
    await dbg(A, { action: 'perf' }); await A.waitForFunction(() => window.__perf, null, { timeout: 5000 }).catch(() => {});
    const perf = await A.evaluate(() => window.__perf);
    const fps = await A.evaluate(() => window.__fps);
    const st = await scene(A, 'return g.moon.stats');
    console.log('PERF moon p3', JSON.stringify({ tick: perf, fps: fps.map(f => Math.round(f)), peakShots: st.peakShots, shotsTotal: st.shots }));
    check('3페이즈 탄막 중 서버 틱 평균 < 8ms', perf && perf.avgMs < 8, JSON.stringify(perf));

    // ── 처치 → 엔딩 ──
    const coins0 = (await me(A)).coins;
    await dbg(A, { action: 'moonSet', frac: 0.00001 }); await sleep(2600);
    await dbg(A, { action: 'nuke', amount: 99999 });
    await A.waitForFunction(() => window.__ev.some(e => e.t === 'moonEnding'), null, { timeout: 8000 }).catch(() => {});
    const end = (await ev(A, 'moonEnding'))[0];
    check('처치하면 엔딩 (팀원 이름 · 걸린 날짜)', end && end.e.team.length >= 1 && end.e.days >= 1 && end.e.gameDay >= 1, JSON.stringify(end && end.e));
    await sleep(500);
    const hat = await A.evaluate(() => { const el = document.getElementById('moon-ending'); return { shown: !!el, names: el ? [...el.querySelectorAll('.me-names span')].map(s => s.textContent) : [] }; });
    const name = (await me(A)).name;
    check('엔딩 화면에 내 이름', hat.shown && hat.names.includes(name), JSON.stringify(hat));
    await sleep(1800);
    await A.screenshot({ path: OUT + 'moon_ending_dawn.png' });
    await sleep(3500);
    await A.screenshot({ path: OUT + 'moon_ending.png' });
    const unlocked = await A.evaluate(() => JSON.parse(localStorage.getItem('coop-survival.collection') || '{}').gifts || []);
    check('특별 모자 보상 (달님의 수면 모자)', unlocked.includes('hat_moon_nightcap'), JSON.stringify(unlocked));
    const after2 = await me(A);
    check('코인 보상', after2.coins >= coins0 + 5000, `${coins0} → ${after2.coins}`);
    mi = await minfo(A);
    check('쓰러진 상태 (다시 안 나옴)', mi.down && !mi.awake && !mi.body);
    await dbg(A, { action: 'saveNow' }); await sleep(1200);
    const sv2 = readSave();
    check('쓰러뜨린 기록 저장', sv2.adventure.moon && sv2.adventure.moon.down === true && (sv2.adventure.moon.team || []).includes(name), JSON.stringify(sv2.adventure.moon));
    await A.evaluate(() => document.querySelector('#moon-ending .me-close')?.click());
    await sleep(400);
    // 지도: 둥지 자리 표시
    check('엔딩 창 닫힘', await A.evaluate(() => !document.getElementById('moon-ending')));
  } catch (e) {
    console.log('ERROR', e); fails++;
  } finally {
    check('페이지 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
    await browser.close();
    server.kill();
    console.log(fails === 0 ? 'ALL PASS' : `${fails} FAIL`);
    process.exit(fails ? 1 : 0);
  }
})();
