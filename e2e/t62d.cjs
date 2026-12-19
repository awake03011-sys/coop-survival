// 62단계 4: 30일 히든 보스 무대
//  ① 여우신사 도발 → 소용돌이 → 모두 맵 밖 둥근 무대로 (소용돌이 동안 못 움직임)
//  ② 무대에 있는 동안 마을은 멈춤 (낮/밤 시계 · 날짜 · 배고픔) · 밤 어둠 없음 · 무대 원 밖으로 못 나감
//  ③ 무대에는 별 사냥 노포만 지을 수 있음 · 마을 건물은 안 됨
//  ④ 이기면 소용돌이로 원래 자리 · 무대 노포는 사라짐 · 무한 생존 계속 (시계 다시 돎)
//  ⑤ 첫 승리 꾸미기 (망토 · 아기 용 — 서버 기록) · 다시 들어와도 그대로
//  ⑥ 싸우는 중에 들어온 사람도 무대로
//  ⑦ 모두 쓰러지면 판이 끝남 ("…에게 쓰러짐 · 무한 n일")
//  ⑧ 운영자 [보스] 탭: 무대로 부르기 · 바로 이기기 · 모두 쓰러지기 · 꾸미기 켜기/끄기
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const KEY = 'k' + require('crypto').randomBytes(12).toString('hex');
const PORT = E2E.port(3616);
const OUT = E2E.outDir('t62d');
const errors = [];
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const S = (p, fn) => p.evaluate(fn);
const msgs = (p, t) => p.evaluate((t) => window.__m.filter(m => m.t === t).map(m => m.e), t);
const sky = (p) => S(p, () => { const s = window.__game.room.state.run.sky; return { stage: s.stage, dim: s.dim, x: s.dimX, y: s.dimY, r: s.dimR, head: s.head }; });
const me = (p) => S(p, () => { const r = window.__game.room; const q = r.state.players.get(r.sessionId); return { x: q.x, y: q.y, dead: q.dead, hunger: q.hunger, gift: q.starGift }; });
const clock = (p) => S(p, () => { const s = window.__game.room.state; return { left: s.phaseLeft, day: s.day, phase: s.phase }; });
async function waitFor(fn, ms = 5000, step = 150) { const t = Date.now(); while (Date.now() - t < ms) { if (await fn()) return true; await sleep(step); } return false; }
async function admin(p, op, extra = {}) {
  await p.evaluate(() => (window.__ar = null));
  await send(p, 'admin', { op, ...extra });
  await p.waitForFunction((op) => window.__ar && window.__ar.op === op, op, { timeout: 5000 });
  return p.evaluate(() => window.__ar);
}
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
    window.__m = []; window.__ar = null;
    const r = window.__game.room;
    for (const t of ['skyDim', 'skyFox', 'skyWin', 'skyGift', 'skyRecord', 'rebirthReward', 'buildError', 'notice'])
      r.onMessage(t, (e) => window.__m.push({ t, e, at: performance.now() }));
    r.onMessage('adminResult', (e) => (window.__ar = e));
  });
  await send(p, 'chooseClass', { cls: 'warrior' }); await sleep(400);
  await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); });
  await dbg(p, { action: 'god' });
  await dbg(p, { action: 'bots', on: false });
  return p;
}
const keep = (p) => p.evaluate(() => Object.fromEntries(Object.keys(localStorage).map((k) => [k, localStorage.getItem(k)])));
const view = (p) => S(p, () => {
  const g = window.__game.game.scene.getScene('game');
  const b = g.cameras.main.getBounds();
  return { arena: g.world.arena ?? null, dv: g.dimView?.arena ?? null, swirl: g.dimView?.swirling ?? '', cam: { x: b.x, y: b.y, w: b.width, h: b.height }, mm: document.getElementById('minimap')?.style.visibility ?? '' };
});

(async () => {
  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1', DAY_SECONDS: '1500', NIGHT_SECONDS: '900', ADMIN_KEY: KEY });
  const browser = await chromium.launch();
  const URL = `http://localhost:${PORT}/?debug=1&quick=1`;
  try {
    const SD = require(E2E.ROOT + '/server/dist/shared/src/data/skyDragon.js');
    const RS = require(E2E.ROOT + '/server/dist/shared/src/data/rebirthScore.js');
    const SKY_DIM = SD.SKY_DIM;
    check('데이터: 무대 (맵 오른쪽 바깥 · 반지름 · 소용돌이 시간)', SKY_DIM.radius >= 800 && SKY_DIM.gap >= 2000 && SKY_DIM.swirlInMs >= 2000 && SKY_DIM.swirlOutMs >= 2000, JSON.stringify(SKY_DIM));
    const c0 = SD.skyDimCenter(4000);
    check('데이터: 무대 가운데는 맵 밖', c0.x - c0.r > 4000, JSON.stringify(c0));
    check('데이터: 두 번째 승리부터 큰 보상 (×' + SKY_DIM.repeatMul + ')', SD.skyDimReward(1, 1, false) === Math.round(SD.skyReward(1, 1) * SKY_DIM.repeatMul) && SD.skyDimReward(1, 1, true) === SD.skyReward(1, 1));
    check('데이터: 진 화면 글 · 꾸미기 이름', SKY_DIM.lostText.length > 0 && SKY_DIM.cloakName.length > 0 && SKY_DIM.petName.length > 0);

    const A = await open(browser, '별사냥', URL);
    const pidA = (await keep(A))['coop-survival.pid'];
    // 최종 보스 클리어 → 무한 생존 → 30일째 밤
    await dbg(A, { action: 'setDay', day: 15 }); await sleep(300);
    await dbg(A, { action: 'clearGame' }); await sleep(1200);
    await send(A, 'endlessChoice', { go: true }); await sleep(1000);
    await dbg(A, { action: 'endlessDay', n: 30 }); await sleep(300);
    await dbg(A, { action: 'skipPhase' }); await sleep(900);
    check('무한 30일째 밤', (await clock(A)).phase === 'night');
    await dbg(A, { action: 'tp', x: 1500, y: 1700 }); await sleep(500);
    const home = await me(A);
    const half = 900_000 * (1 - SD.SKY.atNightFrac);
    await dbg(A, { action: 'skipPhase', ms: half + SD.SKY.foxLeadMs - 200 });
    check('① 여우신사 도발 먼저', await waitFor(async () => (await msgs(A, 'skyFox')).some(e => e.kind === 'intro'), 3000));
    await A.keyboard.press('x'); await sleep(100); await A.keyboard.press('x');
    await dbg(A, { action: 'skipPhase', ms: half - 100 });
    check('① 밤 한가운데 → 소용돌이 시작 (skyDim 1)', await waitFor(async () => (await sky(A)).dim === 1, 3000));
    // 소용돌이 동안 못 움직임
    const p1 = await me(A);
    await A.keyboard.down('ArrowRight'); await sleep(600); await A.keyboard.up('ArrowRight'); await sleep(150);
    const p2 = await me(A);
    const still1 = (await sky(A)).dim === 1;
    check('① 소용돌이 동안 제자리', still1 && Math.hypot(p2.x - p1.x, p2.y - p1.y) < 2, `${p1.x},${p1.y} → ${p2.x},${p2.y} (dim1 ${still1})`);
    const d1 = (await msgs(A, 'skyDim'))[0];
    check('① 소용돌이 시간', d1?.stage === 1 && d1.ms === SKY_DIM.swirlInMs, JSON.stringify(d1));
    const v1 = await view(A);
    check('① 화면: 소용돌이가 덮는 중', v1.swirl === 'cover', JSON.stringify(v1));
    await A.screenshot({ path: OUT + 'swirl_in.png' });
    check('① 무대로 옮겨짐 (dim 2)', await waitFor(async () => (await sky(A)).dim === 2, 5000));
    let s = await sky(A);
    let m = await me(A);
    const mapW = await S(A, () => window.__game.room.state.mapWidth);
    check('① 맵 밖 무대 가운데 근처', s.x > mapW && Math.hypot(m.x - s.x, m.y - s.y) <= SKY_DIM.spawnR + 5, JSON.stringify({ s, m }));
    check('① 용 등장', await waitFor(async () => (await sky(A)).stage >= 1, 3000));
    await sleep(1600);
    let v = await view(A);
    check('② 화면: 무대 · 카메라는 무대 둘레만 · 작은 지도 숨김', !!v.arena && v.dv?.x === s.x && v.cam.x > mapW && v.mm === 'hidden', JSON.stringify(v));
    await waitFor(async () => (await sky(A)).stage === 2, 8000);
    await A.screenshot({ path: OUT + 'stage.png' });
    // ② 마을 멈춤
    const c1 = await clock(A); const h1 = (await me(A)).hunger;
    await sleep(3000);
    const c2 = await clock(A); const h2 = (await me(A)).hunger;
    check('② 마을 시계 · 날짜 멈춤', c2.left === c1.left && c2.day === c1.day, `${c1.left} → ${c2.left}`);
    check('② 배고픔 멈춤', h2 === h1, `${h1} → ${h2}`);
    const dark = await S(A, () => window.__game.room.state.players.get(window.__game.room.sessionId).dark);
    check('② 무대에는 밤 어둠 없음', dark === false);
    // 무대 원 밖으로 못 나감
    await A.keyboard.down('ArrowRight');
    let lastD = -1;
    for (let i = 0; i < 40; i++) {
      await sleep(400);
      const q = await me(A);
      const d = Math.hypot(q.x - s.x, q.y - s.y);
      if (d > s.r - 120 && Math.abs(d - lastD) < 1) break;
      lastD = d;
    }
    await A.keyboard.up('ArrowRight'); await sleep(300);
    m = await me(A);
    const dEdge = Math.hypot(m.x - s.x, m.y - s.y);
    check('② 무대 끝에서 멈춤 (원 밖으로 안 나감)', dEdge <= s.r + 1 && dEdge > s.r - 120, `거리 ${Math.round(dEdge)} / ${s.r}`);
    const pred = await S(A, () => { const g = window.__game.game.scene.getScene('game'); return { x: g.localView.container.x, y: g.localView.container.y }; });
    check('② 화면 예측도 무대 안', Math.hypot(pred.x - s.x, pred.y - s.y) <= s.r + 2, JSON.stringify(pred));
    // ③ 짓기: 마을 건물 안 됨
    const T = 32;
    const tx = Math.floor((s.x - 120) / T), ty = Math.floor(s.y / T);
    await send(A, 'build', { kind: 'wood_wall', tx, ty }); await sleep(500);
    const be = await msgs(A, 'buildError');
    check('③ 무대에 마을 건물은 못 지음', be.some(e => e.reason.includes('노포')), JSON.stringify(be));
    // ④ 이김 (일반 판 — 디버그로 바로)
    await dbg(A, { action: 'sky', win: true });
    check('④ 이김 → 돌아가는 소용돌이 (skyDim 3)', await waitFor(async () => (await msgs(A, 'skyDim')).some(e => e.stage === 3 && e.win), 3000));
    await sleep(400);
    check('④ 화면: 소용돌이가 덮음', (await view(A)).swirl === 'cover');
    check('④ 원래 자리로 (dim 0)', await waitFor(async () => (await sky(A)).dim === 0, 6000));
    check('④ 용 몸도 사라짐 · 보스 막대 닫힘', await waitFor(async () => !(await S(A, () => [...window.__game.room.state.monsters.values()].some(m => m.kind.startsWith('sky_')))) && (await S(A, () => document.getElementById('boss-bar')?.hidden !== false)), 3000));
    m = await me(A);
    check('④ 들어가기 전 자리', Math.hypot(m.x - home.x, m.y - home.y) < 40, `${home.x},${home.y} → ${m.x},${m.y}`);
    await sleep(1500);
    v = await view(A);
    check('④ 화면: 무대 지움 · 카메라 마을 · 작은 지도 다시', !v.arena && !v.dv && v.cam.x === 0 && v.cam.w === mapW && v.mm === '', JSON.stringify(v));
    const c3 = await clock(A); await sleep(1500); const c4 = await clock(A);
    check('④ 무한 생존 계속 (시계 다시 돎)', !(await S(A, () => window.__game.room.state.gameOver)) && c4.left < c3.left, `${c3.left} → ${c4.left}`);
    // ⑤ 첫 승리 보상
    const diff = await S(A, () => window.__game.room.state.difficulty);
    const pts = SD.skyDimReward(RS.REBIRTH_SCORE.difficultyMul[diff] ?? 1, 1, true);
    const rw = (await msgs(A, 'rebirthReward')).filter(r => String(r.rewardId).startsWith('sky-'));
    check('⑤ 첫 승리 환생 포인트', rw.length === 1 && rw[0].total === pts, JSON.stringify(rw.map(r => r.total)) + ` / ${pts}`);
    const gift = await msgs(A, 'skyGift');
    check('⑤ 첫 승리 꾸미기 알림', gift.length === 1 && gift[0].text === SKY_DIM.firstText, JSON.stringify(gift));
    check('⑤ 망토 · 아기 용 (starGift 3)', (await me(A)).gift === 3);
    await sleep(800);
    const shown = await S(A, () => window.__game.game.scene.getScene('game').localView.starGiftShown);
    check('⑤ 화면: 망토 + 아기 용', shown === 3, String(shown));
    const tex = await S(A, () => { const g = window.__game.game; return { c: g.textures.exists('star_cloak'), w: g.textures.exists('star_whelp') ? g.textures.get('star_whelp').frameTotal : 0 }; });
    check('⑤ 그림: 망토 1장 · 아기 용 4장', tex.c && tex.w >= 5, JSON.stringify(tex));
    await A.screenshot({ path: OUT + 'gift.png' });
    // 펫 숨기기를 따름
    await send(A, 'petHide', { on: true }); await A.evaluate(() => localStorage.setItem('coop-survival.petHidden', '1'));
    await S(A, () => window.__game.game.scene.getScene('game').applyPetHidden());
    await sleep(300);
    const hid = await S(A, () => window.__game.game.scene.getScene('game').localView.starGiftShown);
    check('⑤ 펫 숨기기 → 아기 용도 숨김 (망토는 그대로)', hid === 1, String(hid));
    await send(A, 'petHide', { on: false }); await A.evaluate(() => localStorage.removeItem('coop-survival.petHidden'));

    // ⑧ 운영자 [보스] 탭
    await send(A, 'adminLogin', { key: KEY }); await sleep(500);
    let r = await admin(A, 'bossSpawn', { which: 'sky', mul: 1, hp: 1 });
    check('⑧ 운영자: 30일 히든 보스 → 무대로', r.ok && r.text.includes('무대'), r.text || r.reason);
    check('⑧ 여우신사 도발도 같이', (await msgs(A, 'skyFox')).filter(e => e.kind === 'intro').length >= 2);
    check('⑧ 빠른 소용돌이 → 무대', await waitFor(async () => (await sky(A)).dim === 2, 4000));
    await waitFor(async () => (await sky(A)).stage === 2, 6000);
    // ⑥ 싸우는 중에 들어온 사람
    const code = await A.evaluate(() => window.__game.room.roomId);
    const B = await open(browser, '늦게옴', `${URL}&room=${code}`);
    await sleep(1500);
    s = await sky(A);
    const mb = await me(B);
    const vb = await view(B);
    check('⑥ 늦게 들어온 사람도 무대로', Math.hypot(mb.x - s.x, mb.y - s.y) <= SKY_DIM.spawnR + 5 && !!vb.arena, JSON.stringify({ mb, vb }));
    r = await admin(A, 'skyBallista');
    const bid = r.id;
    // 66단계: 느린 환경에선 지은 건물이 화면 상태에 0.4초 넘게 늦게 옴 → 보일 때까지 3초까지 기다림
    let bl;
    for (let i = 0; i < 30 && !bl; i++) {
      await sleep(100);
      const bb = await S(A, () => { const out = []; window.__game.room.state.buildings.forEach((b, id) => out.push({ id, kind: b.kind, tx: b.tx, ty: b.ty })); return out; });
      bl = bb.find(b => b.id === bid);
    }
    check('③ 무대에 노포는 지어짐 (맵 밖 칸)', r.ok && bl?.kind === 'sky_ballista' && bl.tx * T > mapW, `${r.text || r.reason} · ${bid} · ${JSON.stringify(bl)}`);
    r = await admin(A, 'tp', { x: 500, y: 500 });
    check('⑧ 무대에서는 순간이동 안 됨', !r.ok, r.reason);
    r = await admin(A, 'skyDimWin');
    check('⑧ 운영자: 무대에서 바로 이기기', r.ok, r.text || r.reason);
    check('⑧ → 돌아옴', await waitFor(async () => (await sky(A)).dim === 0, 6000));
    const left = await S(A, () => [...window.__game.room.state.buildings.values()].filter(b => b.kind === 'sky_ballista').length);
    check('④ 무대 노포는 무대와 함께 사라짐', left === 0, String(left));
    const mb2 = await me(B);
    check('⑥ 늦게 온 사람은 들어온 자리로', mb2.x < mapW, JSON.stringify(mb2));
    await B.context().close();
    r = await admin(A, 'skyGift'); await sleep(300);
    check('⑧ 운영자: 꾸미기 끄기', r.ok && (await me(A)).gift === 0, r.text);
    r = await admin(A, 'skyGift'); await sleep(300);
    check('⑧ 운영자: 꾸미기 켜기', r.ok && (await me(A)).gift === 3, r.text);
    r = await admin(A, 'skyDimLose');
    check('⑧ 무대 밖에서 모두 쓰러지기는 안 됨', !r.ok, r.reason);
    // 패널 버튼
    const btns = await S(A, () => ['skyDimWin', 'skyDimLose', 'skyGift'].map(op => !!document.querySelector(`#admin-panel button[data-op="${op}"]`)));
    check('⑧ 운영자 창 [보스] 탭에 버튼 3개', btns.every(Boolean), JSON.stringify(btns));

    // ⑦ 짐
    await admin(A, 'bossSpawn', { which: 'sky', mul: 1, hp: 1 });
    await waitFor(async () => (await sky(A)).dim === 2, 4000);
    await waitFor(async () => (await sky(A)).stage === 2, 6000);
    const pre = await clock(A);
    r = await admin(A, 'skyDimLose');
    check('⑧ 운영자: 무대에서 모두 쓰러지기', r.ok, r.text || r.reason);
    check('⑦ 판이 끝남', await waitFor(() => S(A, () => window.__game.room.state.gameOver), 3000));
    const lost = await S(A, () => window.__game.room.state.run.lost);
    check('⑦ 진 이유 = 무대', lost === 'sky', lost);
    m = await me(A);
    check('⑦ 원래 자리로 옮겨 둠 · 무대 정리', m.x < mapW && (await sky(A)).dim === 0 && (await sky(A)).stage === 0, JSON.stringify(m));
    await sleep(800);
    const title = await S(A, () => document.getElementById('gameover-title').textContent);
    const n = pre.day - (await S(A, () => window.__game.room.state.endlessFrom));
    check('⑦ 결과 화면 "…에게 쓰러짐 · 무한 n일"', title.includes(SKY_DIM.lostText) && title.includes(`무한 ${n}일`), title);
    await A.screenshot({ path: OUT + 'lost.png' });

    // ⑤ 다시 들어와도 — 68단계: 같은 사람은 한 곳에서만이라 A 를 다 쓴 뒤 맨 끝에서 (A 는 "다른 곳에서 접속" 으로 끊김)
    const A2 = await open(browser, '별사냥', URL, await keep(A)); await sleep(1800);
    check('⑤ 다른 방에 들어와도 꾸미기 (서버 기록)', (await S(A2, () => window.__game.room.state.players.get(window.__game.room.sessionId).starGift)) === 3);
    await A2.context().close();
    const best = await (await fetch(`http://localhost:${PORT}/api/endless/best?pid=${pidA}`)).json();
    check('⑤ 서버 기록', best.sky?.wins === 1, JSON.stringify(best.sky));

    // 부드러운 화면: 소용돌이 나선 없이 짧게
    check('부드러운 화면 소용돌이 시간', SKY_DIM.softSwirlMs < SKY_DIM.swirlInMs);
    check('화면 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  } catch (e) {
    fails++;
    console.log('❌ 예외', e.stack || e);
  }
  await browser.close();
  console.log(fails ? `\n${fails}개 실패` : '\n모두 통과');
  process.exit(fails ? 1 : 0);
})();
