// 21단계 2부: 대시 (Shift (39단계부터 Space 도 대시) · 충전 · 직업별 · 무적 · 벽 · 전사 밀치기 · 능력 · 폰 버튼 · Space 공격 설정)
const E2E = require('./lib.cjs');
const { chromium, devices } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3140), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('s24');
fs.mkdirSync(OUT, { recursive: true });
fs.rmSync(OUT + 'saves_a', { recursive: true, force: true });
const D = E2E.ROOT + '/server/dist/shared/src/';
const DASH = require(D + 'data/dash.js');
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const clean = async (p) => { for (let i = 0; i < 12; i++) { const c = await p.$('#perk-later'); if (c && await c.isVisible()) { await c.click(); await sleep(150); } else break; } await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); }); await sleep(200); };
const inGame = async (p) => { await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 20000 }); await p.evaluate(() => window.__game.room.send('debug', { action: 'safeOff' })); };
const me = (p) => p.evaluate(() => { const r = window.__game.room; const q = r.state.players.get(r.sessionId); return { x: q.x, y: q.y, hp: q.hp, c: q.dashCharges, max: q.dashMax, fill: q.dashFill, cls: q.cls }; });
const mons = (p) => p.evaluate(() => { const out = []; window.__game.room.state.monsters.forEach((m, id) => out.push({ id, kind: m.kind, hp: m.hp, x: m.x, y: m.y })); return out; });
// 오른쪽으로 비어 있는 곳 찾기 (자원·건물 없음)
const openSpot = (p, len = 260) => p.evaluate((len) => {
  const s = window.__game.room.state; const obs = [];
  s.resources.forEach((n) => obs.push([n.x, n.y])); s.buildings.forEach((b) => obs.push([b.tx * 32 + 16, b.ty * 32 + 16]));
  const W = s.mapW ? s.mapW * 32 : 3000;
  for (let y = 400; y < W - 400; y += 48) for (let x = 400; x < W - 400 - len; x += 48) {
    if (obs.every(([ox, oy]) => !(ox > x - 70 && ox < x + len + 70 && Math.abs(oy - y) < 70))) return { x, y };
  }
  return null;
}, len);
// 55단계: 헤드리스 화면은 프레임이 느려 대시 입력 3틱이 0.3~0.8초에 걸쳐 서버에 감 → 고정 대기 대신 내 대시가 끝나고 서버가 마지막 입력까지 처리할 때까지 기다림
const settle = async (p, min = 300) => { await sleep(min); await p.waitForFunction(() => { const sc = window.__game.game.scene.getScene('game'); const r = window.__game.room; const q = r.state.players.get(r.sessionId); return sc.prediction && !sc.prediction.dashing && q.lastSeq >= sc.prediction.seq; }, null, { timeout: 4000, polling: 50 }).catch(() => {}); await sleep(150); return me(p); };
const face = async (p, key) => { await p.bringToFront(); await p.keyboard.down(key); await sleep(120); await p.keyboard.up(key); await sleep(250); };

(async () => {
  const server = spawn('node', ['server/dist/server/src/index.js'], { cwd: E2E.ROOT, env: { ...process.env, DEBUG_COMMANDS: '1', DAY_SECONDS: '900', NIGHT_SECONDS: '300', START_RESOURCES: '50', NO_NESTS: '1', PORT: String(PORT), SAVE_DIR: OUT + 'saves_a' }, stdio: ['ignore', 'ignore', 'inherit'] });
  for (let i = 0; i < 50; i++) { try { await fetch(BASE + 'health'); break; } catch { await sleep(200); } }
  const browser = await chromium.launch();
  const errors = [];
  try {
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 760 } }); const A = await ctx.newPage();
    A.on('pageerror', e => errors.push(e.message));
    await A.addInitScript(() => { localStorage.setItem('coop-survival.name', '전사'); });
    await A.goto(BASE + '?debug=1&quick=1');
    await inGame(A);
    await send(A, 'chooseClass', { cls: 'warrior' }); await sleep(400);
    await dbg(A, { action: 'god' }); await clean(A);
    await dbg(A, { action: 'nuke' });

    check('데이터(61단계): 모든 직업 2번 · 최대 2 (+바람걸음만 잠깐 1)', Object.values(DASH.DASH_CLASSES).every(c => c.charges === 2) && DASH.DASH.maxCharges === 2 && DASH.dashCharges('warrior', 5) === 2 + 5 && DASH.dashCharges('hunter') === 2);
    check('데이터: 무적 0.25초 (59단계) · 쿨타임 3초 · 채집가 거리 김', DASH.DASH.invulnMs === 250 && DASH.DASH.cooldownMs === 3000 && DASH.DASH_CLASSES.gatherer.distanceMul > 1);

    let s0 = await me(A);
    check('전사 대시 충전 2/2', s0.c === 2 && s0.max === 2, JSON.stringify(s0));
    const spot = await openSpot(A);
    await dbg(A, { action: 'tp', x: spot.x, y: spot.y }); await sleep(500);
    // 짧게 눌러 오른쪽을 보게 함 — 순간이동 직후 첫 입력이 씹히는 때가 있어, 정말 오른쪽을 보는지 확인하고 다시 누름
    for (let i = 0; i < 4; i++) {
      await face(A, 'd');
      if (await A.evaluate(() => window.__game.game.scene.getScene('game').localView.facing.x > 0.9)) break;
    }
    s0 = await me(A);
    await A.keyboard.press('Shift');
    let s1 = await settle(A);
    const dx = s1.x - s0.x;
    check('Shift: 바라보는 방향(오른쪽)으로 휙 (~110px)', dx > 90 && dx < 130 && Math.abs(s1.y - s0.y) < 4, `dx=${dx.toFixed(1)} dy=${(s1.y - s0.y).toFixed(1)}`);
    check('충전 하나 씀 (1/2)', s1.c === 1, JSON.stringify(s1));
    await A.keyboard.press('Shift');
    s1 = await settle(A);
    check('두 번째 대시 (0/2)', s1.c === 0, JSON.stringify(s1));
    await A.screenshot({ path: OUT + 'dash_dots_empty.png' });
    await A.keyboard.press('Shift');
    const s2 = await settle(A);
    check('충전 없으면 대시 안 됨', Math.abs(s2.x - s1.x) < 2, `${s2.x - s1.x}`);
    // 61단계: 2칸 — 쓰면 3초마다 한 칸씩 다시 참
    await sleep(500);
    const mid = await me(A);
    check('다시 차오르는 중 (dashFill 1~99)', mid.c <= 1 && mid.fill > 0 && mid.fill < 100, JSON.stringify(mid));
    let s3 = mid;
    for (let i = 0; i < 40 && s3.c < 2; i++) { await sleep(200); s3 = await me(A); }
    check('3초마다 한 칸 → 다시 2/2', s3.c === 2, JSON.stringify(s3));

    // ── 이동 중이면 이동 방향 (아래로 걸으며) ──
    await dbg(A, { action: 'tp', x: spot.x, y: spot.y }); await sleep(400);
    await face(A, 'w'); // 위를 바라보다가
    const d0 = await me(A);
    await A.keyboard.down('d'); await sleep(100);
    const d1 = await me(A);
    await A.keyboard.press('Shift'); await sleep(250);
    await A.keyboard.up('d'); await sleep(300);
    const d2 = await me(A);
    const walk = (d2.x - d1.x);
    check('이동 중: 바라보는 쪽(위)이 아니라 움직이는 방향(오른쪽)으로 대시', walk > 115 && Math.abs(d2.y - d0.y) < 4, `dx=${walk.toFixed(1)} dy=${(d2.y - d0.y).toFixed(1)}`);
    await sleep(3200);

    // ── 대시 중 무적 ──
    await dbg(A, { action: 'god' }); // 끄기
    await sleep(200);
    const h0 = await me(A);
    await face(A, 'a');
    await A.keyboard.press('Shift');
    await sleep(60);
    await dbg(A, { action: 'hurt', amount: 20 }); await sleep(250);
    const h1 = await me(A);
    check('대시 직후 0.2초 무적 (피해 없음)', h1.hp === h0.hp, `${h0.hp}→${h1.hp}`);
    await sleep(300);
    await dbg(A, { action: 'hurt', amount: 20 }); await sleep(250);
    const h2 = await me(A);
    check('무적 끝나면 피해 받음', h2.hp < h1.hp, `${h1.hp}→${h2.hp}`);
    await dbg(A, { action: 'god' });
    await sleep(3000);

    // ── 벽 통과 못 함 ──
    const ws = await openSpot(A, 320);
    await dbg(A, { action: 'tp', x: ws.x, y: ws.y }); await sleep(400);
    const wtx = Math.floor((ws.x + 70) / 32), wty = Math.floor(ws.y / 32);
    for (const dy of [-1, 0, 1]) await send(A, 'build', { kind: 'wood_wall', tx: wtx, ty: wty + dy });
    await sleep(300); await dbg(A, { action: 'finishBuilds' }); await sleep(500);
    await face(A, 'd');
    const w0 = await me(A);
    await A.keyboard.press('Shift');
    const w1 = await settle(A);
    check('대시로 벽 통과 못 함', w1.x < wtx * 32, `x ${w0.x.toFixed(0)}→${w1.x.toFixed(0)}, 벽 x=${wtx * 32}`);
    await sleep(3000);

    // ── 전사: 부딪친 적을 밀쳐냄 ──
    const ss = await openSpot(A, 260);
    await dbg(A, { action: 'tp', x: ss.x, y: ss.y }); await sleep(400);
    await face(A, 'd');
    await dbg(A, { action: 'spawn', kind: 'slime', dx: 70, dy: 0 }); await sleep(150);
    const m0 = (await mons(A))[0];
    const p0 = await me(A);
    await A.keyboard.press('Shift'); await sleep(350);
    const m1 = (await mons(A)).find((m) => m.id === m0?.id);
    const p1 = await me(A);
    check('전사 대시: 몬스터가 밀려남 (앞으로)', m0 && m1 && m1.x - m0.x > 40 && m1.x > p1.x, JSON.stringify({ m0, m1, p0 }));
    await dbg(A, { action: 'nuke' });

    // ── 능력: 대시 충전 +1 · 쿨타임 감소 ──
    await dbg(A, { action: 'setPerk', id: 'dash_more', n: 2 }); await sleep(300);
    const k1 = await me(A);
    check('61단계: 옛 능력 "한 번 더 휙"이 있어도 최대 2 그대로', k1.max === 2, JSON.stringify(k1));
    await sleep(6500);
    await dbg(A, { action: 'setPerk', id: 'dash_quick', n: 3 }); await sleep(200);
    await A.keyboard.press('Shift'); await sleep(300);
    const c0 = await me(A);
    await sleep(1900);
    const c1 = await me(A);
    check('능력 "재빠른 숨" 3단계: 쿨타임 약 1.65초', c0.c === c1.c - 1, JSON.stringify([c0, c1]));
    await A.screenshot({ path: OUT + 'dash_dots.png' });

    // ── Space 는 더 이상 공격 아님 (공격은 좌클릭) / 고급 설정에서 Space 공격 ──
    const swings = await A.evaluate(() => { window.__sw = 0; const r = window.__game.room; const o = r.send.bind(r); r.send = (t, m) => { if (t === 'attack') window.__sw++; return o(t, m); }; return 0; });
    await A.keyboard.down('Space'); await sleep(900); await A.keyboard.up('Space'); await sleep(200);
    const sw1 = await A.evaluate(() => window.__sw);
    check('Space 를 눌러도 공격하지 않음', sw1 === 0, `swings=${sw1}`);
    const ctx2 = await browser.newContext({ viewport: { width: 1200, height: 760 } }); const A2 = await ctx2.newPage();
    A2.on('pageerror', e => errors.push(e.message));
    await A2.addInitScript(() => { localStorage.setItem('coop-survival.settings', JSON.stringify({ advancedKeys: true, spaceAttack: true })); });
    await A2.goto(BASE + '?debug=1&quick=1'); await inGame(A2);
    await send(A2, 'chooseClass', { cls: 'warrior' }); await sleep(400); await dbg(A2, { action: 'god' }); await clean(A2);
    { const sp2 = await openSpot(A2, 300); await dbg(A2, { action: 'tp', x: sp2.x, y: sp2.y }); await sleep(400); }
    await A.close();
    await A2.bringToFront();
    await A2.evaluate(() => { window.__sw = 0; const r = window.__game.room; const o = r.send.bind(r); r.send = (t, m) => { if (t === 'attack') window.__sw++; return o(t, m); }; });
    await sleep(500);
    const r0 = await me(A2);
    await A2.keyboard.down('Space'); await sleep(900); await A2.keyboard.up('Space'); await sleep(200);
    const sw2 = await A2.evaluate(() => window.__sw);
    check('고급 단축키 + "Space 로 공격": Space = 공격', sw2 >= 1, `swings=${sw2}`);
    await face(A2, 'd');
    const r1 = await me(A2);
    await A2.keyboard.press('Shift');
    const r2 = await settle(A2);
    check('이때 대시는 Shift', Math.hypot(r2.x - r1.x, r2.y - r1.y) > 60, JSON.stringify([r1, r2]));
    // 설정 창에 선택지 보임
    const rowShown = await A2.evaluate(() => !document.getElementById('set-spaceattack-row').hidden);
    check('설정: 고급 단축키 켜면 "Space 로 공격" 선택 보임', rowShown);

    // ── 사냥꾼 2 · 유니콘 2 · 채집가 거리 김 ──
    for (const [cls, n, mul] of [['hunter', 2, 1], ['unicorn', 2, 1], ['gatherer', 2, 1.5], ['builder', 2, 1]]) {
      const c = await browser.newContext({ viewport: { width: 1000, height: 700 } }); const P = await c.newPage();
      P.on('pageerror', e => errors.push(e.message));
      await P.goto(BASE + '?debug=1&quick=1'); await inGame(P);
      await send(P, 'chooseClass', { cls }); await sleep(400); await dbg(P, { action: 'god' }); await clean(P);
      const q = await me(P);
      const sp = await openSpot(P, 300);
      await dbg(P, { action: 'tp', x: sp.x, y: sp.y }); await sleep(400);
      await face(P, 'd');
      const a0 = await me(P);
      await P.keyboard.press('Shift');
      const a1 = await settle(P);
      const dist = Math.hypot(a1.x - a0.x, a1.y - a0.y); // 35단계: 바라보는 방향이 가끔 안 바뀌어도 거리만 확인
      check(`${cls}: 충전 ${n}, 대시 거리 ×${mul}`, q.max === n && q.c === n && dist > 110 * mul * 0.82 && dist < 110 * mul * 1.2, `max=${q.max} c=${q.c} dist=${dist.toFixed(1)} ${JSON.stringify([sp, a0, a1])}`);
      if (cls === 'unicorn') {
        await P.keyboard.press('Shift'); await sleep(120);
        await P.screenshot({ path: OUT + 'unicorn_rainbow.png' });
        const a2 = await settle(P, 200);
        check('유니콘: 2번 연속 대시', a2.c === 0 && Math.hypot(a2.x - a1.x, a2.y - a1.y) > 80, JSON.stringify([a1, a2]));
      }
      await c.close();
    }

    // ── 폰: 대시 버튼 (조이스틱 방향) ──
    const pc = await browser.newContext({ ...devices['iPhone 13'] }); const M = await pc.newPage();
    M.on('pageerror', e => errors.push(e.message));
    await M.goto(BASE + '?debug=1&quick=1'); await inGame(M);
    await send(M, 'chooseClass', { cls: 'hunter' }); await sleep(400); await dbg(M, { action: 'god' }); await clean(M);
    const btnVis = await M.evaluate(() => { const b = document.getElementById('btn-dash'); const r = b.getBoundingClientRect(); return r.width > 0 && getComputedStyle(b).display !== 'none' ? { x: r.x, y: r.y, w: r.width } : null; });
    check('폰: 대시 버튼 보임', !!btnVis, JSON.stringify(btnVis));
    const dots = await M.evaluate(() => document.querySelectorAll('#btn-dash .dash-dots i.on').length);
    check('폰: 버튼에 충전 점 2개', dots === 2, `${dots}`);
    const msp = await openSpot(M, 300);
    await dbg(M, { action: 'tp', x: msp.x, y: msp.y }); await sleep(500);
    const b0 = await me(M);
    await M.tap('#btn-dash');
    const b1 = await settle(M);
    // 폰은 처음에 아래를 보고 있어 아래로 대시함 (빈자리는 가로로만 찾으므로 아래쪽 장애물에 조금 막힐 수 있음) → 충전을 쓰고 움직였는지만 확인
    check('폰: 대시 버튼으로 대시', Math.hypot(b1.x - b0.x, b1.y - b0.y) > 40 && b1.c === 1, JSON.stringify([b0, b1]));
    await M.screenshot({ path: OUT + 'phone_dash.png' });
    // 겹침 검사: 대시 버튼이 다른 버튼과 안 겹침
    const overlap = await M.evaluate(() => {
      const r = (id) => document.getElementById(id).getBoundingClientRect();
      const d = r('btn-dash');
      return ['btn-skill', 'btn-action', 'btn-interact', 'btn-build', 'btn-menu'].filter((id) => { const o = r(id); return !(d.right <= o.left || d.left >= o.right || d.bottom <= o.top || d.top >= o.bottom); });
    });
    check('폰: 대시 버튼이 다른 버튼과 안 겹침', overlap.length === 0, JSON.stringify(overlap));
    await pc.close();

    check('페이지 에러 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  } catch (e) { console.log('❌ 예외', e); fails++; }
  await browser.close(); server.kill();
  console.log(`fails=${fails}`); process.exit(fails ? 1 : 0);
})();
