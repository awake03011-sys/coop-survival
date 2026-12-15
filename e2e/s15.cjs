// 15단계: 난이도 · 펫 길들이기 · 도감/업적/모자 · 꾸미기 건물 · 이모티콘
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = 3109, BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('s15');
const T = 32;
fs.mkdirSync(OUT, { recursive: true });
fs.rmSync(OUT + 'saves', { recursive: true, force: true });
const D = E2E.ROOT + '/server/dist/shared/src/data/';
const { waveFor, GAME_DIFFICULTIES } = require(D + 'difficulty.js');
const { PETS, PET_KINDS, TAME_INTO } = require(D + 'pets.js');
const { HATS, HAT_IDS, ACHIEVEMENTS, ACHIEVEMENT_IDS, EMOTES } = require(D + 'cosmetics.js');
const { BUILDINGS, BUILDING_CATEGORIES } = require(D + 'buildings.js');
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const st = (p, k) => p.evaluate((k) => window.__game.room.state[k], k);
const me = (p) => p.evaluate(() => { const r = window.__game.room; const q = r.state.players.get(r.sessionId); return { id: r.sessionId, x: q.x, y: q.y, hp: q.hp, maxHp: q.maxHp, hat: q.hat }; });
const pet = (p, owner) => p.evaluate((o) => { const r = window.__game.room; const q = r.state.pets.get(o ?? r.sessionId); return q ? { kind: q.kind, x: q.x, y: q.y } : null; }, owner);
const mons = (p) => p.evaluate(() => { const out = []; window.__game.room.state.monsters.forEach((m, id) => out.push({ id, kind: m.kind, hp: m.hp, maxHp: m.maxHp, x: m.x, y: m.y, slowed: m.slowed })); return out; });
const ev = (p, n) => p.evaluate((n) => window.__ev[n] ?? [], n);
const clearEv = (p) => p.evaluate(() => { for (const k in window.__ev) window.__ev[k] = []; });
const txt = (p, sel) => p.evaluate((s) => document.querySelector(s)?.textContent ?? '', sel);
const hidden = (p, sel) => p.evaluate((s) => { const e = document.querySelector(s); return !e || e.hidden; }, sel);
const stock = (p) => p.evaluate(() => { const s = window.__game.room.state; return { wood: s.wood, stone: s.stone, ore: s.ore, food: s.food, meal: s.meal }; });
const waitFor = async (fn, ms = 5000, step = 150) => { const end = Date.now() + ms; while (Date.now() < end) { const v = await fn(); if (v) return v; await sleep(step); } return null; };
const shot = async (p, name, clip) => { const c = await p.$('#perk-later'); if (c && await c.isVisible()) { await c.click(); await sleep(150); } await p.screenshot({ path: OUT + name, ...(clip ? { clip } : {}) }); };
const emoji12 = /[\u{1FA70}-\u{1FAFF}\u{1F971}\u{1F97B}\u{1F7E0}-\u{1F7EB}\u{1F90D}-\u{1F90F}\u{1F93F}\u{1F9A5}-\u{1F9AA}\u{1F9AE}\u{1F9AF}\u{1F9BA}-\u{1F9BF}\u{1F9C3}-\u{1F9CA}\u{1F9CD}-\u{1F9CF}\u{1F9FF}]/u;

(async () => {
  const server = global.__srv = spawn('node', ['server/dist/server/src/index.js'], { cwd: E2E.ROOT, env: { ...process.env, DEBUG_COMMANDS: '1', DAY_SECONDS: '300', NIGHT_SECONDS: '300', START_RESOURCES: '50', NO_NESTS: '1', NO_SPAWN_SAFE: '1', PORT: String(PORT), SAVE_DIR: OUT + 'saves' }, stdio: ['ignore', 'ignore', 'inherit'] });
  for (let i = 0; i < 50; i++) { try { await fetch(BASE + 'health'); break; } catch { await sleep(200); } }
  const browser = await chromium.launch();
  const errors = [];
  const newPage = async (vp = { width: 1200, height: 760 }, storage) => {
    const ctx = await browser.newContext({ viewport: vp });
    if (storage) await ctx.addInitScript((s) => { if (!sessionStorage.getItem('__init')) { sessionStorage.setItem('__init', '1'); for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); } }, storage);
    const p = await ctx.newPage();
    p.on('pageerror', e => errors.push(e.message));
    return p;
  };
  const open = async (cls, name, url = BASE + '?debug=1&quick=1', opts = {}) => {
    const p = await newPage(opts.vp, { 'coop-survival.name': name, ...(opts.storage ?? {}) });
    await p.goto(url);
    await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 15000 });
    await p.evaluate((c) => window.__game.room.send('chooseClass', { cls: c }), cls); await sleep(300);
    await p.evaluate(() => { window.__ev = {}; const r = window.__game.room; for (const n of ['tame', 'petAct', 'emote', 'monsterHit', 'float', 'buildError']) { window.__ev[n] = []; r.onMessage(n, (e) => window.__ev[n].push(e)); } });
    const c = await p.$('#perk-later'); if (c && await c.isVisible()) await c.click();
    return p;
  };
  const weaken = async (p, id) => {
    const m = (await mons(p)).find(x => x.id === id);
    await p.evaluate(([id, n]) => window.__game.room.send('debug', { action: 'nuke', amount: n, id }), [id, Math.ceil(m.hp - m.maxHp * 0.3)]);
    await sleep(250);
  };
  const spawnOne = async (p, kind, dx = 45, dy = 0) => {
    const before = new Set((await mons(p)).map(m => m.id));
    await dbg(p, { action: 'spawn', kind, dx, dy });
    const q = await me(p);
    return waitFor(async () => (await mons(p)).find(m => !before.has(m.id) && m.kind === kind && Math.hypot(m.x - q.x - dx, m.y - q.y - dy) < 40));
  };

  // ───────── 1. 데이터: 난이도 · 펫 · 모자 · 업적 · 꾸미기 · 이모티콘 ─────────
  const e = waveFor(6, 2, 'easy'), n = waveFor(6, 2, 'normal'), h = waveFor(6, 2, 'hard');
  check('난이도: 쉬움 < 보통 < 어려움 (몬스터 수)', e.count < n.count && n.count < h.count, `${e.count} / ${n.count} / ${h.count}`);
  check('난이도: 체력 배율', e.hpMultiplier < n.hpMultiplier && n.hpMultiplier < h.hpMultiplier, [e, n, h].map(w => w.hpMultiplier.toFixed(2)).join(' / '));
  check('난이도: 피해 배율', e.damageMultiplier < n.damageMultiplier && n.damageMultiplier < h.damageMultiplier, [e, n, h].map(w => w.damageMultiplier.toFixed(2)).join(' / '));
  check('쉬움은 크게 줄임 (수·체력·피해 60% 이하)', e.count <= n.count * 0.6 && e.hpMultiplier <= n.hpMultiplier * 0.6 && e.damageMultiplier <= n.damageMultiplier * 0.6);
  check('펫 6종 + 길들이기 대상', PET_KINDS.length === 6 && new Set(Object.values(TAME_INTO)).size === 6, PET_KINDS.join(','));
  check('업적 15개, 업적마다 다른 모자', ACHIEVEMENT_IDS.length === 15 && new Set(ACHIEVEMENT_IDS.map(id => ACHIEVEMENTS[id].hat)).size === 15 && ACHIEVEMENT_IDS.every(id => ACHIEVEMENTS[id].hat in HATS));
  const decor = Object.keys(BUILDINGS).filter(k => BUILDINGS[k].category === 'decor');
  // 19단계부터 꾸미기 12종 + 펫 마당(펫 집·울타리·그릇)도 꾸미기 분류 → 15단계 4종이 그대로 있고 싸고 기능 없는지
  const deco15 = ['deco_flowerbed', 'deco_fountain', 'deco_flag', 'deco_lanterns'];
  check('꾸미기 탭 + 꾸미기 건물 12종 (15단계 4종은 싸고 기능 없음)', BUILDING_CATEGORIES.some(c => c.id === 'decor') && decor.filter(k => k.startsWith('deco_')).length === 12 && deco15.every(k => decor.includes(k)) && deco15.every(k => { const b = BUILDINGS[k]; return Object.values(b.cost).reduce((a, c) => a + c, 0) <= 6 && !b.production && !b.heal && !b.light && !b.damage; }), decor.join(','));
  check('이모티콘 6종', Object.keys(EMOTES).length === 6);
  const allText = JSON.stringify([PETS, HATS, ACHIEVEMENTS, EMOTES, GAME_DIFFICULTIES, decor.map(k => BUILDINGS[k])]);
  check('새 글자에 Emoji 12+ 없음', !emoji12.test(allText));

  // ───────── 2. 타이틀: 난이도 고르기 + 도감/업적 버튼 ─────────
  const P = await newPage();
  await P.goto(BASE + '?debug=1');
  await P.waitForSelector('#title:not([hidden]) .diff-btn', { timeout: 10000 });
  const diffBtns = await P.evaluate(() => [...document.querySelectorAll('.diff-btn')].map(b => b.dataset.diff + ':' + b.textContent));
  check('타이틀에 쉬움/보통/어려움 (+21단계 악몽)', diffBtns.length === 4 && ['쉬움', '보통', '어려움', '악몽'].every(t => diffBtns.some(x => x.includes(t))), diffBtns.join(' | '));
  await P.click('.diff-btn[data-diff="hard"]');
  check('어려움 고르면 설명 + 기억', (await txt(P, '#title-diff-note')).length > 3 && (await P.evaluate(() => localStorage.getItem('coop-survival.difficulty'))) === 'hard', await txt(P, '#title-diff-note'));
  await P.click('.diff-btn[data-diff="easy"]');
  await P.screenshot({ path: OUT + 'title_difficulty.png' });
  await P.click('#title [data-open-collection="dex"]');
  await P.waitForSelector('#collection-modal:not([hidden]) .dex-card', { timeout: 5000 });
  const dexCards = await P.evaluate(() => document.querySelectorAll('.dex-card').length);
  const unseen = await P.evaluate(() => document.querySelectorAll('.dex-card .unseen').length);
  check('타이틀에서 도감 열기 (처음엔 모두 ???)', dexCards >= 10 && unseen === dexCards, `${dexCards}칸, 안 만남 ${unseen}`);
  await P.keyboard.press('Escape'); await sleep(100);
  await P.context().close();

  // ───────── 3. 방 만들 때 난이도 → 방 상태 + HUD ─────────
  const E = await open('warrior', '쉬움이', BASE + '?debug=1&quick=1&diff=easy');
  check('쉬움 방', (await st(E, 'difficulty')) === 'easy' && (await txt(E, '#diff-badge')).includes('쉬움'), await txt(E, '#diff-badge'));
  const Hd = await open('warrior', '어려움이', BASE + '?debug=1&quick=1&diff=hard');
  check('어려움 방', (await st(Hd, 'difficulty')) === 'hard' && (await txt(Hd, '#diff-badge')).includes('어려움'), await txt(Hd, '#diff-badge'));
  // 같은 날 같은 몬스터 체력 비교 (웨이브 체력 배율에 난이도 포함)
  for (const p of [E, Hd]) { await dbg(p, { action: 'god' }); await dbg(p, { action: 'setDay', day: 4 }); await dbg(p, { action: 'skipPhase' }); }
  await sleep(500);
  const ze = await spawnOne(E, 'zombie', 200, 0), zh = await spawnOne(Hd, 'zombie', 200, 0);
  check('쉬움 방 몬스터 체력이 더 낮음 (4일차 밤 좀비)', ze.maxHp < zh.maxHp, `쉬움 ${ze.maxHp} / 어려움 ${zh.maxHp}`);
  await sleep(2500);
  const ce = (await mons(E)).length, ch = (await mons(Hd)).length;
  check('쉬움 방 밤 몬스터가 더 적게 나옴 (3초)', ce <= ch, `쉬움 ${ce} / 어려움 ${ch}`);
  // 밤 웨이브 수: 서버 계산(waveFor)과 같은 값을 쓰는지 → 밤 1분 동안 나온 수 비교는 길어서 데이터로 확인
  await E.context().close(); await Hd.context().close();

  // ───────── 4. 펫 길들이기 ─────────
  const A = await open('warrior', '철수');
  await dbg(A, { action: 'god' });
  await dbg(A, { action: 'tp', x: 1500, y: 1500 }); await sleep(300);
  await dbg(A, { action: 'tameChance', chance: 1 });
  await dbg(A, { action: 'meal', n: 8 }); await sleep(150);
  let z = await spawnOne(A, 'zombie');
  // 20단계: 체력 조건 없음 → 건강한 몬스터도 바로 "E 🐾 길들이기" 안내
  await sleep(400);
  check('건강한 밤 손님 근처도: "E 길들이기" 안내', await A.evaluate(() => window.__game.game.scene.getScene('game').interact?.key === 'tame'));
  await shot(A, 'tame_button.png');
  let s0 = await stock(A);
  await A.keyboard.press('KeyE');
  let pa = await waitFor(() => pet(A), 3000);
  let s1 = await stock(A);
  check('E 로 회복식 주기 → 1초 뒤 펫이 됨 (좀비 → 아기 구름)', pa?.kind === 'pet_cloud', JSON.stringify(pa));
  check('회복식 1개 사용', s1.meal === s0.meal - 1, `${s0.meal} → ${s1.meal}`);
  check('길들인 몬스터는 사라짐', !(await mons(A)).some(m => m.id === z.id));
  check('내 펫 배지', !(await hidden(A, '#pet-badge')) && (await txt(A, '#pet-badge')).includes('아기 구름'), await txt(A, '#pet-badge'));
  check('업적 알림 (토스트와 따로)', (await txt(A, '#achv-pop')).includes('업적 달성') && !(await hidden(A, '#achv-pop')), await txt(A, '#achv-pop'));
  await shot(A, 'achievement_popup.png');
  check('펫 길들이기 업적 → 곰돌이 귀', await A.evaluate(() => JSON.parse(localStorage.getItem('coop-survival.collection')).unlocked.includes('pet')));
  await sleep(800);
  await shot(A, 'tamed.png');
  // 한 사람당 1마리
  z = await spawnOne(A, 'spider'); await weaken(A, z.id);
  s0 = await stock(A);
  await send(A, 'tame', { id: z.id }); await sleep(1400);
  check('한 사람당 펫 1마리 (두 번째는 안 됨, 회복식 그대로)', (await pet(A)).kind === 'pet_cloud' && (await stock(A)).meal === s0.meal);
  // 실패: 확률 0
  await dbg(A, { action: 'pet' }); await sleep(300);
  check('펫 없애기 (디버그)', !(await pet(A)));
  await dbg(A, { action: 'tameChance', chance: 0 });
  await clearEv(A);
  s0 = await stock(A);
  await send(A, 'tame', { id: z.id }); await sleep(1400);
  const te = await ev(A, 'tame');
  check('확률 실패: 회복식만 먹고 남음', !(await pet(A)) && (await stock(A)).meal === s0.meal - 1 && te.length === 1 && te[0].ok === false && (await mons(A)).some(m => m.id === z.id));
  await dbg(A, { action: 'tameChance', chance: 1 });
  await send(A, 'tame', { id: z.id }); await sleep(1400);
  check('거미 → 아기 털실', (await pet(A))?.kind === 'pet_yarn');
  // 보스/정예는 안 됨
  await dbg(A, { action: 'pet' }); await sleep(200);
  const before = new Set((await mons(A)).map(m => m.id));
  await dbg(A, { action: 'spawn', kind: 'zombie', dx: 40, dy: 0, elite: true }); await sleep(300);
  const el = (await mons(A)).find(m => !before.has(m.id));
  await weaken(A, el.id);
  s0 = await stock(A);
  await send(A, 'tame', { id: el.id }); await sleep(1400);
  check('정예 몬스터는 길들일 수 없음', !(await pet(A)) && (await stock(A)).meal === s0.meal);
  await dbg(A, { action: 'nuke' }); await sleep(300);

  // ───────── 5. 펫이 주인을 따라다님 ─────────
  await dbg(A, { action: 'pet', kind: 'pet_jelly' }); await sleep(300);
  let a = await me(A);
  await dbg(A, { action: 'tp', x: a.x + 250, y: a.y }); await sleep(1800);
  a = await me(A); pa = await pet(A);
  check('펫이 주인을 따라옴', Math.hypot(pa.x - a.x, pa.y - a.y) < 70, `거리 ${Math.round(Math.hypot(pa.x - a.x, pa.y - a.y))}`);
  await dbg(A, { action: 'tp', x: a.x + 900, y: a.y }); await sleep(600);
  a = await me(A); pa = await pet(A);
  check('멀리 순간이동하면 펫도 따라 옴', Math.hypot(pa.x - a.x, pa.y - a.y) < 120);

  // ───────── 6. 펫 능력 ─────────
  // 젤리: 몸통박치기
  await clearEv(A);
  z = await spawnOne(A, 'troll', 40, 0);
  await sleep(3000);
  const zz = (await mons(A)).find(m => m.id === z.id);
  const acts = (await ev(A, 'petAct')).filter(e => e.owner === a.id).length;
  check('아기 젤리: 근처 적 몸통박치기', !!zz && zz.hp < zz.maxHp && acts >= 2, `체력 ${zz?.hp}/${zz?.maxHp}, 박치기 ${acts}번`);
  await shot(A, 'pet_jelly.png');
  // 털실: 느리게
  await dbg(A, { action: 'pet', kind: 'pet_yarn' }); await sleep(1500);
  const slowed = await waitFor(async () => (await mons(A)).find(m => m.id === z.id)?.slowed, 2000);
  check('아기 털실: 주변 적 느리게', !!slowed);
  await dbg(A, { action: 'nuke' }); await sleep(300);
  // 버섯: 체력 회복 (무적 끄고 다친 뒤)
  await dbg(A, { action: 'god' });
  const healIn = async () => { await dbg(A, { action: 'hurt', amount: 60 }); await sleep(300); const h0 = (await me(A)).hp; await sleep(4000); return (await me(A)).hp - h0; };
  await dbg(A, { action: 'pet' });
  const base = await healIn();
  await dbg(A, { action: 'pet', kind: 'pet_shroom' });
  const withShroom = await healIn();
  check('아기 버섯: 주인 체력 천천히 회복 (+1/초)', withShroom - base >= 3 && withShroom - base <= 6, `4초 회복 ${base} → ${withShroom}`);
  await dbg(A, { action: 'god' });
  // 박쥐: 밤에 방향 표시 (화면)
  await dbg(A, { action: 'pet', kind: 'pet_bat' });
  await dbg(A, { action: 'skipPhase' }); await A.waitForFunction(() => window.__game.room.state.phase === 'night');
  await dbg(A, { action: 'nuke' }); await sleep(200);
  await spawnOne(A, 'zombie', 400, -250); await sleep(600);
  const arrow = await A.evaluate(() => { const g = window.__game.game.scene.getScene('game'); return !!g.batArrow?.visible; });
  check('아기 박쥐: 밤에 가까운 몬스터 방향 화살표', arrow);
  await shot(A, 'pet_bat_arrow.png');
  await dbg(A, { action: 'nuke' }); await dbg(A, { action: 'skipPhase' }); await A.waitForFunction(() => window.__game.room.state.phase === 'day');
  await sleep(300);
  const noArrow = await A.evaluate(() => { const g = window.__game.game.scene.getScene('game'); return !g.batArrow?.visible; });
  check('낮에는 화살표 없음', noArrow);
  // 구름: 농장 식량 생산 증가 (구름 있을 때 / 없을 때 비교)
  a = await me(A);
  const bx = Math.floor(a.x / T), by = Math.floor(a.y / T);
  await send(A, 'build', { kind: 'workbench', tx: bx + 3, ty: by - 3 }); await sleep(200);
  await dbg(A, { action: 'finishBuilds' }); await sleep(300);
  for (let i = 0; i < 4; i++) { await send(A, 'build', { kind: 'farm', tx: bx - 2 + i, ty: by + 2 }); await sleep(120); }
  await dbg(A, { action: 'finishBuilds' }); await sleep(300);
  const farms = await A.evaluate(() => { let n = 0; window.__game.room.state.buildings.forEach(b => { if (b.kind === 'farm' && b.progress >= 100) n++; }); return n; });
  const measure = async () => { const f0 = (await stock(A)).food; await sleep(10000); return (await stock(A)).food - f0; };
  await dbg(A, { action: 'pet' }); await sleep(200);
  const without = await measure();
  await dbg(A, { action: 'pet', kind: 'pet_cloud' }); await sleep(800);
  const withCloud = await measure();
  check('아기 구름: 근처 농장 식량 생산 증가', farms >= 3 && withCloud > without, `농장 ${farms}개, 10초 식량 ${without} → ${withCloud}`);
  await shot(A, 'pet_cloud.png');
  // 다람쥐: 가끔 자원
  await dbg(A, { action: 'pet', kind: 'pet_squirrel' }); await sleep(200);
  await clearEv(A);
  const got = await waitFor(async () => (await ev(A, 'float')).find(e => e.text.includes('🌰')), 28000, 500);
  check('아기 다람쥐: 가끔 자원을 주워 옴', !!got, got?.text ?? '');

  // ───────── 7. 펫: 판 저장에 포함, 새 판이면 사라짐 ─────────
  await dbg(A, { action: 'pet', kind: 'pet_shroom' }); await sleep(200);
  const code = await A.evaluate(() => window.__game.room.roomId);
  await dbg(A, { action: 'skipPhase' }); await A.waitForFunction(() => window.__game.room.state.phase === 'night');
  await dbg(A, { action: 'skipPhase' }); await A.waitForFunction(() => window.__game.room.state.phase === 'day');
  const savePath = OUT + 'saves/' + code + '.save.json';
  await waitFor(async () => fs.existsSync(savePath), 4000);
  const save = fs.existsSync(savePath) ? ((t) => JSON.parse(t.startsWith('z1:') ? require('zlib').inflateRawSync(Buffer.from(t.slice(3), 'base64')).toString('utf8') : t))(fs.readFileSync(savePath, 'utf8')) : null;
  const savedPets = save ? Object.values(save.players ?? {}).map(p => p.pet).concat((save.playerList ?? []).map(p => p.pet)) : [];
  check('판 저장에 펫 포함', JSON.stringify(save ?? {}).includes('"pet":"pet_shroom"'), savedPets.filter(Boolean).join(','));
  check('판 저장에 난이도 포함', save?.difficulty === 'normal');

  // ───────── 8. 모자 · 업적 · 다른 사람에게 보임 ─────────
  const B = await open('hunter', '영희', BASE + `?debug=1&room=${code}&quick=1`);
  await sleep(500);
  check('(업적) 첫 처치/첫 밤 기록 → 모자 얻음', await A.evaluate(() => { const c = JSON.parse(localStorage.getItem('coop-survival.collection')); return c.unlocked.length >= 2; }), await A.evaluate(() => JSON.parse(localStorage.getItem('coop-survival.collection')).unlocked.join(',')));
  await A.click('#btn-collection');
  await A.waitForSelector('#collection-modal:not([hidden]) .hat-btn', { timeout: 5000 });
  const hatBtns = await A.evaluate(() => [...document.querySelectorAll('.hat-btn')].map(b => ({ h: b.dataset.hat, d: b.disabled })));
  check('꾸미기: 모자 22개(뒤 단계 추가 포함) 중 얻은 것만 고를 수 있음', hatBtns.filter(b => b.h).length === 22 && hatBtns.some(b => b.h && !b.d) && hatBtns.some(b => b.d), `열림 ${hatBtns.filter(b => b.h && !b.d).length}`);
  await A.click('.hat-btn[data-hat="hat_bear_ears"]'); await sleep(500);
  await shot(A, 'achievements_hats.png');
  check('모자 쓰기 → 서버', (await me(A)).hat === 'hat_bear_ears');
  const seenByB = await waitFor(() => B.evaluate((id) => window.__game.game.scene.getScene('game').players.get(id)?.hatName, a.id), 3000);
  check('다른 플레이어에게도 모자가 보임', seenByB === 'hat_bear_ears', seenByB);
  await A.keyboard.press('Escape'); await sleep(200);
  check('Esc 로 도감 창 닫기', await hidden(A, '#collection-modal'));
  // 잠긴 모자는 서버가 받지만, 다시 들어올 때는 얻은 모자만 (브라우저 기억)
  const remembered = await A.evaluate(() => JSON.parse(localStorage.getItem('coop-survival.collection')).hat);
  check('쓴 모자를 브라우저가 기억', remembered === 'hat_bear_ears');
  // 직업마다 머리 위치 (모든 직업 모자 스크린샷)
  const posA = await A.evaluate((id) => { const v = window.__game.game.scene.getScene('game').players.get(id); return { y: v.hat.y, vis: v.hat.visible }; }, a.id);
  check('모자가 머리 위에 (보임)', posA.vis && posA.y < -10, JSON.stringify(posA));

  a = await me(A);
  await dbg(B, { action: 'tp', x: a.x + 60, y: a.y + 10 }); await sleep(600);
  // ───────── 9. 이모티콘: T 키 / 😊 버튼 → 머리 위 2초 ─────────
  await A.click('#btn-emote'); await sleep(200); // 20단계: T 는 고급 단축키 → 채팅창 옆 😊 버튼
  check('😊 버튼으로 이모티콘 고르기 창', !(await hidden(A, '#emote-picker')) && (await A.evaluate(() => document.querySelectorAll('#emote-picker [data-emote]').length)) === 6);
  await shot(A, 'emote_picker.png');
  await A.click('#emote-picker [data-emote="emote_heart"]'); await sleep(300);
  check('고르면 창 닫힘', await hidden(A, '#emote-picker'));
  const shownB = await waitFor(() => B.evaluate((id) => window.__game.game.scene.getScene('game').players.get(id)?.emoteShown, a.id), 2000, 100);
  check('다른 사람 화면에서 머리 위에 이모티콘', shownB === 'emote_heart', shownB);
  await sleep(200);
  await shot(B, 'emote_seen.png');
  await sleep(2300);
  const goneB = await B.evaluate((id) => window.__game.game.scene.getScene('game').players.get(id)?.emoteShown, a.id);
  check('2초 뒤 사라짐', !goneB, goneB);
  // 폰: 😊 버튼
  const M = await open('gatherer', '폰', BASE + `?debug=1&room=${code}&quick=1`, { vp: { width: 390, height: 844 } });
  check('폰: 😊 버튼', !(await hidden(M, '#btn-emote')));
  await M.tap?.('#btn-emote').catch(() => {});
  await M.click('#btn-emote'); await sleep(200);
  if (await hidden(M, '#emote-picker')) await M.click('#btn-emote');
  await sleep(200);
  await shot(M, 'mobile_emote.png');
  await M.click('#emote-picker [data-emote="emote_good"]'); await sleep(400);
  const mid = await M.evaluate(() => window.__game.room.sessionId);
  check('폰 이모티콘도 보임', (await A.evaluate((id) => window.__game.game.scene.getScene('game').players.get(id)?.emoteShown, mid)) === 'emote_good');
  await M.context().close();

  // ───────── 10. 꾸미기 건물 ─────────
  await A.keyboard.press('KeyB'); await sleep(300);
  await A.click('#build-tabs [data-cat="decor"]').catch(() => {});
  await sleep(200);
  const decorItems = await A.evaluate(() => [...document.querySelectorAll('#build-items [data-kind]')].map(b => b.dataset.kind));
  check('건설 바 "꾸미기" 탭에 deco_ 12종 (19단계에 8종 추가, 뒤 단계에 펫 집·울타리 등 추가)', decorItems.filter(k => k.startsWith('deco_')).length === 12, decorItems.join(','));
  await shot(A, 'decor_tab.png');
  await A.keyboard.press('Escape'); await sleep(200);
  a = await me(A);
  const ax = Math.floor(a.x / T), ay = Math.floor(a.y / T);
  await dbg(A, { action: 'give', res: { wood: 40, stone: 40 } }); await sleep(200);
  const decoKinds = ['deco_flowerbed', 'deco_fountain', 'deco_flag', 'deco_lanterns'];
  let placed = 0;
  for (const [i, k] of decoKinds.entries()) {
    for (const [dx, dy] of [[-2 + i, -2], [-2 + i, -3], [-2 + i, 3]]) {
      await clearEv(A);
      await send(A, 'build', { kind: k, tx: ax + dx, ty: ay + dy }); await sleep(200);
      const be = await ev(A, 'buildError');
      if (be.length === 0) { placed++; break; }
      console.log('   ', k, be[0].reason);
    }
  }
  await dbg(A, { action: 'finishBuilds' }); await sleep(1500);
  const anim = await A.evaluate(() => { const g = window.__game.game.scene.getScene('game'); let ok = 0; g.buildings.forEach(v => { if (v.kind.startsWith('deco_') && v.main?.anims?.isPlaying) ok++; }); return ok; });
  check('꾸미기 건물 4종 짓기 + 반복 애니메이션', placed === 4 && anim === 4, `지음 ${placed}, 움직임 ${anim}`);
  check('꾸미기 업적 기록', (await A.evaluate(() => JSON.parse(localStorage.getItem('coop-survival.collection')).stats.decors)) >= 4);
  await shot(A, 'decor_built.png');

  // ───────── 11. 도감: 만난 몬스터 등록 ─────────
  const dex = await A.evaluate(() => JSON.parse(localStorage.getItem('coop-survival.collection')).dex);
  check('만난 몬스터가 도감에 등록', ['zombie', 'spider', 'troll'].every(k => dex.includes(k)), dex.join(','));
  await A.click('#btn-collection'); await sleep(200);
  await A.click('#collection-tabs [data-tab="dex"]'); await sleep(300);
  const seenCards = await A.evaluate(() => document.querySelectorAll('.dex-card .dex-thumb:not(.unseen)').length);
  check('도감 창에 만난 몬스터 그림', seenCards === dex.length, `${seenCards}/${dex.length}`);
  await shot(A, 'dex.png');
  await A.keyboard.press('Escape'); await sleep(200);

  // ───────── 12. 직업별 모자 위치 (모두 같은 방, 스크린샷) ─────────
  const storage = { 'coop-survival.collection': JSON.stringify({ dex: ['zombie', 'wolf', 'skeleton', 'spider', 'slime', 'troll', 'bomb_bat', 'mole', 'shield', 'giant_bat', 'shaman'], stats: { kills: 200, nights: 9, bosses: 1, guardians: 1, clears: 1, pets: 1, bestLevel: 10, builds: 60, gathers: 400, bestWeapon: 3, dex: 12, emotes: 20, decors: 6, bestDay: 9 }, unlocked: [], hat: '' }) };
  const R = await open('builder', '건축', BASE + `?debug=1&room=${code}&quick=1`, { storage });
  await sleep(400);
  const unlockedR = await R.evaluate(() => JSON.parse(localStorage.getItem('coop-survival.collection')).unlocked.length);
  check('기록이 차면 업적 15개 모두 달성', unlockedR === 15, `${unlockedR}`);
  const lineup = [[A, 'hat_bear_ears'], [B, 'hat_witch'], [R, 'hat_crown_star']];
  await R.evaluate(() => document.querySelector('#btn-collection').click()); await sleep(200);
  await R.click('.hat-btn[data-hat="hat_chef"]'); await sleep(200);
  await R.keyboard.press('Escape');
  await send(B, 'setHat', { hat: 'hat_witch' });
  // 모두 A 근처로
  a = await me(A);
  await dbg(B, { action: 'tp', x: a.x + 50, y: a.y }); await dbg(R, { action: 'tp', x: a.x - 50, y: a.y });
  await sleep(800);
  for (const p of [A, B, R]) { const c = await p.$('#perk-later'); if (c && await c.isVisible()) await c.click(); }
  await sleep(300);
  await shot(A, 'hats_players.png');
  await A.screenshot({ path: OUT + 'hats_closeup.png', clip: { x: 450, y: 280, width: 300, height: 200 } });
  const hatsSeen = await A.evaluate(() => { const g = window.__game.game.scene.getScene('game'); const o = []; g.players.forEach(v => o.push(v.hatName)); return o; });
  check('여러 사람 모자가 모두 보임', ['hat_bear_ears', 'hat_witch', 'hat_chef'].every(h => hatsSeen.includes(h)), hatsSeen.join(','));

  // ───────── 13. 새 판이면 펫 사라짐 ─────────
  await dbg(A, { action: 'pet', kind: 'pet_jelly' }); await sleep(200);
  await dbg(A, { action: 'suicide' }); await dbg(B, { action: 'suicide' }); await dbg(R, { action: 'suicide' });
  await A.waitForFunction(() => window.__game.room.state.gameOver, null, { timeout: 8000 }).catch(() => {});
  await A.waitForFunction(() => !window.__game.room.state.gameOver, null, { timeout: 40000 }).catch(() => {});
  await sleep(500);
  check('판이 끝나면(새 판) 펫 사라짐', (await A.evaluate(() => window.__game.room.state.pets.size)) === 0 && await hidden(A, '#pet-badge'));

  check('페이지 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  console.log(fails ? `${fails} FAILED` : 'ALL OK');
  await browser.close(); server.kill();
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); global.__srv?.kill(); process.exit(1); });
