// 63단계 1: 헬 난이도 — 악몽보다 한 단계 위 (몹 수·체력·공격력·보스 · 배고픔 ×1.9 · 건설 ×1.6 · 환생 배율) ·
//           12시 AI 마을도 나옴 (악몽보다 셈) · 타이틀/끝난 화면 버튼 (빨강 없음) · 운영자 [몹] 탭 "이 판 난이도 바꾸기"
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const crypto = require('crypto');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3631), BASE = `http://localhost:${PORT}/`;
const KEY = 'k' + crypto.randomBytes(12).toString('hex');
const OUT = E2E.outDir('t63a') + '/';
const D = require(E2E.ROOT + '/server/dist/shared/src/data/difficulty.js');
const B = require(E2E.ROOT + '/server/dist/shared/src/data/buildings.js');
const H = require(E2E.ROOT + '/server/dist/shared/src/data/hunger.js');
const RS = require(E2E.ROOT + '/server/dist/shared/src/data/rebirthScore.js');
const RV = require(E2E.ROOT + '/server/dist/shared/src/data/rivals.js');
const T = 32;
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const emoji12 = /[\u{1FA70}-\u{1FAFF}\u{1F9A5}-\u{1F9AA}\u{1F9AE}-\u{1F9AF}\u{1F9BA}-\u{1F9BF}\u{1F9C3}-\u{1F9CA}\u{1F9CD}-\u{1F9CF}\u{1F971}\u{1F97B}\u{1F7E0}-\u{1F7EB}\u{1F90D}-\u{1F90F}]/u;

async function open(browser, url, errors) {
  const p = await (await browser.newContext({ viewport: { width: 1280, height: 820 } })).newPage();
  p.on('pageerror', e => errors.push(e.message));
  await p.addInitScript(() => localStorage.setItem('coop-survival.tutorialDone', '1'));
  await p.goto(url);
  await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
  await p.evaluate(() => {
    window.__be = []; window.__ar = null;
    const r = window.__game.room;
    r.onMessage('buildError', (e) => window.__be.push(e));
    r.onMessage('adminResult', (e) => (window.__ar = e));
  });
  await send(p, 'chooseClass', { cls: 'warrior' }); await sleep(400);
  await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); });
  await dbg(p, { action: 'god' });
  return p;
}
async function admin(p, op, extra = {}) {
  await p.evaluate(() => (window.__ar = null));
  await send(p, 'admin', { op, ...extra });
  await p.waitForFunction((op) => window.__ar && window.__ar.op === op, op, { timeout: 4000 });
  return p.evaluate(() => window.__ar);
}
/** 나무 벽 하나를 놓고 2초 뒤 진행도 (%) */
async function wallProgress(p) {
  await dbg(p, { action: 'give', res: { wood: 50, stone: 50 } });
  const a = await p.evaluate(() => { const r = window.__game.room; const m = r.state.players.get(r.sessionId); return { x: m.x, y: m.y }; });
  for (const [dx, dy] of [[3, 0], [0, 3], [-3, 0], [0, -3], [4, 2], [-4, 2]]) {
    const tx = Math.floor(a.x / T) + dx, ty = Math.floor(a.y / T) + dy;
    const n0 = await p.evaluate(() => window.__be.length);
    await send(p, 'build', { kind: 'wood_wall', tx, ty });
    const t0 = Date.now();
    await sleep(300);
    if ((await p.evaluate(() => window.__be.length)) > n0) continue;
    await sleep(2000 - (Date.now() - t0));
    return p.evaluate(([tx, ty]) => { for (const b of window.__game.room.state.buildings.values()) if (b.tx === tx && b.ty === ty) return b.progress; return -1; }, [tx, ty]);
  }
  return -1;
}
const rivalInfo = (p) => p.evaluate(() => { const r = window.__game.room.state; let n = 0; r.monsters.forEach((m) => { if (m.team > 0) n++; }); const s = [...r.rivals.values()][0]; return { n, mult10: s ? s.mult10 : 0, sites: r.rivals.size }; });
/** 밤으로 바꾼 뒤 내 옆에 좀비 하나 → 최대 체력 */
async function nightZombieHp(p) {
  if (await p.evaluate(() => window.__game.room.state.phase) !== 'night') {
    await admin(p, 'phase');
    await p.waitForFunction(() => window.__game.room.state.phase === 'night', null, { timeout: 5000 });
    await sleep(300);
  }
  const before = await p.evaluate(() => [...window.__game.room.state.monsters.keys()]);
  await dbg(p, { action: 'spawn', kind: 'zombie', dx: 80, dy: 0 });
  await sleep(500);
  return p.evaluate((before) => { let hp = -1; window.__game.room.state.monsters.forEach((m, id) => { if (!before.includes(id) && m.kind === 'zombie' && !m.elite) hp = m.maxHp; }); return hp; }, before);
}

(async () => {
  // ───────── 1. 데이터 ─────────
  const G = D.GAME_DIFFICULTIES;
  check('난이도 5개 (헬이 맨 위)', D.GAME_DIFFICULTY_IDS.join() === 'easy,normal,hard,nightmare,hell', D.GAME_DIFFICULTY_IDS.join());
  check('헬: 이름 · ☄️ 아이콘 · 설명', G.hell && G.hell.name === '헬' && G.hell.icon === '☄️' && G.hell.description.length > 5 && !emoji12.test(JSON.stringify(G.hell)), JSON.stringify(G.hell));
  check('헬: 몹 수·체력·공격력 모두 악몽보다 위', G.hell.countMul > G.nightmare.countMul && G.hell.hpMul > G.nightmare.hpMul && G.hell.damageMul > G.nightmare.damageMul, `${G.hell.countMul}/${G.hell.hpMul}/${G.hell.damageMul}`);
  const GD = D.GUARDIAN_DIFF;
  check('헬: 수호자(보스) 세기도 악몽보다 위', GD.hell.hpMul > GD.nightmare.hpMul && GD.hell.damageMul > GD.nightmare.damageMul && GD.hell.everyMul < GD.nightmare.everyMul && GD.hell.tempoMul < GD.nightmare.tempoMul, JSON.stringify(GD.hell));
  const w5n = D.waveFor(5, 1, 'nightmare'), w5h = D.waveFor(5, 1, 'hell');
  check('헬 5일차 밤: 악몽보다 많고 단단하고 아픔', w5h.count > w5n.count && w5h.hpMultiplier > w5n.hpMultiplier && w5h.damageMultiplier > w5n.damageMultiplier, `${w5n.count}→${w5h.count} · hp ${w5n.hpMultiplier.toFixed(2)}→${w5h.hpMultiplier.toFixed(2)}`);
  check('몹 수는 늘어도 한 번에 있는 수는 maxAlive (렉 보호) 그대로', D.DIFFICULTY.maxAlive === 150);
  check('배고픔 ×1.9', H.HUNGER.drainMul.hell === 1.9 && Math.abs(H.hungerPerDay('hell') / H.hungerPerDay('normal') - 1.9) < 1e-9);
  check('건설 시간 ×1.6', B.BUILD_TIME_MUL.hell === 1.6 && Math.abs(B.buildTimeOf('wood_wall', 'hell') - B.BUILDINGS.wood_wall.buildTime * 1.6) < 1e-9);
  check('환생 점수 배율: 헬 > 악몽', RS.REBIRTH_SCORE.difficultyMul.hell > RS.REBIRTH_SCORE.difficultyMul.nightmare, `${RS.REBIRTH_SCORE.difficultyMul.nightmare} → ${RS.REBIRTH_SCORE.difficultyMul.hell}`);
  check('12시 AI 마을: 악몽·헬에서 나옴 (헬이 더 셈)', RV.hasSurvivalRival('hell') && RV.hasSurvivalRival('nightmare') && !RV.hasSurvivalRival('hard') && [1, 4, 7, 20].every(d => RV.survivalRivalMult(d, 'hell') > RV.survivalRivalMult(d, 'nightmare')), [1, 7].map(d => `${d}일 ${RV.survivalRivalMult(d, 'nightmare')}→${RV.survivalRivalMult(d, 'hell')}`).join(' · '));

  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1', ADMIN_KEY: KEY, DAY_SECONDS: '1500', NIGHT_SECONDS: '900' });
  const browser = await chromium.launch();
  const errors = [];
  try {
    // ───────── 2. 타이틀 버튼 ─────────
    const P = await (await browser.newContext({ viewport: { width: 1280, height: 820 } })).newPage();
    P.on('pageerror', e => errors.push(e.message));
    await P.goto(BASE + '?debug=1');
    await P.waitForSelector('#title-diff .diff-btn[data-diff="hell"]', { timeout: 15000 });
    await P.click('#title-diff .diff-btn[data-diff="hell"]');
    const tb = await P.evaluate(() => {
      const b = document.querySelector('#title-diff .diff-btn[data-diff="hell"]');
      const cs = getComputedStyle(b);
      return { t: b.textContent, on: b.classList.contains('on'), border: cs.borderTopColor, note: document.getElementById('title-diff-note').textContent, saved: localStorage.getItem('coop-survival.difficulty'), n: document.querySelectorAll('#title-diff .diff-btn').length };
    });
    const rgb = (tb.border.match(/\d+/g) || []).map(Number);
    const red = rgb.length >= 3 && rgb[0] > rgb[1] + 80 && rgb[0] > rgb[2] + 80;
    check('타이틀: ☄️ 헬 버튼 (5개 중 하나) · 고르면 설명 + 기억', tb.n === 5 && tb.t.includes('☄️') && tb.t.includes('헬') && tb.on && tb.note === G.hell.description && tb.saved === 'hell', JSON.stringify(tb));
    check('헬 버튼 테두리는 빨강이 아님 (금빛)', !red, tb.border);
    await P.screenshot({ path: OUT + 'title_hell.png' });
    // 폰 세로: 버튼이 화면 밖으로 안 나감
    await P.setViewportSize({ width: 390, height: 844 });
    await sleep(300);
    const fit = await P.evaluate(() => [...document.querySelectorAll('#title-diff .diff-btn')].every((b) => { const r = b.getBoundingClientRect(); return r.left >= 0 && r.right <= window.innerWidth + 1; }));
    check('폰 세로: 난이도 버튼 5개가 화면 안 (줄바꿈)', fit);
    await P.screenshot({ path: OUT + 'title_hell_phone.png' });
    await P.context().close();

    // ───────── 3. 헬 방 ─────────
    const A = await open(browser, BASE + '?debug=1&quick=1&diff=hell', errors);
    const st = await A.evaluate(() => ({ d: window.__game.room.state.difficulty, badge: document.getElementById('diff-badge')?.textContent || '' }));
    check('헬 방: 서버 난이도 hell · 화면 표시 ☄️ 헬', st.d === 'hell' && st.badge.includes('☄️ 헬'), JSON.stringify(st));
    await sleep(1500);
    let rv = await rivalInfo(A);
    check('헬: 12시 AI 마을이 있음 · 세기 = 헬 1일차 (악몽보다 셈)', rv.n > 0 && rv.mult10 === Math.round(RV.survivalRivalMult(1, 'hell') * 10) && rv.mult10 > RV.survivalRivalMult(1, 'nightmare') * 10, JSON.stringify(rv));
    const pr = await wallProgress(A);
    const exp = Math.min(100, 100 * 2 / B.buildTimeOf('wood_wall', 'hell'));
    check(`헬: 나무 벽 2초 뒤 진행도 ≈ ${exp.toFixed(0)}% (건설 ×1.6)`, Math.abs(pr - exp) <= 9, `${pr}%`);
    await send(A, 'adminLogin', { key: KEY }); await sleep(500);
    const day = await A.evaluate(() => window.__game.room.state.day);
    const hpHell = await nightZombieHp(A);
    const expHell = Math.round(D.MONSTERS.zombie.hp * D.waveFor(day, 1, 'hell').hpMultiplier);
    check('헬 밤: 좀비 체력 = 기본 × 헬 웨이브 배율', hpHell === expHell, `${hpHell} (기대 ${expHell})`);
    await A.screenshot({ path: OUT + 'hell_night.png' });

    // ───────── 4. 보통 방과 비교 ─────────
    const N = await open(browser, BASE + '?debug=1&quick=1&diff=normal', errors);
    await send(N, 'adminLogin', { key: KEY }); await sleep(500);
    const nday = await N.evaluate(() => window.__game.room.state.day);
    const hpNorm = await nightZombieHp(N);
    check('같은 날 보통보다 체력 ×2.5 (헬 hpMul)', nday === day && Math.abs(hpHell / hpNorm - G.hell.hpMul) < 0.05, `${hpNorm} → ${hpHell} (×${(hpHell / hpNorm).toFixed(2)})`);
    check('보통 방엔 12시 AI 마을 없음', (await rivalInfo(N)).sites === 0);
    await N.context().close();

    // ───────── 5. 운영자 [몹] 탭: 이 판 난이도 바꾸기 ─────────
    const opts = await A.evaluate(() => [...document.querySelectorAll('#admin-diff option')].map(o => o.value).join());
    const btn = await A.evaluate(() => !!document.querySelector('#admin-panel [data-pane="mob"] [data-op="setDiff"]'));
    check('운영자 [몹] 탭: 난이도 고르기(5개) + [⚙️ 이 판 난이도 바꾸기]', btn && opts === 'easy,normal,hard,nightmare,hell', opts);
    let ar = await admin(A, 'setDiff', { d: 'nightmare' });
    await sleep(800);
    rv = await rivalInfo(A);
    check('운영자: 헬 → 악몽 (AI 마을 세기도 악몽으로)', ar.ok && (await A.evaluate(() => window.__game.room.state.difficulty)) === 'nightmare' && rv.mult10 === Math.round(RV.survivalRivalMult(day, 'nightmare') * 10), `${ar.text || ar.reason} · ${JSON.stringify(rv)}`);
    ar = await admin(A, 'setDiff', { d: 'hard' });
    await sleep(800);
    check('운영자: 어려움으로 → AI 마을 없어짐', ar.ok && (await rivalInfo(A)).sites === 0);
    ar = await admin(A, 'setDiff', { d: 'hell' });
    await sleep(1200);
    rv = await rivalInfo(A);
    check('운영자: 다시 헬 → AI 마을 다시 (헬 세기)', ar.ok && rv.sites === 1 && rv.mult10 === Math.round(RV.survivalRivalMult(day, 'hell') * 10), JSON.stringify(rv));
    ar = await admin(A, 'setDiff', { d: 'hell' });
    check('운영자: 같은 난이도는 거절', !ar.ok);
    ar = await admin(A, 'setDiff', { d: 'super' });
    check('운영자: 모르는 난이도는 거절 (서버가 다시 확인)', !ar.ok);
    check('운영자 사용으로 표시', await A.evaluate(() => window.__game.room.state.adminUsed));
    check('화면 오류 없음', errors.length === 0, errors.join(' | '));
  } catch (e) {
    fails++;
    console.log('❌ 예외', e.message);
  } finally {
    await browser.close();
    console.log(fails === 0 ? '모두 통과' : `실패 ${fails}`);
    process.exit(fails ? 1 : 0);
  }
})();
