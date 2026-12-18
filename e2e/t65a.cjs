// 65단계 2: 보스 구역 자원
//  - 처음에는 4곳 수호자 보스 구역 안에 자원이 없음
//  - 1시(얼음 거북) 수호자를 처치하면 1시 구역에만 고급 자원(금·수정·구리 많이, 나무·돌 조금)이 솟아남 + 반짝 연출 알림
//  - 운영자 [보스] 탭 [보스 구역 자원 생기기] 버튼
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const KEY = 'k' + require('crypto').randomBytes(12).toString('hex');
const PORT = E2E.port(3651), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('t65a');
const D = E2E.ROOT + '/server/dist/shared/src/';
const G = require(D + 'data/guardians.js');
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const res = (p) => p.evaluate(() => { const o = []; window.__game.room.state.resources.forEach((n, id) => o.push({ id, kind: n.kind, x: n.x, y: n.y, alive: n.alive })); return o; });
const mons = (p) => p.evaluate(() => { const o = []; window.__game.room.state.monsters.forEach((m, id) => o.push({ id, kind: m.kind, x: m.x, y: m.y, hp: m.hp, nest: m.nest })); return o; });
const msgs = (p, t) => p.evaluate((t) => window.__msgs.filter(m => m.t === t).map(m => m.e), t);
async function admin(p, op, extra = {}) {
  await p.evaluate(() => (window.__ar = null));
  await send(p, 'admin', { op, ...extra });
  await p.waitForFunction((op) => window.__ar && window.__ar.op === op, op, { timeout: 5000 });
  return p.evaluate(() => window.__ar);
}
const R = G.BOSS_ZONE.nestRadius;
const inZone = (n, i) => Math.hypot(n.x - G.NESTS[i].x, n.y - G.NESTS[i].y) < R;
const zoneCount = (list, i) => list.filter(n => inZone(n, i)).length;

(async () => {
  const server = await E2E.startServer(PORT, { ADMIN_KEY: KEY, DEBUG_COMMANDS: '1' });
  const browser = await chromium.launch();
  const errors = [];
  try {
    const A = await browser.newPage({ viewport: { width: 1100, height: 760 } });
    A.on('pageerror', e => errors.push(e.message));
    await A.addInitScript(() => localStorage.setItem('coop-survival.tutorialDone', '1'));
    await A.goto(BASE + '?debug=1&quick=1');
    await A.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
    await send(A, 'chooseClass', { cls: 'warrior' }); await sleep(600);
    await dbg(A, { action: 'god' }); await dbg(A, { action: 'bots', on: false });
    await A.evaluate(() => {
      window.__msgs = []; window.__ar = null;
      const r = window.__game.room;
      for (const t of ['zoneBloom', 'guardianDefeated']) r.onMessage(t, (e) => window.__msgs.push({ t, e }));
      r.onMessage('adminResult', (e) => (window.__ar = e));
      window.__toasts = [];
      const el = document.getElementById('toast');
      new MutationObserver(() => window.__toasts.push(el.textContent)).observe(el, { childList: true, characterData: true, subtree: true });
    });
    await send(A, 'adminLogin', { key: KEY }); await sleep(500);

    // ── 1) 처음엔 보스 구역 4곳에 자원 없음 ──
    const r0 = await res(A);
    const counts0 = G.NESTS.map((_n, i) => zoneCount(r0, i));
    check('처음에는 보스 구역 4곳 모두 자원 없음', r0.length > 200 && counts0.every(c => c === 0), `전체 ${r0.length} · 구역 ${counts0.join('/')}`);
    check('데이터: 고급 자원 위주 (금·수정·구리 > 나무·돌)', (G.ZONE_LOOT.counts.gold_vein + G.ZONE_LOOT.counts.crystal_node + G.ZONE_LOOT.counts.copper_vein) > 3 * ((G.ZONE_LOOT.counts.tree ?? 0) + (G.ZONE_LOOT.counts.rock ?? 0)) && G.ZONE_LOOT.respawnMul > 1, JSON.stringify(G.ZONE_LOOT.counts));

    // ── 2) 1시(얼음 거북) 수호자 처치 → 1시 구역에만 ──
    const fi = G.NESTS.findIndex(n => n.guardian === 'frost_guardian');
    const nest = G.NESTS[fi];
    check('1시 둥지 = 얼음 거북 (오른쪽 위)', fi === 1 && nest.x > nest.y, `${fi} (${nest.x},${nest.y})`);
    await dbg(A, { action: 'tp', x: nest.x - 200, y: nest.y + 200 }); await sleep(800);
    const g = (await mons(A)).find(m => m.kind === 'frost_guardian' && m.nest >= 0);
    check('1시 둥지에 얼음 거북 수호자', !!g, JSON.stringify(g));
    if (g) {
      for (let k = 0; k < 6 && (await mons(A)).some(m => m.id === g.id && m.hp > 0); k++) {
        await A.evaluate(([id]) => window.__game.room.send('debug', { action: 'nuke', id, amount: 999999, by: window.__game.room.sessionId }), [g.id]);
        await sleep(500);
      }
    }
    await A.waitForFunction(() => window.__msgs.some(m => m.t === 'zoneBloom'), null, { timeout: 8000 }).catch(() => {});
    const bl = (await msgs(A, 'zoneBloom'))[0];
    check('처치하면 zoneBloom (1시 구역)', !!bl && bl.index === fi && bl.nodes.length >= 20, JSON.stringify(bl ? { index: bl.index, n: bl.nodes.length } : null));
    await sleep(800);
    const r1 = await res(A);
    const counts1 = G.NESTS.map((_n, i) => zoneCount(r1, i));
    check('1시 구역에만 자원이 생김 (다른 구역은 그대로 비어 있음)', counts1[fi] >= 20 && counts1.every((c, i) => i === fi || c === 0), counts1.join('/'));
    const zone1 = r1.filter(n => inZone(n, fi));
    const rich = zone1.filter(n => ['gold_vein', 'crystal_node', 'copper_vein'].includes(n.kind)).length;
    const plain = zone1.filter(n => ['tree', 'rock'].includes(n.kind)).length;
    check('고급 자원(금·수정·구리)이 많고 나무·돌은 조금', rich >= 18 && plain >= 1 && plain <= 8 && rich > plain * 3, `고급 ${rich} · 나무·돌 ${plain}`);
    check('새 자원은 모두 구역 안 · 가운데는 비움', bl && bl.nodes.every(n => { const d = Math.hypot(n.x - nest.x, n.y - nest.y); return d < R && d >= G.ZONE_LOOT.innerR - 1; }));
    // 화면: 반짝이 연출 + 알림 글
    const toast = await A.evaluate(() => window.__toasts.join(' | '));
    check('화면: "귀한 자원이 솟아났어요" 알림', /솟아났어요/.test(toast), toast.slice(0, 120));
    await A.screenshot({ path: OUT + 'bloom.png' });

    // ── 3) 운영자 [보스 구역 자원 생기기] ──
    const btn = await A.evaluate(() => !!document.querySelector('[data-op="zoneBloom"]'));
    check('운영자 창에 [보스 구역 자원 생기기] 버튼', btn);
    const si = G.NESTS.findIndex(n => n.guardian === 'shadow_guardian');
    await dbg(A, { action: 'tp', x: G.NESTS[si].x - 300, y: G.NESTS[si].y - 300 }); await sleep(600);
    const ar = await admin(A, 'zoneBloom');
    await sleep(800);
    const r2 = await res(A);
    check('운영자: 가장 가까운 구역(5시)에 자원이 솟아남', ar.ok && ar.i === si && zoneCount(r2, si) >= 20, `${ar.text || ar.reason} · ${zoneCount(r2, si)}`);
    check('운영자: 다른 구역(11시·7시)은 그대로', zoneCount(r2, 0) === 0 && zoneCount(r2, 2) === 0, `${zoneCount(r2, 0)}/${zoneCount(r2, 2)}`);

    check('화면 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  } catch (e) {
    console.log('❌ 예외', e.message); fails++;
  } finally {
    await browser.close();
    server.kill();
  }
  console.log(fails ? `❌ ${fails}개 실패` : '✅ 모두 통과');
  process.exit(fails ? 1 : 0);
})();
