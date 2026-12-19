// 13단계 A: 렉 최적화(효과 건너뛰기) · 채팅 · 무제한 일시정지 · 건설 규칙 · 재료 표시 · 남의 건물 철거 · 건네주기 · 범위 채집 · 채집기 · 수리 로봇 · 8강
const E2E = require('./lib.cjs');
const { chromium, devices } = require('playwright');
const { spawn } = require('child_process');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3106), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('s13');
const T = 32;
require('fs').mkdirSync(OUT, { recursive: true });
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const st = (p, k) => p.evaluate((k) => window.__game.room.state[k], k);
const me = (p) => p.evaluate(() => { const r = window.__game.room; const q = r.state.players.get(r.sessionId); return { id: r.sessionId, x: q.x, y: q.y, hp: q.hp, maxHp: q.maxHp, name: q.name }; });
const ev = (p, n) => p.evaluate((n) => window.__ev[n] ?? [], n);
const clearEv = (p) => p.evaluate(() => { for (const k in window.__ev) window.__ev[k] = []; });
const bAt = (p, tx, ty) => p.evaluate(([tx, ty]) => { let o = null; window.__game.room.state.buildings.forEach((b, id) => { if (b.tx === tx && b.ty === ty) o = { id, kind: b.kind, hp: b.hp, maxHp: b.maxHp, progress: b.progress, owner: b.owner }; }); return o; }, [tx, ty]);
const lastErr = async (p) => { const e = await ev(p, 'buildError'); return e.length ? e[e.length - 1].reason : ''; };
async function build(p, kind, tx, ty) { await clearEv(p); await send(p, 'build', { kind, tx, ty }); await sleep(250); return lastErr(p); }

(async () => {
  const server = spawn('node', ['server/dist/server/src/index.js'], { cwd: E2E.ROOT, env: { ...process.env, DEBUG_COMMANDS: '1', DAY_SECONDS: '300', NIGHT_SECONDS: '120', START_RESOURCES: '60', NO_NESTS: '1', PAUSE_SECONDS: '2', PORT: String(PORT), SAVE_DIR: OUT + 'saves' }, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { await fetch(BASE + 'health'); break; } catch { await sleep(200); } }
  const browser = await chromium.launch();
  const errors = [];
  const open = async (opts, url, cls, name) => {
    const ctx = await browser.newContext(opts);
    const p = await ctx.newPage();
    p.on('pageerror', e => errors.push(e.message));
    await p.goto(url);
    await p.evaluate((n) => localStorage.setItem('coop-survival.name', n), name);
    await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 15000 });
    await p.evaluate(() => { window.__ev = {}; const r = window.__game.room; for (const n of ['buildError', 'notice', 'chat', 'harvest', 'monsterHit']) { window.__ev[n] = []; r.onMessage(n, (e) => window.__ev[n].push(e)); } });
    await p.evaluate((c) => window.__game.room.send('chooseClass', { cls: c }), cls);
    await sleep(300);
    return p;
  };
  const A = await open({ viewport: { width: 1200, height: 760 } }, BASE + '?debug=1&quick=1', 'warrior', '철수');
  const code = await A.evaluate(() => window.__game.room.roomId);
  const B = await open({ ...devices['Galaxy S24'] }, `${BASE}?room=${code}&debug=1&quick=1`, 'gatherer', '영희');
  for (const p of [A, B]) { const c = await p.$('#perk-later'); if (c && await c.isVisible()) await c.click(); }
  const mA = await me(A), mB = await me(B);
  console.log(`   A=${mA.name} B=${mB.name}`);

  // ───────── 1. 일시정지: 시간 제한 없음 (서버 PAUSE_SECONDS=2 여도 계속 멈춤) ─────────
  await send(A, 'pause', { on: true }); await sleep(500);
  check('일시정지됨', (await st(B, 'paused')) === true);
  await sleep(5000);
  check('5초 뒤에도 계속 멈춰 있음 (자동 재개 없음)', (await st(A, 'paused')) === true && (await st(B, 'paused')) === true);
  const pt = await B.textContent('#pause-left');
  check('일시정지 안내 문구 (누군가 계속하기를 누를 때까지)', pt.includes('누를 때까지'), pt);
  await send(B, 'pause', { on: false }); await sleep(400);
  check('다른 사람이 풀면 재개', (await st(A, 'paused')) === false);

  // ───────── 2. 건설 규칙 ─────────
  await dbg(A, { action: 'god' });
  await dbg(A, { action: 'give', res: { wood: 300, stone: 300, iron: 100, copper: 100, gold: 100, crystal: 100 } });
  await dbg(A, { action: 'tp', x: 1520, y: 1616 }); await sleep(400);
  let a = await me(A);
  console.log(`   A @ (${a.x | 0},${a.y | 0})`);
  const tx0 = Math.floor(a.x / T), ty0 = Math.floor(a.y / T);
  check('정확히 그 칸 위에 서 있으면 못 지음', (await build(A, 'wood_wall', tx0, ty0)) === '플레이어가 서 있어요');
  // 옆 칸 (몸은 걸치지만 중심은 옆 칸)
  const edgeX = (tx0 + 1) * T + 1; // 오른쪽 칸 왼쪽 가장자리 바로 안쪽 → 몸이 tx0 칸에 걸침
  await dbg(A, { action: 'tp', x: edgeX, y: ty0 * T + 16 }); await sleep(300);
  a = await me(A);
  const e1 = await build(A, 'wood_wall', tx0, ty0);
  const wall = await bAt(A, tx0, ty0);
  check('몸이 걸치기만 하면 지을 수 있음', e1 === '' && !!wall, `err="${e1}" x=${a.x | 0}`);
  await sleep(300);
  // 68단계: 짓는 중(유령)에는 그대로 · 다 지어지는 순간 밖으로 밀려남
  const a1 = await me(A);
  check('짓는 중에는 밀려나지 않음 (유령 건물은 지나갈 수 있음)', Math.abs(a1.x - a.x) < 1, `x ${a.x | 0}→${a1.x | 0}`);
  await dbg(A, { action: 'finishBuilds' }); await sleep(500);
  const a2 = await me(A);
  const dx = a2.x - (tx0 + 1) * T;
  check('다 지어지면 플레이어는 건물 밖으로 밀려남', dx >= 12.5, `x ${a.x | 0}→${a2.x | 0}`);
  // 사거리
  await dbg(A, { action: 'tp', x: 1520, y: 1700 }); await sleep(300);
  a = await me(A);
  const tx1 = Math.floor(a.x / T), ty1 = Math.floor(a.y / T);
  const near7 = await build(A, 'wood_wall', tx1 + 7, ty1);
  check('7칸 거리에도 지을 수 있음 (사거리 확대)', near7 === '' && !!(await bAt(A, tx1 + 7, ty1)), near7);
  const far10 = await build(A, 'wood_wall', tx1 + 10, ty1);
  check('10칸은 너무 멀어요', far10 === '너무 멀어요', far10);

  // ───────── 3. 건설 바: 재료 아이콘·숫자 크게, 모자란 재료 빨간색 ─────────
  await A.keyboard.press('b'); await sleep(500);
  const bar = await A.evaluate(() => {
    const btn = document.querySelector('#build-items button small .cost-amt');
    const info = document.querySelector('#build-info .info-cost .cost-amt');
    const cs = (el) => el ? { fs: parseFloat(getComputedStyle(el).fontSize), icon: el.querySelector('img') ? el.querySelector('img').getBoundingClientRect().width : 0, color: getComputedStyle(el).color } : null;
    return { btn: cs(btn), info: cs(info) };
  });
  check('건설 바 재료 숫자·아이콘이 큼', bar.info && bar.info.fs >= 16 && bar.info.icon >= 22 && bar.btn.fs >= 14 && bar.btn.icon >= 18, JSON.stringify(bar));
  await dbg(A, { action: 'give', res: { wood: -9999, stone: -9999 } }); await sleep(500);
  const red = await A.evaluate(() => { const els = [...document.querySelectorAll('#build-items button .cost-amt.short')]; return { n: els.length, color: els[0] ? getComputedStyle(els[0]).color : '' }; });
  check('모자란 재료는 주황색 (68단계: 빨강 금지)', red.n > 0 && red.color === 'rgb(255, 160, 74)', JSON.stringify(red));
  await A.screenshot({ path: OUT + 'buildbar.png' });
  await dbg(A, { action: 'give', res: { wood: 300, stone: 300 } });
  await A.keyboard.press('b'); await sleep(300);

  // ───────── 4. 남의 건물 철거 + 알림 ─────────
  await dbg(B, { action: 'tp', x: 1520 + 64, y: 1700 }); await sleep(400);
  await clearEv(A); await clearEv(B);
  await send(B, 'demolish', { tx: tx1 + 7, ty: ty1 }); await sleep(500);
  check('다른 사람이 지은 건물 철거됨', (await bAt(B, tx1 + 7, ty1)) === null);
  // 21단계부터 건물은 팀 공용 → "OO님의 건물을 철거했어요" 알림은 없어짐 (옛 확인 지움)
  const nA = await ev(A, 'notice');
  check('공용 건물: 원래 지은 사람에게 "남의 건물" 알림 없음', !nA.some(n => n.text.includes('철거했어요')), JSON.stringify(nA));

  // ───────── 5. 회복식 건네주기 ─────────
  await dbg(A, { action: 'god' }); // god 해제
  const aNow = await me(A);
  await dbg(B, { action: 'tp', x: aNow.x + 40, y: aNow.y }); await sleep(300);
  await dbg(A, { action: 'give', res: { meal: 3 } });
  await dbg(B, { action: 'hurt', amount: 50 }); await sleep(300);
  let hpB0 = (await me(B)).hp;
  const mealBefore = await st(A, 'meal');
  await sleep(600);
  // 20단계부터 건네주기는 E 상호작용 (따로 버튼 없음)
  const giveLabel = await A.evaluate(() => { const t = window.__game.game.scene.getScene('game').interactLabel; return t?.visible ? t.text : ''; });
  check('가까이 다친 동료가 있으면 "E … 회복식 건네주기" 안내', giveLabel.includes('회복식 건네주기'), giveLabel);
  await A.screenshot({ path: OUT + 'give_btn.png' });
  await A.keyboard.press('g'); await sleep(500);
  const hpB1 = (await me(B)).hp;
  check('받은 사람 체력 회복 + 회복식 1 감소', hpB1 > hpB0 && (await st(A, 'meal')) === mealBefore - 1, `hp ${hpB0}→${hpB1} meal ${mealBefore}→${await st(A, 'meal')}`);
  check('받은 사람에게 알림', (await ev(B, 'notice')).some(n => n.text.includes('회복식을 건네줬어요')));
  await dbg(B, { action: 'tp', x: aNow.x + 400, y: aNow.y }); await sleep(400);
  await clearEv(A); await send(A, 'giveMeal', {}); await sleep(300);
  check('멀리 있으면 건네줄 수 없음', (await lastErr(A)).includes('가까이에 동료가 없어요'));
  const farLabel = await A.evaluate(() => { const t = window.__game.game.scene.getScene('game').interactLabel; return t?.visible ? t.text : ''; });
  check('멀면 건네주기 안내 없음', !farLabel.includes('건네주기'), farLabel);

  // ───────── 6. 채팅 ─────────
  await dbg(B, { action: 'tp', x: aNow.x + 60, y: aNow.y }); await sleep(300);
  await A.keyboard.press('Enter'); await sleep(200);
  check('Enter 로 입력창 열림', await A.isVisible('#chat-form') && await A.evaluate(() => document.activeElement?.id === 'chat-input'));
  const kbOff = await A.evaluate(() => window.__game.game.scene.getScene('game').input.keyboard.enabled === false);
  check('입력 중에는 게임 키 꺼짐', kbOff);
  const before = await me(A);
  await A.keyboard.type('wasd hello <b>x</b>', { delay: 20 });
  await sleep(300);
  const after = await me(A);
  check('입력 중 WASD 로 캐릭터가 안 움직임', Math.hypot(after.x - before.x, after.y - before.y) < 2);
  await A.keyboard.press('Enter'); await sleep(500);
  check('보내고 입력창 닫힘, 게임 키 복구', !(await A.isVisible('#chat-form')) && await A.evaluate(() => window.__game.game.scene.getScene('game').input.keyboard.enabled === true));
  const logB = await B.textContent('#chat-log');
  check('B 화면 왼쪽 아래 로그에 표시 (이름 + 글)', logB.includes(mA.name) && logB.includes('wasd hello <b>x</b>'), logB);
  check('HTML 이 해석되지 않고 글자 그대로', (await B.evaluate(() => document.querySelectorAll('#chat-log b').length)) === 1); // 이름 <b> 하나뿐
  const bubble = await B.evaluate((id) => window.__game.game.scene.getScene('game').players.get(id).speechText, mA.id);
  check('B 화면에서 A 머리 위 말풍선', bubble.includes('wasd hello'), bubble);
  const ownBubble = await A.evaluate((id) => window.__game.game.scene.getScene('game').players.get(id).speechText, mA.id);
  check('내 머리 위에도 말풍선', ownBubble.includes('wasd hello'));
  await sleep(4300);
  const gone = await B.evaluate((id) => window.__game.game.scene.getScene('game').players.get(id).speechText, mA.id);
  check('말풍선은 잠깐 뒤 사라짐', gone === '', gone);
  // 폰: 💬 버튼
  check('폰에는 💬 버튼', await B.isVisible('#btn-chat'));
  await B.click('#btn-chat'); await sleep(200);
  check('💬 눌러 입력창', await B.isVisible('#chat-form'));
  await B.fill('#chat-input', '폰에서 안녕'); await B.keyboard.press('Enter'); await sleep(500);
  check('폰 메시지 A 에게 도착', (await A.textContent('#chat-log')).includes('폰에서 안녕'));
  await B.screenshot({ path: OUT + 'chat_phone.png' });
  // 길이·도배 제한
  await clearEv(B);
  await send(A, 'chat', { text: 'x'.repeat(300) }); await sleep(300);
  const long = (await ev(B, 'chat')).pop();
  check('긴 글은 80자로 잘림', long && long.text.length === 80, `${long?.text.length}`);
  await clearEv(B);
  for (let i = 0; i < 10; i++) await send(A, 'chat', { text: `스팸${i}` });
  await sleep(500);
  const spam = (await ev(B, 'chat')).length;
  check('도배 방지 (5초에 5개까지)', spam <= 4, `${spam}개 도착`);
  await sleep(300);
  const lines = await A.evaluate(() => document.querySelectorAll('#chat-log .chat-line').length);
  check('로그는 최근 5줄만', lines <= 5, `${lines}줄`);
  await A.screenshot({ path: OUT + 'chat_pc.png' });

  // ───────── 7. 범위 채집 ─────────
  const pair = await A.evaluate(() => { const arr = []; window.__game.room.state.resources.forEach((n, id) => { if (n.alive) arr.push({ id, k: n.kind, x: n.x, y: n.y, hp: n.hp }); });
    let best = null; for (const a of arr) for (const b of arr) { if (a.id === b.id) continue; const d = Math.hypot(a.x - b.x, a.y - b.y); if (d < 78 && (!best || a.hp > 0 && Math.hypot(a.x - 1600, a.y - 1400) < best.dist)) best = { a, b, d, dist: Math.hypot(a.x - 1600, a.y - 1400) }; } return best; });
  if (!pair) check('범위 채집: 붙어 있는 자원 쌍 찾기', false, '없음');
  else {
    console.log(`   pair ${pair.a.k}/${pair.b.k} d=${pair.d | 0}`);
    const ux = (pair.a.x - pair.b.x) / pair.d, uy = (pair.a.y - pair.b.y) / pair.d;
    await dbg(A, { action: 'tp', x: pair.a.x + ux * 34, y: pair.a.y + uy * 34 }); await sleep(500);
    const hp = (id) => A.evaluate((id) => window.__game.room.state.resources.get(id).hp, id);
    const ha0 = await hp(pair.a.id), hb0 = await hp(pair.b.id);
    await send(A, 'attack', { ax: -ux, ay: -uy }); await sleep(500);
    const ha1 = await hp(pair.a.id), hb1 = await hp(pair.b.id);
    check('17단계: 맞힌 자원 하나만 캐짐 (옆 자원은 그대로)', ha1 < ha0 && hb1 === hb0, `a ${ha0}→${ha1}, b ${hb0}→${hb1}`);
  }

  // ───────── 8~10. 기술 단계 건물 → 자동 채집기 / 수리 로봇 / 8강 ─────────
  await dbg(A, { action: 'god' }); // 다시 god (몬스터 없음)
  await dbg(A, { action: 'tp', x: 1520, y: 1616 }); await sleep(300);
  await dbg(A, { action: 'give', res: { wood: 300, stone: 300, iron: 100, copper: 100, gold: 100, crystal: 100 } });
  const o = { x: Math.floor(1520 / T), y: Math.floor(1616 / T) };
  const stage = async (kind, dx, dy) => { const e = await build(A, kind, o.x + dx, o.y + dy); await dbg(A, { action: 'finishBuilds' }); await sleep(250); return e; };
  console.log('   작업대', await stage('workbench', -3, -2), '화로', await stage('furnace', -3, 1));
  check('대장간', (await stage('blacksmith', 0, -3)) === '');
  check('수리 로봇 작업장', (await stage('repair_workshop', 3, -2)) === '');
  await build(A, 'stone_wall', o.x + 3, o.y + 1); await dbg(A, { action: 'finishBuilds' }); await sleep(200);
  await dbg(A, { action: 'hurtBuildings' }); await sleep(300);
  const sumHp = () => A.evaluate(() => { let t = 0; window.__game.room.state.buildings.forEach((b) => (t += b.hp)); return t; });
  const w0 = await sumHp();
  const woodBefore = await st(A, 'wood'), stoneBefore = await st(A, 'stone'), ironB = await st(A, 'iron');
  await sleep(4500);
  const w1 = await sumHp();
  check('수리 로봇이 건물을 고침', w1 > w0, `${w0}→${w1}`);
  check('수리할 때 재료 소모 없음', (await st(A, 'wood')) === woodBefore && (await st(A, 'stone')) === stoneBefore && (await st(A, 'iron')) === ironB, `wood ${woodBefore}→${await st(A, 'wood')}`);
  // 무기 강화 8강
  await dbg(A, { action: 'tp', x: 1520, y: 1616 }); await sleep(300);
  const costs = [];
  for (let i = 1; i <= 9; i++) {
    await dbg(A, { action: 'give', res: { iron: 100, copper: 100, gold: 100, crystal: 100 } }); await sleep(250);
    const g0 = await st(A, 'gold'), c0 = await st(A, 'crystal');
    await send(A, 'upgradeWeapon'); await sleep(250);
    costs.push([i, await st(A, 'weaponLevel'), g0 - await st(A, 'gold'), c0 - await st(A, 'crystal')]);
  }
  console.log('   강화:', JSON.stringify(costs));
  check('무기 강화 최대 8강', (await st(A, 'weaponLevel')) === 8, `${await st(A, 'weaponLevel')}`);
  check('6~8강 비용이 확 비쌈 (금 30/50/80)', costs[5][2] === 30 && costs[6][2] === 50 && costs[7][2] === 80 && costs[4][2] === 15, JSON.stringify(costs.slice(4, 8)));
  check('9번째는 안 올라감', costs[8][1] === 8 && costs[8][2] === 0);
  const forgeTxt = await A.evaluate(() => document.querySelector('#btn-forge small')?.textContent ?? '');
  check('대장간 버튼에 최고 단계 표시', forgeTxt.includes('최고'), forgeTxt);

  // 자동 채집기: 자원 옆에 짓고 3초 뒤 정확히 1씩
  const node = await A.evaluate(() => { let best = null; window.__game.room.state.resources.forEach((n) => { if (n.alive && n.kind === 'tree') { const d = Math.hypot(n.x - 1600, n.y - 1500); if (!best || d < best.d) best = { x: n.x, y: n.y, d }; } }); return best; });
  await dbg(A, { action: 'tp', x: node.x - 70, y: node.y }); await sleep(400);
  await dbg(A, { action: 'give', res: { wood: 50, iron: 20, copper: 20 } });
  // 64단계: 자원 배치가 무작위라 앞에서 지은 건물과 겹치면 옆 칸 (나무 근처는 그대로)
  let hx = 0, hy = 0, eh = '';
  for (const [ox, oy] of [[0, 2], [0, -2], [1, 2], [-1, 2], [1, -2], [-1, -2], [0, 3], [0, -3]]) {
    hx = Math.floor((node.x - 70 + 40) / T) + ox; hy = Math.floor(node.y / T) + oy;
    eh = await build(A, 'auto_harvester', hx, hy);
    if (eh === '') break;
  }
  await dbg(A, { action: 'finishBuilds' }); await sleep(200);
  const hv = await bAt(A, hx, hy);
  check('자동 채집기 지음', eh === '' && !!hv, eh);
  // 플레이어가 안 캐도록 멀리 보냄
  await dbg(A, { action: 'tp', x: node.x - 70, y: node.y - 160 }); await sleep(300);
  await dbg(A, { action: 'give', res: { wood: -9999 } }); await sleep(250);
  const wd0 = await st(A, 'wood');
  await clearEv(A);
  await sleep(6500);
  const got = (await ev(A, 'harvest')).filter((h) => h.by === hv.id);
  const wd1 = await st(A, 'wood');
  check('자동 채집기: 한 번에 정확히 1씩', got.length >= 1 && got.every((h) => h.amount === 1), `${got.length}번, ${JSON.stringify(got.slice(0, 3).map(h => h.amount))} wood ${wd0}→${wd1}`);
  const hvDesc = await A.evaluate(() => { document.querySelector('#build-items'); return ''; });

  // ───────── 11. 렉 최적화: 화면 밖 효과 건너뛰기 ─────────
  const fx = await A.evaluate(() => { const sc = window.__game.game.scene.getScene('game'); const e = sc.effects; const before = { ...e.stats };
    e.arrow(0, 0, 100, 100); e.burst(50, 50, { count: 5 }); e.lightning(10, 10, 80, 80); e.ring(0, 0, 40, 0xffffff, 3);
    const off = { ...e.stats };
    const v = sc.cameras.main.worldView; e.arrow(v.centerX, v.centerY, v.centerX + 50, v.centerY); e.burst(v.centerX, v.centerY, { count: 3 });
    return { before, off, on: { ...e.stats }, pool: e.poolInfo }; });
  check('화면 밖 효과는 그리지 않음', fx.off.culled - fx.before.culled === 4 && fx.on.drawn - fx.off.drawn === 2, JSON.stringify(fx));
  const dn = await A.evaluate(() => { const sc = window.__game.game.scene.getScene('game'); const d = sc.dmgNumbers; const t = sc.time.now; const n0 = d.active; for (let i = 0; i < 100; i++) d.show(sc.cameras.main.worldView.centerX, sc.cameras.main.worldView.centerY, '12', '#ffffff', false, false, t); return { n0, n1: d.active }; });
  check('데미지 숫자 풀: 동시에 26개까지만', dn.n1 <= 26, JSON.stringify(dn));

  // 아이콘 이모지 검사
  const bad = require('child_process').execSync(`grep -rnP "[\\x{1FA70}-\\x{1FAFF}\\x{1F7E0}-\\x{1F7EB}\\x{1F971}\\x{1F97B}\\x{1F9A5}-\\x{1F9AA}]" client/src/ui/chat.ts client/index.html client/src/scenes/DamageNumbers.ts || true`, { cwd: E2E.ROOT, encoding: 'utf8' });
  check('새 이모지(윈도우 10 에서 깨짐) 없음', bad.trim() === '', bad.trim());
  check('페이지 에러 없음', errors.length === 0, errors.join(' | '));
  await browser.close(); server.kill();
  console.log(fails === 0 ? '\n모두 통과' : `\n실패 ${fails}개`);
  process.exit(fails ? 1 : 0);
})();
