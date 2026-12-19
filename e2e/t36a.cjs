// 36단계 9: 배치도 원하는 곳에 놓기 — 유령 건물이 마우스를 따라다님 · R 돌리기 · Esc 취소 · 클릭으로 놓기
//           놓을 수 없는 칸은 회색 + 그 건물만 건너뜀 · K 창 "위치 옮기기" · 폰은 ↻/✓/✕ 버튼
const E2E = require('./lib.cjs');
const { chromium, devices } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3361), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('s36');
const D = E2E.ROOT + '/server/dist/shared/src/data/';
const BP = require(D + 'blueprints.js');
const BL = require(D + 'buildings.js');
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const clean = async (p) => { for (let i = 0; i < 12; i++) { const c = await p.$('#perk-later'); if (c && await c.isVisible()) { await c.click(); await sleep(150); } else break; } await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); }); await sleep(200); };
const inGame = async (p) => { await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 }); await p.evaluate(() => { const r = window.__game.room; r.send('debug', { action: 'safeOff' }); r.send('debug', { action: 'botsOwned', n: 3 }); r.send('debug', { action: 'botUnlock' }); }); await sleep(700); await p.evaluate(() => { const e = document.getElementById('bot-roles'); if (e) e.hidden = true; }); };
const queue = (p) => p.evaluate(() => JSON.parse(window.__game.room.state.bots.queue || '[]'));
const place = (p) => p.evaluate(() => { const g = window.__game.game.scene.getScene('game'); const pl = g.bpPlace; if (!pl) return null; const imgs = g.bpPlaceImgs.filter(i => i.visible); return { name: pl.name, u: pl.u ?? null, r: pl.r, tile: pl.tile, at: g.bpPlaceAnchor(), n: imgs.length, grey: imgs.filter(i => i.tintTopLeft === 0x6e6e6e).length, pos: imgs.map(i => [Math.round(i.x), Math.round(i.y)]) }; });
const bar = (p) => p.evaluate(() => { const b = document.getElementById('bp-place-bar'); return b && !b.hidden ? { name: b.querySelector('.bpp-name').textContent, tip: b.querySelector('.bpp-tip').textContent, btns: [...b.querySelectorAll('button')].map(x => x.textContent) } : null; });
/** 월드 좌표 → 화면 좌표 */
const toScreen = (p, wx, wy) => p.evaluate(([wx, wy]) => { const g = window.__game.game.scene.getScene('game'); const cam = g.cameras.main; const r = g.game.canvas.getBoundingClientRect(); const k = r.width / g.scale.width; return { x: r.left + (wx - cam.worldView.x) * cam.zoom * k, y: r.top + (wy - cam.worldView.y) * cam.zoom * k }; }, [wx, wy]);
const me = (p) => p.evaluate(() => { const r = window.__game.room; const q = r.state.players.get(r.sessionId); return { x: q.x, y: q.y }; });
const T = 32;
/** 서버와 같은 계산 (공용 함수) */
const expectTiles = (parts, at) => parts.map(pp => BP.placedPartTile(pp, BL.BUILDINGS[pp.kind].size ?? 1, at.tx, at.ty, at.r));

(async () => {
  // ── 공용 계산: 돌림 ──
  const one = { dx: 2, dy: 1 };
  const rs = [0, 1, 2, 3].map(r => BP.placedPartTile(one, 1, 10, 10, r));
  check('돌림 0·90·180·270 (1칸)', JSON.stringify(rs) === JSON.stringify([{ tx: 12, ty: 11 }, { tx: 9, ty: 12 }, { tx: 8, ty: 9 }, { tx: 11, ty: 8 }]), JSON.stringify(rs));
  const big = [0, 1, 2, 3].map(r => BP.placedPartTile({ dx: 0, dy: 0 }, 2, 0, 0, r));
  check('2칸 건물도 돌리면 같은 자리를 차지', JSON.stringify(big) === JSON.stringify([{ tx: 0, ty: 0 }, { tx: -1, ty: 0 }, { tx: -1, ty: -1 }, { tx: 0, ty: -1 }]), JSON.stringify(big));
  check('네 번 돌리면 제자리', JSON.stringify(BP.placedPartTile(one, 1, 3, 4, 4)) === JSON.stringify(BP.placedPartTile(one, 1, 3, 4, 0)));

  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1' });
  const browser = await chromium.launch();
  const errors = [];
  try {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 } });
    const A = await ctx.newPage();
    A.on('pageerror', e => errors.push(e.message));
    await A.addInitScript(() => localStorage.setItem('coop-survival.tutorialDone', '1'));
    await A.goto(BASE + '?debug=1&quick=1'); await inGame(A);
    await send(A, 'chooseClass', { cls: 'warrior' }); await sleep(500); await clean(A);
    await dbg(A, { action: 'god' });
    await dbg(A, { action: 'coins', n: 999 }); await sleep(300);
    const parts = BP.BLUEPRINTS.basic_line.parts;

    // ── 카드 누르기 → 창 닫히고 유령 건물 전체가 따라다님 ──
    await A.keyboard.press('k'); await sleep(500);
    await A.click('#bp-panel .bp-card[data-bp="basic_line"] .bp-buy'); await sleep(400);
    const panelHidden = await A.evaluate(() => document.getElementById('bp-panel').hidden);
    let pl = await place(A);
    check('배치도를 누르면 창이 닫히고 놓기 시작', panelHidden && !!pl, JSON.stringify(pl && { n: pl.n, name: pl.name }));
    check('유령 건물 전체 (건물 수만큼)', pl && pl.n === parts.length, `${pl?.n}/${parts.length}`);
    let b = await bar(A);
    check('아래 막대: ↻ 돌리기 · ✓ 여기에 놓기 · ✕ 취소', !!b && b.btns.some(t => t.includes('돌리기')) && b.btns.some(t => t.includes('여기에 놓기')) && b.btns.some(t => t.includes('취소')), JSON.stringify(b));
    check('아직 대기열·코인 그대로', (await queue(A)).length === 0 && (await A.evaluate(() => window.__game.room.state.coins)) === 999);

    // 마우스를 움직이면 따라옴 (가리킨 칸 = 모양 가운데)
    const m0 = await me(A);
    const target = { tx: Math.floor(m0.x / T) + 4, ty: Math.floor(m0.y / T) - 3 };
    let sp = await toScreen(A, (target.tx + 0.5) * T, (target.ty + 0.5) * T);
    await A.mouse.move(sp.x, sp.y); await sleep(250);
    pl = await place(A);
    check('마우스를 따라다님', pl.tile.tx === target.tx && pl.tile.ty === target.ty, JSON.stringify(pl.tile) + ' 목표 ' + JSON.stringify(target) + ' 화면 ' + JSON.stringify(sp) + ' ' + await A.evaluate(() => { const g = window.__game.game.scene.getScene('game'); const p = g.input.activePointer; const c = g.cameras.main; return JSON.stringify({ wx: p.worldX, wy: p.worldY, mt: g.mouseTile, ma: g.mouseActive, wv: [c.worldView.x, c.worldView.y], z: c.zoom }); }));
    let exp = expectTiles(parts, pl.at).map(t => t);
    const posOk = (pl, at) => { const e = parts.map((pp, i) => { const s = (BL.BUILDINGS[pp.kind].size ?? 1) * T; const t = expectTiles(parts, at)[i]; return [Math.round(t.tx * T + s / 2), Math.round(t.ty * T + s / 2)]; }); return JSON.stringify(e) === JSON.stringify(pl.pos); };
    check('유령 건물 자리 = 서버 계산과 같음', posOk(pl, pl.at));
    await A.screenshot({ path: OUT + 'bp_place_follow.png' });
    // R = 돌리기
    await A.keyboard.press('r'); await sleep(250);
    const pl1 = await place(A);
    check('R 로 돌리기 (90°)', pl1.r === 1 && posOk(pl1, pl1.at) && JSON.stringify(pl1.pos) !== JSON.stringify(pl.pos), `r=${pl1.r}`);
    const nightReady = await A.evaluate(() => window.__game.room.state.players.get(window.__game.room.sessionId).ready ?? false);
    check('놓는 동안 R 은 다른 일 안 함', !nightReady);
    await A.screenshot({ path: OUT + 'bp_place_rotated.png' });
    // Esc = 취소
    await A.keyboard.press('Escape'); await sleep(300);
    check('Esc 로 취소 (대기열·코인 그대로)', !(await place(A)) && !(await bar(A)) && (await queue(A)).length === 0 && (await A.evaluate(() => window.__game.room.state.coins)) === 999);

    // ── 다시: 돌려서 클릭으로 놓기 ──
    await A.keyboard.press('k'); await sleep(400);
    await A.click('#bp-panel .bp-card[data-bp="basic_line"] .bp-buy'); await sleep(300);
    sp = await toScreen(A, (target.tx + 0.5) * T, (target.ty + 0.5) * T);
    await A.mouse.move(sp.x, sp.y); await sleep(200);
    await A.keyboard.press('r'); await sleep(150); await A.keyboard.press('r'); await sleep(200);
    const pl2 = await place(A);
    await A.mouse.click(sp.x, sp.y); await sleep(600);
    let q = await queue(A);
    check('클릭하면 그 자리에 놓임 (자리·돌림 저장)', q.length === 1 && q[0].ax === pl2.at.tx && q[0].ay === pl2.at.ty && q[0].r === 2, JSON.stringify(q.map(e => ({ ax: e.ax, ay: e.ay, r: e.r }))) + ' vs ' + JSON.stringify(pl2.at));
    check('코인 빠짐', (await A.evaluate(() => window.__game.room.state.coins)) === 999 - BP.BLUEPRINTS.basic_line.price);
    const ghostPos = await A.evaluate(() => window.__game.game.scene.getScene('game').bpGhosts.filter(g => g.visible).map(g => [Math.round(g.x), Math.round(g.y)]));
    check('놓은 자리에 유령 건물 (돌린 모양)', posOk({ pos: ghostPos }, pl2.at), `${ghostPos.length}`);

    // ── 맵 가장자리: 회색 칸 + 그 건물만 건너뜀 ──
    await A.keyboard.press('k'); await sleep(400);
    await A.click('#bp-panel .bp-card[data-bp="ring_wall"] .bp-buy'); await sleep(300);
    await A.evaluate(() => { const g = window.__game.game.scene.getScene('game'); g.mouseActive = false; g.bpPlace.tile = { tx: 1, ty: 1 }; });
    await sleep(250);
    const pe = await place(A);
    const ring = BP.BLUEPRINTS.ring_wall.parts;
    const expGrey = expectTiles(ring, pe.at).filter(t => t.tx < 0 || t.ty < 0).length;
    check('맵 밖 칸은 회색', pe.grey > 0 && pe.grey === expGrey, `${pe.grey}/${expGrey}`);
    b = await bar(A);
    check('막대에 "회색 N개는 건너뛰어요"', b.tip.includes(`회색 ${expGrey}개`), b.tip);
    await A.screenshot({ path: OUT + 'bp_place_grey.png' });
    await A.click('#bp-place-bar [data-bpp="ok"]'); await sleep(600);
    q = await queue(A);
    const ringJob = q.find(e => e.id === 'ring_wall');
    const skipped = ringJob ? [...ringJob.d].filter(c => c === '2').length : -1;
    check('회색 건물만 건너뜀 (나머지는 지을 차례)', skipped === expGrey && ringJob.d.includes('0'), ringJob?.d);

    // ── K 창 "위치 옮기기" ──
    await A.keyboard.press('k'); await sleep(500);
    const relBtns = await A.$$eval('#bp-panel .bp-row .bp-relocate', bs => bs.map(x => x.textContent));
    check('대기열마다 📍 위치 옮기기', relBtns.length === 2 && relBtns.every(t => t.includes('위치 옮기기')), relBtns.join(','));
    await A.click(`#bp-panel .bp-row[data-u="${ringJob.u}"] .bp-relocate`); await sleep(300);
    let pr = await place(A);
    b = await bar(A);
    check('옮기기 시작: 지금 자리에서 · 이름에 "위치 옮기기"', pr && pr.u === ringJob.u && pr.at.tx === ringJob.ax && pr.at.ty === ringJob.ay && b.name.includes('위치 옮기기'), JSON.stringify(pr?.at) + ' ' + b?.name);
    const hidOld = await A.evaluate(() => window.__game.game.scene.getScene('game').bpGhosts.filter(g => g.visible).length);
    // 다른 배치도(기본 방어선)는 건축봇이 짓는 중일 수 있음 → 아직 안 지은 칸 수만큼만 유령
    const basicLeft = [...((await queue(A)).find(e => e.id === 'basic_line')?.d ?? '')].filter(c => c !== '1').length;
    check('옮기는 배치도의 원래 유령은 숨김', hidOld === basicLeft && basicLeft > 0, `${hidOld}/${basicLeft}`);
    const dest = { tx: Math.floor(m0.x / T) - 8, ty: Math.floor(m0.y / T) + 6 };
    await A.evaluate((d) => { const g = window.__game.game.scene.getScene('game'); g.bpPlace.tile = d; }, dest); await sleep(200);
    pr = await place(A);
    await A.keyboard.press('Enter'); await sleep(600);
    q = await queue(A);
    const moved = q.find(e => e.u === ringJob.u);
    check('Enter 로 옮김 (같은 배치도 · 새 자리)', moved && moved.ax === pr.at.tx && moved.ay === pr.at.ty && q.length === 2, JSON.stringify(moved && { ax: moved.ax, ay: moved.ay, d: moved.d }));
    check('옮긴 뒤 건너뜀 다시 계산 (맵 안이면 0)', moved && !moved.d.includes('2'), moved?.d);

    // ── 건축봇이 새 자리에 지음 ──
    await send(A, 'bpCtl', { op: 'cancel', u: ringJob.u }); await sleep(300);
    await dbg(A, { action: 'give', res: { wood: 600, stone: 600, ore: 200, iron: 100 } });
    const tiles = expectTiles(parts, pl2.at);
    let built = null;
    for (let i = 0; i < 90 && !built; i++) {
      await sleep(1000);
      built = await A.evaluate(([tiles, kinds]) => { const out = []; window.__game.room.state.buildings.forEach(b => { const k = tiles.findIndex((t, j) => t.tx === b.tx && t.ty === b.ty && kinds[j] === b.kind); if (k >= 0) out.push(k); }); return out.length ? out : null; }, [tiles, parts.map(pp => pp.kind)]);
    }
    check('건축봇이 돌려 놓은 자리에 지음', !!built, JSON.stringify(built));
    await A.screenshot({ path: OUT + 'bp_place_built.png' });

    // ── 폰: 손가락으로 자리 고르고 ✓ ──
    const pctx = await browser.newContext({ ...devices['Pixel 7'] });
    const P = await pctx.newPage();
    P.on('pageerror', e => errors.push('phone: ' + e.message));
    await P.addInitScript(() => localStorage.setItem('coop-survival.tutorialDone', '1'));
    await P.goto(BASE + '?debug=1&quick=1'); await inGame(P);
    await send(P, 'chooseClass', { cls: 'builder' }); await sleep(500); await clean(P);
    await dbg(P, { action: 'coins', n: 999 }); await sleep(300);
    await P.keyboard.press('k'); await sleep(500);
    await P.tap('#bp-panel .bp-card[data-bp="light_village"] .bp-buy'); await sleep(400);
    b = await bar(P);
    check('폰: 막대 + 안내 "누른 뒤 ✓"', !!b && b.tip.includes('✓'), b?.tip);
    const pm = await me(P);
    const ptile = { tx: Math.floor(pm.x / T) + 2, ty: Math.floor(pm.y / T) - 4 };
    sp = await toScreen(P, (ptile.tx + 0.5) * T, (ptile.ty + 0.5) * T);
    await P.touchscreen.tap(sp.x, sp.y); await sleep(300);
    const pp = await place(P);
    check('폰: 누른 곳으로 유령이 옮겨짐 (아직 안 놓음)', pp && pp.tile.tx === ptile.tx && pp.tile.ty === ptile.ty && (await queue(P)).filter(e => e.id === 'light_village').length === 0, JSON.stringify(pp?.tile));
    await P.tap('#bp-place-bar [data-bpp="rot"]'); await sleep(200);
    check('폰: ↻ 버튼으로 돌리기', (await place(P)).r === 1);
    await P.screenshot({ path: OUT + 'bp_place_phone.png' });
    const pat = (await place(P)).at;
    await P.tap('#bp-place-bar [data-bpp="ok"]'); await sleep(600);
    const pq = (await queue(P)).find(e => e.id === 'light_village');
    check('폰: ✓ 로 놓기', pq && pq.ax === pat.tx && pq.ay === pat.ty && pq.r === 1, JSON.stringify(pq && { ax: pq.ax, ay: pq.ay, r: pq.r }));
    await P.keyboard.press('k'); await sleep(400);
    await P.tap('#bp-panel .bp-card[data-bp="farm_complex"] .bp-buy'); await sleep(300);
    await P.tap('#bp-place-bar [data-bpp="no"]'); await sleep(300);
    check('폰: ✕ 로 취소', !(await place(P)) && !(await queue(P)).some(e => e.id === 'farm_complex'));
    await pctx.close();
  } catch (e) {
    fails++;
    console.log('❌ 예외', e.stack || e.message);
  } finally {
    check('페이지 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
    await browser.close();
    console.log(fails === 0 ? 'ALL PASS' : `FAILS=${fails}`);
    process.exit(fails ? 1 : 0);
  }
})();
