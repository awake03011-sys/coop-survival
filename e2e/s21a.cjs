// 19단계 1부: 펫 성장 (경험치·레벨·아기→어린이→어른 그림·축하·능력 세기·이름·쓰다듬기·기분·저장) — 생존 모드
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3130), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('s21');
fs.mkdirSync(OUT, { recursive: true });
fs.rmSync(OUT + 'saves_a', { recursive: true, force: true });
const D = E2E.ROOT + '/server/dist/shared/src/';
const PG = require(D + 'data/petgrow.js');
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const txt = (p, sel) => p.evaluate((s) => document.querySelector(s)?.textContent ?? '', sel);
const vis = (p, sel) => p.evaluate((s) => { const e = document.querySelector(s); return !!e && !e.hidden && getComputedStyle(e).display !== 'none' && e.getClientRects().length > 0; }, sel);
const clean = async (p) => { for (let i = 0; i < 12; i++) { const c = await p.$('#perk-later'); if (c && await c.isVisible()) { await c.click(); await sleep(150); } else break; } await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); }); await sleep(200); };
const inGame = (p) => p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 20000 });
const hook = (p) => p.evaluate(() => { window.__ev = {}; const r = window.__game.room; for (const n of ['buildError', 'petGrow', 'petPat', 'petAct', 'monsterHit', 'savedExit']) { window.__ev[n] = []; r.onMessage(n, (e) => window.__ev[n].push(e)); } });
const ev = (p, n) => p.evaluate((n) => window.__ev[n], n);
const clearEv = (p, n) => p.evaluate((n) => (window.__ev[n] = []), n);
const pet = (p) => p.evaluate(() => { const r = window.__game.room; const q = r.state.pets.get(r.sessionId); return q ? { kind: q.kind, xp: q.xp, lv: q.lv, name: q.name, mood: q.mood, x: q.x, y: q.y } : null; });
const view = (p) => p.evaluate(() => { const g = window.__game.game.scene.getScene('game'); const v = g.pets.get(window.__game.room.sessionId); if (!v) return null; const cam = g.cameras.main; return { key: v.spriteKey, name: v.name, stage: v.stage, sx: (v.container.x - cam.worldView.x) * cam.zoom, sy: (v.container.y - cam.worldView.y) * cam.zoom, scale: v.body.scale }; });

(async () => {
  const server = global.__srv = spawn('node', ['server/dist/server/src/index.js'], { cwd: E2E.ROOT, env: { ...process.env, DEBUG_COMMANDS: '1', DAY_SECONDS: '900', NIGHT_SECONDS: '300', START_RESOURCES: '50', NO_NESTS: '1', PORT: String(PORT), SAVE_DIR: OUT + 'saves_a' }, stdio: ['ignore', 'ignore', 'inherit'] });
  for (let i = 0; i < 50; i++) { try { await fetch(BASE + 'health'); break; } catch { await sleep(200); } }
  const browser = await chromium.launch();
  const errors = [];
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 760 } }); const A = await ctx.newPage();
  A.on('pageerror', e => errors.push(e.message));
  await A.addInitScript(() => { localStorage.setItem('coop-survival.name', '딸'); });
  await A.goto(BASE + '?debug=1&quick=1');
  await inGame(A); await hook(A);
  await send(A, 'chooseClass', { cls: 'warrior' }); await sleep(500);
  await clean(A);
  const code = await A.evaluate(() => window.__game.room.roomId);
  check('생존 모드', await A.evaluate(() => window.__game.room.state.mode) === 'survival');

  // ── 펫 받기: Lv1 아기 ──
  await dbg(A, { action: 'pet', kind: 'pet_jelly' }); await sleep(700);
  let q = await pet(A); let v = await view(A);
  check('펫 Lv1 · 기분 70 (하트 4개)', q.lv === 1 && q.mood === PG.PET_MOOD.start && PG.moodHearts(q.mood) === 4, JSON.stringify(q));
  check('화면: 아기 그림 · 머리 위 이름 "아기 젤리"', v.key === 'pet_jelly' && v.name === '아기 젤리', JSON.stringify(v));
  const badge = await txt(A, '#pet-badge');
  check('펫 배지: 이름 · 레벨 · 하트', badge.includes('아기 젤리') && badge.includes('Lv1') && badge.includes('❤️❤️❤️❤️♡'), badge);
  await sleep(500);
  const shots = [];
  const shotPet = async (label) => { await sleep(1200); v = await view(A); const f = OUT + `stage_${label}.png`; await A.screenshot({ path: f, clip: { x: Math.max(0, v.sx - 70), y: Math.max(0, v.sy - 95), width: 140, height: 130 } }); shots.push(f); };
  await shotPet('baby');

  // ── 펫을 누르면 펫 창 → 이름 짓기 ──
  v = await view(A);
  await A.mouse.click(v.sx, v.sy - 8); await sleep(500);
  check('펫을 누르면 펫 창', await vis(A, '#pet-panel'));
  check('펫 창: 이름 · Lv · 경험치 막대 · 하트 · 다음 단계', await A.evaluate(() => { const p = document.querySelector('#pet-panel'); return p.querySelector('.pet-title').textContent.includes('아기 젤리') && !!p.querySelector('.pet-xp i') && p.querySelectorAll('.pet-hearts').length > 0 && p.textContent.includes('Lv4이 되면 어린이'); }));
  await A.fill('#pet-panel .pet-name-input', '몽실이<b>아주아주긴이름'); await A.press('#pet-panel .pet-name-input', 'Enter'); await sleep(600);
  q = await pet(A); v = await view(A);
  check('창에서 이름 짓기 (8글자 칸, 꺾쇠는 빠짐)', q.name === '몽실이b아주', q.name);
  await send(A, 'petName', { name: '  몽실<i>이\n아주아주긴이름  ' }); await sleep(400);
  check('서버도 이름 정리 (꺾쇠·줄바꿈 빼고 8글자까지)', (await pet(A)).name === '몽실i이 아주아', (await pet(A)).name);
  await A.fill('#pet-panel .pet-name-input', '몽실이'); await A.click('#pet-panel .pet-name-save'); await sleep(600);
  q = await pet(A); v = await view(A);
  check('이름이 머리 위에 · 배지에도', q.name === '몽실이' && v.name === '몽실이' && (await txt(A, '#pet-badge')).includes('몽실이'), v.name);
  check('이름 쓰는 동안 게임 키가 안 눌림 (B 건설 안 켜짐)', !(await A.evaluate(() => window.__game.game.scene.getScene('game').buildMode)));
  await A.screenshot({ path: OUT + 'pet_panel.png' });

  // ── 쓰다듬기: 기분 +, 경험치 +, 하트 퐁퐁 / 잠깐 쉬었다가 ──
  await clearEv(A, 'petPat'); await clearEv(A, 'buildError');
  const m0 = q.mood, x0 = q.xp;
  await A.click('#pet-panel .pet-pat'); await sleep(500);
  q = await pet(A);
  check('쓰다듬기: 기분 +12 · 경험치 +4', q.mood === m0 + PG.PET_MOOD.pat && q.xp === x0 + PG.PET_GROW.xp.pat && (await ev(A, 'petPat')).length === 1, `${m0}→${q.mood}, ${x0}→${q.xp}`);
  await A.click('#pet-panel .pet-pat'); await sleep(400);
  check('바로 또 쓰다듬으면 잠깐 기다리기', (await ev(A, 'buildError')).some(e => /조금 있다가/.test(e.reason)) && (await pet(A)).xp === q.xp);
  // 멀리서는 못 쓰다듬음
  await dbg(A, { action: 'tp', x: q.x + 600, y: q.y }); await sleep(150);
  await send(A, 'petPat'); await sleep(300);
  check('멀리서는 못 쓰다듬음', (await ev(A, 'buildError')).some(e => /가까이/.test(e.reason) || /조금 있다가/.test(e.reason)));
  await sleep(1200);

  // ── 경험치 → 레벨 (Lv2: 작은 표시만) ──
  await clearEv(A, 'petGrow');
  await dbg(A, { action: 'petXp', n: PG.PET_GROW.levels[1] - q.xp }); await sleep(500);
  q = await pet(A); let g = await ev(A, 'petGrow');
  check('경험치 20 → Lv2 (자람은 아님)', q.lv === 2 && g.length === 1 && g[0].grew === false && g[0].lv === 2, JSON.stringify(g));
  // 같이 싸우기: 주인이 몬스터를 잡으면 +2
  const x1 = q.xp;
  await dbg(A, { action: 'spawn', kind: 'zombie', dx: 50, dy: 0 }); await sleep(300);
  await dbg(A, { action: 'nuke' }); await sleep(500);
  q = await pet(A);
  check('같이 싸우기: 주인이 잡으면 펫 경험치 (+2 이상)', q.xp >= x1 + PG.PET_GROW.xp.kill, `${x1}→${q.xp}`);

  // ── Lv4: 어린이로 자람 (그림 · 축하 · 능력) ──
  await clearEv(A, 'petGrow');
  await dbg(A, { action: 'petXp', n: PG.PET_GROW.levels[3] - q.xp }); await sleep(300);
  const sparkles = await A.evaluate(() => window.__game.game.scene.getScene('game').children.list.filter(o => o.type === 'Star').length);
  await sleep(300);
  q = await pet(A); g = await ev(A, 'petGrow'); v = await view(A);
  check('Lv4 → 어린이로 자람 알림', q.lv === 4 && g.some(e => e.grew && e.stage === 'child'), JSON.stringify(g));
  check('자람 축하: 반짝이', sparkles >= 10, String(sparkles));
  check('화면: 어린이 그림 · 이름 그대로', v.key === 'pet_jelly_child' && v.name === '몽실이', JSON.stringify(v));
  check('축하 글자', (await A.evaluate(() => document.body.innerText)).includes('어린이(으)로 자랐어요'));
  await A.screenshot({ path: OUT + 'pet_grow_child.png' });
  await clean(A); await A.keyboard.press('Escape'); await sleep(200);
  await shotPet('child');

  // ── Lv7: 어른 ──
  await dbg(A, { action: 'petXp', n: PG.PET_GROW.levels[6] - q.xp }); await sleep(600);
  q = await pet(A); v = await view(A);
  check('Lv7 → 어른 그림', q.lv === 7 && v.key === 'pet_jelly_adult' && v.stage === 'adult', JSON.stringify(v));
  await clean(A);
  await shotPet('adult');
  // 최고 레벨
  await dbg(A, { action: 'petXp', n: 5000 }); await sleep(400);
  q = await pet(A);
  check('최고 레벨 10', q.lv === PG.PET_MAX_LV);

  // ── 능력 세기: 단계 배율 (젤리 몸통박치기 피해: 어른 ×1.7 ≈ 아기의 1.7배) ──
  const hit = async () => {
    await clearEv(A, 'monsterHit');
    await sleep(2600);
    const hits = (await ev(A, 'monsterHit')).map(e => e.damage);
    return hits.length ? Math.max(...hits) : 0;
  };
  await dbg(A, { action: 'god' }); await sleep(100);
  await dbg(A, { action: 'pet', kind: 'pet_jelly', xp: 0 }); await sleep(500);
  await dbg(A, { action: 'petMood', n: 50 }); await sleep(100);
  await dbg(A, { action: 'spawn', kind: 'troll', dx: 0, dy: 70 }); await sleep(1500);
  const dBaby = await hit();
  await dbg(A, { action: 'nuke' }); await sleep(300);
  await dbg(A, { action: 'pet', kind: 'pet_jelly', xp: PG.PET_GROW.levels[6] }); await sleep(500);
  await dbg(A, { action: 'petMood', n: 50 }); await sleep(100);
  await dbg(A, { action: 'spawn', kind: 'troll', dx: 0, dy: 70 }); await sleep(1500);
  const dAdult = await hit();
  await dbg(A, { action: 'nuke' }); await sleep(300);
  check('어른 젤리 몸통박치기가 더 셈 (×1.7)', dBaby > 0 && dAdult / dBaby > 1.5 && dAdult / dBaby < 1.9, `${dBaby} → ${dAdult}`);

  // ── 기분: 오래 안 놀아주면 조금씩 내려감 (떠나지 않음, 최저 20) ──
  await dbg(A, { action: 'pet', kind: 'pet_jelly', xp: 150 }); await sleep(400);
  await send(A, 'petName', { name: '몽실이' }); await sleep(200);
  await dbg(A, { action: 'petMood', n: 90 }); await sleep(200);
  await dbg(A, { action: 'petMoodTick', sec: 600 }); await sleep(400);
  q = await pet(A);
  check('10분 안 놀아주면 기분 −30 (하트 1~2개 줄어듦)', q.mood === 90 - PG.PET_MOOD.decayPerMin * 10, String(q.mood));
  await dbg(A, { action: 'petMoodTick', sec: 36000 }); await sleep(400);
  q = await pet(A);
  check('아주 오래 놀아주지 않아도 하트 1개는 남음 (떠나지 않음)', q.mood === PG.PET_MOOD.floor && PG.moodHearts(q.mood) === 1, String(q.mood));
  check('배지 하트도 줄어듦', (await txt(A, '#pet-badge')).includes('❤️♡♡♡♡'));

  // P 키 / 배지로 펫 창
  const open0 = await vis(A, '#pet-panel');
  // 20단계: P 는 고급 단축키 → Tab 메뉴의 펫 탭 · 배지 클릭
  await A.keyboard.press('Tab'); await sleep(200);
  await A.click('#menu-tabs button[data-tab="pet"]'); await sleep(300);
  const openP = await vis(A, '#pet-panel');
  await A.keyboard.press('Escape'); await sleep(300);
  await A.click('#pet-badge'); await sleep(300);
  check('Tab 메뉴 펫 탭 · 배지로 펫 창 열기', !open0 && openP && await vis(A, '#pet-panel'));
  // 21단계: 생존 모드도 펫 집·여러 마리 (펫 마당 칸이 보임)
  check('생존 모드: 펫 마당 칸 (21단계부터 생존도)', !!(await A.evaluate(() => document.querySelector('#pet-panel .yard-head'))));
  await A.keyboard.press('Escape'); await sleep(200);

  // ── 저장 → 이어하기: 이름 · 경험치 · 기분 ──
  q = await pet(A);
  const ls = await A.evaluate(() => Object.fromEntries(Object.keys(localStorage).map(k => [k, localStorage.getItem(k)])));
  await send(A, 'saveAndExit', {}); await A.waitForFunction(() => window.__ev.savedExit.length > 0, null, { timeout: 8000 });
  await ctx.close(); await sleep(1500);
  const raw = fs.readFileSync(`${OUT}saves_a/${code}.save.json`, 'utf8');
  const save = JSON.parse(require('zlib').inflateRawSync(Buffer.from(raw.slice(3), 'base64')).toString('utf8'));
  const sp = save.players.find(p => p.name === '딸');
  check('저장: 펫 이름 · 경험치 · 기분', sp.petName === '몽실이' && sp.petXp === q.xp && sp.petMood === q.mood, JSON.stringify({ n: sp.petName, x: sp.petXp, m: sp.petMood }));
  const ctx2 = await browser.newContext({ viewport: { width: 1200, height: 760 } }); const P = await ctx2.newPage();
  P.on('pageerror', e => errors.push(e.message));
  await P.addInitScript((ls) => { for (const [k, v] of Object.entries(ls)) localStorage.setItem(k, v); }, ls);
  await P.goto(BASE + `?room=${code}&debug=1&quick=1`); await inGame(P); await sleep(1500);
  const q2 = await pet(P); const v2 = await view(P);
  check('이어하기: 이름 · 레벨 · 기분 · 어린이 그림 그대로', q2.name === '몽실이' && q2.lv === q.lv && q2.mood === q.mood && v2.key === 'pet_jelly_child' && v2.name === '몽실이', JSON.stringify({ q2, v2 }));

  // 성장 단계 한 장으로
  require('child_process').execFileSync('python3', ['-c', `
from PIL import Image, ImageDraw
import sys
fs = sys.argv[1:]
ims = [Image.open(f) for f in fs]
W = sum(i.width for i in ims) + 20 * (len(ims) + 1); H = max(i.height for i in ims) + 20
out = Image.new('RGB', (W, H), (250, 240, 246)); x = 20
for i in ims: out.paste(i, (x, 10)); x += i.width + 20
out = out.resize((W * 2, H * 2), Image.NEAREST); out.save('${OUT}pet_stages.png')
`, ...shots]);

  check('페이지 에러 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  console.log(fails ? `\n❌ ${fails}개 실패` : '\n✅ 모두 통과');
  await browser.close(); server.kill();
  process.exit(fails ? 1 : 0);
})().catch(async (e) => { console.error(e); global.__srv?.kill(); process.exit(1); });
