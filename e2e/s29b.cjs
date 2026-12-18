// 29단계 2부: 배치도 사기 · 창(K) · 상점 탭 · 미리보기 · 유령 건물 · 건축봇이 짓기 · 자원 부족 말풍선 · 일시정지/취소/순서
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3182), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('s29');
const SAVES = OUT + 'saves_b';
fs.rmSync(SAVES, { recursive: true, force: true });
const ROOT = E2E.ROOT + '/server/dist/shared/src/data/';
const BP = require(ROOT + 'blueprints.js');
const placeAtBase = (p) => p.evaluate(() => { const g = window.__game.game.scene.getScene('game'); const t = window.__game.room.state.bots; const c = g.bpPlaceCenter(g.bpPlace.parts, 0); g.mouseActive = false; g.bpPlace.tile = { tx: t.bx + c.cx, ty: t.by + c.cy }; g.confirmBlueprintPlace(); });
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const clean = async (p) => { for (let i = 0; i < 12; i++) { const c = await p.$('#perk-later'); if (c && await c.isVisible()) { await c.click(); await sleep(150); } else break; } await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); }); await sleep(200); };
const inGame = async (p) => { await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 }); await p.evaluate(() => { const r = window.__game.room; r.send('debug', { action: 'safeOff' }); r.send('debug', { action: 'botsOwned', n: 3 }); r.send('debug', { action: 'botUnlock' }); }); await new Promise(r => setTimeout(r, 700)); await p.evaluate(() => { const e = document.getElementById('bot-roles'); if (e) e.hidden = true; }); };
const queue = (p) => p.evaluate(() => JSON.parse(window.__game.room.state.bots.queue || '[]'));
const botsOf = (p) => p.evaluate(() => { const o = []; window.__game.room.state.bots.list.forEach((b, id) => o.push({ id, role: b.role, x: b.x, y: b.y, task: b.task, say: b.say, dead: b.dead })); return o; });
const builder = async (p) => (await botsOf(p)).find(b => b.role === 'builder');
const st = (p) => p.evaluate(() => { const s = window.__game.room.state; return { coins: s.coins, wood: s.wood, stone: s.stone, ore: s.ore, iron: s.iron, bx: s.bots.bx, by: s.bots.by }; });
const waitFor = async (fn, ms = 20000, step = 300) => { const t = Date.now(); let v; while (Date.now() - t < ms) { v = await fn(); if (v) return v; await sleep(step); } return v; };

(async () => {
  // 데이터
  check('배치도 6종', BP.BLUEPRINT_IDS.length === 6, BP.BLUEPRINT_IDS.join(','));
  const names = BP.BLUEPRINT_IDS.map(id => BP.BLUEPRINTS[id].name);
  check('이름 (기본 방어선·원형 성벽·포탑 요새·농장 단지·생산 공장·빛의 마을)', ['기본 방어선', '원형 성벽', '포탑 요새', '농장 단지', '생산 공장', '빛의 마을'].every(n => names.includes(n)), names.join(','));
  check('모두 가격·부분 목록', BP.BLUEPRINT_IDS.every(id => BP.BLUEPRINTS[id].price > 0 && BP.BLUEPRINTS[id].parts.length > 0));
  const lv = BP.BLUEPRINTS.light_village.parts;
  check('빛의 마을은 조명 위주', lv.filter(p => ['campfire', 'lamp_tower', 'deco_lamp'].includes(p.kind)).length > lv.length / 2);
  const dup = BP.BLUEPRINT_IDS.filter(id => { const s = new Set(BP.BLUEPRINTS[id].parts.map(p => `${p.dx},${p.dy}`)); return s.size !== BP.BLUEPRINTS[id].parts.length; });
  check('배치도 안에 겹치는 자리 없음', dup.length === 0, dup.join(','));
  check('본진 칸(0,0)은 비워 둠', BP.BLUEPRINT_IDS.every(id => !BP.BLUEPRINTS[id].parts.some(p => p.dx === 0 && p.dy === 0)));
  const c = BP.blueprintCost('basic_line');
  check('필요한 자원 합계 계산', c.wood > 50, JSON.stringify(c));

  const server = spawn('node', ['server/dist/server/src/index.js'], { cwd: E2E.ROOT, env: { ...process.env, DEBUG_COMMANDS: '1', PORT: String(PORT), SAVE_DIR: SAVES }, stdio: ['ignore', 'ignore', 'inherit'] });
  for (let i = 0; i < 50; i++) { try { await fetch(BASE + 'health'); break; } catch { await sleep(200); } }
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
    // 코인 없으면 못 삼
    await dbg(A, { action: 'coins', n: 0 }); await sleep(200);
    await send(A, 'bpBuy', { id: 'basic_line' }); await sleep(500);
    check('코인 없으면 못 삼', (await queue(A)).length === 0);
    // 창 열기 (K)
    await dbg(A, { action: 'coins', n: 500 }); await sleep(300);
    await A.keyboard.press('k'); await sleep(500);
    const open = await A.evaluate(() => !document.getElementById('bp-panel')?.hidden);
    check('K 키로 배치도 창', open);
    const cards = await A.evaluate(() => [...document.querySelectorAll('#bp-panel .bp-card')].map(c => ({ id: c.dataset.bp, img: c.querySelector('img.bp-preview')?.naturalWidth ?? 0, cost: c.querySelector('.bp-cost')?.textContent ?? '', price: c.querySelector('.bp-buy')?.textContent })));
    check('카드 6장 + 미리보기 그림', cards.length === 6 && cards.every(c => c.img > 0), JSON.stringify(cards.map(c => c.img)));
    check('카드에 가격·필요한 자원', cards.every(c => /\d/.test(c.price) && c.cost.includes('필요한 자원')));
    const party = await A.evaluate(() => [...document.querySelectorAll('#bp-panel .party-row.bot')].map(r => r.textContent));
    check('창 안 파티 목록에 봇 + 하는 일', party.length === 3 && party.every(t => t.includes('봇')), party.join(' / '));
    const side = await A.evaluate(() => [...document.querySelectorAll('#party-list .party-row')].map(r => r.textContent));
    check('오른쪽 위 파티 목록 (사람 1 + 봇 3)', side.length === 4, side.join(' / '));
    await A.screenshot({ path: OUT + 'bp_panel.png' });
    // 카드 눌러서 사기
    // 36단계: 누르면 유령 건물 놓기 → 본진 자리에 놓고 창 다시 열기
    await A.click('#bp-panel .bp-card[data-bp="basic_line"] .bp-buy'); await sleep(300);
    await placeAtBase(A); await sleep(600);
    await A.keyboard.press('k'); await sleep(400);
    let q = await queue(A);
    let s = await st(A);
    check('사면 대기열에 + 코인 빠짐', q.length === 1 && q[0].id === 'basic_line' && s.coins === 500 - BP.BLUEPRINTS.basic_line.price, JSON.stringify(q) + ' coins ' + s.coins);
    // 여러 장
    await send(A, 'bpBuy', { id: 'light_village' }); await send(A, 'bpBuy', { id: 'farm_complex' }); await sleep(600);
    q = await queue(A);
    check('여러 장 쌓기', q.length === 3 && q.map(e => e.id).join(',') === 'basic_line,light_village,farm_complex', q.map(e => e.id).join(','));
    // 순서 바꾸기 · 일시정지 · 취소
    await send(A, 'bpCtl', { op: 'move', u: q[2].u, dir: -1 }); await sleep(400);
    q = await queue(A);
    check('순서 바꾸기 (▲)', q.map(e => e.id).join(',') === 'basic_line,farm_complex,light_village', q.map(e => e.id).join(','));
    await send(A, 'bpCtl', { op: 'cancel', u: q[2].u }); await sleep(400);
    q = await queue(A);
    check('취소', q.length === 2 && !q.some(e => e.id === 'light_village'));
    const rows = await A.evaluate(() => [...document.querySelectorAll('#bp-panel .bp-row')].map(r => r.textContent.replace(/\s+/g, ' ')));
    check('창에 대기열 + 진행률', rows.length === 2 && /0\/\d+/.test(rows[0]), rows.join(' | '));
    // 유령 건물
    const ghosts = await A.evaluate(() => window.__game.game.scene.getScene('game').bpGhosts.filter(g => g.visible).length);
    const parts = BP.BLUEPRINTS.basic_line.parts.length + BP.BLUEPRINTS.farm_complex.parts.length;
    check('본진 둘레에 유령 건물', ghosts === parts, `${ghosts}/${parts}`);
    await A.keyboard.press('Escape'); await sleep(300);
    // 자원 없으면 기다림 + 말풍선
    await dbg(A, { action: 'give', res: { wood: -9999, stone: -9999 } }).catch(() => {});
    await sleep(400);
    s = await st(A);
    console.log('stock', JSON.stringify(s));
    const waitB = await waitFor(async () => { const b = await builder(A); return b && b.say.includes('자원 부족') ? b : null; }, 15000);
    check('자원 모자라면 말풍선 "자원 부족: …"', !!waitB, JSON.stringify(await builder(A)));
    const bubble = await A.evaluate(() => { const g = window.__game.game.scene.getScene('game'); for (const [id, v] of g.botViews) { const b = window.__game.room.state.bots.list.get(id); if (b.role === 'builder') return v.bubbleText?.text ?? v.bubble?.list?.find?.(o => o.text)?.text ?? 'n/a'; } });
    console.log('bubble', bubble);
    await A.screenshot({ path: OUT + 'bp_wait.png' });
    // 일시정지: 첫 배치도 멈추면 둘째로
    // 자원 주면 지음
    await dbg(A, { action: 'give', res: { wood: 400, stone: 400, ore: 50, iron: 50, food: 50 } }); await sleep(300);
    const built1 = await waitFor(async () => { const qq = await queue(A); return qq.length && qq[0].d.includes('1') ? qq : null; }, 25000);
    check('자원이 생기면 바로 이어서 지음', !!built1, JSON.stringify(await queue(A)) + ' ' + JSON.stringify(await builder(A)));
    const tb = await builder(A);
    check('파티 목록 "건축 중 n/m"', /건축 중 \d+\/\d+/.test(tb.task), tb.task);
    const sideT = await A.evaluate(() => [...document.querySelectorAll('#party-list .party-row.bot')].map(r => r.textContent).join(' / '));
    check('오른쪽 위에도 하는 일', /건축 중/.test(sideT), sideT);
    await A.screenshot({ path: OUT + 'bp_building.png' });
    // 일시정지
    q = await queue(A);
    await send(A, 'bpCtl', { op: 'pause', u: q[0].u }); await sleep(400);
    q = await queue(A);
    check('일시정지', q[0].p === true);
    const tPaused = await waitFor(async () => { const b = await builder(A); return b.task.includes('농장') || b.task.includes('farm') ? b : null; }, 25000); /* 61단계: 이미 놓은 자리를 마저 짓느라 더 걸림 */
    check('멈춘 배치도는 건너뛰고 다음 것', !!tPaused, (await builder(A)).task);
    await send(A, 'bpCtl', { op: 'pause', u: q[0].u }); await sleep(300);
    // 막힌 자리: 첫 남은 부분 칸에 다른 건물 → 건너뜀
    // 끝까지 (finishBuilds 로 빠르게)
    const done = await waitFor(async () => { await dbg(A, { action: 'finishBuilds' }); const qq = await queue(A); const bl = qq.find(e => e.id === 'basic_line'); return bl && bl.f === 1 && !bl.d.includes('0') ? true : null; }, 120000, 1000);
    // 50단계: 다 지은 배치도는 빠지지 않고 '다 지음' 으로 남음 (계속 키우기 · 합쳐서 빈 칸 다시 짓기)
    check('기본 방어선 완성 → 다 지음 표시로 대기열에 남음', !!done, JSON.stringify((await queue(A)).map(e => [e.id, e.d, e.f])));
    // 상점 탭 (모험 상점) 은 s29c 에서
    check('페이지 오류 없음', errors.length === 0, errors.join(' | '));
  } catch (e) { console.log('ERR', e); fails++; }
  finally { await browser.close(); server.kill(); }
  console.log(fails ? `FAIL ${fails}` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
