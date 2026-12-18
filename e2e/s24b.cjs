// 21단계 3부: 악몽 난이도 · 모험 모드 난이도 · 게임이 끝난 뒤 다음 판 난이도 · 환생 능력 적용/끄고 시작
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3141), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('s24');
fs.mkdirSync(OUT, { recursive: true });
fs.rmSync(OUT + 'saves_b', { recursive: true, force: true });
const D = E2E.ROOT + '/server/dist/shared/src/';
const DF = require(D + 'data/difficulty.js');
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const clean = async (p) => { for (let i = 0; i < 12; i++) { const c = await p.$('#perk-later'); if (c && await c.isVisible()) { await c.click(); await sleep(150); } else break; } await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); }); await sleep(200); };
const inGame = (p) => p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 20000 });
const S = (p) => p.evaluate(() => { const s = window.__game.room.state; const q = s.players.get(window.__game.room.sessionId); return { diff: s.difficulty, next: s.nextDifficulty, noRebirth: s.noRebirth, over: s.gameOver, levels: [...q.levels], maxHp: q.maxHp }; });
const mons = (p) => p.evaluate(() => { const out = []; window.__game.room.state.monsters.forEach((m, id) => out.push({ id, kind: m.kind, hp: m.hp, maxHp: m.maxHp })); return out; });

(async () => {
  const server = spawn('node', ['server/dist/server/src/index.js'], { cwd: E2E.ROOT, env: { ...process.env, DEBUG_COMMANDS: '1', DAY_SECONDS: '900', NIGHT_SECONDS: '300', NO_NESTS: '1', PORT: String(PORT), SAVE_DIR: OUT + 'saves_b' }, stdio: ['ignore', 'ignore', 'inherit'] });
  for (let i = 0; i < 50; i++) { try { await fetch(BASE + 'health'); break; } catch { await sleep(200); } }
  const browser = await chromium.launch();
  const errors = [];
  const page = async (q, w = 1200, h = 760) => { const c = await browser.newContext({ viewport: { width: w, height: h } }); const p = await c.newPage(); p.on('pageerror', e => errors.push(e.message)); return p; };
  try {
    // ── 데이터 ──
    const G = DF.GAME_DIFFICULTIES;
    check('악몽은 어려움보다 위 (수·체력·피해)', G.nightmare && G.nightmare.countMul > G.hard.countMul && G.nightmare.hpMul > G.hard.hpMul && G.nightmare.damageMul > G.hard.damageMul, JSON.stringify(G.nightmare));
    check('난이도 5개 (쉬움·보통·어려움·악몽·헬 순서 — 63단계 헬)', DF.GAME_DIFFICULTY_IDS.join() === 'easy,normal,hard,nightmare,hell');
    const w1 = DF.waveFor(5, 2, 'hard'), w2 = DF.waveFor(5, 2, 'nightmare');
    check('악몽 웨이브가 어려움보다 많고 튼튼함', w2.hpMultiplier > w1.hpMultiplier && JSON.stringify(w2).length > 0, `${w1.hpMultiplier}→${w2.hpMultiplier}`);

    // ── 타이틀: 생존·모험 모두 난이도 4개 + 환생 적용 체크 ──
    const T = await page();
    await T.goto(BASE + '?debug=1');
    await T.waitForSelector('#title-diff .diff-btn');
    const surv = await T.evaluate(() => ({ n: document.querySelectorAll('#title-diff .diff-btn').length, vis: !document.getElementById('title-diff').hidden && document.getElementById('title-diff').offsetParent !== null, rb: !!document.getElementById('title-rebirth')?.offsetParent }));
    check('타이틀(생존): 난이도 버튼 5개 (63단계 헬) + 환생 적용 체크', surv.n === 5 && surv.vis && surv.rb, JSON.stringify(surv));
    await T.evaluate(() => { for (const b of document.querySelectorAll('#title-mode button')) if (b.textContent.includes('모험')) b.click(); });
    await sleep(200);
    const advT = await T.evaluate(() => ({ n: document.querySelectorAll('#title-diff .diff-btn').length, vis: document.getElementById('title-diff').offsetParent !== null, create: document.getElementById('title-create').textContent, rb: !!document.getElementById('title-rebirth')?.offsetParent }));
    check('타이틀(모험): 새 세계도 난이도 고름 + 환생 적용 체크', advT.n === 5 && advT.vis && advT.rb && advT.create.includes('새 세계'), JSON.stringify(advT));
    await T.click('#title-diff .diff-btn[data-diff="nightmare"]');
    await T.screenshot({ path: OUT + 'title_adv_nightmare.png' });
    // 실제로 새 세계 만들기 → 악몽 세계
    await T.click('#title-create');
    await inGame(T);
    const ts = await S(T);
    check('모험 새 세계: 고른 난이도(악몽)로 만들어짐', ts.diff === 'nightmare', JSON.stringify(ts));
    const badge = await T.evaluate(() => { const e = document.getElementById('diff-badge'); return { t: e.textContent, vis: getComputedStyle(e).display !== 'none' }; });
    check('모험 모드에도 난이도 표시', badge.vis && badge.t.includes('악몽'), JSON.stringify(badge));
    await send(T, 'chooseClass', { cls: 'warrior' }); await sleep(300); await dbg(T, { action: 'god' }); await clean(T);
    await dbg(T, { action: 'spawn', kind: 'slime', dx: 200, dy: 0, wild: true }); await sleep(400);
    const wm = (await mons(T)).find((m) => m.kind === 'slime');
    check('모험 악몽: 들판 몬스터 체력 ×1.9', wm && wm.maxHp === Math.round(90 * G.nightmare.hpMul), JSON.stringify(wm));
    const camps = (await mons(T)).filter((m) => m.kind === 'camp');
    await T.close();

    // 보통 모험 세계와 비교
    const N = await page();
    await N.goto(BASE + '?debug=1&quick=1&adv=1&diff=normal'); await inGame(N);
    await send(N, 'chooseClass', { cls: 'warrior' }); await sleep(300); await dbg(N, { action: 'god' }); await clean(N);
    await dbg(N, { action: 'spawn', kind: 'slime', dx: 200, dy: 0, wild: true }); await sleep(400);
    const nm = (await mons(N)).find((m) => m.kind === 'slime');
    check('모험 보통: 들판 몬스터 체력 그대로', nm && nm.maxHp === 90, JSON.stringify(nm));
    await N.close();

    // ── 생존 악몽 → 끝난 화면에서 다음 판 난이도 ──
    const A = await page();
    await A.goto(BASE + '?debug=1&quick=1&diff=nightmare'); await inGame(A);
    await send(A, 'chooseClass', { cls: 'warrior' }); await sleep(300); await clean(A);
    let a = await S(A);
    check('생존 악몽 방', a.diff === 'nightmare' && !a.noRebirth, JSON.stringify(a));
    check('다음 판 난이도 칸은 게임 중엔 숨김', await A.evaluate(() => document.getElementById('gameover-diff').hidden));
    await dbg(A, { action: 'suicide' }); await sleep(800);
    a = await S(A);
    const gd = await A.evaluate(() => ({ hidden: document.getElementById('gameover-diff').hidden, n: document.querySelectorAll('#gameover-diff-btns .diff-btn').length, on: document.querySelector('#gameover-diff-btns .diff-btn.on')?.dataset.diff }));
    check('끝난 화면: 다음 판 난이도 5개 (63단계 헬) (지금 난이도 선택됨)', a.over && !gd.hidden && gd.n === 5 && gd.on === 'nightmare', JSON.stringify([a, gd]));
    await A.click('#gameover-diff-btns .diff-btn[data-diff="easy"]'); await sleep(400);
    a = await S(A);
    const on2 = await A.evaluate(() => document.querySelector('#gameover-diff-btns .diff-btn.on')?.dataset.diff);
    check('누르면 다음 판 난이도 = 쉬움 (표시도)', a.next === 'easy' && on2 === 'easy', JSON.stringify([a, on2]));
    await A.screenshot({ path: OUT + 'gameover_next_diff.png' });
    await A.click('#btn-ready'); await sleep(1200);
    a = await S(A);
    check('새 판: 쉬움으로 시작', !a.over && a.diff === 'easy' && a.next === '', JSON.stringify(a));
    const badgeA = await A.evaluate(() => document.getElementById('diff-badge').textContent);
    check('난이도 표시도 쉬움', badgeA.includes('쉬움'), badgeA);
    // 게임 중에는 못 바꿈
    await send(A, 'nextDifficulty', { d: 'hard' }); await sleep(300);
    check('게임 중에는 다음 판 난이도 못 바꿈', (await S(A)).next === '');

    // ── 환생 능력: 적용 (보통 방) ──
    await dbg(A, { action: 'suicide' }); await sleep(600);
    await send(A, 'setStats', { levels: { hp: 3, speed: 2 } }); await sleep(400);
    a = await S(A);
    check('환생 적용 방: 능력치가 들어감', a.levels[0] === 3 && a.levels[1] === 2, JSON.stringify(a.levels));
    await A.close();

    // ── 환생 능력 끄고 시작 (?norebirth=1 = 타이틀 체크 해제) ──
    const B = await page();
    await B.addInitScript(() => localStorage.setItem('coop-survival.progress.v1', JSON.stringify({ version: 1, points: 50, totalEarned: 60, claimed: [], levels: { hp: 3, speed: 2 } })));
    await B.goto(BASE + '?debug=1&quick=1&norebirth=1'); await inGame(B);
    await send(B, 'chooseClass', { cls: 'warrior' }); await sleep(300); await clean(B);
    let b = await S(B);
    check('환생 끄고 시작한 방: noRebirth', b.noRebirth === true, JSON.stringify(b));
    check('들어올 때 능력치 0', b.levels.every((v) => v === 0) && b.maxHp === 160, JSON.stringify(b));
    await dbg(B, { action: 'suicide' }); await sleep(600);
    await send(B, 'setStats', { levels: { hp: 3, speed: 2 } }); await sleep(400);
    b = await S(B);
    check('끄고 시작한 방: 환생 능력치를 바꿔도 0 (저장은 플레이어에게 그대로)', b.levels.every((v) => v === 0), JSON.stringify(b.levels));
    const bb = await B.evaluate(() => document.getElementById('diff-badge').textContent);
    check('화면 위에 "환생 끔" 표시', bb.includes('환생 끔'), bb);
    // 이어하기: 원래 설정 그대로 (저장 → 나갔다 다시)
    await B.click('#btn-ready').catch(() => {}); await sleep(1200);
    const code = await B.evaluate(() => window.__game.room.roomId);
    await dbg(B, { action: 'saveNow' }); await sleep(800);
    await B.close(); await sleep(1500);
    const meta = await (await fetch(`${BASE}saves?codes=${code}`)).json().catch(() => null);
    const C = await page();
    await C.goto(BASE + `?debug=1&quick=1&room=${code}`); await inGame(C);
    const c = await S(C);
    check('이어하기: 환생 끔 설정 그대로', c.noRebirth === true && c.levels.every((v) => v === 0), JSON.stringify([c, meta]));
    await C.close();

    check('페이지 에러 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  } catch (e) { console.log('❌ 예외', e); fails++; }
  await browser.close(); server.kill();
  console.log(`fails=${fails}`); process.exit(fails ? 1 : 0);
})();
