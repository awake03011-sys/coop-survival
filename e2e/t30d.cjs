// 30단계 4부: K 창 "📁 내 배치도" 탭 — 봇 오기 전 잠김 · 무료로 대기열 · 모드가 다르면 못 씀 · 봇이 지음 · 유령 건물 · 저장/이어하기 · 잘못된 데이터 거절
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const zlib = require('zlib');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3193), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('s30');
const SAVES = OUT + 'saves_d';
fs.rmSync(SAVES, { recursive: true, force: true });
const C = require(E2E.ROOT + '/server/dist/shared/src/data/customBlueprints.js');
const placeAtBase = (p) => p.evaluate(() => { const g = window.__game.game.scene.getScene('game'); const t = window.__game.room.state.bots; const c = g.bpPlaceCenter(g.bpPlace.parts, 0); g.mouseActive = false; g.bpPlace.tile = { tx: t.bx + c.cx, ty: t.by + c.cy }; g.confirmBlueprintPlace(); });
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const clean = async (p) => { for (let i = 0; i < 12; i++) { const c = await p.$('#perk-later'); if (c && await c.isVisible()) { await c.click(); await sleep(150); } else break; } await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); }); await sleep(200); };
const waitFor = async (fn, ms = 20000, step = 300) => { const t = Date.now(); let v; while (Date.now() - t < ms) { v = await fn(); if (v) return v; await sleep(step); } return v; };
const queue = (p) => p.evaluate(() => JSON.parse(window.__game.room.state.bots.queue || '[]'));
const errs = (p) => p.evaluate(() => { window.__be = []; window.__game.room.onMessage('buildError', (e) => window.__be.push(e.reason)); });

const mySurv = { v: 1, name: '작은 요새', mode: 'survival', parts: [{ kind: 'wood_wall', dx: -2, dy: -4 }, { kind: 'wood_wall', dx: -1, dy: -4 }, { kind: 'wood_wall', dx: 0, dy: -4 }, { kind: 'wood_wall', dx: 1, dy: -4 }, { kind: 'arrow_turret', dx: 0, dy: -6 }] };
const myAdv = { v: 1, name: '모험 마을', mode: 'adventure', parts: [{ kind: 'campfire', dx: 4, dy: 4 }] };
const store = { version: 1, list: [{ id: 'a1', at: 1, bp: mySurv }, { id: 'a2', at: 2, bp: myAdv }] };

async function open(ctx, url, errors) {
  const P = await ctx.newPage();
  P.on('pageerror', e => errors.push(e.message));
  await P.addInitScript((store) => {
    localStorage.setItem('coop-survival.tutorialDone', '1');
    localStorage.setItem('coop-survival.blueprints.v1', JSON.stringify(store));
    localStorage.setItem('coop-survival.progress.v1', JSON.stringify({ version: 1, points: 0, levels: {}, totalEarned: 0, claimed: [], cosmetics: [], nameColor: '', petDeco: '', bots: 3 }));
  }, store);
  await P.goto(BASE + url);
  await P.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
  await send(P, 'chooseClass', { cls: 'warrior' }); await sleep(500); await clean(P);
  await errs(P);
  return P;
}
const hideRoles = (p) => p.evaluate(() => { const e = document.getElementById('bot-roles'); if (e) e.hidden = true; });

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const start = () => spawn('node', ['server/dist/server/src/index.js'], { cwd: E2E.ROOT, env: { ...process.env, DEBUG_COMMANDS: '1', PORT: String(PORT), SAVE_DIR: SAVES }, stdio: ['ignore', 'ignore', 'inherit'] });
  let server = start();
  for (let i = 0; i < 50; i++) { try { await fetch(BASE + 'health'); break; } catch { await sleep(200); } }
  const browser = await chromium.launch();
  const errors = [];
  try {
    let ctx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
    let A = await open(ctx, '?debug=1&quick=1', errors);
    await dbg(A, { action: 'god' }); await dbg(A, { action: 'safeOff' });
    // 봇이 오기 전: 탭은 보이지만 잠김
    await A.keyboard.press('k'); await sleep(400);
    await A.click('#bp-panel .bp-tabs [data-tab="mine"]'); await sleep(400);
    let cards = await A.evaluate(() => [...document.querySelectorAll('#bp-panel .bp-mine .bp-card')].map(c => ({ id: c.dataset.my, name: c.querySelector('.bp-myname').textContent, dis: c.querySelector('.bp-buy').disabled, txt: c.querySelector('.bp-buy').textContent })));
    const lock = await A.evaluate(() => !!document.querySelector('#bp-panel .bp-mine .bp-lock'));
    check('K 창에 "📁 내 배치도" 탭 (저장한 2개)', cards.length === 2 && cards[0].name.includes('작은 요새'), JSON.stringify(cards));
    // 33단계: 봇은 판 시작부터 옴 → 처음부터 열림 (봇을 산 플레이어)
    check('33단계: 시작부터 잠기지 않음', !lock && !cards[0].dis, JSON.stringify(cards[0]));
    // 봇 도착
    await dbg(A, { action: 'botsOwned', n: 3 }); await dbg(A, { action: 'botUnlock' }); await sleep(800); await hideRoles(A);
    await A.click('#bp-panel .bp-tabs [data-tab="mine"]').catch(() => {}); await sleep(500);
    cards = await A.evaluate(() => [...document.querySelectorAll('#bp-panel .bp-mine .bp-card')].map(c => ({ id: c.dataset.my, dis: c.querySelector('.bp-buy').disabled, wrong: c.querySelector('.bp-wrong')?.textContent ?? '' })));
    const shopShown = await A.evaluate(() => document.querySelector('#bp-panel .bp-cards').offsetParent !== null);
    check('내 배치도 탭에서는 추천 카드가 숨겨짐', !shopShown);
    check('봇 도착 후 생존용은 넣을 수 있음', cards[0] && !cards[0].dis, JSON.stringify(cards));
    check('모험용은 생존 방에서 못 씀 (안내)', cards[1] && cards[1].dis && cards[1].wrong.includes('모험'), JSON.stringify(cards[1]));
    await A.screenshot({ path: OUT + 'k_mine_tab.png' });
    const coins0 = await A.evaluate(() => window.__game.room.state.coins);
    await A.evaluate(() => { window.__toast = ''; const t = document.getElementById('toast'); new MutationObserver(() => { if (t.textContent) window.__toast = t.textContent; }).observe(t, { childList: true, subtree: true, characterData: true }); });
    // 36단계: 누르면 유령 건물 놓기 → 본진 자리에 놓고 창 다시 열기
    await A.click('#bp-panel .bp-mine [data-my="a1"] .bp-buy'); await sleep(300);
    await placeAtBase(A); await sleep(500);
    await A.keyboard.press('k'); await sleep(400);
    let q = await queue(A);
    check('클릭하면 대기열에 (내 배치도)', q.length === 1 && q[0].id === 'custom' && C.decodeCustom(q[0].c)?.name === '작은 요새', JSON.stringify(q));
    check('내 배치도는 무료', (await A.evaluate(() => window.__game.room.state.coins)) === coins0, String(coins0));
    check('대기열에 넣었다는 알림', (await A.evaluate(() => window.__toast)).includes('작은 요새'), await A.evaluate(() => window.__toast));
    const qname = await A.evaluate(() => document.querySelector('#bp-panel .bp-queue .bp-qname')?.textContent);
    check('대기열 목록에 이름', (qname || '').includes('작은 요새'), qname);
    // 서버 검사: 모드 다름 · 잘못된 데이터
    await A.evaluate(() => (window.__be = []));
    await send(A, 'bpBuy', { id: 'custom', bp: myAdv }); await sleep(250);
    await send(A, 'bpBuy', { id: 'custom', bp: { v: 1, name: '나쁜', mode: 'survival', parts: [{ kind: 'wood_wall', dx: 0, dy: 0 }] } }); await sleep(250);
    await send(A, 'bpBuy', { id: 'custom', bp: { v: 1, name: '나쁜', mode: 'survival', parts: [{ kind: 'shop', dx: 5, dy: 5 }] } }); await sleep(250);
    await send(A, 'bpBuy', { id: 'custom', bp: { v: 9, name: '나쁜', mode: 'survival', parts: [{ kind: 'wood_wall', dx: 5, dy: 5 }] } }); await sleep(250);
    await send(A, 'bpBuy', { id: 'custom', bp: { v: 1, name: '나쁜', mode: 'survival', parts: [{ kind: 'wood_wall', dx: 5, dy: 5 }, { kind: 'wood_wall', dx: 5, dy: 5 }] } }); await sleep(250);
    const be = await A.evaluate(() => window.__be);
    check('서버가 모드 다름·본진 자리·특수 건물·옛 버전·겹침을 거절', (await queue(A)).length === 1 && be.length === 5 && be[0].includes('모험'), be.join(' | '));
    // 유령 건물
    const ghosts = await A.evaluate(() => window.__game.game.scene.getScene('game').bpGhosts.filter(g => g.visible).length);
    /* 65단계: 봇이 빨라 벌써 한두 칸을 지었을 수 있음 → 아직 안 지은 칸(d 가 1 이 아닌 칸) 수와 같으면 됨 */
    const unbuilt = (await queue(A)).filter(e => e.id === 'custom').reduce((n, e) => n + mySurv.parts.filter((_, i) => (e.d || '')[i] !== '1').length, 0);
    check('지을 자리에 유령 건물 (아직 안 지은 칸마다)', ghosts >= 1 && ghosts === unbuilt, `유령 ${ghosts} · 안 지은 칸 ${unbuilt}`);
    // 봇이 지음
    await dbg(A, { action: 'give', res: { wood: 300, stone: 300 } });
    const prog = await waitFor(async () => { const qq = await queue(A); return !qq.length || qq[0].d.includes('1') ? (qq[0] ?? { d: 'done' }) : null; }, 60000, 500);
    check('건축봇이 내 배치도를 지음', !!prog, JSON.stringify(prog ?? await queue(A)));
    // 저장·이어하기 (지어지는 중인 것 하나 더 넣어 둠)
    await send(A, 'bpBuy', { id: 'custom', bp: { ...mySurv, name: '두번째', parts: [{ kind: 'stone_wall', dx: 6, dy: 6 }, { kind: 'stone_wall', dx: 7, dy: 6 }] } }); await sleep(300);
    await send(A, 'botSet', { allowUp: false });
    q = await queue(A);
    const pauseU = q[q.length - 1].u;
    await send(A, 'bpCtl', { op: 'pause', u: pauseU }); await sleep(300);
    q = await queue(A);
    const code = await A.evaluate(() => window.__game.room.roomId);
    await dbg(A, { action: 'saveNow' }); await sleep(1200);
    const raw = fs.readFileSync(`${SAVES}/${code}.save.json`, 'utf8');
    const data = raw.startsWith('z1:') ? JSON.parse(zlib.inflateRawSync(Buffer.from(raw.slice(3), 'base64')).toString('utf8')) : JSON.parse(raw);
    const sq = data.bots.queue;
    check('저장 파일에 내 배치도 (버전 번호 포함)', sq.some(j => j.id === 'custom' && j.c?.v === 1 && j.c.name === '두번째'), JSON.stringify(sq).slice(0, 300));
    await ctx.close(); await sleep(2500);
    ctx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
    A = await open(ctx, '?debug=1&quick=1&room=' + code, errors);
    await sleep(1000);
    const q2 = await queue(A);
    check('이어하기: 내 배치도 대기열 그대로 (멈춤 포함)', q2.length === q.length && q2.every((e, i) => e.id === q[i].id && e.c === q[i].c && e.p === q[i].p), JSON.stringify(q2.map(e => [e.id, e.p, C.decodeCustom(e.c)?.name])));
    check('페이지 에러 없음', errors.length === 0, errors.join(' | '));
  } catch (e) { fails++; console.log('ERROR', e); }
  finally { await browser.close(); server.kill(); }
  console.log(fails ? `FAIL ${fails}` : '모두 통과');
  process.exit(fails ? 1 : 0);
})();
