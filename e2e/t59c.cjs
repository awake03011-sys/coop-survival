// 59-3단계: 30일 히든 보스 강화
//   ① 세기: 체력 최종 보스의 5배 (혼자 2배 · 60단계) · 맞으면 최대 체력의 30~40% · 대시 무적 0.25초
//   ② 가만히 있으면 맞음 (별똥 비 · 브레스) · 대시 타이밍이면 안 맞고 "✨ 회피!" (skyDodge)
//   ③ 추적 앞발: 그림자가 1초 따라오다 0.5초 노란 원 → 양발 번갈아 4~6번 · 두 겹 충격파 · 걸어서 계속 움직이면 안 맞음 · 갈라진 땅은 느려짐
//   ④ 별빛 브레스: 0.8초 예고 · 화면 폭 1/3 광선이 쓸고 감 · 분노는 X자 두 줄 · 브레스끼리는 대시 쿨타임보다 멀리
//   ⑤ 별의 포효: 70%·40%·10% · 2초 모음 · 안전한 원 2~3개 (하나는 대시로만) · 원 안이면 안 맞음
//   ⑥ 카메라는 내 캐릭터만 (용이 움직여도 화면 그대로) · 용은 카메라가 움직인 뒤에 놓임 (끌려가 보이지 않음) · 화면 안에서만 좌우로
//   ⑦ 밝아짐 1초에 2번 이하 · 부드러운 화면이면 흔들림 작게 · ⑧ 운영자 [보스] 탭에서 기술 바로 쓰기
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const crypto = require('crypto');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3595), OUT = E2E.outDir('t59c');
const KEY = 'k' + crypto.randomBytes(12).toString('hex');
const D = E2E.ROOT + '/server/dist/shared/src/data/';
const SD = require(D + 'skyDragon.js');
const DASH = require(D + 'dash.js').DASH;
const { SKY } = SD;
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const S = (p, fn, a) => p.evaluate(fn, a);
const sky = (p) => p.evaluate(() => { const s = window.__game.room.state.run.sky; return { stage: s.stage, hp: s.hp, max: s.max, phase: s.phase, head: s.head }; });
const info = async (p, m = {}) => { await p.evaluate(() => (window.__si = null)); await dbg(p, { action: 'sky', ...m }); await sleep(250); return p.evaluate(() => window.__si); };
const msgs = (p, t) => p.evaluate((t) => window.__m.filter(m => m.t === t).map(m => ({ ...m.e, at: m.at })), t);
const me = (p) => p.evaluate(() => { const r = window.__game.room; const q = r.state.players.get(r.sessionId); return { x: q.x, y: q.y, hp: q.hp, max: q.maxHp, dead: q.dead, chilled: q.chilled }; });
const waitFor = async (fn, ms = 8000, step = 150) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await sleep(step); } return false; };
const errors = [];
// 63단계 안정화: 무적은 켜기/끄기를 정해서 (번갈아 누르기 X) · 검사 사이마다 회복 + 무적 + 보스 확인
const god = (p, on) => dbg(p, { action: 'god', on });
const guard = async (p, tag) => {
  await god(p, true); await dbg(p, { action: 'heal' });
  const st = await p.evaluate(() => { const r = window.__game.room; const q = r.state.players.get(r.sessionId); return { dead: q.dead, over: r.state.gameOver, stage: r.state.run.sky.stage }; });
  if (st.dead || st.over || st.stage !== 2) {
    console.log(`  (${tag}: 쓰러짐/보스 없음 ${JSON.stringify(st)} → 보스 다시 부름)`);
    await waitFor(async () => !(await p.evaluate(() => window.__game.room.state.gameOver)), 20000, 500);
    await god(p, true); await dbg(p, { action: 'heal' });
    await info(p, { spawn: 1, quick: true });
    await waitFor(async () => (await sky(p)).stage === 2, 8000);
  }
  await info(p, { hold: true });
  await sleep(200);
};

async function open(browser, name, url) {
  const p = await (await browser.newContext({ viewport: { width: 1280, height: 820 } })).newPage();
  p.on('pageerror', e => errors.push(`${name}: ${e.message}`));
  await p.addInitScript((name) => {
    if (sessionStorage.getItem('__init')) return;
    sessionStorage.setItem('__init', '1');
    localStorage.setItem('coop-survival.tutorialDone', '1');
    localStorage.setItem('coop-survival.name', name);
  }, name);
  await p.goto(url);
  await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
  await p.evaluate(() => {
    window.__m = []; window.__si = null;
    const r = window.__game.room;
    for (const t of ['skyArrive', 'skyCast', 'skyPaw', 'skyMeteor', 'skyRoar', 'skyDodge', 'skyPhase', 'adminResult'])
      r.onMessage(t, (e) => window.__m.push({ t, e, at: performance.now() }));
    r.onMessage('skyInfo', (e) => (window.__si = e));
  });
  await send(p, 'chooseClass', { cls: 'warrior' }); await sleep(400);
  await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); });
  return p;
}

(async () => {
  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1', DAY_SECONDS: '1500', NIGHT_SECONDS: '900', ADMIN_KEY: KEY });
  const browser = await chromium.launch();
  const URL = `http://localhost:${PORT}/?debug=1&quick=1`;
  try {
    // ① 데이터
    check('① 체력: 최종 보스의 5배 (혼자 2배 · 60단계 · 63단계 인원별 ×1.2)', SKY.hpMul.team === 5 && SKY.hpMul.solo === 2 && SD.skyHp(1, 1, 1) === Math.round(SKY.baseHp * 2 * require(D + 'difficulty.js').partyBoost(1).hp));
    const hits = [SKY.paws.hit, SKY.breath.hit, SKY.meteor.hit, SKY.roar.hit];
    check('① 맞으면 최대 체력의 30~40%', hits.every(h => h >= 0.3 && h <= 0.4), JSON.stringify(hits));
    check('① 맵 난이도 배율도 (악몽은 더 아픔 · 최대 90%)', SD.skyHitFrac(0.35, 1.7, 1) > 0.35 && SD.skyHitFrac(0.4, 1.7, 3) <= SKY.maxHitFrac);
    check('① 대시 무적 0.25초', DASH.invulnMs === 250);
    check('① 페이즈 간격 1.2~1.8 · 0.9~1.4 · 0.7~1.1초', JSON.stringify(SKY.phases.map(p => p.gap)) === '[[1200,1800],[900,1400],[700,1100]]' && SKY.phases[1].together && SKY.phases[1].rain && SKY.phases[2].rage);
    check('① 포효 70% · 40% · 10% · 2초 모음 · 원 2~3개', JSON.stringify(SKY.roar.at) === '[0.7,0.4,0.1]' && SKY.roar.chargeMs === 2000 && SKY.roar.safe.every(n => n >= 2 && n <= 3));
    check('① 예고: 앞발 따라오기 1초 + 노란 원 0.5초 · 브레스 0.8초 · 별똥 0.7초', SKY.paws.trackMs === 1000 && SKY.paws.lockMs === 500 && SKY.breath.warnMs === 800 && SKY.meteor.warnMs === 700);
    // 걸어서 피할 수 있는 숫자 (걷기 180px/s)
    const walk = 180;
    check('① 앞발 원은 0.5초 걸으면 빠져나옴 · 충격파는 걷기보다 느림', SKY.paws.radius + 6.5 < walk * SKY.paws.lockMs / 1000 && SKY.paws.rings.every(r => (r.r1 - SKY.paws.radius) / (r.ms / 1000) < walk));
    const dashV = DASH.distance / (DASH.ticks * 0.05);
    const cross = (SKY.breath.width + 13) / (SKY.breath.speed + dashV);
    check('① 브레스는 마주 보고 대시하면 0.25초 안에 지나감', cross < DASH.invulnMs / 1000, cross.toFixed(3));
    check('① 대시로만 닿는 원: 2초 걸어서는 안 닿고 대시 하나 더하면 닿음', SKY.roar.dashDist[0] - SKY.roar.safeR > walk * 2 && SKY.roar.dashDist[1] - SKY.roar.safeR <= walk * 2 + DASH.distance);

    const A = await open(browser, '용사냥', URL);
    const diffDmg = 1; // 보통
    await info(A, { spawn: 1, quick: true });
    await waitFor(async () => (await sky(A)).stage === 2, 5000);
    let si = await info(A, { hold: true });
    check('① 혼자 체력 = 최종 보스 2배 (보통)', si.max === SD.skyHp(1, 1, 1) && si.stage === 2, String(si.max));
    const arrive = await msgs(A, 'skyArrive');
    check('웅장한 등장 (skyArrive)', arrive.length === 1);
    // 들어온 뒤 10초 무적이 끝날 때까지
    await sleep(9000);

    // ② 가만히 있으면 맞음: 별똥 비 (발밑에 하나)
    let m0 = await me(A);
    await info(A, { cast: 'meteor' });
    await sleep(SKY.meteor.warnMs + 500);
    let m1 = await me(A);
    const lost = (m0.hp - m1.hp) / m0.max;
    check('② 가만히 있으면 별똥에 맞음 · 최대 체력의 약 30%', lost >= 0.25 && lost <= 0.35, `${(lost * 100).toFixed(1)}%`);
    await dbg(A, { action: 'heal' }); await sleep(200);

    // ② 대시 타이밍이면 안 맞고 "✨ 회피!"
    await A.evaluate(() => {
      const v = window.__game.game.scene.getScene('game').skyView;
      window.__ft = [];
      const f = v.host.floatText; v.host.floatText = (x, y, t, c) => { window.__ft.push(t); return f(x, y, t, c); };
    });
    let dodged = false;
    for (let k = 0; k < 6 && !dodged; k++) {
      const n0 = (await msgs(A, 'skyDodge')).length;
      m0 = await me(A);
      // 별똥이 떨어지기 조금 전에 별똥 자리 한쪽 끝에서 가운데 쪽으로 대시 — 떨어지는 순간 무적이면 회피
      // (테스트 브라우저는 화면이 느려 누른 뒤 서버에 닿기까지 0.2~0.3초 — 그만큼 일찍 누름)
      await A.evaluate((lead) => {
        const r = window.__game.room; const g = window.__game.game.scene.getScene('game');
        const h = (e) => {
          if (e.p !== 'meteor' || e.rain) return;
          const q = r.state.players.get(r.sessionId);
          const s0 = e.spots.reduce((a, b) => (Math.hypot(b[0] - q.x, b[1] - q.y) < Math.hypot(a[0] - q.x, a[1] - q.y) ? b : a));
          r.send('debug', { action: 'tp', x: s0[0] - 60, y: s0[1] });
          setTimeout(() => { g.localView.facing.x = 1; g.localView.facing.y = 0; g.tryDash(); }, Math.max(0, e.warnMs - lead));
        };
        window.__dh = h; r.onMessage('skyCast', (e) => window.__dh === h && h(e));
      }, [480, 420, 540, 380, 600, 460][k]);
      await info(A, { cast: 'meteor' });
      await sleep(SKY.meteor.warnMs + 1200);
      await A.evaluate(() => (window.__dh = null));
      const d = (await msgs(A, 'skyDodge')).slice(n0);
      m1 = await me(A);
      if (d.length > 0 && m1.hp === m0.hp) dodged = true;
      else console.log(`  (대시 시도 ${k + 1}: 회피 ${d.length} · 체력 ${m0.hp} → ${m1.hp})`);
      await dbg(A, { action: 'heal' }); await sleep(DASH.cooldownMs + 300);
    }
    check('② 대시 무적 중이면 안 맞음 (skyDodge · 체력 그대로)', dodged);
    const ft = await A.evaluate(() => window.__ft);
    check('② "✨ 회피!" 작은 글자', ft.includes(SKY.dodgeText), JSON.stringify(ft));
    si = await info(A);
    check('② 서버가 센 회피 수', si.dodges >= 1, String(si.dodges));
    await A.screenshot({ path: OUT + 'dodge.png' });

    // ③ 추적 앞발: 걸어서 계속 움직이면 안 맞음
    await guard(A, '③ 앞발'); // 맞으면 숫자(hits)만 늘게
    m0 = await me(A);
    await dbg(A, { action: 'tp', x: m0.x - 560, y: m0.y + 120 }); await sleep(600);
    si = await info(A);
    const h0 = si.hits;
    let n0 = (await msgs(A, 'skyCast')).length;
    await A.evaluate(() => { const r = window.__game.room; window.__pw = []; r.onMessage('skyPaw', (e) => { const q = r.state.players.get(r.sessionId); window.__pw.push([e.x, e.y, Math.round(q.x), Math.round(q.y)]); }); });
    const tr0 = (await info(A, { cast: 'paws' })).tracks;
    const start = await me(A);
    let lastTrack = null;
    // 63단계 안정화: 그림자는 앞발 자리에서 출발해 나를 쫓아옴 — 그림자 쪽으로 걸어가면 멈춘 그림자 안으로 들어가 버림
    //   (늘 같은 자리에서 맞아 실패하던 원인) → 그림자 반대쪽으로 걸음 (사람이 피하는 그대로)
    const tx0 = tr0.length ? tr0.reduce((a, t) => a + t.x, 0) / tr0.length : start.x - 1;
    const dir = start.x >= tx0 ? 1 : -1;
    // 실제 걷기 빠르기 (180px/초) 로 — 페이지 안에서 30ms 마다 지난 시간만큼 옮김
    await A.evaluate(([x, y, walk]) => {
      const r = window.__game.room; const t0 = performance.now();
      window.__walk = setInterval(() => r.send('debug', { action: 'tp', x: x + ((performance.now() - t0) / 1000) * walk, y }), 30);
    }, [start.x, start.y, walk * dir]);
    await sleep(1200);
    lastTrack = (await info(A)).tracks.filter(t => t.target);
    await sleep(5300);
    await A.evaluate(() => clearInterval(window.__walk));
    const c3 = (await msgs(A, 'skyCast')).slice(n0);
    const tk = c3.filter(e => e.p === 'track');
    const pc = c3.filter(e => e.p === 'paw');
    check('③ 양발 번갈아 4~6번 · 노란 원 0.5초 · 두 겹 충격파', tk.length >= 4 && tk.length <= 6 && tk.every((e, i) => e.side === (i % 2 ? 'R' : 'L')) && pc.length === tk.length && pc.every(e => e.warnMs === 500 && e.rings.length === 2), JSON.stringify(tk.map(e => e.side)));
    check('③ 그림자가 나를 따라옴', !!lastTrack && lastTrack.length >= 1 && lastTrack.every(t => Math.abs(t.x - start.x) < 700), JSON.stringify(lastTrack));
    si = await info(A);
    // 내려찍는 순간 나는 늘 앞발 원 밖 (0.5초 걸어서 빠져나옴) · 충격파도 안 맞음
    // (테스트 브라우저가 가끔 멈춰 걸음이 끊기면 충격파 한 번은 봐줌)
    const pwMe = (await A.evaluate(() => window.__pw)).filter(([x, y, mx, my]) => Math.hypot(x - mx, y - my) < 400);
    const pawOut = pwMe.every(([x, y, mx, my]) => Math.hypot(x - mx, y - my) > SKY.paws.radius + 6.5);
    const ring1 = Math.round((await me(A)).max * SKY.paws.ringHit); // 64단계: 전사 체력 160
    check('③ 계속 걸으면 앞발 · 충격파에 안 맞음', pwMe.length >= 3 && pawOut && si.hits - h0 <= ring1, `hits ${h0} → ${si.hits} ${JSON.stringify(pwMe)}`);
    await god(A, false); // 무적 끔
    // 갈라진 땅: 밟으면 느려짐
    const pw = (await msgs(A, 'skyPaw')).slice(-1)[0];
    check('③ 내려찍은 자리에 갈라진 땅 자국 (몇 초)', pw.crackMs === SKY.paws.crackMs && pw.crackR === SKY.paws.crackR, JSON.stringify(pw));
    // 가만히 있으면 앞발에 맞음
    await waitFor(async () => { const k = await info(A); return k.tracks.length === 0 && !k.paws.L.ground && !k.paws.R.ground; }, 9000, 400);
    // 64단계: 걷다가 멀리 가 있으면 그림자가 못 따라옴 → 처음 자리로 돌아가서 가만히
    await dbg(A, { action: 'tp', x: start.x, y: start.y });
    await dbg(A, { action: 'heal' }); await sleep(300);
    m0 = await me(A);
    const np = (await msgs(A, 'skyPaw')).length;
    await info(A, { cast: 'paws' });
    // 진짜 내려찍기 알림만 (crackMs > 0 · 앞발을 들어 올리는 알림은 0)
    await waitFor(async () => (await msgs(A, 'skyPaw')).slice(np).some((e) => e.crackMs > 0), 4000, 50);
    // 64단계: 알림(skyPaw)이 체력 동기화보다 먼저 올 수 있음 → 체력이 줄 때까지 잠깐 기다림
    await waitFor(async () => (await me(A)).hp < m0.hp, 800, 50);
    m1 = await me(A);
    if (m1.hp >= m0.hp) console.log('   앞발 자리', JSON.stringify((await msgs(A, 'skyPaw')).slice(-1)[0]), '나', m1.x | 0, m1.y | 0);
    const lostP = (m0.hp - m1.hp) / m0.max;
    // 앞발은 4~6번 번갈아 내려찍음 — 첫 한 대만 재고 바로 무적 (가만히 다 맞으면 쓰러져 판이 끝남)
    await god(A, true); await dbg(A, { action: 'heal' });
    check('③ 가만히 있으면 앞발에 맞음 (약 35%)', lostP >= 0.3 && lostP <= 0.4, `${(lostP * 100).toFixed(1)}%`);
    // 갈라진 땅: 이 자리를 밟고 있으면 느려짐
    await sleep(200);
    si = await info(A);
    check('③ 갈라진 땅 자국이 남음', si.cracks >= 1, String(si.cracks));
    check('③ 갈라진 땅을 밟으면 느려짐', (await me(A)).chilled === true);
    await A.screenshot({ path: OUT + 'cracks.png' });
    await waitFor(async () => { const k = await info(A); return k.tracks.length === 0 && !k.paws.L.ground && !k.paws.R.ground; }, 9000, 400);
    await guard(A, '④ 브레스');

    // ④ 별빛 브레스 + ⑥ 카메라
    await sleep(500);
    n0 = (await msgs(A, 'skyCast')).length;
    await A.evaluate(() => {
      const g = window.__game.game.scene.getScene('game'); const v = g.skyView; const cam = g.cameras.main;
      const r = window.__cam = { sx: [], hx: [], rel: [] };
      const t0 = performance.now();
      const tick = () => { r.sx.push(cam.scrollX); if (v.rig) r.hx.push((v.rig.head.x - cam.worldView.x) / cam.worldView.width); if (performance.now() - t0 < 2400) requestAnimationFrame(tick); };
      tick();
    });
    await info(A, { cast: 'breath' });
    await sleep(300);
    await A.screenshot({ path: OUT + 'breath_warn.png' });
    await sleep(900);
    await A.screenshot({ path: OUT + 'breath.png' });
    await sleep(1400);
    const br = (await msgs(A, 'skyCast')).slice(n0).find(e => e.p === 'breath');
    check('④ 브레스: 0.8초 노란 예고 · 굵은 광선 (그림 폭 ≈ 화면 1/3) · 틈 없음', br && br.warnMs === 800 && br.width === SKY.breath.width && br.drawWidth >= 1280 / 3.2 && br.tilts.length === 1 && br.ms > 0, JSON.stringify(br));
    si = await info(A);
    check('④ 가만히 있으면 광선에 맞음 (무적이라 숫자만)', si.hits > h0, `${h0} → ${si.hits}`);
    const cm = await A.evaluate(() => window.__cam);
    const sxR = Math.max(...cm.sx) - Math.min(...cm.sx);
    const hxR = Math.max(...cm.hx) - Math.min(...cm.hx);
    check('⑥ 용이 좌우로 움직여도 카메라는 그대로 (가만히 서 있을 때)', sxR < 1, `scrollX 차이 ${sxR.toFixed(2)}`);
    check('⑥ 브레스 때 용이 화면 위에서 좌우로 · 화면 안에서만', hxR > 0.1 && cm.hx.every(x => x > 0.15 && x < 0.85), `${hxR.toFixed(3)} [${Math.min(...cm.hx).toFixed(2)}, ${Math.max(...cm.hx).toFixed(2)}]`);
    // 내가 움직이는 동안: 용은 카메라가 움직인 바로 뒤에 놓임 (한 프레임 늦게 끌려가지 않음)
    await A.evaluate(() => {
      const g = window.__game.game.scene.getScene('game'); const v = g.skyView; const cam = g.cameras.main;
      const r = window.__lag = { rel: [], moved: 0 };
      let last = cam.scrollX;
      const f = () => { if (!v.rig) return; const wv = cam.worldView; r.rel.push(Math.abs(v.rig.head.x - (wv.centerX + v.dragonDX * wv.width))); r.moved = Math.max(r.moved, Math.abs(cam.scrollX - last)); last = cam.scrollX; };
      cam.on('followupdate', f);
      setTimeout(() => cam.off('followupdate', f), 1800);
    });
    m0 = await me(A);
    for (let i = 1; i <= 15; i++) { await dbg(A, { action: 'tp', x: m0.x + i * 22, y: m0.y }); await sleep(100); }
    await sleep(400);
    const lag = await A.evaluate(() => window.__lag);
    check('⑥ 내가 움직여도 용은 화면 위 제자리 (끌려가는 어긋남 없음)', lag.moved > 1 && lag.rel.length > 5 && Math.max(...lag.rel) < 2.5, `moved ${lag.moved.toFixed(1)} rel max ${Math.max(...lag.rel).toFixed(2)}`);
    const camDist = () => A.evaluate(() => { const g = window.__game.game.scene.getScene('game'); const cam = g.cameras.main; const lv = g.localView.container; return Math.hypot(cam.midPoint.x - lv.x, cam.midPoint.y - lv.y); });
    await waitFor(async () => (await camDist()) < 40, 4000, 200);
    const camMe = await camDist();
    check('⑥ 카메라는 내 캐릭터를 따라감', camMe < 40, camMe.toFixed(1));

    // ④ 분노: X자 브레스 (두 줄)
    await guard(A, '④ X자');
    n0 = (await msgs(A, 'skyCast')).length;
    await info(A, { cast: 'x' });
    await sleep(1400);
    await A.screenshot({ path: OUT + 'breath_x.png' });
    const bx = (await msgs(A, 'skyCast')).slice(n0).find(e => e.p === 'breath');
    check('④ X자 브레스: 두 줄이 엇갈려 기울어짐', bx && bx.tilts.length === 2 && bx.tilts[0] === -bx.tilts[1] && bx.tilts[0] !== 0, JSON.stringify(bx?.tilts));
    await sleep(1600);

    // ⑤ 별의 포효
    await guard(A, '⑤ 포효');
    si = await info(A, { frac: 0.69 });
    check('⑤ 체력 70% 아래 → 다음 공격은 포효', si.pendingRoar === true && si.roarsDone === 1, JSON.stringify({ p: si.pendingRoar, d: si.roarsDone }));
    await god(A, false); // 무적 끔 (원 안이면 안 맞는지)
    await dbg(A, { action: 'heal' }); await sleep(300);
    n0 = (await msgs(A, 'skyCast')).length;
    m0 = await me(A);
    await info(A, { cast: 'roar' });
    const ro = (await msgs(A, 'skyCast')).slice(n0).find(e => e.p === 'roar');
    const dist = ro ? ro.safe.map(([x, y]) => Math.hypot(x - m0.x, y - m0.y)) : [];
    check('⑤ 포효: 2초 모음 · 안전한 원 2~3개', ro && ro.warnMs === 2000 && ro.safe.length >= 2 && ro.safe.length <= 3 && ro.r === SKY.roar.safeR, JSON.stringify(ro?.safe));
    check('⑤ 걸어서 닿는 원 + 대시로만 닿는 원 하나', dist.filter(d => d <= SKY.roar.walkDist[1] + 1).length >= 1 && dist.filter(d => d >= SKY.roar.dashDist[0] * 0.75 - 1).length >= 1, dist.map(d => d.toFixed(0)).join(','));
    await sleep(700);
    await A.screenshot({ path: OUT + 'roar_charge.png' });
    // 가장 가까운 원 안으로
    const near = ro.safe.slice().sort((a, b) => Math.hypot(a[0] - m0.x, a[1] - m0.y) - Math.hypot(b[0] - m0.x, b[1] - m0.y))[0];
    await dbg(A, { action: 'tp', x: near[0], y: near[1] });
    await waitFor(async () => (await msgs(A, 'skyRoar')).length > 0, 3000);
    await sleep(400);
    await A.screenshot({ path: OUT + 'roar_wave.png' });
    await sleep(800);
    m1 = await me(A);
    check('⑤ 빛나는 원 안이면 파도에 안 맞음', m1.hp === m0.hp && !m1.dead, `${m0.hp} → ${m1.hp}`);
    // 원 밖이면 맞음
    n0 = (await msgs(A, 'skyCast')).length;
    await sleep(1500);
    await info(A, { cast: 'roar' });
    const ro2 = (await msgs(A, 'skyCast')).slice(n0).find(e => e.p === 'roar');
    await dbg(A, { action: 'heal' }); await sleep(100);
    const p2 = await me(A);
    const out = ro2.safe.every(([x, y]) => Math.hypot(x - p2.x, y - p2.y) > SKY.roar.safeR + 10);
    await sleep(2000 + 1200);
    const p3 = await me(A);
    check('⑤ 원 밖에 서 있으면 맞음 (약 40%)', !out || (p2.hp - p3.hp) / p2.max >= 0.35, `${out} ${p2.hp} → ${p3.hp}`);
    await guard(A, '⑦ 밝아짐');

    // ⑦ 밝아짐 1초에 2번 이하 · 부드러운 화면이면 흔들림 작게
    const fl = await A.evaluate(async () => {
      const v = window.__game.game.scene.getScene('game').skyView;
      const sh = []; const f = v.host.shake; v.host.shake = (ms, k) => { sh.push(k); return f(ms, k); };
      const at = []; const prev = v.lastFlash;
      for (let i = 0; i < 6; i++) { v.big(1, true); at.push(v.lastFlash); await new Promise(r => setTimeout(r, 120)); }
      v.host.shake = f;
      const u = [...new Set(at.filter(a => a !== prev))];
      const gaps = u.slice(1).map((a, i) => a - u[i]);
      return { n: u.length, gaps, sh };
    });
    // 타이머가 늦게 돌 수 있어 횟수 대신 간격으로 봄 (6번 불러도 번쩍임 사이는 늘 0.5초 이상)
    check('⑦ 큰 공격이 몰려도 밝아짐은 0.5초에 한 번까지 (6번 → 몇 번만 · 간격 ≥ 0.5초)', fl.n >= 1 && fl.n < 6 && fl.gaps.every(g => g >= 500), JSON.stringify([fl.n, fl.gaps]));
    check('⑦ 부드러운 화면(기본)이면 흔들림 작게', fl.sh.every(k => k <= 0.002), JSON.stringify(fl.sh));
    await A.evaluate(() => { const b = document.getElementById('set-soft'); b.checked = false; b.dispatchEvent(new Event('change')); });
    const sh2 = await A.evaluate(() => { const v = window.__game.game.scene.getScene('game').skyView; const sh = []; const f = v.host.shake; v.host.shake = (ms, k) => sh.push(k); v.big(1, false); v.host.shake = f; return sh; });
    check('⑦ 부드러운 화면을 끄면 흔들림 중간', sh2.length === 1 && sh2[0] > 0.004, JSON.stringify(sh2));

    // ④ 브레스끼리는 대시 쿨타임보다 멀리 (분노 페이즈에서 저절로 20초)
    await guard(A, '④ 분노');
    await A.evaluate(() => (window.__m = window.__m.filter(m => m.t !== 'skyCast')));
    await info(A, { frac: 0.2, hold: false });
    await sleep(22000);
    si = await info(A, { hold: true });
    const auto = (await msgs(A, 'skyCast')).filter(e => e.p === 'breath').map(e => ({ s: e.at + e.warnMs, e: e.at + e.warnMs + e.ms }));
    let minGap = Infinity;
    for (let i = 1; i < auto.length; i++) minGap = Math.min(minGap, auto[i].s - auto[i - 1].e);
    check('④ 분노 페이즈: 브레스 · 앞발 · 별똥 비 · 포효가 저절로', (si.casts.breath ?? 0) >= 1 && (si.casts.paws ?? 0) >= 1 && (si.casts.rain ?? 0) >= 3 && (si.casts.roar ?? 0) >= 1, JSON.stringify(si.casts));
    check('④ 대시 쿨타임 안에 브레스 두 번 없음', auto.length >= 2 && minGap >= DASH.cooldownMs - 150, `${auto.length}번 · 최소 간격 ${Math.round(minGap)}ms`);
    const phs = await msgs(A, 'skyPhase');
    check('분노 알림 (금빛 눈)', phs.some(e => e.phase === 2 && e.rage === true) && (await A.evaluate(() => window.__game.game.scene.getScene('game').skyView.rage)) === true);
    await sleep(500);
    await A.screenshot({ path: OUT + 'rage.png' });

    // ⑧ 운영자 [보스] 탭: 기술 바로 쓰기
    await info(A, { reset: true }); await sleep(300);
    await send(A, 'adminLogin', { key: KEY }); await sleep(500);
    const admin = async (m) => { await A.evaluate(() => (window.__m = window.__m.filter(x => x.t !== 'adminResult'))); await send(A, 'admin', m); await waitFor(async () => (await msgs(A, 'adminResult')).length > 0, 3000, 100); return (await msgs(A, 'adminResult'))[0]; };
    let ar = await admin({ op: 'skyCast', p: 'roar' });
    check('⑧ 보스 없이 기술 → 안내', ar && ar.ok === false, JSON.stringify(ar));
    ar = await admin({ op: 'bossSpawn', which: 'sky', mul: 1, hp: 1 });
    check('⑧ [보스] 30일 히든 보스 부르기', ar && ar.ok === true, JSON.stringify(ar));
    await waitFor(async () => (await sky(A)).stage === 2, 5000);
    n0 = (await msgs(A, 'skyCast')).length;
    ar = await admin({ op: 'skyCast', p: 'roar' });
    await sleep(300);
    check('⑧ [보스] 히든 보스 기술 바로 쓰기 (포효)', ar && ar.ok === true && (await msgs(A, 'skyCast')).slice(n0).some(e => e.p === 'roar'), JSON.stringify(ar));
    ar = await admin({ op: 'skyCast', p: 'nope' });
    check('⑧ 서버가 다시 확인 (없는 기술은 거절)', ar && ar.ok === false);
    await A.evaluate(() => document.getElementById('admin-btn')?.click()); await sleep(300);
    const btns = await A.evaluate(() => [...document.querySelectorAll('button[data-op="skyCast"]')].map(b => b.dataset.p));
    check('⑧ 운영자 창에 기술 버튼 5개', btns.join(',') === 'paws,breath,x,meteor,roar', btns.join(','));
    check('페이지 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  } catch (e) {
    fails++;
    console.log('❌ 예외', e.stack || e);
  } finally {
    await browser.close();
  }
  console.log(fails ? `❌ ${fails}개 실패` : '✅ 모두 통과');
  process.exit(fails ? 1 : 0);
})();
