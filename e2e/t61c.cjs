// 61단계 ③: 채집가
//   패시브: 채집량 ×1.5 · 새총 기본 공격 (사거리 260, 사냥꾼 활보다 조금 약하게)
//   Q 바람걸음: 64단계부터 누르면 바로 대시 (대시 충전 2번을 쓰지 않는 별도 대시) · 쿨 16초
//   X 약초 치료: 나와 주변 동료 회복 (그대로)
//   R 풍요의 손: 10초 동안 채집량 ×3 · 캐는 속도 ×2 — 쿨타임 대신 채집 게이지 (64단계: 캘 때마다 0.5% = 200번)
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3612), OUT = E2E.outDir('t61c');
const C = require(E2E.ROOT + '/server/dist/shared/src/data/classes.js');
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const errors = [];
const meP = (p) => p.evaluate(() => { const r = window.__game.room; const m = r.state.players.get(r.sessionId); return { x: m.x, y: m.y, dashCharges: m.dashCharges, dashMax: m.dashMax, ultGauge: m.ultGauge, hp: m.hp, maxHp: m.maxHp }; });
const ev = (p, k) => p.evaluate((k) => window.__ev[k] || [], k);

async function open(browser, name, url, cls) {
  const p = await (await browser.newContext({ viewport: { width: 1280, height: 820 } })).newPage();
  p.on('pageerror', e => errors.push(`${name}: ${e.message}`));
  await p.addInitScript((name) => {
    if (sessionStorage.getItem('__init')) return;
    sessionStorage.setItem('__init', '1');
    localStorage.setItem('coop-survival.tutorialDone', '1');
    localStorage.setItem('coop-survival.name', name);
  }, name);
  await p.goto(url);
  await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
  await p.evaluate(() => {
    window.__ev = {};
    const r = window.__game.room;
    for (const t of ['skill', 'skillError', 'shot']) { window.__ev[t] = []; r.onMessage(t, (e) => window.__ev[t].push(e)); }
  });
  await send(p, 'chooseClass', { cls }); await sleep(400);
  await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); });
  await dbg(p, { action: 'bots', on: false });
  return p;
}

(async () => {
  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1', DAY_SECONDS: '1500', NIGHT_SECONDS: '900' });
  const browser = await chromium.launch();
  try {
    // ── 데이터
    const g = C.CLASSES.gatherer, h = C.CLASSES.hunter;
    check('데이터: 새총 사거리 260 · 사냥꾼보다 약함', g.bow?.range === 260 && g.bow.kind === 'pebble' && g.bow.damage < h.bow.damage && g.bow.range < h.bow.range, JSON.stringify(g.bow));
    check('데이터: Q 바람걸음 (바로 대시 · 쿨 16초)', g.skill.id === 'wind_step' && !g.skill.durationMs && g.skill.cooldownMs === 16000);
    check('데이터: E 약초 치료', g.skill2?.id === 'heal_aura');
    check('데이터: R 풍요의 손 (게이지 200번 = 한 번에 0.5% · 10초 · ×3 · 두 번)', g.ult?.id === 'bounty_hands' && g.ult.gauge === 200 && g.ult.durationMs === 10000 && g.ult.gatherMul === 3 && g.ult.hits === 2);
    check('데이터: 채집량 ×1.5', g.gatherMul === 1.5, `${g.gatherMul}`);

    const url = `http://localhost:${PORT}/?debug=1&quick=1`;
    const A = await open(browser, '채집이', url, 'gatherer');
    await dbg(A, { action: 'god' });

    // ── 새총: 앞의 몹에게 돌멩이
    let a = await meP(A);
    await dbg(A, { action: 'spawn', kind: 'slime', dx: 200, dy: 0 }); await sleep(400);
    for (let i = 0; i < 4; i++) { await send(A, 'attack', { x: 1, y: 0 }); await sleep(420); }
    const shots = (await ev(A, 'shot')).filter(s => s.kind === 'pebble');
    check('새총: 돌멩이(pebble)를 쏨', shots.length >= 1, `${shots.length}`);
    await A.screenshot({ path: OUT + 'slingshot.png' });

    // ── Q 바람걸음
    a = await meP(A);
    check('대시 기본 2번', a.dashMax === 2, JSON.stringify(a));
    // 대시가 끝나고 서버가 입력을 따라잡을 때까지 기다림 (s24a 와 같음)
    const settle = async () => { await sleep(300); await A.waitForFunction(() => { const sc = window.__game.game.scene.getScene('game'); const r = window.__game.room; const q = r.state.players.get(r.sessionId); return sc.prediction && !sc.prediction.dashing && q.lastSeq >= sc.prediction.seq; }, null, { timeout: 4000, polling: 50 }).catch(() => {}); await sleep(150); };
    await A.mouse.move(1000, 410); // 오른쪽을 바라봄
    await A.keyboard.press('q'); await settle();
    const q = await meP(A);
    const qe = (await ev(A, 'skill')).find(e => e.skill === 'wind_step');
    const moved = Math.hypot(q.x - a.x, q.y - a.y);
    check('Q 바람걸음: 누르면 바로 대시 (움직임) · 대시 충전 그대로 2', !!qe && moved > 60 && q.dashCharges === 2 && q.dashMax === 2, JSON.stringify({ moved: Math.round(moved), q }));
    await A.screenshot({ path: OUT + 'wind_step.png' });
    // 바람걸음 대시와 별개로 보통 대시 2번은 그대로
    for (let i = 0; i < 2; i++) { await A.keyboard.press('Shift'); await settle(); }
    const q2 = await meP(A);
    check('보통 대시 2번은 따로 씀', q2.dashCharges === 0, JSON.stringify(q2));
    // 쿨타임 중에는 다시 안 나감
    const nW = (await ev(A, 'skill')).filter(e => e.skill === 'wind_step').length;
    await A.keyboard.press('q'); await sleep(400);
    check('쿨타임 중에는 바람걸음이 안 나감', (await ev(A, 'skill')).filter(e => e.skill === 'wind_step').length === nW);

    // ── E 약초 치료
    await send(A, 'skill2', { ax: 1, ay: 0 }); await sleep(300);
    check('E 약초 치료', !!(await ev(A, 'skill')).find(e => e.skill === 'heal_aura'));

    // ── R 풍요의 손 · 채집 게이지
    a = await meP(A);
    check('채집 게이지: 처음부터 가득 (200)', a.ultGauge === 200, `${a.ultGauge}`);
    const findTree = () => A.evaluate(() => {
      const all = []; window.__game.room.state.resources.forEach((n, id) => all.push({ id, x: n.x, y: n.y, kind: n.kind, alive: n.alive }));
      const me = window.__game.room.state.players.get(window.__game.room.sessionId);
      const d = (a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y);
      for (const gap of [120, 80, 0]) {
        const ok = all.filter(n => n.kind === 'tree' && n.alive && all.every(o => o === n || Math.hypot(o.x - n.x, o.y - n.y) > gap)).sort(d);
        if (ok[0]) return ok[0];
      }
      return undefined;
    });
    const wood = () => A.evaluate(() => window.__game.room.state.wood);
    /** 나무 옆에서 n 번 쳐서 한 번에 얻은 나무 평균 */
    const swing = async (n) => {
      let sum = 0, cnt = 0;
      for (let i = 0; i < n; i++) {
        const t = await findTree();
        if (!t) break;
        await dbg(A, { action: 'tp', x: t.x - 46, y: t.y }); await sleep(450);
        const w0 = await wood();
        await send(A, 'attack', { x: 1, y: 0 }); await sleep(450);
        const w1 = await wood();
        if (w1 > w0) { sum += w1 - w0; cnt++; }
      }
      return cnt ? sum / cnt : 0;
    };
    const base = await swing(4);
    const g1 = (await meP(A)).ultGauge;
    check('풍요의 손 전 채집 (게이지는 가득이라 더 안 참)', base > 0 && g1 === 200, `${base} · ${g1}`);
    await send(A, 'ult', { ax: 1, ay: 0 }); await sleep(300);
    const ue = (await ev(A, 'skill')).find(e => e.skill === 'bounty_hands');
    a = await meP(A);
    check('R 풍요의 손: 씀 · 게이지 0', !!ue && a.ultGauge === 0, JSON.stringify({ ue: !!ue, g: a.ultGauge }));
    const boost = await swing(4);
    a = await meP(A);
    check('풍요의 손 동안 한 번 칠 때 ×5 이상 (×3 · 두 번)', boost >= base * 5, `${base} → ${boost}`);
    check('풍요의 손 동안은 게이지가 안 참', a.ultGauge === 0, `${a.ultGauge}`);
    await A.screenshot({ path: OUT + 'bounty.png' });
    // 게이지가 모자라면 못 씀
    const nE = (await ev(A, 'skillError')).length;
    const nU = (await ev(A, 'skill')).filter(e => e.skill === 'bounty_hands').length;
    await send(A, 'ult', { ax: 1, ay: 0 }); await sleep(300);
    const errs = await ev(A, 'skillError');
    check('게이지가 모자라면 R 거절', errs.length > nE && (await ev(A, 'skill')).filter(e => e.skill === 'bounty_hands').length === nU, JSON.stringify(errs.slice(nE)));
    // 끝난 뒤 캐면 게이지가 참
    await sleep(Math.max(0, 10500 - 4 * 900));
    await swing(3);
    a = await meP(A);
    check('풍요의 손이 끝나면 캔 번만큼 게이지가 참 (한 번에 +1 = 0.5%)', a.ultGauge >= 1 && a.ultGauge <= 3, `${a.ultGauge}`);
    const look = await A.evaluate(() => { const b = document.getElementById('btn-ult'); return b ? b.textContent + '|' + (b.getAttribute('style') || '') : null; });
    check('궁극기 버튼 있음', !!look, `${look}`);
    await A.screenshot({ path: OUT + 'gauge.png' });
    check('페이지 오류 없음', errors.length === 0, errors.join(' | '));
  } catch (e) {
    fails++; console.log('❌ 예외', e.stack || e);
  } finally {
    await browser.close();
  }
  console.log(fails ? `❌ ${fails}개 실패` : '✅ 모두 통과');
  process.exit(fails ? 1 : 0);
})();
