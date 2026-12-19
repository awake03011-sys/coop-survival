// 17단계 2부: 몬스터 진지 (배치 · 무리 · 체력 · 정복 · 보상 · 안전 구역 · 지도 · 저장)
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3115), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('s19');
const T = 32;
fs.mkdirSync(OUT, { recursive: true });
fs.rmSync(OUT + 'saves_b', { recursive: true, force: true });
const D = E2E.ROOT + '/server/dist/shared/src/data/';
const AD = require(D + 'adventure.js');
const { MONSTERS } = require(D + 'difficulty.js');
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const txt = (p, sel) => p.evaluate((s) => document.querySelector(s)?.textContent ?? '', sel);
const clean = async (p) => { for (let i = 0; i < 12; i++) { const c = await p.$('#perk-later'); if (c && await c.isVisible()) { await c.click(); await sleep(150); } else break; } await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); }); await sleep(200); };
const inGame = (p) => p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 20000 });
const hook = (p) => p.evaluate(() => { window.__ev = {}; const r = window.__game.room; for (const n of ['campConquered', 'spawnProbe', 'savedExit']) { window.__ev[n] = []; r.onMessage(n, (e) => window.__ev[n].push(e)); } });
const ev = (p, n) => p.evaluate((n) => window.__ev[n], n);
const sites = (p) => p.evaluate(() => { const out = []; window.__game.room.state.sites.forEach((s, id) => out.push({ id, type: s.type, x: s.x, y: s.y, region: s.region, on: s.on })); return out; });
const monsters = (p) => p.evaluate(() => { const out = []; window.__game.room.state.monsters.forEach((m, id) => out.push({ id, kind: m.kind, x: m.x, y: m.y, hp: m.hp, maxHp: m.maxHp })); return out; });
const me = (p) => p.evaluate(() => { const r = window.__game.room; const q = r.state.players.get(r.sessionId); return { x: q.x, y: q.y, lv: q.lv, xp: q.xp }; });
const stock = (p) => p.evaluate(() => { const s = window.__game.room.state; return { wood: s.wood, stone: s.stone, food: s.food, ore: s.ore }; });

(async () => {
  const server = global.__srv = spawn('node', ['server/dist/server/src/index.js'], { cwd: E2E.ROOT, env: { ...process.env, DEBUG_COMMANDS: '1', DAY_SECONDS: '900', NIGHT_SECONDS: '300', START_RESOURCES: '50', NO_NESTS: '1', PORT: String(PORT), SAVE_DIR: OUT + 'saves_b' }, stdio: ['ignore', 'ignore', 'inherit'] });
  for (let i = 0; i < 50; i++) { try { await fetch(BASE + 'health'); break; } catch { await sleep(200); } }
  const browser = await chromium.launch();
  const errors = [];

  // ───────── 데이터 · 배치 ─────────
  const R = AD.REGIONS;
  check('먼 지역일수록 진지가 강함', R.every((r, i) => i === 0 || (r.camp.hp > R[i - 1].camp.hp && r.camp.guards > R[i - 1].camp.guards && r.camp.xp > R[i - 1].camp.xp)), R.map(r => `${r.name} ${r.camps}개 hp${r.camp.hp} 무리${r.camp.guards}`).join(' · '));
  check('먼 지역일수록 진지가 많음 (마을 들판 → 잿빛 화산)', R.slice(0, 5).every((r, i) => i === 0 || r.camps >= R[i - 1].camps) && R[0].camps < R[4].camps);
  check('진지는 도감·처치 대상이 아닌 구조물', MONSTERS.camp.structure === true && MONSTERS.camp.speed === 0 && MONSTERS.camp.damage === 0);
  const geo = AD.advGeometry(AD.ADV.mapTiles);
  const gen = AD.generateSites(12345, geo), gen2 = AD.generateSites(12345, geo);
  const camps = gen.filter(s => s.type === 'camp');
  check('씨앗으로 늘 같은 자리', JSON.stringify(gen) === JSON.stringify(gen2));
  check('지역마다 정한 수만큼', R.every((r, i) => camps.filter(c => c.region === i).length === r.camps), R.map((r, i) => camps.filter(c => c.region === i).length).join(','));
  check('진지는 자기 지역 안 · 마을에서 멂', camps.every(c => AD.regionIndex(AD.dangerAt(geo, c.x, c.y)) === c.region && Math.hypot(c.x - geo.villageX, c.y - geo.villageY) > AD.SITE.villageGapTiles * T));
  let minGap = Infinity; for (const a of camps) for (const b of camps) if (a !== b) minGap = Math.min(minGap, Math.hypot(a.x - b.x, a.y - b.y) / T);
  check('진지끼리 떨어져 있음', minGap >= AD.SITE.campGapTiles, `최소 ${minGap.toFixed(0)}칸`);

  // ───────── 게임 안 ─────────
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 760 } }); const A = await ctx.newPage();
  A.on('pageerror', e => errors.push(e.message));
  await A.addInitScript(() => localStorage.setItem('coop-survival.name', '딸'));
  await A.goto(BASE + '?debug=1&quick=1&adv=1');
  await inGame(A); await hook(A);
  await send(A, 'chooseClass', { cls: 'warrior' }); await sleep(500);
  await dbg(A, { action: 'god' }); await clean(A);
  const code = await A.evaluate(() => window.__game.room.roomId);
  const all = await sites(A);
  const allCamps = all.filter(s => s.type === 'camp');
  check('세계에 진지 배치', allCamps.length === R.reduce((a, r) => a + r.camps, 0) && allCamps.every(c => !c.on), `${allCamps.length}개`);
  // 숲 진지 하나
  const village = await A.evaluate(() => ({ x: window.__game.room.state.villageX, y: window.__game.room.state.villageY }));
  const byDist = (list) => list.slice().sort((a, b) => Math.hypot(a.x - village.x, a.y - village.y) - Math.hypot(b.x - village.x, b.y - village.y));
  const forest = byDist(allCamps.filter(c => c.region === 1))[0];
  check('멀리 있는 진지는 아직 안 나옴', !(await monsters(A)).some(m => m.kind === 'camp'));
  await dbg(A, { action: 'tp', x: forest.x - 500, y: forest.y + 250 }); await sleep(1500);
  let ms = await monsters(A);
  const campM = ms.find(m => m.kind === 'camp');
  const guards = ms.filter(m => m.kind !== 'camp' && Math.hypot(m.x - forest.x, m.y - forest.y) < 320);
  check('가까이 가면 진지 + 지키는 무리', !!campM && Math.hypot(campM.x - forest.x, campM.y - forest.y) < 2 && guards.length === R[1].camp.guards, `진지 hp ${campM?.hp} · 무리 ${guards.length} (${guards.map(g => g.kind).join(',')})`);
  check('진지 체력 = 지역 값 (1명)', campM && campM.maxHp === R[1].camp.hp);
  const view = await A.evaluate((id) => { const v = window.__game.game.scene.getScene('game').monsters.get(id); return v ? { key: v.spriteKey, structure: v.structure } : null; }, campM.id);
  check('화면: 진지 그림', view && view.key === 'adv_camp' && view.structure, JSON.stringify(view));
  await clean(A);
  await A.screenshot({ path: OUT + 'camp_before.png' });
  // 무리는 진지 둘레만 지킴: 멀리서는 쫓아오지 않음 (가까이 가면 싸움)
  await sleep(2500);
  ms = await monsters(A);
  check('무리는 진지 둘레에 머묾', ms.filter(m => m.kind !== 'camp' && Math.hypot(m.x - forest.x, m.y - forest.y) < 600).every(m => Math.hypot(m.x - forest.x, m.y - forest.y) <= AD.SITE.guardLeash + 50));
  // 진지를 때리면 체력이 줄고 움직이지 않음
  await dbg(A, { action: 'tp', x: forest.x + 50, y: forest.y + 40 }); await sleep(600);
  await send(A, 'attack', { ax: -1, ay: -0.8 }); await sleep(500);
  await dbg(A, { action: 'nuke', amount: 200, id: campM.id }); await sleep(400);
  const hit = (await monsters(A)).find(m => m.id === campM.id);
  check('진지 체력이 줄고 제자리', hit && hit.hp < hit.maxHp && Math.hypot(hit.x - forest.x, hit.y - forest.y) < 2, `${hit?.hp}/${hit?.maxHp}`);
  await A.screenshot({ path: OUT + 'camp_fight.png' });
  // 다른 진지: 떠났다 돌아오면 체력 원래대로 (멀어지면 사라짐)
  await dbg(A, { action: 'tp', x: forest.x + 3000, y: forest.y + 3000 }); await sleep(1500);
  check('멀어지면 진지·무리 사라짐', !(await monsters(A)).some(m => m.kind === 'camp' || Math.hypot(m.x - forest.x, m.y - forest.y) < 500));
  await dbg(A, { action: 'tp', x: forest.x - 400, y: forest.y + 300 }); await sleep(1500);
  const back = (await monsters(A)).find(m => m.kind === 'camp');
  check('돌아오면 다시 나옴 (체력 가득)', back && back.hp === back.maxHp);

  // 정복
  const before = await stock(A), meBefore = await me(A);
  await dbg(A, { action: 'tp', x: forest.x + 60, y: forest.y + 60 }); await sleep(400);
  await dbg(A, { action: 'nuke', amount: 60000, id: back.id }); await sleep(800);
  const ce = await ev(A, 'campConquered');
  const st = (await sites(A)).find(s => s.id === forest.id);
  const after = await stock(A), meAfter = await me(A);
  check('부수면 정복', ce.length === 1 && ce[0].id === forest.id && st.on, JSON.stringify(ce[0] ?? {}));
  const rw = R[1].camp.reward;
  check('큰 보상: 자원', after.wood - before.wood === rw.wood && after.stone - before.stone === rw.stone && after.ore - before.ore === rw.ore, JSON.stringify({ before, after }));
  check('큰 보상: 경험치', meAfter.lv > meBefore.lv || meAfter.xp - meBefore.xp >= R[1].camp.xp, `Lv${meBefore.lv} ${meBefore.xp} → Lv${meAfter.lv} ${meAfter.xp}`);
  await sleep(400);
  check('무리는 흩어짐', !(await monsters(A)).some(m => Math.hypot(m.x - forest.x, m.y - forest.y) < 520), JSON.stringify((await monsters(A)).map(m => m.kind)));
  const ann = await txt(A, '#announce');
  check('정복 알림', ann.includes('진지 정복') && ann.includes('안전 구역'), ann);
  const picnic = await A.evaluate(([x, y]) => window.__game.game.scene.getScene('game').children.list.some(o => o.type === 'Image' && o.texture?.key === 'adv_camp' && o.frame?.name === 2 && Math.abs(o.x - x) < 2 && Math.abs(o.y - y - 26) < 2), [forest.x, forest.y]);
  check('정복 후 꽃 피크닉 그림', picnic);
  await clean(A);
  await dbg(A, { action: 'tp', x: forest.x + 40, y: forest.y + 110 }); await sleep(900);
  await A.screenshot({ path: OUT + 'camp_conquered.png' });

  // 안전 구역: 정복한 진지 둘레에는 몬스터 자리가 잡히지 않음 (가장자리에 서서 여러 번 골라 봄)
  await A.evaluate(() => (window.__ev.spawnProbe = []));
  await dbg(A, { action: 'spawnProbe', x: forest.x + 700, y: forest.y, n: 800 }); await sleep(600);
  const probe = (await ev(A, 'spawnProbe'))[0];
  check('정복한 진지 둘레는 몬스터가 안 생김', probe && probe.picked > 300 && probe.inSafe === 0, JSON.stringify(probe));
  // 정복 전 진지 둘레엔 그런 제한이 없음 (비교)
  const other = byDist(allCamps.filter(c => c.region === 1))[1];
  await A.evaluate(() => (window.__ev.spawnProbe = []));
  await dbg(A, { action: 'spawnProbe', x: other.x + 700, y: other.y, n: 400 }); await sleep(600);
  check('(비교) 정복 안 한 진지 근처는 그대로', (await ev(A, 'spawnProbe'))[0]?.picked > 100);
  // 정복한 진지에 다시 가도 진지가 안 나옴
  await dbg(A, { action: 'tp', x: forest.x + 3000, y: forest.y + 3000 }); await sleep(1200);
  await dbg(A, { action: 'tp', x: forest.x - 300, y: forest.y + 200 }); await sleep(1500);
  // 21단계: 다른 진지가 근처에 남아 있을 수 있어서 (나옴 1250 · 사라짐 1900 간격) 정복한 자리만 봄
  check('정복한 진지는 다시 나오지 않음', !(await monsters(A)).some(m => m.kind === 'camp' && Math.hypot(m.x - forest.x, m.y - forest.y) < 200));

  // 큰 지도: 진지 표시
  await dbg(A, { action: 'tp', x: other.x - 400, y: other.y + 300 }); await sleep(1500); // 다른 진지도 한 번 봄 (안개 걷힘)
  await clean(A);
  await A.click('#minimap'); await sleep(1500);
  await A.screenshot({ path: OUT + 'camp_bigmap.png' });
  const mapPix = await A.$eval('#minimap', (c, [fx, fy, ox, oy, mw]) => {
    const g = c.getContext('2d'); const W = c.width;
    // 표시 둘레 7x7 에서 가장 진한 색 (한 점만 보면 테두리·안개에 걸려 흔들림)
    const px = (x, y) => { const cx = Math.round(x / mw * W), cy = Math.round(y / mw * W) - 2; const d = g.getImageData(cx - 3, cy - 3, 7, 7).data; let best = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) if (d[i] - d[i + 2] > best[0] - best[2]) best = [d[i], d[i + 1], d[i + 2]]; return best; };
    return { conquered: px(fx, fy), open: px(ox, oy) };
  }, [forest.x, forest.y, other.x, other.y, AD.ADV.mapTiles * T]);
  check('큰 지도: 정복한 진지(분홍) · 남은 진지(빨강)', mapPix.conquered[0] > 200 && mapPix.conquered[2] > 150 && mapPix.open[0] > 150 && mapPix.open[0] > mapPix.open[2] * 2, JSON.stringify(mapPix));
  await A.click('#minimap'); await sleep(300);

  // 저장 → 이어하기
  const ls = await A.evaluate(() => Object.fromEntries(Object.keys(localStorage).map(k => [k, localStorage.getItem(k)])));
  await send(A, 'saveAndExit', {}); await A.waitForFunction(() => window.__ev.savedExit.length > 0, null, { timeout: 8000 });
  await ctx.close(); await sleep(1500);
  const raw = fs.readFileSync(`${OUT}saves_b/${code}.save.json`, 'utf8');
  const save = JSON.parse(require('zlib').inflateRawSync(Buffer.from(raw.slice(3), 'base64')).toString('utf8'));
  check('정복 상태 저장', JSON.stringify(save.adventure.camps) === JSON.stringify([forest.id]), JSON.stringify(save.adventure.camps));
  const ctx2 = await browser.newContext({ viewport: { width: 1200, height: 760 } }); const B = await ctx2.newPage();
  B.on('pageerror', e => errors.push(e.message));
  await B.addInitScript((ls) => { for (const [k, v] of Object.entries(ls)) localStorage.setItem(k, v); }, ls);
  await B.goto(BASE + `?room=${code}&debug=1&quick=1`); await inGame(B); await sleep(800);
  const s2 = await sites(B);
  check('이어하기: 정복한 진지 그대로', s2.find(s => s.id === forest.id)?.on === true && s2.filter(s => s.type === 'camp' && s.on).length === 1 && s2.length === all.length);
  await dbg(B, { action: 'tp', x: forest.x - 300, y: forest.y + 200 }); await sleep(1500);
  // 이어하면 저장 직전 자리(다른 진지 옆)에서 시작 → 그 진지는 1900px 넘게 멀어져야 사라짐. 정복한 자리에 진지가 다시 생기는지만 확인
  const campsB = (await monsters(B)).filter(m => m.kind === 'camp');
  check('이어하기: 정복한 진지는 안 나옴', !campsB.some(m => Math.hypot(m.x - forest.x, m.y - forest.y) < 200), JSON.stringify(campsB.map(m => [Math.round(m.x - forest.x), Math.round(m.y - forest.y)])));

  check('페이지 에러 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  console.log(fails ? `\n❌ ${fails}개 실패` : '\n✅ 모두 통과');
  await browser.close(); server.kill();
  process.exit(fails ? 1 : 0);
})().catch(async (e) => { console.error(e); global.__srv?.kill(); process.exit(1); });
