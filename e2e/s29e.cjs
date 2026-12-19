// 29-2단계: 환생 상점 봇 구입 · 팀 봇 수 · 늦게 도착 · 역할 고르기 · 배치도 자물쇠 · 건축봇 우선순위 · 설정 · 건물 잠금 · 말풍선
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3185), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('s29');
const SAVES = OUT + 'saves_e';
fs.mkdirSync(OUT, { recursive: true });
fs.rmSync(SAVES, { recursive: true, force: true });
const ROOT = E2E.ROOT + '/server/dist/shared/src/data/';
const BOTSD = require(ROOT + 'bots.js');
const UPG = require(ROOT + 'upgrades.js');
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const clean = async (p) => { for (let i = 0; i < 12; i++) { const c = await p.$('#perk-later'); if (c && await c.isVisible()) { await c.click(); await sleep(150); } else break; } await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); }); await sleep(200); };
const inGame = async (p) => { await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 }); await p.evaluate(() => window.__game.room.send('debug', { action: 'safeOff' })); };
const team = (p) => p.evaluate(() => { const t = window.__game.room.state.bots; const bots = []; t.list.forEach((b, id) => bots.push({ id, role: b.role, name: b.name, say: b.say, task: b.task, x: b.x, y: b.y, dead: b.dead })); return { owned: t.owned, unlocked: t.unlocked, roles: t.roles, allowUp: t.allowUp, allowMerge: t.allowMerge, reserve: t.reserve, bx: t.bx, by: t.by, bots }; });
const blds = (p) => p.evaluate(() => { const out = []; window.__game.room.state.buildings.forEach((b, id) => out.push({ id, kind: b.kind, tx: b.tx, ty: b.ty, hp: b.hp, maxHp: b.maxHp, level: b.level, merged: b.merged, lock: b.botLock, progress: b.progress })); return out; });
const waitFor = async (fn, ms = 10000, step = 250) => { const t = Date.now(); let v; while (Date.now() - t < ms) { v = await fn(); if (v) return v; await sleep(step); } return v; };
const progress = (bots, points) => JSON.stringify({ version: 1, points, levels: {}, totalEarned: points, claimed: [], cosmetics: [], nameColor: '', petDeco: '', bots });
const setProgress = (page, bots, points) => page.addInitScript(([s]) => { localStorage.setItem('coop-survival.tutorialDone', '1'); if (!sessionStorage.getItem('pset')) { localStorage.setItem('coop-survival.progress.v1', s); sessionStorage.setItem('pset', '1'); } }, [progress(bots, points)]);
const say = async (p, role = 'builder') => (await team(p)).bots.find(b => b.role === role)?.say ?? '';

(async () => {
  // ── 데이터 ──
  check('가격은 데이터 파일: 100 / 150 / 200 (점점 비쌈)', JSON.stringify(BOTSD.BOT_SHOP_PRICES) === '[100,150,200]');
  check('다음 봇 가격: 0→100, 1→150, 2→200, 3→없음', BOTSD.nextBotPrice(0) === 100 && BOTSD.nextBotPrice(1) === 150 && BOTSD.nextBotPrice(2) === 200 && BOTSD.nextBotPrice(3) === null);
  { const sum = BOTSD.BOT_SHOP_PRICES.reduce((a, b) => a + b, 0); check('한 판 보상 40~50 기준: 첫 봇 ≈ 2~3판, 세 대 합계 ≈ 10판쯤', BOTSD.BOT_SHOP_PRICES[0] / 45 >= 2 && BOTSD.BOT_SHOP_PRICES[0] / 45 <= 3 && sum / 45 >= 9 && sum / 45 <= 11, `${(BOTSD.BOT_SHOP_PRICES[0] / 45).toFixed(1)}판, 합 ${sum} = ${(sum / 45).toFixed(1)}판`); }
  check('팀 봇 수 = min(산 봇 합, 4 - 사람)', BOTSD.teamBotCount(5, 1) === 3 && BOTSD.teamBotCount(1, 1) === 1 && BOTSD.teamBotCount(6, 2) === 2 && BOTSD.teamBotCount(3, 4) === 0 && BOTSD.teamBotCount(0, 1) === 0);
  check('업그레이드 순서: 포탑·성벽 0 → 본진 1 → 생산 2 → 나머지 3', BOTSD.botUpgradeRank('arrow_turret', 'trap') === 0 && BOTSD.botUpgradeRank('stone_wall', 'defense') === 0 && BOTSD.botUpgradeRank('furnace', 'production') === 1 && BOTSD.botUpgradeRank('farm', 'production') === 2 && BOTSD.botUpgradeRank('spike_trap', 'trap') === 3);
  check('고른 역할 + 자동 채우기', BOTSD.pickBotRoles(['guard'], ['builder', 'gatherer'], 2).join(',') === 'guard,gatherer');

  const server = spawn('node', ['server/dist/server/src/index.js'], { cwd: E2E.ROOT, env: { ...process.env, DEBUG_COMMANDS: '1', PORT: String(PORT), SAVE_DIR: SAVES }, stdio: ['ignore', 'ignore', 'inherit'] });
  for (let i = 0; i < 50; i++) { try { await fetch(BASE + 'health'); break; } catch { await sleep(200); } }
  const browser = await chromium.launch();
  const errors = [];
  try {
    // ── 1. 환생 상점에서 사기 ──
    const ctx1 = await browser.newContext({ viewport: { width: 1200, height: 800 } });
    const A = await ctx1.newPage();
    A.on('pageerror', e => errors.push(e.message));
    await setProgress(A, 0, 300);
    await A.goto(BASE + '?debug=1&quick=1'); await inGame(A);
    let t = await team(A);
    check('봇을 안 샀으면 owned 0 · 봇 없음', t.owned === 0 && t.bots.length === 0, JSON.stringify({ o: t.owned, n: t.bots.length }));
    check('33단계: 배치도 잠금은 봇이 없어서 (도착 조건 없음)', t.unlocked === true);
    // 파티 목록 버튼 자물쇠 + 배치도 창 자물쇠·안내
    await sleep(500);
    const partyBtn = await A.$eval('#party-list .party-bp', e => ({ t: e.textContent, title: e.title }));
    check('파티 목록 📐 → 🔒 + 안내', partyBtn.t.includes('🔒') && partyBtn.title === '🔒 환생 상점에서 도우미 봇을 구입하세요', JSON.stringify(partyBtn));
    await A.keyboard.press('k'); await sleep(500);
    const lockTxt = await A.$eval('#bp-panel .bp-lock', e => e.textContent).catch(() => '');
    check('배치도 창: 자물쇠 (날짜 조건 글 없음)', lockTxt.includes('🔒') && !lockTxt.includes('일차'), lockTxt);
    check('봇을 산 적 없으면 "환생 상점에서 도우미 봇을 구입하세요"', lockTxt.includes('환생 상점에서 도우미 봇을 구입하세요'), lockTxt);
    const buyDis = await A.$$eval('#bp-panel .bp-buy', bs => bs.every(b => b.disabled && b.textContent.includes('🔒')));
    check('배치도 사기 버튼 잠김', buyDis);
    await A.screenshot({ path: OUT + 'bp_locked.png' });
    await A.keyboard.press('k'); await sleep(200);
    // 서버도 막음
    await dbg(A, { action: 'coins', n: 999 }); await sleep(200);
    const errP = A.evaluate(() => new Promise(r => { window.__game.room.onMessage('buildError', (e) => r(e.reason)); setTimeout(() => r(''), 2000); }));
    await send(A, 'bpBuy', { id: 'basic_line' });
    const err = await errP;
    check('서버: 봇이 없으면 배치도 구입 거절', err.includes('환생 상점에서 도우미 봇을 구입하세요'), err);
    // 환생 상점 🤖 탭
    await A.evaluate(() => document.getElementById('btn-rebirth').click()); await sleep(400);
    await A.evaluate(() => document.querySelector('#modal-rebirth [data-cat="bots"]').click()); await sleep(300);
    const rows = await A.$$eval('#modal-rebirth .bot-row', rs => rs.map(r => ({ n: r.dataset.bot, t: r.textContent, dis: r.querySelector('button').disabled })));
    check('환생 상점: 도우미 봇 1·2·3호', rows.length === 3 && rows[0].t.includes('100') && rows[1].t.includes('150') && rows[2].t.includes('200'), JSON.stringify(rows));
    check('2·3호는 앞 번호 먼저 (잠김)', !rows[0].dis && rows[1].dis && rows[2].dis);
    await A.evaluate(() => document.querySelector('#modal-rebirth .bot-row[data-bot="1"] button').click()); await sleep(300);
    await A.evaluate(() => document.querySelector('#modal-rebirth .bot-row[data-bot="2"] button').click()); await sleep(300);
    const saved = await A.evaluate(() => JSON.parse(localStorage.getItem('coop-survival.progress.v1')));
    check('사면 브라우저에 영구 저장 (bots 2, 포인트 300-100-150=50)', saved.bots === 2 && saved.points === 50, JSON.stringify({ b: saved.bots, p: saved.points }));
    const rows2 = await A.$$eval('#modal-rebirth .bot-row', rs => rs.map(r => ({ t: r.textContent, dis: r.querySelector('button').disabled })));
    check('3호는 포인트 부족이라 못 삼', rows2[2].dis && rows2[0].t.includes('보유'), JSON.stringify(rows2));
    await A.screenshot({ path: OUT + 'rebirth_bots.png' });
    await A.close();

    // ── 2. 산 봇으로 새 방 → 33단계: 1일차 시작부터 봇 ──
    const B = await ctx1.newPage();
    B.on('pageerror', e => errors.push(e.message));
    await B.addInitScript(() => localStorage.setItem('coop-survival.tutorialDone', '1'));
    await B.goto(BASE + '?debug=1&quick=1'); await inGame(B);
    await dbg(B, { action: 'god' });
    await sleep(800);
    t = await team(B);
    check('저장된 봇 2대가 방에 전달됨 (owned 2)', t.owned === 2, `${t.owned}`);
    check('33단계: 1일차 시작부터 봇 2대 + 배치도 열림', t.unlocked && t.bots.length === 2 && (await B.evaluate(() => window.__game.room.state.day)) === 1, JSON.stringify({ u: t.unlocked, n: t.bots.length }));
    const hello = await waitFor(() => B.evaluate(() => document.body.innerText.includes('도우미 봇 2명이 함께해요')), 4000);
    check('"🤖 도우미 봇 2명이 함께해요" 알림', !!hello);
    const lockAfter = await B.evaluate(() => document.querySelector('#party-list .party-bp').textContent);
    check('배치도 열림 (📐)', lockAfter.includes('📐'), lockAfter);
    await B.screenshot({ path: OUT + 'bots_from_start.png' });
    await send(B, 'botRoles', { roles: ['guard', 'builder'] }); await sleep(600);
    t = await team(B);
    check('역할 바꾸기 (호위 + 건축)', t.bots.map(b => b.role).sort().join(',') === 'builder,guard', JSON.stringify(t.bots.map(b => b.role)));
    // 두 번째 사람 (봇 0대) → min(2, 2) = 2
    const code = await B.evaluate(() => window.__game.room.roomId);
    const ctx2 = await browser.newContext({ viewport: { width: 1000, height: 700 } });
    const C2 = await ctx2.newPage();
    C2.on('pageerror', e => errors.push(e.message));
    await setProgress(C2, 0, 0);
    await C2.goto(BASE + '?debug=1&quick=1&room=' + code); await inGame(C2); await sleep(1200);
    t = await team(B);
    check('중간 참가: 사람 2 (봇 2 + 0대) → 봇 2', t.owned === 2 && t.bots.length === 2, JSON.stringify({ o: t.owned, n: t.bots.length }));
    const c2lock = await C2.evaluate(() => document.querySelector('#party-list .party-bp').textContent);
    check('중간 참가한 사람도 배치도 열림', c2lock.includes('📐'), c2lock);
    await dbg(C2, { action: 'botsOwned', n: 3 }); await sleep(800);
    t = await team(B);
    check('산 봇 합 5여도 4-2 = 2 까지', t.owned === 5 && t.bots.length === 2, JSON.stringify({ o: t.owned, n: t.bots.length }));
    await C2.close(); await ctx2.close(); await sleep(1200);
    t = await team(B);
    check('봇을 산 사람이 나가면 다시 2 (B 의 2대)', t.owned === 2 && t.bots.length === 2, JSON.stringify({ o: t.owned, n: t.bots.length }));
    // 이어하기: 저장 → 나가기 → 타이틀에서 이어하기
    await dbg(B, { action: 'saveNow' }); await sleep(800);
    // 예전(32단계까지) 저장처럼 "잠김"으로 바꿔 두어도 열린 채로 불러와야 함
    const sfB = `${SAVES}/${code}.save.json`;
    const rawB = fs.readFileSync(sfB, 'utf8');
    const svB = rawB.startsWith('z1:') ? JSON.parse(require('zlib').inflateRawSync(Buffer.from(rawB.slice(3), 'base64')).toString('utf8')) : JSON.parse(rawB);
    svB.bots.unlocked = false;
    await B.evaluate(() => window.__game.room.leave()); await sleep(1500);
    fs.writeFileSync(sfB, JSON.stringify(svB));
    await B.goto(BASE + '?debug=1');
    await B.waitForSelector(`.save-item[data-code="${code}"]`, { timeout: 8000 });
    await B.click(`.save-item[data-code="${code}"]`);
    await inGame(B); await sleep(1500);
    t = await team(B);
    check('이어하기: 봇 2대 + 배치도 열림 (예전 잠긴 저장도)', t.unlocked && t.bots.length === 2, JSON.stringify({ u: t.unlocked, n: t.bots.length, roles: t.bots.map(b => b.role) }));
    await B.close();

    // ── 3. 환생 끄고 시작 → 봇 없음 ──
    const ctx3 = await browser.newContext({ viewport: { width: 1000, height: 700 } });
    const N = await ctx3.newPage();
    N.on('pageerror', e => errors.push(e.message));
    await setProgress(N, 3, 0);
    await N.goto(BASE + '?debug=1&quick=1&norebirth=1'); await inGame(N); await sleep(1000);
    t = await team(N);
    check('"환생 능력 끄고 시작" → 봇 0', t.owned === 0 && t.bots.length === 0 && t.unlocked, JSON.stringify({ o: t.owned, n: t.bots.length }));
    const nlock = await N.evaluate(() => document.querySelector('#party-list .party-bp').title);
    check('잠금 안내는 "환생 상점에서 도우미 봇을 구입하세요"', nlock.includes('환생 상점에서 도우미 봇을 구입하세요') && !nlock.includes('일차') && !nlock.includes('도착'), nlock);
    await N.close(); await ctx3.close();

    // ── 4. 모험: 시작부터 (화로·레벨 10 조건 없음) ──
    const ctx4 = await browser.newContext({ viewport: { width: 1000, height: 700 } });
    const V = await ctx4.newPage();
    V.on('pageerror', e => errors.push(e.message));
    await setProgress(V, 1, 0);
    await V.goto(BASE + '?debug=1&quick=1&adv=1'); await inGame(V);
    await sleep(1200);
    t = await team(V);
    const vlv = await V.evaluate(() => window.__game.room.state.players.get(window.__game.room.sessionId).lv);
    check('모험: 레벨 1 · 화로 없이도 시작부터 봇 1대', t.unlocked && t.owned === 1 && t.bots.length === 1 && vlv < 10 && !(await blds(V)).some(b => b.kind === 'furnace'), JSON.stringify({ u: t.unlocked, o: t.owned, n: t.bots.length, lv: vlv }));
    await V.close(); await ctx4.close();

    // 봇이 없는 사람: 잠금 안내 한 줄
    const ctx5 = await browser.newContext({ viewport: { width: 1000, height: 700 } });
    const F = await ctx5.newPage();
    F.on('pageerror', e => errors.push(e.message));
    await setProgress(F, 0, 0);
    await F.goto(BASE + '?debug=1&quick=1&adv=1'); await inGame(F); await sleep(800);
    const flock = await F.evaluate(() => document.querySelector('#party-list .party-bp').title);
    check('봇이 없으면 "🔒 환생 상점에서 도우미 봇을 구입하세요" 만', flock === '🔒 환생 상점에서 도우미 봇을 구입하세요', flock);
    await F.close(); await ctx5.close();

    // ── 5. 건축봇 판단 ──
    const ctx6 = await browser.newContext({ viewport: { width: 1200, height: 800 } });
    const P = await ctx6.newPage();
    P.on('pageerror', e => errors.push(e.message));
    await setProgress(P, 1, 0);
    await P.goto(BASE + '?debug=1&quick=1'); await inGame(P);
    await dbg(P, { action: 'god' });
    await dbg(P, { action: 'botUnlock' }); await sleep(800);
    await P.evaluate(() => document.querySelector('#bot-roles .br-ok')?.click());
    await send(P, 'botRoles', { roles: ['builder'] }); await sleep(600);
    t = await team(P);
    check('혼자 + 1대 → 건축봇 1', t.bots.length === 1 && t.bots[0].role === 'builder', JSON.stringify(t.bots.map(b => b.role)));
    check('기본 설정: 업그레이드·합치기 허용, 자원 30% 남김', t.allowUp && t.allowMerge && t.reserve === 30, JSON.stringify({ u: t.allowUp, m: t.allowMerge, r: t.reserve }));
    // 본진 옆에 나무 벽 4개 (가까운 곳)
    const bx = t.bx, by = t.by;
    await dbg(P, { action: 'tp', x: bx * 32 + 16, y: (by - 3) * 32 + 16 }); await sleep(300);
    await send(P, 'botSet', { allowUp: false, allowMerge: false, autoMerge: false }); await sleep(200); // 50단계: 자동 합치기 끔
    await dbg(P, { action: 'give', res: { wood: 60 } }); await sleep(200);
    const wallTiles = [];
    for (const [dx, dy] of [[-3, -6], [-2, -6], [-1, -6], [0, -6], [1, -6], [2, -6], [3, -6], [-3, -7], [3, -7]]) {
      if (wallTiles.length >= 4) break;
      const before = (await blds(P)).length;
      await send(P, 'build', { kind: 'wood_wall', tx: bx + dx, ty: by + dy }); await sleep(250);
      if ((await blds(P)).length > before) wallTiles.push([bx + dx, by + dy]);
    }
    await dbg(P, { action: 'finishBuilds' }); await sleep(300);
    let walls = (await blds(P)).filter(b => b.kind === 'wood_wall');
    check('나무 벽 4개 지음', walls.length === 4, `${walls.length}`);
    // 업그레이드 꺼짐 → 안 올림
    await dbg(P, { action: 'give', res: { wood: 400, iron: 60, gold: 30, crystal: 20 } }); await sleep(2500);
    walls = (await blds(P)).filter(b => b.kind === 'wood_wall');
    check('업그레이드 허용 끄면 안 올림', walls.every(w => w.level === 1), walls.map(w => w.level).join(','));
    // 잠금: 첫 벽 — 우클릭으로 (화면)
    const lockId = walls[0].id;
    await send(P, 'botLock', { id: lockId }); await sleep(400);
    walls = (await blds(P)).filter(b => b.kind === 'wood_wall');
    check('botLock → 건물 잠김', walls.find(w => w.id === lockId).lock === true);
    const lockIcon = await P.evaluate((id) => !!window.__game.game.scene.getScene('game').buildings.get(id)?.botLock, lockId);
    check('🔒 표시 (건물 그림)', lockIcon);
    // 켜기 → 낮은 레벨부터 고르게
    const levelsSeen = [];
    await send(P, 'botSet', { allowUp: true }); await sleep(300);
    let sawBubble = '';
    let uneven = false;
    const t0 = Date.now();
    while (Date.now() - t0 < 40000) {
      const ws = (await blds(P)).filter(b => b.kind === 'wood_wall' && b.id !== lockId);
      const lv = ws.map(w => w.level);
      levelsSeen.push(lv.join(''));
      if (Math.max(...lv) - Math.min(...lv) > 1) uneven = true;
      const s = await say(P);
      if (/업그레이드 \d→\d/.test(s)) sawBubble = s;
      if (lv.every(l => l >= 3)) break;
      await dbg(P, { action: 'give', res: { wood: 100, iron: 20, gold: 10 } });
      await sleep(400);
    }
    walls = (await blds(P)).filter(b => b.kind === 'wood_wall');
    let others = walls.filter(w => w.id !== lockId);
    check('건축봇이 벽 업그레이드 (모두 3 이상)', others.every(w => w.level >= 3), others.map(w => w.level).join(','));
    check('같은 종류는 낮은 레벨부터 고르게 (차이 1 이하 유지)', !uneven, [...new Set(levelsSeen)].join(' '));
    check('말풍선: "성벽 업그레이드 n→n+1"', /성벽 업그레이드 \d→\d/.test(sawBubble), sawBubble);
    check('잠근 벽은 그대로 1레벨', walls.find(w => w.id === lockId).level === 1);
    // 업그레이드 끄고 자원 보존
    await send(P, 'botSet', { allowUp: false }); await sleep(2000);
    // 끄기 직전에 하나 더 올렸을 수 있으니 지금 레벨을 기준으로
    others = (await blds(P)).filter(b => b.kind === 'wood_wall' && b.id !== lockId);
    // 보존 80%: 다음 업그레이드 비용이 재고의 20% 넘으면 안 올림
    const w0 = others[0];
    const cost = UPG.upgradeCost('wood_wall', w0.level);
    const s0 = await P.evaluate(() => { const s = window.__game.room.state; return { wood: s.wood, iron: s.iron, gold: s.gold, crystal: s.crystal }; });
    // 재고를 비용의 2배로 맞추기 (보존 80% 이면 못 씀, 30% 이면 씀)
    const adj = {};
    for (const k of ['wood', 'iron', 'gold', 'crystal']) adj[k] = (cost[k] ? cost[k] * 2 : 0) - s0[k];
    await dbg(P, { action: 'give', res: adj }); await sleep(300);
    await send(P, 'botSet', { allowUp: true, reserve: 80 }); await sleep(3500);
    const lvA = (await blds(P)).filter(b => b.kind === 'wood_wall' && b.id !== lockId).map(b => b.level).join(',');
    check('자원 보존 80% → 재고 2배여도 업그레이드 안 함', lvA === others.map(w => w.level).join(','), `${others.map(w => w.level).join(',')} → ${lvA} cost ${JSON.stringify(cost)}`);
    await send(P, 'botSet', { reserve: 30 }); await sleep(300);
    t = await team(P);
    check('설정 값 반영 (reserve 30)', t.reserve === 30);
    const up = await waitFor(async () => { const l = (await blds(P)).filter(b => b.kind === 'wood_wall' && b.id !== lockId).map(b => b.level); return l.some((x, i) => x > others[i].level) ? l.join(',') : null; }, 12000);
    check('자원 보존 30% → 업그레이드 함 (비용 ≤ 재고 70%)', !!up, `${up}`);
    const sNow = await P.evaluate(() => window.__game.room.state.wood);
    check('업그레이드 뒤에도 목재 30% 이상 남음', sNow >= Math.ceil(cost.wood * 2 * 0.3) - 1, `wood ${sNow} (처음 ${cost.wood * 2})`);
    await send(P, 'botSet', { allowUp: false }); await sleep(500);
    // 긴급 수리: 배치도보다 먼저
    await dbg(P, { action: 'give', res: { wood: 300, stone: 100 } });
    await dbg(P, { action: 'coins', n: 999 }); await sleep(200);
    await send(P, 'bpBuy', { id: 'basic_line' }); await sleep(400);
    const q = await P.evaluate(() => JSON.parse(window.__game.room.state.bots.queue));
    check('봇이 오면 배치도 구입 됨', q.length === 1, JSON.stringify(q));
    await dbg(P, { action: 'hurtBuildings' }); await dbg(P, { action: 'hurtBuildings' }); await dbg(P, { action: 'hurtBuildings' }); await sleep(200);
    const urgentSay = await waitFor(async () => { const s = await say(P); return s.includes('긴급 수리') ? s : null; }, 5000, 150);
    check('체력 30% 이하 방어 건물 → 긴급 수리 (배치도보다 먼저)', !!urgentSay, `${urgentSay} / ${await say(P)}`);
    const fixed = await waitFor(async () => { const ws = (await blds(P)).filter(b => b.kind === 'wood_wall' && b.id !== lockId); return ws.every(w => w.hp > w.maxHp * 0.3) ? ws.map(w => `${w.hp}/${w.maxHp}`).join(' ') : null; }, 30000, 500);
    check('긴급 수리로 30% 위로', !!fixed, `${fixed}`);
    const lockedHp = (await blds(P)).find(b => b.id === lockId);
    check('잠근 벽은 고치지 않음', lockedHp.hp <= lockedHp.maxHp * 0.3, `${lockedHp.hp}/${lockedHp.maxHp}`);
    const bpSay = await waitFor(async () => { const s = await say(P); return /짓|건축|자원 부족/.test(s) ? s : null; }, 8000, 200);
    check('긴급 수리 뒤 배치도 짓기로', !!bpSay, `${bpSay}`);
    await P.screenshot({ path: OUT + 'builder_bubble.png' });
    // 배치도 취소 (다음 테스트)
    for (const e of await P.evaluate(() => JSON.parse(window.__game.room.state.bots.queue))) await send(P, 'bpCtl', { op: 'cancel', u: e.u });
    await sleep(500);
    // 밤 1분 전: 방어 건물 수리 (체력 80% 이상이라 일반 수리 대상이 아닌 것도)
    await dbg(P, { action: 'finishBuilds' });
    // 모두 거의 가득 (95% 미만이면 밤 대비)
    const ws1 = (await blds(P)).filter(b => b.kind === 'wood_wall' && b.id !== lockId);
    await P.evaluate(() => 0);
    let prepSay = '';
    // 낮 → 밤 60초 이하로
    const ph = await P.evaluate(() => window.__game.room.state.phase);
    if (ph !== 'day') { await dbg(P, { action: 'skipPhase' }); await sleep(800); }
    await dbg(P, { action: 'skipPhase', ms: 50000 }); await sleep(200);
    await dbg(P, { action: 'hurtBuildings' }); await sleep(100);
    // hurtBuildings 는 반으로 → 50%: 긴급은 아니고(30% 위, 막 맞은 게 아님?) 밤 대비 수리 대상
    prepSay = await waitFor(async () => { const s = await say(P); return /밤 대비|긴급/.test(s) ? s : null; }, 6000, 150);
    check('밤 1분 전: 방어 건물 수리 (밤 대비 / 긴급)', !!prepSay, `${prepSay}`);
    check('nightPrepMs 60초 · 대비 수리 95% 아래', BOTSD.BOTS.nightPrepMs === 60000 && BOTSD.BOTS.prepBelow === 0.95);
    void ws1;
    // 합치기: 창고 10개
    await send(P, 'botSet', { allowUp: false, allowMerge: false, autoMerge: false }); await sleep(200); // 50단계: 자동 합치기 끔
    await dbg(P, { action: 'give', res: { wood: 400, stone: 200 } }); await sleep(200);
    let stores = 0;
    for (let dy = -10; dy <= -8 && stores < 10; dy++) for (let dx = -6; dx <= 6 && stores < 10; dx += 1) {
      const before = (await blds(P)).length;
      await send(P, 'build', { kind: 'storage', tx: bx + dx, ty: by + dy }); await sleep(120);
      if ((await blds(P)).length > before) stores++;
      if (stores % 3 === 0) await dbg(P, { action: 'give', res: { wood: 100, stone: 40 } });
    }
    await dbg(P, { action: 'finishBuilds' }); await sleep(2500);
    let st = (await blds(P)).filter(b => b.kind === 'storage');
    check('창고 10개 지음 · 합치기 꺼짐이면 그대로', stores === 10 && st.length === 10 && st.every(s => s.merged === 0), `${stores} ${st.length}`);
    await send(P, 'botSet', { allowMerge: true }); await sleep(200);
    let mergeSay = '';
    const merged = await waitFor(async () => { const s = await say(P); if (s.includes('합치기')) mergeSay = s; const l = (await blds(P)).filter(b => b.kind === 'storage'); return l.length === 1 && l[0].merged === 1 ? true : null; }, 30000, 300);
    check('창고 10개 → 건축봇이 합침 (×10)', !!merged, JSON.stringify((await blds(P)).filter(b => b.kind === 'storage').map(b => b.merged)));
    check('말풍선: "창고 합치기 (10개)"', mergeSay.includes('창고 합치기'), mergeSay);
    // 화면: 봇 말풍선 = 하는 일
    const bubble = await P.evaluate(() => { const g = window.__game.game.scene.getScene('game'); const v = [...g.botViews.values()][0]; return v?.speechText ?? ''; });
    check('봇 머리 위 말풍선 보임', !!bubble, bubble);
    // 설정 창 UI
    await P.keyboard.press('k'); await sleep(500);
    const setUi = await P.$$eval('#bp-panel .bp-set input', is => is.map(i => `${i.dataset.set}:${i.type === 'checkbox' ? i.checked : i.value}`));
    check('봇 설정 창: 업그레이드·합치기·보존 비율', setUi.join(',').includes('allowUp') && setUi.join(',').includes('allowMerge:true') && setUi.join(',').includes('reserve:30'), setUi.join(','));
    await P.$eval('#bp-panel .bp-set input[data-set="allowMerge"]', (i) => i.click()); await sleep(400);
    t = await team(P);
    check('설정 창에서 끄면 서버에 반영', t.allowMerge === false);
    await P.screenshot({ path: OUT + 'bot_settings.png' });
    await P.keyboard.press('k'); await sleep(200);
    // 우클릭 잠금 (건설 모드 아님)
    await send(P, 'chooseClass', { cls: 'warrior' }); await sleep(600); await clean(P);
    const wall = (await blds(P)).find(b => b.kind === 'wood_wall' && b.id !== lockId);
    const scr = await P.evaluate(([tx, ty]) => { const cam = window.__game.game.scene.getScene('game').cameras.main; const wx = tx * 32 + 16, wy = ty * 32 + 16; return { x: (wx - cam.worldView.x) * cam.zoom, y: (wy - cam.worldView.y) * cam.zoom }; }, [wall.tx, wall.ty]);
    const canvas = await P.$('canvas'); const box = await canvas.boundingBox();
    console.log('rclick', await P.evaluate(([x, y, tx, ty]) => { const e = document.elementFromPoint(x, y); const g = window.__game.game.scene.getScene('game'); return (e?.id || e?.tagName) + ' ' + e?.className + ' has=' + g.tileBuildings.has(tx + ',' + ty); }, [box.x + scr.x, box.y + scr.y, wall.tx, wall.ty]), JSON.stringify(scr), JSON.stringify(box), await P.evaluate(() => { const g = window.__game.game.scene.getScene('game'); return { bm: g.buildMode, z: g.cameras.main.zoom, sw: g.scale.width }; }));
    await P.mouse.move(box.x + scr.x, box.y + scr.y); await sleep(200);
    await P.mouse.click(box.x + scr.x, box.y + scr.y, { button: 'right' }); await sleep(600);
    const locked2 = (await blds(P)).find(b => b.id === wall.id).lock;
    check('건물 우클릭 → 봇이 건드리지 않기 (🔒)', locked2 === true);
    const tl = await P.evaluate(() => document.body.innerText.includes('봇이 건드리지 않아요'));
    check('잠금 알림', tl);
    // 저장 · 불러오기 (설정·잠금·도착)
    await dbg(P, { action: 'saveNow' }); await sleep(800);
    const pcode = await P.evaluate(() => window.__game.room.roomId);
    const sf = `${SAVES}/${pcode}.save.json`;
    const rawS = fs.existsSync(sf) ? fs.readFileSync(sf, 'utf8') : null;
    const sv = rawS ? (rawS.startsWith('z1:') ? JSON.parse(require('zlib').inflateRawSync(Buffer.from(rawS.slice(3), 'base64')).toString('utf8')) : JSON.parse(rawS)) : null;
    check('저장: 도착·역할·설정·잠금', sv && sv.bots.unlocked === true && sv.bots.allowMerge === false && sv.buildings.some(b => b.botLock), JSON.stringify(sv?.bots && { u: sv.bots.unlocked, m: sv.bots.allowMerge, r: sv.bots.roles }));
    await P.close(); await ctx6.close();
  } catch (e) {
    console.log('ERROR', e); fails++;
  } finally {
    await browser.close();
    server.kill();
  }
  check('페이지 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  console.log(fails ? `FAIL ${fails}` : '모두 통과');
  process.exit(fails ? 1 : 0);
})();
