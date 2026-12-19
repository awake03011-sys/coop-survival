// 10단계: 판 저장·이어하기 — 서버를 직접 켜고 끄며 확인 (파일 저장소 + 가짜 Upstash Redis)
const E2E = require('./lib.cjs');
const { chromium, devices } = require('playwright');
const { spawn } = require('child_process');
const http = require('http');
const fs = require('fs');
const path = require('path');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3100);
const BASE = `http://localhost:${PORT}/`;
const SHOT = E2E.outDir();
const REPO = E2E.ROOT;
const SAVE_DIR = SHOT + 'saves_test';
const T = 32;
const zlib = require('zlib');
// 16단계부터 저장 파일은 압축 ("z1:" + deflate base64)
const readSave = (f) => { const t = fs.readFileSync(f, 'utf8'); return JSON.parse(t.startsWith('z1:') ? zlib.inflateRawSync(Buffer.from(t.slice(3), 'base64')).toString('utf8') : t); };

let server;
async function startServer(env) {
  await stopServer();
  server = spawn('node', ['server/dist/server/src/index.js'], {
    cwd: REPO, env: { ...process.env, DEBUG_COMMANDS: '1', DAY_SECONDS: '300', NIGHT_SECONDS: '120', START_RESOURCES: '60', PORT: String(PORT), ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  server.log = '';
  server.stdout.on('data', (d) => (server.log += d));
  server.stderr.on('data', (d) => (server.log += d));
  for (let i = 0; i < 50; i++) { try { await fetch(BASE + 'health'); return; } catch { await sleep(200); } }
  throw new Error('server did not start');
}
async function stopServer() {
  if (!server) return;
  const s = server; server = undefined;
  s.kill('SIGKILL'); // 갑자기 꺼짐 (재시작·잠듦 흉내)
  await new Promise((r) => s.once('exit', r));
  await sleep(300);
}

// 가짜 Upstash Redis REST (SET/GET/MGET/DEL/EXISTS + 토큰 검사)
const redis = new Map(); let redisCalls = 0; let redisAuthFail = 0;
const fake = http.createServer((req, res) => {
  let body = ''; req.on('data', (c) => (body += c)); req.on('end', () => {
    redisCalls++;
    if (req.headers.authorization !== 'Bearer test-token') { redisAuthFail++; res.writeHead(401); return res.end(JSON.stringify({ error: 'unauthorized' })); }
    const [cmd, ...a] = JSON.parse(body); let result = null;
    if (cmd === 'SET') { redis.set(a[0], a[1]); result = 'OK'; }
    else if (cmd === 'GET') result = redis.get(a[0]) ?? null;
    else if (cmd === 'MGET') result = a.map((k) => redis.get(k) ?? null);
    else if (cmd === 'DEL') { result = a.filter((k) => redis.delete(k)).length; }
    else if (cmd === 'EXISTS') result = redis.has(a[0]) ? 1 : 0;
    else { res.writeHead(400); return res.end(JSON.stringify({ error: 'unknown ' + cmd })); }
    res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ result }));
  });
});

const S = (p) => p.evaluate(() => { const s = window.__game.room.state; const o = {}; for (const k of ['phase', 'day', 'wood', 'stone', 'iron', 'gold', 'crystal', 'food', 'meal', 'weaponLevel', 'guardiansDown', 'cores', 'gameOver', 'storageCap']) o[k] = s[k]; o.code = window.__game.room.roomId; return o; });
const me = (p) => p.evaluate(() => { const r = window.__game.room; const q = r.state.players.get(r.sessionId); return { id: r.sessionId, x: q.x, y: q.y, cls: q.cls, picking: q.picking, kills: q.kills, perks: Array.from(q.perks), perkPending: q.perkPending, perkOptions: Array.from(q.perkOptions), name: q.name, hp: q.hp }; });
const bl = (p) => p.evaluate(() => { const out = []; window.__game.room.state.buildings.forEach((b, id) => out.push({ id, kind: b.kind, tx: b.tx, ty: b.ty, hp: b.hp, maxHp: b.maxHp, level: b.level, progress: b.progress, owner: b.owner })); return out.sort((a, b) => a.id.localeCompare(b.id)); });
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const ev = (p, n) => p.evaluate((n) => window.__ev[n] ?? [], n);
async function waitFor(fn, timeout = 8000, step = 100) { const t0 = Date.now(); while (Date.now() - t0 < timeout) { const v = await fn(); if (v) return v; await sleep(step); } return null; }
const hookEvents = (p) => p.evaluate(() => { window.__ev = {}; const r = window.__game.room; for (const n of ['saved', 'savedExit', 'saveError', 'resumed', 'buildError']) { window.__ev[n] = []; r.onMessage(n, (e) => window.__ev[n].push(e)); } });
const inGame = (p) => p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 15000 });
const resourcesSig = (p) => p.evaluate(() => { let n = 0, alive = 0, sum = 0; window.__game.room.state.resources.forEach((r) => { n++; if (r.alive) alive++; sum += r.x * 3 + r.y; }); return `${n}/${alive}/${sum}`; });

(async () => {
  fs.rmSync(SAVE_DIR, { recursive: true, force: true });
  await startServer({ SAVE_DIR });
  const browser = await chromium.launch();
  const errors = [];
  const newPage = async (opts) => { const ctx = await browser.newContext(opts); const p = await ctx.newPage(); p.on('pageerror', (e) => errors.push(e.message)); return p; };
  // 41단계: 터치 기기는 한 번 누르면 설명이 펼쳐지고 "이 친구로 시작" 으로 고름
  const pickClass = async (p, cls) => {
    await p.click(`.class-card[data-cls="${cls}"]`); await E2E.confirmPick(p); await sleep(300);
    await E2E.confirmPick(p); await sleep(150);
  };

  // ───────── 1. 새 판 + 진행 ─────────
  const A = await newPage({ viewport: { width: 1200, height: 760 } });
  await A.goto(BASE + '?debug=1&quick=1'); await inGame(A); await hookEvents(A); await pickClass(A, 'warrior');
  const code = await A.evaluate(() => window.__game.room.roomId);
  const B = await newPage({ ...devices['Galaxy S24'] });
  await B.goto(`${BASE}?room=${code}&debug=1&quick=1`); await inGame(B); await hookEvents(B); await pickClass(B, 'gatherer');
  for (const p of [A, B]) await dbg(p, { action: 'god' });
  console.log(`   방 ${code}`);
  const pidA = await A.evaluate(() => localStorage.getItem('coop-survival.pid'));
  const pidB = await B.evaluate(() => localStorage.getItem('coop-survival.pid'));
  check('브라우저마다 플레이어 id', !!pidA && !!pidB && pidA !== pidB);

  let a = await me(A);
  const tx0 = Math.floor(a.x / T), ty0 = Math.floor(a.y / T);
  await dbg(A, { action: 'tp', x: (tx0 + 0.5) * T, y: (ty0 + 0.5) * T }); await sleep(300);
  await dbg(B, { action: 'tp', x: (tx0 - 4.5) * T, y: (ty0 + 6.5) * T }); await sleep(200);
  await dbg(A, { action: 'give', res: { wood: 600, stone: 600, iron: 200, copper: 100, gold: 100, crystal: 60, food: 50 } });
  // 지을 칸 옆으로 순간이동해서 짓기 (시작 위치가 매번 달라 멀거나 막히는 경우 방지)
  const build = async (p, kind, dx, dy, finish = true) => {
    await p.evaluate(() => (window.__ev.buildError.length = 0));
    await dbg(p, { action: 'tp', x: (tx0 + dx + 0.5) * T, y: (ty0 + dy + 1.6) * T }); await sleep(200);
    await send(p, 'build', { kind, tx: tx0 + dx, ty: ty0 + dy }); await sleep(250);
    const errs = await ev(p, 'buildError'); if (errs.length) console.log(`   ⚠️ ${kind} (${dx},${dy}): ${errs.map((e) => e.reason).join(', ')}`);
    if (finish) { await dbg(p, { action: 'finishBuilds' }); await sleep(200); }
  };
  await build(A, 'workbench', -2, -2);
  await build(A, 'furnace', 0, -3);
  await build(A, 'blacksmith', 2, -3);
  await build(A, 'wood_wall', 2, 0);
  await dbg(A, { action: 'tp', x: (tx0 + 2.5) * T, y: (ty0 + 1.6) * T }); await sleep(200);
  for (let i = 0; i < 2; i++) { await send(A, 'upgrade', { tx: tx0 + 2, ty: ty0 }); await sleep(200); }
  await build(A, 'storage', -3, 1);
  await dbg(A, { action: 'tp', x: (tx0 + 2.5) * T, y: (ty0 - 1.4) * T }); await sleep(200);
  await send(A, 'upgradeWeapon'); await sleep(300);
  await dbg(B, { action: 'tp', x: (tx0 - 2.5) * T, y: (ty0 + 3.5) * T }); await sleep(300);
  await build(B, 'stone_wall', -2, 4);
  await dbg(A, { action: 'nuke', nest: 0 }); await sleep(800);
  await dbg(A, { action: 'kills', n: 7 });
  // 능력 선택 (수호자 처치 보상 2번 중 하나만 고르고 하나는 남김)
  const opt = (await me(A)).perkOptions[0];
  await send(A, 'choosePerk', { id: opt }); await sleep(300);
  // 채집으로 자원 노드 하나 줄이기
  // 밤 → 아침: 자동 저장
  await dbg(A, { action: 'skipPhase' }); await waitFor(async () => (await S(A)).phase === 'night', 3000);
  await dbg(A, { action: 'nuke' }); await sleep(300);
  await dbg(A, { action: 'skipPhase' });
  const saved = await waitFor(async () => (await ev(A, 'saved'))[0], 5000);
  check('아침이 되면 자동 저장 ("saved" 알림)', saved && saved.reason === 'dawn' && saved.day === 2 && saved.code === code, JSON.stringify(saved));
  check('자동 저장 알림 (토스트)', (await A.textContent('#toast')).includes('자동 저장'), await A.textContent('#toast'));
  check('저장 파일 (서버 밖 폴더)', fs.existsSync(path.join(SAVE_DIR, `${code}.save.json`)) && fs.existsSync(path.join(SAVE_DIR, `${code}.meta.json`)));
  const file = readSave(path.join(SAVE_DIR, `${code}.save.json`));
  console.log(`   저장 크기 ${(fs.statSync(path.join(SAVE_DIR, `${code}.save.json`)).size / 1024).toFixed(1)}KB, 건물 ${file.buildings.length}, 자원 ${file.resources.length}`);
  check('저장 내용: 날짜·무기·수호자·건물 레벨·주인 id', file.day === 2 && file.weaponLevel === 1 && file.guardiansDown === 1 && file.cores === 1 && file.buildings.some((b) => b.kind === 'wood_wall' && b.level === 3) && file.buildings.every((b) => b.owner === pidA || b.owner === pidB), JSON.stringify({ day: file.day, w: file.weaponLevel, g: file.guardiansDown }));
  check('저장 내용: 각자 직업·능력', file.players.find((p) => p.pid === pidA)?.cls === 'warrior' && file.players.find((p) => p.pid === pidB)?.cls === 'gatherer' && file.players.find((p) => p.pid === pidA).perks.some((n) => n > 0));
  check('브라우저 이어하기 목록에 기억', (await B.evaluate(() => JSON.parse(localStorage.getItem('coop-survival.saves') || '[]'))).some((m) => m.code === code && m.day === 2));
  await sleep(500);
  for (const p of [A, B]) if (await p.isVisible('#perk-later')) { await p.click('#perk-later'); await sleep(200); }

  // 아침 뒤에 바뀐 것 (저장하고 나가기로 저장)
  await dbg(A, { action: 'give', res: { gold: 13 } }); await sleep(200);
  await build(B, 'arrow_turret', -1, 4, false); // 짓는 중인 건물 (일시정지하면 멈춤)
  const before = await S(A);
  const beforeB = await bl(A);
  const beforeRes = await resourcesSig(A);
  const meA = await me(A);
  const meB = await me(B);
  // ───────── 2. 저장하고 나가기 ─────────
  await A.keyboard.press('Escape'); await sleep(400);
  check('일시정지 메뉴에 "저장하고 나가기"', await A.isVisible('#pause-save'));
  await A.screenshot({ path: SHOT + 's10_pause_save.png' });
  await A.click('#pause-save');
  await A.waitForSelector('#title:not([hidden])', { timeout: 10000 }).catch(() => {});
  check('저장하고 나가기 → 타이틀', await A.isVisible('#title'));
  await A.waitForSelector('#title-saves:not([hidden]) .save-item', { timeout: 5000 }).catch(() => {});
  const item = await A.textContent('#title-save-list').catch(() => '');
  check('타이틀 "이어하기" 목록: 방 코드 · 날짜 · 저장 시각 · 팀원', item.includes(code) && item.includes('2일차') && item.includes('방금') && item.includes(meA.name) && item.includes(meB.name), item);
  await A.screenshot({ path: SHOT + 's10_title.png' });
  check('B 는 그대로 남아 있음', (await B.evaluate(() => window.__game.room.state.players.size)) === 1);
  // B 도 나감 → 방 닫힘 (나간 사람 진행 포함 저장)
  await B.evaluate(() => window.__game.room.leave());
  await sleep(1500);

  // ───────── 3. 서버 재시작 → 이어하기 ─────────
  await stopServer();
  await startServer({ SAVE_DIR });
  check('서버 재시작 뒤에도 저장 남음 (API)', (await (await fetch(`${BASE}api/saves?codes=${code},ZZZZ`)).json()).saves.map((m) => m.code).join() === code);
  await A.goto(BASE + '?debug=1');
  await A.waitForSelector('#title-saves:not([hidden]) .save-item', { timeout: 8000 });
  await A.click(`.save-item[data-code="${code}"]`);
  await inGame(A); await hookEvents(A);
  await sleep(800);
  const r = await S(A);
  check('같은 방 코드로 다시 열림', r.code === code, r.code);
  check('날짜 · 아침부터', r.day === before.day && r.phase === 'day', `${r.day} ${r.phase}`);
  check('자원 그대로', ['wood', 'stone', 'iron', 'gold', 'crystal', 'food', 'meal'].every((k) => r[k] === before[k]), JSON.stringify(['wood', 'gold', 'iron'].map((k) => `${k} ${before[k]}→${r[k]}`)));
  check('무기 강화 · 수호자 진행 · 핵', r.weaponLevel === 1 && r.guardiansDown === 1 && r.cores === 1 && r.storageCap === before.storageCap);
  const guardians = await A.evaluate(() => { const out = []; window.__game.room.state.monsters.forEach((m) => { if (m.kind.endsWith('_guardian')) out.push(m.kind); }); return out; });
  check('쓰러뜨린 수호자는 그대로 없음 (3마리)', guardians.length === 3 && !guardians.includes('fire_guardian'), guardians.join(','));
  check('맵(자원) 그대로', (await resourcesSig(A)) === beforeRes);
  const afterB = await bl(A);
  const key = (b) => `${b.id}:${b.kind}:${b.tx},${b.ty}:L${b.level}:${b.maxHp}:${b.progress >= 100}`;
  check('건물 그대로 (레벨·체력·완성 여부)', afterB.map(key).join('|') === beforeB.map(key).join('|'), `${beforeB.length} → ${afterB.length}`);
  const building = afterB.find((b) => b.progress < 100);
  check('짓던 건물은 짓는 중으로', !!building && building.kind === 'arrow_turret', JSON.stringify(building));
  const meA2 = await me(A);
  check('내 직업·능력·처치 수 되찾음 (직업 선택 창 없음)', meA2.cls === 'warrior' && !meA2.picking && meA2.perks.join() === meA.perks.join() && meA2.kills === meA.kills && !(await A.isVisible('#class-modal')), JSON.stringify({ cls: meA2.cls, kills: meA2.kills }));
  check('못 고른 능력 선택도 남아 있음', meA2.perkOptions.length > 0 || meA2.perkPending > 0);
  check('내 건물 주인 되찾음 (철거·업그레이드 가능)', afterB.filter((b) => b.kind === 'wood_wall').every((b) => b.owner === meA2.id));
  check('이어하기 안내', !!(await waitFor(async () => (await A.textContent('#announce')).includes('이어하기'), 4000)), await A.textContent('#announce'));
  await A.screenshot({ path: SHOT + 's10_resumed.png' });
  // 친구(B): 같은 코드로 다시 참가 → B 의 직업·능력
  await B.goto(BASE);
  await B.waitForSelector('#title-saves:not([hidden]) .save-item', { timeout: 8000 });
  await B.screenshot({ path: SHOT + 's10_title_phone.png' });
  await B.goto(`${BASE}?room=${code}&debug=1&quick=1`); await inGame(B); await hookEvents(B);
  await sleep(600);
  const meB2 = await me(B);
  check('친구도 같은 코드로 다시 참가 → 직업·처치 수 되찾음', meB2.cls === 'gatherer' && !meB2.picking && meB2.kills === meB.kills, JSON.stringify({ cls: meB2.cls, picking: meB2.picking }));
  check('B 의 건물 주인도 B 로', (await bl(A)).filter((b) => b.kind === 'stone_wall' || b.kind === 'arrow_turret').every((b) => b.owner === meB2.id));
  // 새 친구 C: 저장에 없는 사람 → 직업 선택부터
  const C = await newPage({ viewport: { width: 900, height: 700 } });
  await C.goto(`${BASE}?room=${code}&debug=1&quick=1`); await inGame(C);
  check('새 친구는 직업 선택부터', (await me(C)).picking && await C.isVisible('#class-modal'));
  await C.close();
  // 없는 방 코드
  const D = await newPage({ viewport: { width: 900, height: 700 } });
  await D.goto(`${BASE}?room=QQQQ&quick=1`);
  await D.waitForSelector('#title-error:not([hidden])', { timeout: 10000 }).catch(() => {});
  check('저장도 방도 없는 코드: 들어갈 수 없다는 안내', (await D.textContent('#title-error')).includes('들어갈 수 없어요'), await D.textContent('#title-error'));
  await D.close();

  // ───────── 4. 전멸하면 저장 삭제 ─────────
  for (const p of [A, B]) await dbg(p, { action: 'god' });
  await dbg(A, { action: 'suicide' }); await dbg(B, { action: 'suicide' });
  await waitFor(async () => (await S(A)).gameOver, 5000);
  await sleep(800);
  check('전멸 → 저장 삭제 (이어하기 불가)', !fs.existsSync(path.join(SAVE_DIR, `${code}.save.json`)));
  await A.goto(BASE); await sleep(1500);
  check('타이틀 목록에서도 빠짐', !(await A.isVisible('#title-saves')) || !(await A.textContent('#title-save-list')).includes(code));

  // ───────── 5. Upstash Redis (가짜 REST 서버) ─────────
  await new Promise((r) => fake.listen(E2E.port(3199), r));
  const UP = { UPSTASH_REDIS_REST_URL: `http://localhost:${E2E.port(3199)}`, UPSTASH_REDIS_REST_TOKEN: 'test-token', SAVE_DIR: SHOT + 'should_not_be_used' };
  await startServer(UP);
  check('Upstash 설정이 있으면 Upstash 사용', server.log.includes('Upstash'), server.log.split('\n').find((l) => l.includes('판 저장')));
  await A.goto(BASE + '?debug=1&quick=1'); await inGame(A); await hookEvents(A); await pickClass(A, 'builder');
  const code2 = await A.evaluate(() => window.__game.room.roomId);
  await dbg(A, { action: 'give', res: { wood: 77 } });
  await build(A, 'wood_wall', 3, 0);
  await dbg(A, { action: 'skipPhase' }); await waitFor(async () => (await S(A)).phase === 'night', 3000);
  await dbg(A, { action: 'skipPhase' });
  await waitFor(async () => (await ev(A, 'saved'))[0], 5000);
  check('Upstash 에 저장 (SET save/meta)', redis.has(`coop:save:${code2}`) && redis.has(`coop:meta:${code2}`) && redisAuthFail === 0, `calls ${redisCalls}`);
  const w2 = (await S(A)).wood;
  await stopServer(); // 서버가 잠듦 (가짜 Redis 는 그대로)
  await startServer(UP);
  await A.goto(BASE + '?debug=1');
  await A.waitForSelector(`.save-item[data-code="${code2}"]`, { timeout: 8000 });
  await A.click(`.save-item[data-code="${code2}"]`);
  await inGame(A);
  await sleep(500);
  const r2 = await S(A);
  check('Upstash 에서 이어하기', r2.code === code2 && r2.day === 2 && r2.wood === w2 && (await me(A)).cls === 'builder' && (await bl(A)).some((b) => b.kind === 'wood_wall'), JSON.stringify({ code: r2.code, day: r2.day, wood: `${w2}→${r2.wood}` }));
  check('저장 폴더는 안 씀', !fs.existsSync(SHOT + 'should_not_be_used') || fs.readdirSync(SHOT + 'should_not_be_used').length === 0);

  check('페이지 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
  await stopServer();
  fake.close();
  console.log(fails === 0 ? '\nALL OK' : `\n${fails} FAILED`);
  process.exit(fails ? 1 : 0);
})().catch(async (e) => { console.error(e); if (server) console.error(server.log.slice(-2000)); await stopServer(); process.exit(1); });
