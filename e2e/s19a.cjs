// 17단계 1부: 지역 풍경 (바닥 타일 · 장식 · 지역 나무 · 경계 섞기 · 지역 이름 표시)
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3114), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('s19');
const T = 32;
fs.mkdirSync(OUT, { recursive: true });
fs.rmSync(OUT + 'saves_a', { recursive: true, force: true });
const D = E2E.ROOT + '/server/dist/shared/src/data/';
const AD = require(D + 'adventure.js');
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const txt = (p, sel) => p.evaluate((s) => document.querySelector(s)?.textContent ?? '', sel);
const clean = async (p) => { for (let i = 0; i < 12; i++) { const c = await p.$('#perk-later'); if (c && await c.isVisible()) { await c.click(); await sleep(150); } else break; } await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); }); await sleep(200); };
const emoji12 = /[\u{1FA70}-\u{1FAFF}\u{1F971}\u{1F97B}\u{1F7E0}-\u{1F7EB}\u{1F90D}-\u{1F90F}\u{1F93F}\u{1F9A5}-\u{1F9AA}\u{1F9AE}\u{1F9AF}\u{1F9BA}-\u{1F9BF}\u{1F9C3}-\u{1F9CA}\u{1F9CD}-\u{1F9CF}\u{1F9FF}]/u;

(async () => {
  const server = global.__srv = spawn('node', ['server/dist/server/src/index.js'], { cwd: E2E.ROOT, env: { ...process.env, DEBUG_COMMANDS: '1', DAY_SECONDS: '600', NIGHT_SECONDS: '300', START_RESOURCES: '300', NO_NESTS: '1', PORT: String(PORT), SAVE_DIR: OUT + 'saves_a' }, stdio: ['ignore', 'ignore', 'inherit'] });
  for (let i = 0; i < 50; i++) { try { await fetch(BASE + 'health'); break; } catch { await sleep(200); } }
  const browser = await chromium.launch();
  const errors = [];

  // ───────── 데이터 ─────────
  const geo = AD.advGeometry(AD.ADV.mapTiles);
  check('지역 이름 표시 형식', AD.regionTitle(AD.REGIONS[1]) === '🌳 속삭이는 숲 ★' && AD.regionTitle(AD.REGIONS[0]) === '🏡 마을 들판', AD.regionTitle(AD.REGIONS[1]));
  check('지역 글자에 Emoji 12+ 없음', AD.REGIONS.every(r => !emoji12.test(AD.regionTitle(r))));
  // 경계 섞기: 숲/언덕 경계를 가로지르는 줄에서 두 지역이 섞여 나옴, 경계에서 멀면 한 지역만
  const at = (t) => ({ x: geo.villageX * (1 - t), y: geo.villageY * (1 - t) }); // 마을 → 11시 끝, 위험도 = t
  const lineMix = (t0, t1) => { const seen = new Map(); for (let i = 0; i <= 400; i++) { const p = at(t0 + (t1 - t0) * i / 400); const tx = Math.floor(p.x / T), ty = Math.floor(p.y / T); for (let k = -3; k <= 3; k++) { const r = AD.lookRegionIndex(geo, tx + k, ty - k); seen.set(r, (seen.get(r) ?? 0) + 1); } } return seen; };
  const b = AD.REGIONS[2].from, w = 12 / (geo.maxDist / T);
  const edge = lineMix(b - w, b + w);
  check('경계 근처는 두 지역 타일이 섞임', edge.size === 2 && Math.min(...edge.values()) > 300, JSON.stringify([...edge]));
  const mid = lineMix(0.22 - w, 0.22 + w);
  check('경계에서 멀면 한 지역만', mid.size === 1 && mid.has(1));
  // 섞임 폭: 경계에서 ±40칸 밖은 섞이지 않음
  const far = lineMix(b + 45 / (geo.maxDist / T), b + 60 / (geo.maxDist / T));
  check('섞이는 폭은 경계 둘레 수십 칸', far.size === 1 && far.has(2));
  let props = 0, n = 0; for (let ty = 600; ty < 700; ty++) for (let tx = 600; tx < 700; tx++) { n++; if (AD.hasProp(geo, tx, ty)) props++; }
  check('작은 장식은 드문드문 (자원 자리 피함)', props / n > 0.015 && props / n < 0.04 && !AD.hasProp(geo, 601, 601), `${(props / n * 100).toFixed(1)}%`);

  // ───────── 게임 안 ─────────
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 760 } }); const A = await ctx.newPage();
  A.on('pageerror', e => errors.push(e.message));
  await A.addInitScript(() => localStorage.setItem('coop-survival.name', '딸'));
  await A.goto(BASE + '?debug=1&quick=1&adv=1');
  await A.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 20000 });
  await send(A, 'chooseClass', { cls: 'warrior' }); await sleep(500);
  await A.evaluate(() => { window.__ev = { regionFound: [] }; window.__game.room.onMessage('regionFound', (e) => window.__ev.regionFound.push(e)); });
  await dbg(A, { action: 'god' });
  await clean(A);
  const loaded = await A.evaluate(() => ['adv_ground', 'adv_props', 'adv_waystone', 'adv_camp', 'adv_tree_meadow', 'adv_tree_shadow'].every(k => window.__game.game.textures.exists(k)));
  check('모험 그림 불러옴', loaded);
  check('처음엔 마을 들판만 발견', (await A.evaluate(() => window.__game.room.state.regionsFound)) === 'meadow');

  // 화면 속 바닥 타일 = 그 자리 지역 줄 (지역 i → 타일 번호 i*4 ~ i*4+3)
  const tileInfo = () => A.evaluate(() => {
    const sc = window.__game.game.scene.getScene('game');
    const r = window.__game.room; const me = r.state.players.get(r.sessionId);
    const out = { rows: {}, props: 0, trees: {} };
    sc.children.list.forEach((o) => {
      if (o.type === 'TilemapLayer') o.forEachTile((t) => { const row = Math.floor(t.index / 4); out.rows[row] = (out.rows[row] ?? 0) + 1; });
      if (o.type === 'Image' && o.texture?.key === 'adv_props') out.props++;
      if (o.type === 'Image' && String(o.texture?.key).startsWith('adv_tree_') && o.visible) out.trees[o.texture.key] = (out.trees[o.texture.key] ?? 0) + 1;
    });
    out.me = { x: me.x, y: me.y };
    return out;
  });
  const shots = [];
  const names = ['meadow', 'forest', 'hills', 'swamp', 'ashland', 'shadow'];
  const mids = [0.07, 0.22, 0.42, 0.62, 0.8, 0.94];
  for (let i = 0; i < 6; i++) {
    const p = at(mids[i]);
    await dbg(A, { action: 'tp', x: p.x, y: p.y }); await sleep(1800);
    await clean(A);
    const ti = await tileInfo();
    const rows = Object.entries(ti.rows).sort((a, b) => b[1] - a[1]);
    check(`${AD.REGIONS[i].name}: 바닥 타일이 그 지역`, Number(rows[0][0]) === i, JSON.stringify(rows.slice(0, 3)));
    const treeKeys = Object.keys(ti.trees);
    check(`${AD.REGIONS[i].name}: 장식 · 지역 나무`, ti.props > 5 && (treeKeys.length === 0 ? AD.REGIONS[i].resources.tree === undefined : ti.trees[`adv_tree_${names[i]}`] > 0), `장식 ${ti.props} · 나무 ${JSON.stringify(ti.trees)}`);
    if (i > 0) {
      await sleep(300);
      const found = await A.evaluate(() => window.__ev.regionFound.map(e => e.region));
      const ann = await txt(A, '#announce');
      check(`${AD.REGIONS[i].name}: 처음 들어가면 지역 이름 크게`, found.includes(i) && ann.includes(AD.regionTitle(AD.REGIONS[i])), ann);
    }
    const file = `${OUT}region_${names[i]}.png`;
    await A.screenshot({ path: file });
    shots.push(file);
  }
  check('발견한 지역 6곳 모두 기록', (await A.evaluate(() => window.__game.room.state.regionsFound)) === names.join(','));
  // 다시 가면 큰 알림 없음
  const before = (await A.evaluate(() => window.__ev.regionFound.length));
  await dbg(A, { action: 'tp', ...at(0.22) }); await sleep(1500);
  check('이미 가 본 지역은 다시 크게 알리지 않음', (await A.evaluate(() => window.__ev.regionFound.length)) === before);
  // 경계 화면 (숲 ↔ 언덕)
  await dbg(A, { action: 'tp', ...at(AD.REGIONS[2].from) }); await sleep(1800); await clean(A);
  const ti = await tileInfo();
  check('경계 화면: 두 지역 타일이 함께 깔림', Object.keys(ti.rows).length >= 2, JSON.stringify(ti.rows));
  await A.screenshot({ path: OUT + 'region_border.png' });
  // 장식은 지나갈 수 있음 (서버 충돌과 무관): 장식 칸으로 순간이동해도 그대로
  let propTile = null; const c = { tx: Math.floor(at(0.22).x / T), ty: Math.floor(at(0.22).y / T) };
  for (let dy = -10; dy <= 10 && !propTile; dy++) for (let dx = -10; dx <= 10 && !propTile; dx++) if (AD.hasProp(geo, c.tx + dx, c.ty + dy)) propTile = { x: (c.tx + dx + 0.5) * T, y: (c.ty + dy + 0.5) * T };
  await dbg(A, { action: 'tp', ...propTile }); await sleep(500);
  const mp = (await tileInfo()).me;
  check('장식 위로 지나갈 수 있음', Math.hypot(mp.x - propTile.x, mp.y - propTile.y) < 4, JSON.stringify(mp));
  // 저장에 발견 지역
  await dbg(A, { action: 'saveNow' }); await sleep(1200);
  const code = await A.evaluate(() => window.__game.room.roomId);
  const raw = fs.readFileSync(`${OUT}saves_a/${code}.save.json`, 'utf8');
  const save = JSON.parse(require('zlib').inflateRawSync(Buffer.from(raw.slice(3), 'base64')).toString('utf8'));
  check('발견한 지역은 저장됨', JSON.stringify(save.adventure.regions) === JSON.stringify(names), JSON.stringify(save.adventure.regions));
  check('페이지 에러 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  fs.writeFileSync(OUT + 'region_shots.json', JSON.stringify(shots));
  console.log(fails ? `\n❌ ${fails}개 실패` : '\n✅ 모두 통과');
  await browser.close(); server.kill();
  process.exit(fails ? 1 : 0);
})().catch(async (e) => { console.error(e); global.__srv?.kill(); process.exit(1); });
