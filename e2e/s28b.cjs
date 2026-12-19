// 25단계 2부: 모험 스릴 — 거리 피해 · 쓰러지면 코인 절반 · 가방 줍기 · 다시 쓰러지면 사라짐 · 안개 · 위험도 ★ · 매복 · 사냥꾼 · 늪 · 화산 · 쉬움
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3171), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('s28');
const SAVES = OUT + 'saves_b';
fs.mkdirSync(OUT, { recursive: true });
fs.rmSync(SAVES, { recursive: true, force: true });
const ROOT = E2E.ROOT + '/server/dist/shared/src/data/';
const ADVM = require(ROOT + 'adventure.js');
const TH = require(ROOT + 'thrill.js');
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const clean = async (p) => { for (let i = 0; i < 12; i++) { const c = await p.$('#perk-later'); if (c && await c.isVisible()) { await c.click(); await sleep(150); } else break; } await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); }); await sleep(200); };
// 28단계: 입장 10초 무적은 피해 측정에 방해 → 끄기
const inGame = async (p) => { await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 }); await p.evaluate(() => window.__game.room.send('debug', { action: 'safeOff' })); };
const hook = (p) => p.evaluate(() => {
  window.__ti = null; window.__ev = [];
  const r = window.__game.room;
  r.onMessage('thrillInfo', (e) => (window.__ti = e));
  for (const t of ['bagDropped', 'bagPicked', 'ambush', 'hunterSpawn', 'hunterGone', 'hunterDown', 'fissure', 'advRevived']) r.onMessage(t, (e) => window.__ev.push({ t, e }));
});
const tinfo = async (p) => { await p.evaluate(() => (window.__ti = null)); await dbg(p, { action: 'thrillInfo' }); await p.waitForFunction(() => window.__ti, null, { timeout: 5000 }); return p.evaluate(() => window.__ti); };
const me = (p) => p.evaluate(() => { const r = window.__game.room; const m = r.state.players.get(r.sessionId); return { x: m.x, y: m.y, hp: m.hp, maxHp: m.maxHp, dead: m.dead, coins: r.state.coins, name: m.name }; });
const ev = (p, t) => p.evaluate((t) => window.__ev.filter(e => e.t === t), t);
const scene = (p, fn, arg) => p.evaluate(([fn, arg]) => new Function('g', 'arg', fn)(window.__game.game.scene.getScene('game'), arg), [fn, arg]);
const waitAlive = async (p) => { for (let i = 0; i < 40; i++) { const m = await me(p); if (!m.dead) return m; await sleep(300); } return me(p); };

(async () => {
  const server = spawn('node', ['server/dist/server/src/index.js'], { cwd: E2E.ROOT, env: { ...process.env, DEBUG_COMMANDS: '1', PORT: String(PORT), SAVE_DIR: SAVES }, stdio: ['ignore', 'ignore', 'inherit'] });
  for (let i = 0; i < 50; i++) { try { await fetch(BASE + 'health'); break; } catch { await sleep(200); } }
  const browser = await chromium.launch();
  const errors = [];
  try {
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
    const A = await ctx.newPage();
    A.on('pageerror', e => errors.push(e.message));
    await A.addInitScript(() => localStorage.setItem('coop-survival.tutorialDone', '1'));
    await A.goto(BASE + '?debug=1&quick=1&adv=1'); await inGame(A); await hook(A);
    await send(A, 'chooseClass', { cls: 'warrior' }); await sleep(500); await clean(A);
    const W = await A.evaluate(() => window.__game.room.state.mapWidth);
    const geo = ADVM.advGeometry(Math.round(W / 32));
    const dangerOf = (x, y) => ADVM.dangerAt(geo, x, y);
    // 마을 → 11시 끝 사이 위험도 d 인 자리 (AI 마을·보스 자리 피해서 살짝 옆으로)
    const at = (d, side = 0) => { const tx = 0.12 * geo.mapPx, ty = 0.2 * geo.mapPx; const x = geo.villageX + (tx - geo.villageX) * d + side, y = geo.villageY + (ty - geo.villageY) * d - side; return { x: Math.round(x), y: Math.round(y) }; };
    await dbg(A, { action: 'coins', n: 1000 });

    // ── 거리 피해 ──
    let m0 = await me(A);
    await dbg(A, { action: 'hurt', amount: 10 }); await sleep(300);
    let m1 = await me(A);
    const nearDmg = m0.hp - m1.hp;
    const far = { x: Math.round(0.03 * geo.mapPx), y: Math.round(0.15 * geo.mapPx) };
    await dbg(A, { action: 'tp', x: far.x, y: far.y }); await sleep(1500);
    m0 = await me(A);
    await dbg(A, { action: 'hurt', amount: 10 }); await sleep(300);
    m1 = await me(A);
    const farDmg = m0.hp - m1.hp;
    console.log('danger far', dangerOf(far.x, far.y).toFixed(2), 'near dmg', nearDmg, 'far dmg', farDmg, 'maxHp', m1.maxHp);
    check('마을 둘레는 피해 그대로', nearDmg >= 9 && nearDmg <= 11, `${nearDmg}`);
    check('먼 지역은 한 대에 최대 체력 25% 이상 (3~4대면 쓰러짐)', farDmg >= m1.maxHp * 0.24 && farDmg <= m1.maxHp * 0.36, `${farDmg}/${m1.maxHp}`);
    // 위험도 · 안개
    await sleep(500);
    const hudFar = await A.evaluate(() => ({ t: document.getElementById('danger-badge').textContent, cls: document.getElementById('danger-badge').className, hidden: document.getElementById('danger-badge').hidden }));
    const mistFar = await scene(A, 'return g.thrill.mist');
    check('화면 위 위험도 ★★★★★', !hudFar.hidden && hudFar.cls === 'danger-5' && hudFar.t.includes('★★★★★'), JSON.stringify(hudFar));
    check('먼 곳은 안개가 짙고 시야가 좁음', mistFar.alpha > 0.7 && mistFar.tiles < 8, JSON.stringify(mistFar));
    await A.screenshot({ path: OUT + 'thrill_far_mist.png' });

    // ── 쓰러지면 코인 절반 ──
    await dbg(A, { action: 'suicide' }); await sleep(600);
    let ti = await tinfo(A);
    const dropped = await ev(A, 'bagDropped');
    check('쓰러지면 코인 절반을 그 자리에', ti.coins === 500 && ti.bags.length === 1 && ti.bags[0].v === 500 && Math.hypot(ti.bags[0].x - m1.x, ti.bags[0].y - m1.y) < 4, JSON.stringify(ti.bags) + ' coins ' + ti.coins);
    check('알림 (떨어뜨림)', dropped.length === 1 && dropped[0].e.v === 500);
    const bagView = await scene(A, 'return g.thrill.bagCount');
    check('화면에 가방 + 지도에 💰', bagView === 1);
    await waitAlive(A);
    const home = await me(A);
    check('마을에서 부활', dangerOf(home.x, home.y) < 0.05, dangerOf(home.x, home.y).toFixed(3));
    // 가방 자리에 가서 스크린샷 → 줍기
    await dbg(A, { action: 'god' });
    await dbg(A, { action: 'tp', x: far.x + 90, y: far.y }); await sleep(1500);
    await A.screenshot({ path: OUT + 'thrill_bag.png' });
    await dbg(A, { action: 'tp', x: far.x, y: far.y }); await sleep(800);
    ti = await tinfo(A);
    check('다시 가서 주우면 코인 되찾음', ti.coins === 1000 && ti.bags.length === 0, `coins ${ti.coins}`);
    // 두 번 쓰러짐 → 앞 가방 사라짐
    await dbg(A, { action: 'god' });
    await dbg(A, { action: 'suicide' }); await sleep(500); await waitAlive(A);
    const mid = at(0.5, 300);
    await dbg(A, { action: 'tp', x: mid.x, y: mid.y }); await sleep(800);
    await dbg(A, { action: 'suicide' }); await sleep(500);
    ti = await tinfo(A);
    check('다시 쓰러지면 앞에 떨어뜨린 건 사라짐', ti.bags.length === 1 && ti.bags[0].v === 250 && ti.coins === 250 && Math.hypot(ti.bags[0].x - mid.x, ti.bags[0].y - mid.y) < 60, JSON.stringify(ti.bags) + ' coins ' + ti.coins);
    await waitAlive(A);
    // 저장 → 가방 유지 (저장 파일)
    await dbg(A, { action: 'saveNow' }); await sleep(800);
    const code = await A.evaluate(() => window.__game.room.roomId);
    const raw = fs.readFileSync(SAVES + '/' + code + '.save.json', 'utf8');
    const save = raw.startsWith('z1:') ? JSON.parse(require('zlib').inflateRawSync(Buffer.from(raw.slice(3), 'base64')).toString('utf8')) : JSON.parse(raw);
    check('떨어뜨린 가방은 저장됨', save && save.adventure && save.adventure.bags && save.adventure.bags.length === 1 && save.adventure.bags[0][3] === 250, JSON.stringify(save?.adventure?.bags));
    await dbg(A, { action: 'god' });

    // ── 매복 ──
    const fo = at(0.25, 400);
    await dbg(A, { action: 'tp', x: fo.x, y: fo.y }); await sleep(1200);
    await dbg(A, { action: 'thrillNow' }); await sleep(600);
    await dbg(A, { action: 'thrillNow' }); await sleep(700);
    ti = await tinfo(A);
    const amb = ti.ambushes[0];
    check('풀숲 매복 무리가 숨어 있음', ti.ambushes.length >= 1 && amb.n >= 2, JSON.stringify(ti.ambushes));
    if (amb) {
      const lurkViews = await scene(A, 'let n=0; g.monsters.forEach(v=>{ if (v.lurking) n++; }); return n');
      check('화면엔 몸 대신 흔들리는 풀숲', lurkViews >= amb.n, `${lurkViews}`);
      await dbg(A, { action: 'tp', x: amb.x + 200, y: amb.y }); await sleep(900);
      await A.screenshot({ path: OUT + 'thrill_ambush_bush.png' });
      await dbg(A, { action: 'tp', x: amb.x + 60, y: amb.y }); await sleep(900);
      const ae = await ev(A, 'ambush');
      ti = await tinfo(A);
      check('가까이 가면 한꺼번에 튀어나옴 (❗ 알림)', ae.length >= 1 && !ti.ambushes.some(a => a.g === amb.g), JSON.stringify(ae.map(a => a.e)));
      await A.screenshot({ path: OUT + 'thrill_ambush_pop.png' });
    }
    // ── 사냥꾼 ──
    const hz = at(0.45, -300);
    await dbg(A, { action: 'tp', x: hz.x, y: hz.y }); await sleep(800);
    await dbg(A, { action: 'thrillNow' }); await sleep(600);
    await dbg(A, { action: 'thrillNow' }); await sleep(800);
    const hs = await ev(A, 'hunterSpawn');
    ti = await tinfo(A);
    const hun = ti.hunters.find(h => h.id);
    check('지역에 사냥꾼 1마리 (알림)', hs.length >= 1 && !!hun, JSON.stringify(ti.hunters.filter(h => h.id || h.respawnIn)));
    if (hun) {
      await sleep(3000);
      const hv = await A.evaluate((id) => { const m = window.__game.room.state.monsters.get(id); const g = window.__game.game.scene.getScene('game'); const r = window.__game.room.state.players.get(window.__game.room.sessionId); return m ? { look: m.look, d: Math.hypot(m.x - r.x, m.y - r.y), hp: m.maxHp, view: !!g.monsters.get(id) } : null; }, hun.id);
      check('사냥꾼이 쫓아옴 (표시)', hv && hv.look === 'hunter' && hv.d < 700, JSON.stringify(hv));
      await A.screenshot({ path: OUT + 'thrill_hunter.png' });
      // 1800px 멀리 순간이동 → 들판 몬스터라면 사라질 거리지만 사냥꾼은 남음
      await dbg(A, { action: 'tp', x: hz.x + 1800, y: hz.y + 600 }); await sleep(2500);
      ti = await tinfo(A);
      check('멀리 가도 사라지지 않고 계속 쫓아옴', ti.hunters.some(h => h.id === hun.id));
      // 마을 안전 구역 → 포기
      await dbg(A, { action: 'tp', x: geo.villageX, y: geo.villageY + 60 }); await sleep(1500);
      ti = await tinfo(A);
      const hg = await ev(A, 'hunterGone');
      check('마을 안전 구역에 들어가면 포기', !ti.hunters.some(h => h.id === hun.id) && hg.length >= 1);
    }
    // ── 늪 ──
    let bog = null;
    const T = geo.mapTiles;
    for (let i = 0; i < 400000 && !bog; i++) {
      const tx = 20 + ((i * 7919) % (T - 40)), ty = 20 + ((i * 104729) % (T - 40));
      const p = { x: tx * 32 + 16, y: ty * 32 + 16 };
      const dd = dangerOf(p.x, p.y); if (dd < 0.55 || dd > 0.7) continue;
      if (TH.isBog(geo, tx, ty) && TH.isBog(geo, tx + 1, ty) && TH.isBog(geo, tx, ty + 1) && TH.isBog(geo, tx - 1, ty) && TH.isBog(geo, tx, ty - 1)) bog = { x: tx * 32 + 16, y: ty * 32 + 16 };
    }
    check('늪 지역에 진흙 칸이 있음', !!bog);
    if (bog) {
      await dbg(A, { action: 'tp', x: bog.x, y: bog.y }); await sleep(1500);
      const bogView = await scene(A, 'let n=0, imgs=0; g.children.list.forEach(o=>{ if (o.type==="TilemapLayer" && o.tileset && o.tileset[0] && o.tileset[0].name==="adv_bog") o.forEachTile(t=>{ if (t.index>=0) n++; }); if (o.type==="Image" && o.texture.key==="adv_bog") imgs++; }); return {n, imgs}');
      check('화면에 진흙 칸 (타일 층 하나로, 그림 따로 없음)', bogView.n > 3 && bogView.imgs === 0, JSON.stringify(bogView));
      await dbg(A, { action: 'god' }); // 무적 끄기
      const b0 = await me(A); await sleep(2100); const b1 = await me(A);
      await dbg(A, { action: 'god' });
      const lost = b0.hp - b1.hp;
      check('늪에 서 있으면 체력이 줄어듦 (초당 약 4.5%, 자연 회복 빼고)', lost >= b0.maxHp * 0.045 && lost <= b0.maxHp * 0.16, `${lost}/${b0.maxHp}`);
      await A.screenshot({ path: OUT + 'thrill_bog.png' });
    }
    // ── 화산 ──
    let vol = null;
    for (let i = 0; i < 400000 && !vol; i++) {
      const tx = 20 + ((i * 7919) % (T - 40)), ty = 20 + ((i * 104729) % (T - 40));
      const p = { x: tx * 32 + 16, y: ty * 32 + 16 };
      const dd = dangerOf(p.x, p.y); if (dd < 0.75 || dd > 0.85) continue;
      if (Math.abs(p.x - 0.5 * geo.mapPx) < 3000 && p.y < 0.25 * geo.mapPx) continue;
      if (TH.isVolcano(geo, p.x, p.y) && TH.isVolcano(geo, p.x + 300, p.y) && TH.isVolcano(geo, p.x - 300, p.y)) vol = p;
    }
    check('화산 지역 자리', !!vol);
    if (vol) {
      await A.evaluate(() => (window.__ev = []));
      await dbg(A, { action: 'tp', x: vol.x, y: vol.y }); await sleep(1200);
      await dbg(A, { action: 'thrillNow' }); await sleep(400);
      await dbg(A, { action: 'thrillNow' }); await sleep(500);
      const fz = await ev(A, 'fissure');
      check('화산: 바닥이 갈라짐 (빨간 예고 · 발밑 포함)', fz.length >= 1 && fz[0].e.spots.length >= 2 && fz[0].e.warnMs >= 1000, JSON.stringify(fz[0]?.e));
      await A.screenshot({ path: OUT + 'thrill_volcano_warn.png' });
      // 무적 끄고 발밑 균열에 서 있으면 맞음
      await dbg(A, { action: 'god' });
      const v0 = await me(A);
      await A.evaluate(() => (window.__ev = []));
      await dbg(A, { action: 'thrillNow' }); await sleep(1700);
      const v1 = await me(A);
      await dbg(A, { action: 'god' });
      check('예고 뒤 불기둥 (최대 체력 약 24%)', v0.hp - v1.hp >= v0.maxHp * 0.2, `${v0.hp - v1.hp}/${v0.maxHp}`);
      await A.screenshot({ path: OUT + 'thrill_volcano_burst.png' });
    }
    check('에러 없음 (보통)', errors.length === 0, errors.slice(0, 3).join(' | '));

    // ── 쉬움: 코인을 잃지 않고 피해 약하게 ──
    const E = await ctx.newPage();
    E.on('pageerror', e => errors.push(e.message));
    await E.goto(BASE + '?debug=1&quick=1&adv=1&diff=easy'); await inGame(E); await hook(E);
    await send(E, 'chooseClass', { cls: 'warrior' }); await sleep(500); await clean(E);
    const diffE = await E.evaluate(() => window.__game.room.state.difficulty);
    await dbg(E, { action: 'coins', n: 1000 });
    await dbg(E, { action: 'tp', x: far.x, y: far.y }); await sleep(1200);
    const e0 = await me(E); await dbg(E, { action: 'hurt', amount: 10 }); await sleep(300); const e1 = await me(E);
    check('쉬움: 먼 곳 피해가 약함 (보통의 절반 아래)', diffE === 'easy' && e0.hp - e1.hp < farDmg * 0.5, `${diffE} ${e0.hp - e1.hp} vs ${farDmg}`);
    await dbg(E, { action: 'suicide' }); await sleep(600);
    const te = await tinfo(E);
    check('쉬움: 쓰러져도 코인을 잃지 않음', te.coins === 1000 && te.bags.length === 0, `coins ${te.coins}`);
    const mistE = await scene(E, 'return g.thrill.mist');
    check('쉬움: 안개도 덜 짙음', mistE.tiles > mistFar.tiles, `${mistE.tiles.toFixed(1)} vs ${mistFar.tiles.toFixed(1)}`);
    check('에러 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  } catch (e) {
    console.log('❌ 예외', e); fails++;
  } finally {
    await browser.close();
    server.kill();
    console.log(fails === 0 ? 'ALL PASS' : `${fails} FAIL`);
  }
})();
