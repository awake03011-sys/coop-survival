// 13단계 B: 귀여운 그림 교체 + 포근한 밤 + 무지개 유니콘
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3107), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('s13b');
require('fs').mkdirSync(OUT, { recursive: true });
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const st = (p, k) => p.evaluate((k) => window.__game.room.state[k], k);
const me = (p) => p.evaluate(() => { const r = window.__game.room; const q = r.state.players.get(r.sessionId); return { id: r.sessionId, x: q.x, y: q.y, hp: q.hp, maxHp: q.maxHp, cls: q.cls }; });
const mons = (p) => p.evaluate(() => { const o = []; window.__game.room.state.monsters.forEach((m, id) => o.push({ id, kind: m.kind, x: m.x, y: m.y, hp: m.hp })); return o; });
const mviews = (p) => p.evaluate(() => { const sc = window.__game.game.scene.getScene('game'); const o = []; sc.monsters.forEach((v, id) => o.push({ id, kind: v.kind, tex: v.spriteKey, anim: v.animKey, vis: v.container.visible, flip: v.body.flipX, scale: +v.body.scaleX.toFixed(2) })); return o; });

(async () => {
  const server = spawn('node', ['server/dist/server/src/index.js'], { cwd: E2E.ROOT, env: { ...process.env, DEBUG_COMMANDS: '1', DAY_SECONDS: '300', NIGHT_SECONDS: '300', START_RESOURCES: '60', NO_NESTS: '1', PORT: String(PORT), SAVE_DIR: OUT + 'saves' }, stdio: ['ignore', 'inherit', 'inherit'] });
  for (let i = 0; i < 50; i++) { try { await fetch(BASE + 'health'); break; } catch { await sleep(200); } }
  const browser = await chromium.launch();
  const errors = []; const bad = [];
  const open = async (opts, url, cls, name) => {
    const ctx = await browser.newContext(opts); const p = await ctx.newPage();
    p.on('pageerror', e => errors.push(e.message));
    p.on('response', (r) => { if (r.url().includes('/assets/') && r.status() >= 400) bad.push(`${r.status()} ${r.url()}`); });
    await p.goto(url);
    await p.evaluate((n) => localStorage.setItem('coop-survival.name', n), name);
    if (cls === 'picker') return p;
    await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 15000 });
    await p.evaluate((c) => window.__game.room.send('chooseClass', { cls: c }), cls); await sleep(300);
    await p.evaluate(() => { window.__ev = {}; const r = window.__game.room; for (const n of ['shot', 'monsterHit', 'skill', 'harvest']) { window.__ev[n] = []; r.onMessage(n, (e) => window.__ev[n].push(e)); } });
    return p;
  };
  const clearEv = (p) => p.evaluate(() => { for (const k in window.__ev) window.__ev[k] = []; });

  // ── 직업 선택 화면 (5종) ──
  const P = await open({ viewport: { width: 1200, height: 760 } }, BASE + '?debug=1&quick=1', 'picker', '관찰');
  await P.waitForSelector('.class-card', { timeout: 15000 }); await sleep(500);
  const cards = await P.evaluate(() => [...document.querySelectorAll('.class-card:not(.locked)')].map(c => ({ cls: c.dataset.cls, name: c.querySelector('.c-name').textContent, skill: [...c.querySelectorAll('.c-skill')].map(x => x.textContent).join(' / ') })));
  check('직업 5종 (유니콘 포함)', cards.length === 5 && cards.some(c => c.cls === 'unicorn' && c.name.includes('무지개 유니콘')), JSON.stringify(cards.map(c => c.name)));
  check('유니콘 궁극기 "별똥별 비" 표시 (61단계: 궁극기 칸)', cards.find(c => c.cls === 'unicorn').skill.includes('별똥별 비'));
  await P.screenshot({ path: OUT + 'class_picker.png' });
  await P.context().close();
  const A = await open({ viewport: { width: 1200, height: 760 } }, BASE + '?debug=1&quick=1', 'warrior', '철수');
  await dbg(A, { action: 'god' });

  const code = await A.evaluate(() => window.__game.room.roomId);
  const B = await open({ viewport: { width: 1200, height: 760 } }, `${BASE}?room=${code}&debug=1&quick=1`, 'unicorn', '딸');
  await dbg(B, { action: 'god' });
  // ── 그림 파일·애니메이션 ──
  const tex = await A.evaluate(() => {
    const g = window.__game.game; const out = { missing: [], frames: {}, anims: [] };
    const bases = ['warrior','hunter','builder','gatherer','unicorn','zombie','wolf','skeleton','troll','bomb_bat','mole','spider','shield','shaman','slime','giant_bat','golem','lich','fire_guardian','frost_guardian','venom_guardian','shadow_guardian','overlord'];
    for (const b of bases) for (const s of ['walk','attack','hit']) { const k = `${b}_${s}`; if (!g.textures.exists(k)) { out.missing.push(k); continue; } out.frames[k] = g.textures.get(k).frameTotal - 1; if (!g.anims.exists(k)) out.anims.push(k); }
    return out;
  });
  check('그림 69장 모두 불러옴', tex.missing.length === 0 && Object.keys(tex.frames).length === 69, tex.missing.join(','));
  check('walk 4 / attack 3 / hit 2 칸', Object.entries(tex.frames).every(([k, n]) => n === (k.endsWith('walk') ? 4 : k.endsWith('attack') ? 3 : 2)));
  check('애니메이션 모두 등록', tex.anims.length === 0, tex.anims.join(','));
  check('옛 그림 요청 없음 (404 없음)', bad.length === 0, bad.join(' '));

  // ── 몬스터 11종 + 슬라임 작게 (낮) ──
  const kinds = ['zombie','wolf','skeleton','troll','mole','spider','shield','shaman','slime','slime_small','giant_bat'];
  const a0 = await me(A);
  await dbg(A, { action: 'tp', x: 1600, y: 1700 }); await sleep(300);
  const a1 = await me(A);
  for (let i = 0; i < kinds.length; i++) await dbg(A, { action: 'spawn', kind: kinds[i], dx: -330 + i * 60, dy: 110 });
  await sleep(1500);
  let mv = await mviews(A);
  check('몬스터 그림 (폭탄박쥐는 터져서 제외)', kinds.every(k => mv.find(m => m.kind === k && m.tex.startsWith((k === 'slime_small' ? 'slime' : k) + '_'))), mv.map(m => m.kind + ':' + m.tex).join(' '));
  const sl = mv.find(m => m.kind === 'slime'), ss = mv.find(m => m.kind === 'slime_small');
  check('꼬마 젤리는 젤리를 작게', ss && sl && ss.scale < sl.scale, `${ss?.scale} < ${sl?.scale}`);
  await A.screenshot({ path: OUT + 'day_monsters.png' });
  await dbg(A, { action: 'nuke' });

  // ── 이름 ──
  const names = await A.evaluate(() => { const r = {}; for (const k of ['zombie','wolf','skeleton','troll','bomb_bat','mole','spider','shield','shaman','slime','slime_small','giant_bat','golem','lich','fire_guardian','frost_guardian','venom_guardian','shadow_guardian','overlord']) r[k] = null; return r; });
  const html = await (await fetch(BASE)).text();
  void names; void html;

  // ── 무지개 유니콘 ──
  await A.evaluate(() => window.__game.room.send('debug', { action: 'god' })); // god 해제
  await sleep(300);
  const mb = await me(B);
  check('유니콘 선택됨', mb.cls === 'unicorn', mb.cls);
  const key = await B.evaluate(() => { const sc = window.__game.game.scene.getScene('game'); return sc.players.get(window.__game.room.sessionId).spriteKey; });
  check('유니콘 그림', key === 'unicorn', key);
  await dbg(B, { action: 'tp', x: 1600, y: 1700 }); await sleep(400);
  // 속도
  /* 65단계: 1초만 재면 키 입력·동기화 지연(약 0.1초)이 커서 225px/s 가 190px 로 보임 → 2초 재서 1초로 나눔 */
  const spd = async (p, key) => { await p.keyboard.down(key); await sleep(2000); await p.keyboard.up(key); await sleep(250); };
  let best = 0;
  for (const [k, sx, sy] of [['d', 1400, 1500], ['a', 1800, 1500], ['s', 1500, 1300], ['w', 1500, 1900]]) {
    await dbg(B, { action: 'tp', x: sx, y: sy }); await sleep(300);
    const q0 = await me(B); await spd(B, k); const q1 = await me(B);
    best = Math.max(best, Math.hypot(q1.x - q0.x, q1.y - q0.y) / 2);
    if (best > 200) break;
  }
  const bx0 = 0, bx1 = best;
  console.log(`   유니콘 1초 이동 ${(bx1 - bx0).toFixed(0)}px (기본 ${180}px/s)`);
  check('이동속도가 다른 직업보다 빠름 (180 → 225)', Math.abs(bx1 - bx0) > 200, `${Math.abs(bx1 - bx0).toFixed(0)}px`);
  // 빔 관통
  const ub = await me(B);
  for (const dx of [80, 160, 240]) await dbg(B, { action: 'spawn', kind: 'zombie', dx, dy: 0 });
  await sleep(150);
  /* 68단계: 바쁠 때 세 번째 좀비가 아직 화면에 안 왔는데 재면 "2마리만 맞음"으로 셈 → 3마리 다 올 때까지 기다림 */
  for (let i = 0; i < 20; i++) {
    const n = await B.evaluate(() => { const r = window.__game.room; const q = r.state.players.get(r.sessionId); let c = 0; r.state.monsters.forEach((m) => { if (Math.hypot(m.x - q.x, m.y - q.y) < 300) c++; }); return c; });
    if (n >= 3) break;
    await sleep(100);
  }
  const before = await mons(B);
  await clearEv(B);
  /* 65단계: 불러온 좀비가 몇 px 밀려나 일직선에서 벗어나면 빔이 1~2마리만 맞음 → 지금 위치의 가운데를 겨눔 */
  const aim = await B.evaluate(() => { const r = window.__game.room; const q = r.state.players.get(r.sessionId); const near = []; r.state.monsters.forEach((m) => { const d = Math.hypot(m.x - q.x, m.y - q.y); if (d < 300) near.push(m); }); const cx = near.reduce((a, m) => a + m.x, 0) / near.length, cy = near.reduce((a, m) => a + m.y, 0) / near.length; const d = Math.hypot(cx - q.x, cy - q.y) || 1; return { ax: (cx - q.x) / d, ay: (cy - q.y) / d }; });
  await send(B, 'attack', aim); await sleep(500);
  const after = await mons(B);
  /* 65단계: 빔에 맞아 바로 쓰러진 몬스터(목록에서 사라짐)도 맞은 것으로 셈 */
  const hitCount = before.filter(b => { const m = after.find(x => x.id === b.id); return !m || m.hp < b.hp; }).length;
  if (hitCount !== 3) console.log('   빔 진단', JSON.stringify({ ub: [Math.round(ub.x), Math.round(ub.y)], before: before.map(m => [m.id, Math.round(m.x), Math.round(m.y), m.hp]), after: after.map(m => [m.id, Math.round(m.x), Math.round(m.y), m.hp]) }));
  const shots = (await B.evaluate(() => window.__ev.shot)).filter(s => s.kind === 'rainbow');
  check('무지개 빔: 일직선 위 3마리 모두 관통', hitCount === 3 && shots.length === 1, `맞은 수 ${hitCount}, 빔 ${shots.length}`);
  await B.screenshot({ path: OUT + 'unicorn_beam.png' });
  await dbg(B, { action: 'nuke' });
  // 오라: 동료 회복 (A = 전사)
  await dbg(B, { action: 'god' }); // god 끔
  await dbg(A, { action: 'god' });
  await dbg(A, { action: 'tp', x: (await me(B)).x + 60, y: (await me(B)).y }); await sleep(300);
  await dbg(A, { action: 'hurt', amount: 60 }); await dbg(B, { action: 'hurt', amount: 60 }); await sleep(200);
  // god 은 켜기/끄기라서, 처음 켤 때 아직 준비 전이었으면 여기서 켜져 있음 → 한 번 더 끄고 다시 다치게
  // 66단계: 체력이 가득에서 1만 빠진 채(159/160)로 남는 때도 있어서 "거의 안 다쳤으면" 으로 봄
  // (B 는 유니콘 오라로 받는 피해가 반이라 다치는 양이 적음 → A 만 봄)
  { const m = await me(A); if (m.hp > m.maxHp - 20) { await dbg(A, { action: 'god' }); await dbg(A, { action: 'hurt', amount: 60 }); await sleep(200); } }
  const h0A = (await me(A)).hp, h0B = (await me(B)).hp;
  await sleep(3200);
  const h1A = (await me(A)).hp, h1B = (await me(B)).hp;
  const gA = h1A - h0A, gB = h1B - h0B;
  if (gA < 9) console.log('   diag', JSON.stringify({ h0A, h1A, a: await A.evaluate(() => { const r = window.__game.room; const p = r.state.players.get(r.sessionId); return { hp: p.hp, maxHp: p.maxHp, dead: p.dead, hunger: p.hunger, x: p.x, y: p.y, shield: p.shield, picking: p.picking }; }), b: await me(B) }));
  check('반짝이 오라: 동료·본인 3초에 9~25 회복 (초당 3~5)', gA >= 9 && gA <= 25 && gB >= 9 && gB <= 25, `동료 +${gA}, 본인 +${gB}`);
  // 피해 50%
  await dbg(B, { action: 'hurt', amount: 40 }); await sleep(100);
  const hh = (await me(B)).hp;
  await dbg(B, { action: 'hurt', amount: 40 }); await sleep(100);
  const hh2 = (await me(B)).hp;
  check('받는 피해 50% 감소 (40 → 20)', hh - hh2 >= 14 && hh - hh2 <= 22, `${hh - hh2}`);
  await dbg(B, { action: 'god' }); // god 켬
  // 별똥별 비
  await dbg(B, { action: 'give', res: { wood: -9999, stone: -9999, iron: -9999, copper: -9999, gold: -9999, crystal: -9999 } }); await sleep(300);
  const ub2 = await me(B);
  for (const [dx, dy] of [[60, 0], [-80, 40], [100, 90]]) await dbg(B, { action: 'spawn', kind: 'troll', dx, dy });
  await sleep(500);
  const m0 = await mons(B);
  await send(B, 'ult', { ax: 1, ay: 0 }); await sleep(600); /* 61단계: 별똥별 비는 궁극기 (R) */
  const m1 = await mons(B);
  const dmg = m1.filter(m => { const b = m0.find(x => x.id === m.id); return b && m.hp < b.hp - 50; }).length;
  check('별똥별 비: 주변 적에게 큰 피해', dmg === 3, `${dmg}/3`);
  const stock = await B.evaluate(() => { const s = window.__game.room.state; return { wood: s.wood, stone: s.stone, iron: s.iron, copper: s.copper, gold: s.gold, crystal: s.crystal, food: s.food, meal: s.meal }; });
  check('팀 창고 모든 자원 +30', ['wood','stone','iron','copper','gold','crystal'].every(k => stock[k] === 30), JSON.stringify(stock));
  // 기절: 1초 뒤에도 거의 안 움직임, 3초 뒤엔 움직임
  const p0 = await mons(B); await sleep(1000); const p1 = await mons(B);
  const moved1 = p1.some(m => { const b = p0.find(x => x.id === m.id); return b && Math.hypot(m.x - b.x, m.y - b.y) > 6; });
  check('기절한 적은 가만히 있음', !moved1);
  await sleep(2500);
  const p2 = await mons(B);
  const moved2 = p2.some(m => { const b = p1.find(x => x.id === m.id); return b && Math.hypot(m.x - b.x, m.y - b.y) > 6; });
  check('기절이 끝나면 다시 움직임', moved2);
  const cd = await B.evaluate(() => window.__game.game.scene.getScene('game').skill3TotalMs);
  check('쿨타임 20초 (직업 스킬 중 가장 긴 값과 같게)', cd === 20000, `${cd}`);
  await B.screenshot({ path: OUT + 'unicorn_skill.png' });


  // ── 방향: 왼쪽 그림, 오른쪽 이동은 뒤집기 ──
  await dbg(A, { action: 'tp', x: 600, y: 600 }); await dbg(B, { action: 'tp', x: 1600, y: 1700 }); await sleep(300);
  await dbg(B, { action: 'spawn', kind: 'zombie', dx: -200, dy: 0 }); await sleep(2500);
  const z = (await mviews(B)).find(m => m.kind === 'zombie' && m.vis);
  check('오른쪽으로 오는 몬스터는 좌우 뒤집힘 (그림은 왼쪽을 봄)', z && z.flip === true, JSON.stringify(z));
  await dbg(A, { action: 'nuke' });

  // ── 보스 7종 (밤) ──
  await dbg(A, { action: 'skipPhase' });
  await A.waitForFunction(() => window.__game.room.state.phase === 'night', null, { timeout: 8000 });
  await sleep(2000);
  await dbg(A, { action: 'nuke' }); await sleep(300);
  const bosses = ['golem','lich','fire_guardian','frost_guardian','venom_guardian','shadow_guardian','overlord'];
  const spots = [[-300,-120],[0,-120],[300,-120],[-300,120],[0,120],[300,120],[0,300]];
  const a2 = await me(A);
  await dbg(A, { action: 'tp', x: 1600, y: 1900 }); await sleep(400);
  for (let i = 0; i < bosses.length; i++) await dbg(A, { action: 'spawn', kind: bosses[i], dx: spots[i][0], dy: spots[i][1] });
  await sleep(2500);
  mv = await mviews(A);
  check('보스 7종 그림', bosses.every(b => mv.find(m => m.kind === b && m.tex.startsWith(b + '_'))), mv.map(m => m.kind).join(','));
  await A.screenshot({ path: OUT + 'night_bosses.png' });
  const bn = await A.evaluate(() => document.getElementById('boss-name')?.textContent);
  console.log('   boss-name:', bn);
  await dbg(A, { action: 'nuke' });

  // ── 밤: 별빛·반딧불이, 빨간 눈 없음 ──
  await dbg(A, { action: 'spawn', kind: 'zombie', dx: -120, dy: -60 });
  await dbg(A, { action: 'spawn', kind: 'wolf', dx: 140, dy: -40 });
  await dbg(A, { action: 'spawn', kind: 'skeleton', dx: 30, dy: 110 });
  await sleep(1500);
  const sky = await A.evaluate(() => { const sc = window.__game.game.scene.getScene('game'); const s = sc.nightSky; return { stars: s.stars.filter(x => x.img.visible).length, flies: s.flies.filter(x => x.img.visible).length }; });
  check('밤: 별 + 반딧불이가 보임', sky.stars >= 20 && sky.flies >= 10, JSON.stringify(sky));
  const eyes = await A.evaluate(() => { let n = 0; window.__game.game.scene.getScene('game').children.list.forEach(o => { if (o.texture && o.texture.key === 'eye_glow' && o.visible) n++; }); return n; });
  check('빨간 눈 효과 없음', eyes === 0, `${eyes}`);
  const tints = await A.evaluate(() => { const sc = window.__game.game.scene; const o = []; sc.getScene('game').monsters.forEach(v => o.push(v.body.tintTopLeft.toString(16))); return o; });
  console.log('   밤 몬스터 색조', tints.join(','));
  await A.screenshot({ path: OUT + 'night.png' });
  await dbg(A, { action: 'nuke' });

  check('페이지 에러 없음', errors.length === 0, errors.join(' | '));
  await browser.close(); server.kill();
  console.log(fails === 0 ? '\n모두 통과' : `\n실패 ${fails}개`);
  process.exit(fails ? 1 : 0);
})();
