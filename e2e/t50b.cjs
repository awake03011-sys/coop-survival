// 50단계 5: 광석 그림 (ore-art 브랜치 그림 → client/public/assets/ores/, scripts/make-ore-art.py)
//   ① 필드 노드 5종 (철·구리·금·수정 + 돌 = 회색 돌무더기) 이 파일 그림 · 부드럽게(LINEAR) · 코드로 그린 광석 없음
//   ② 밤에도 보이게 밝고 아주 얇은 테두리 · 색을 빼도 모양으로 구분
//   ③ 캐면서 작아지고 금이 감 (남은 체력 2/3 · 1/3) · 다 캐면 사라지고 부스러기 (기존 방식)
//   ④ 자원 아이콘 (창고 줄·상점): 원석 = 48px 그림 · 정제 자원 = 같은 그림 + 작은 반짝임 · 부드럽게
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3451), OUT = E2E.outDir('s50b');
const NODES = { ore_vein: 'iron', copper_vein: 'copper', gold_vein: 'gold', crystal_node: 'crystal', rock: 'silver' };
const NAMES = { ore_vein: '철광석', copper_vein: '구리', gold_vein: '금', crystal_node: '수정', rock: '돌' };
const ICONS = { stone: 'silver', ore: 'iron', iron: 'iron_bar', copper_ore: 'copper', copper: 'copper_bar', gold_ore: 'gold', gold: 'gold_bar', crystal_ore: 'crystal', crystal: 'crystal_bar' };

(async () => {
  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1', DAY_SECONDS: '1200' });
  const browser = await chromium.launch();
  const errors = [];
  try {
    const A = await (await browser.newContext({ viewport: { width: 1280, height: 820 } })).newPage();
    A.on('pageerror', e => errors.push(e.message));
    await A.addInitScript(() => localStorage.setItem('coop-survival.tutorialDone', '1'));
    await A.goto(`http://localhost:${PORT}/?debug=1&quick=1`);
    await A.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
    await A.evaluate(() => window.__game.room.send('chooseClass', { cls: 'gatherer' })); await sleep(600);
    const g = (fn, arg) => A.evaluate(fn, arg);
    const dbg = (m) => g((m) => window.__game.room.send('debug', m), m);

    // ══ ① 필드 노드 그림 ══
    // 텍스처 그림 = assets/ores/ 파일 그림 (Phaser 는 blob 주소로 불러오므로 픽셀로 비교)
    const tex = await g(async (nodes) => {
      const s = window.__game.game.scene.getScene('game'); const out = {};
      const pix = (img) => { const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const x = c.getContext('2d'); x.drawImage(img, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data; let h = 0; for (let i = 0; i < d.length; i += 7) h = (h * 31 + d[i]) >>> 0; return `${c.width}x${c.height}:${h}`; };
      for (const [k, n] of Object.entries(nodes)) {
        out[k] = {};
        for (const [key, file] of [[k, `node_${n}`], [`${k}_c1`, `node_${n}_c1`], [`${k}_c2`, `node_${n}_c2`], [`${k}_remains`, `rem_${n}`]]) {
          if (!s.textures.exists(key)) { out[k][key] = null; continue; }
          const t = s.textures.get(key); const src = t.getSourceImage();
          const f = new Image(); f.src = `assets/ores/${file}.png`; await f.decode();
          out[k][key] = { same: pix(src) === pix(f), canvas: src instanceof HTMLCanvasElement, linear: t.source[0].scaleMode === 0 };
        }
      }
      return out;
    }, NODES);
    const okFile = (k, key) => tex[k][key] && tex[k][key].same && !tex[k][key].canvas;
    check('필드 노드 5종 = ore-art 그림 (철·구리·금·수정·돌무더기, 코드로 그린 것 아님)', Object.keys(NODES).every(k => okFile(k, k)), JSON.stringify(Object.fromEntries(Object.keys(NODES).map(k => [k, tex[k][k]]))));
    check('금 간 그림 2단계 · 다 캔 자리 그림도 같은 그림에서', Object.keys(NODES).every(k => okFile(k, `${k}_c1`) && okFile(k, `${k}_c2`) && okFile(k, `${k}_remains`)));
    check('확대·축소 부드럽게 (LINEAR)', Object.values(tex).every(o => Object.values(o).every(v => v?.linear)));
    const shown = await g(() => { const s = window.__game.game.scene.getScene('game'); const out = {}; for (const r of s.resources.values()) { if (!r.art || out[r.kind]) continue; const m = r.main; out[r.kind] = { w: Math.round(m.displayWidth), h: Math.round(m.displayHeight), key: m.texture.key }; } return out; });
    check('화면 크기 알맞음 (약 35~50px)', Object.values(shown).length >= 3 && Object.values(shown).every(v => Math.max(v.w, v.h) >= 32 && Math.max(v.w, v.h) <= 52), JSON.stringify(shown));

    // ══ ② 밝은 얇은 테두리 · 흑백 실루엣 ══
    const look = await g(async (nodes) => {
      const s = window.__game.game.scene.getScene('game'); const out = {};
      for (const k of Object.keys(nodes)) {
        const img = s.textures.get(k).getSourceImage();
        const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const x = c.getContext('2d'); x.drawImage(img, 0, 0);
        const d = x.getImageData(0, 0, c.width, c.height).data;
        // 줄마다 왼쪽·오른쪽 끝 (처음 보이는 칸) 의 밝기
        let lum = 0, n = 0;
        for (let y = 0; y < c.height; y++) for (const dir of [1, -1]) {
          for (let i = 0; i < c.width; i++) { const xx = dir > 0 ? i : c.width - 1 - i; const p = (y * c.width + xx) * 4; if (d[p + 3] > 90) { lum += 0.3 * d[p] + 0.59 * d[p + 1] + 0.11 * d[p + 2]; n++; break; } }
        }
        // 48x40 흑백 실루엣
        const c2 = document.createElement('canvas'); c2.width = 48; c2.height = 40; const x2 = c2.getContext('2d'); x2.drawImage(img, 0, 0, 48, 40);
        const d2 = x2.getImageData(0, 0, 48, 40).data; const m = []; for (let i = 0; i < d2.length; i += 4) m.push(d2[i + 3] > 128 ? 0.3 * d2[i] + 0.59 * d2[i + 1] + 0.11 * d2[i + 2] : -1);
        out[k] = { edge: Math.round(lum / Math.max(1, n)), mask: m };
      }
      return out;
    }, NODES);
    check('밤에도 보이게 밝은 테두리 (가장자리 밝기 170 이상)', Object.values(look).every(v => v.edge >= 170), JSON.stringify(Object.fromEntries(Object.entries(look).map(([k, v]) => [k, v.edge]))));
    // 흑백으로 바꾼 그림끼리 차이 (모양 + 밝고 어두운 무늬): 한쪽만 있는 칸은 1, 둘 다 있는 칸은 밝기 차이
    const ks = Object.keys(look); let minDiff = 1, pair = '';
    for (let i = 0; i < ks.length; i++) for (let j = i + 1; j < ks.length; j++) { const a = look[ks[i]].mask, b = look[ks[j]].mask; let n = 0, all = 0; for (let q = 0; q < a.length; q++) { if (a[q] < 0 && b[q] < 0) continue; all++; n += a[q] < 0 || b[q] < 0 ? 1 : Math.min(1, Math.abs(a[q] - b[q]) / 80); } const r = n / Math.max(1, all); if (r < minDiff) { minDiff = r; pair = `${ks[i]}-${ks[j]}`; } }
    check('색을 빼도 구분 (흑백 그림끼리 가장 비슷한 둘도 15% 이상 다름)', minDiff >= 0.15, `${Math.round(minDiff * 100)}% (${pair})`);

    // ══ ③ 캐면서 작아지고 금이 감 ══
    const me = await g(() => { const r = window.__game.room; const p = r.state.players.get(r.sessionId); return { tx: Math.floor(p.x / 32), ty: Math.floor(p.y / 32) }; });
    const spots = { rock: [3, 0], copper_vein: [3, 3] };
    for (const [kind, [dx, dy]] of Object.entries(spots)) await dbg({ action: 'nodeAt', kind, tx: me.tx + dx, ty: me.ty + dy });
    await sleep(600);
    const ids = await g(([me, spots]) => { const out = {}; window.__game.room.state.resources.forEach((n, id) => { for (const [k, [dx, dy]] of Object.entries(spots)) if (n.kind === k && Math.floor(n.x / 32) === me.tx + dx && Math.floor(n.y / 32) === me.ty + dy) out[k] = id; }); return out; }, [me, spots]);
    const hpLook = (id) => g((id) => window.__game.game.scene.getScene('game').resources.get(id)?.hpLook, id);
    const full = await hpLook(ids.rock);
    await dbg({ action: 'nodeHp', id: ids.rock, hp: 3 }); await sleep(400); // 5 중 3 → 금 1
    const mid = await hpLook(ids.rock);
    await dbg({ action: 'nodeHp', id: ids.rock, hp: 1 }); await sleep(400); // 5 중 1 → 금 2
    const low = await hpLook(ids.rock);
    check('처음엔 금 없음 · 원래 크기', full && full.crack === 0 && Math.abs(full.scale - 1) < 0.01, JSON.stringify(full));
    check('캐면 조금 작아지고 금이 감 (2/3 아래)', mid && mid.crack === 1 && mid.key === 'rock_c1' && mid.scale < 0.97 && mid.scale > 0.85, JSON.stringify(mid));
    check('더 캐면 더 작아지고 금이 더 감 (1/3 아래)', low && low.crack === 2 && low.key === 'rock_c2' && low.scale < mid.scale && low.scale >= 0.8, JSON.stringify(low));
    await dbg({ action: 'nodeHp', id: ids.copper_vein, hp: 2 }); await sleep(400);
    const cu = await hpLook(ids.copper_vein);
    check('광석도 같은 방식 (구리 6 중 2)', cu && cu.crack === 2 && cu.key === 'copper_vein_c2', JSON.stringify(cu));
    await A.screenshot({ path: OUT + 'mining.png', clip: { x: 640 - 40, y: 410 - 120, width: 300, height: 260 } });
    await dbg({ action: 'nodeHp', id: ids.rock, hp: 0 }); await sleep(500);
    const gone = await g((id) => { const v = window.__game.game.scene.getScene('game').resources.get(id); return { alive: v.alive, rem: v.remains.visible, key: v.remains.texture.key }; }, ids.rock);
    check('다 캐면 사라지고 부스러기 (기존 방식 그대로)', !gone.alive && gone.rem && gone.key === 'rock_remains', JSON.stringify(gone));

    // ══ ④ 자원 아이콘 ══
    const icons = await g((ids) => Object.fromEntries(ids.map(id => [id, window.__game.resIconUrl(id)])), Object.keys(ICONS));
    check('자원 아이콘: 돌·원석 = 48px 그림 · 정제 자원 = 반짝임 붙은 그림', Object.entries(ICONS).every(([id, f]) => icons[id] === `assets/ores/icon_${f}.png`), JSON.stringify(icons));
    const px = await g(async (icons) => {
      const out = {};
      for (const [id, url] of Object.entries(icons)) {
        const img = new Image(); img.src = url; await img.decode();
        const c = document.createElement('canvas'); c.width = c.height = 48; const x = c.getContext('2d'); x.drawImage(img, 0, 0);
        out[id] = { w: img.naturalWidth, d: [...x.getImageData(0, 0, 48, 48).data] };
      }
      return Object.fromEntries(Object.entries(out).map(([id, v]) => [id, { w: v.w, tr: (() => { let n = 0; for (let y = 0; y < 20; y++) for (let xx = 28; xx < 48; xx++) { const p = (y * 48 + xx) * 4; if (v.d[p + 3] > 200 && v.d[p] > 235 && v.d[p + 1] > 235 && v.d[p + 2] > 235) n++; } return n; })() }]));
    }, icons);
    check('아이콘 그림 48px', Object.values(px).every(v => v.w === 48), JSON.stringify(Object.fromEntries(Object.entries(px).map(([k, v]) => [k, v.w]))));
    const pairs = [['ore', 'iron'], ['copper_ore', 'copper'], ['gold_ore', 'gold'], ['crystal_ore', 'crystal']];
    check('정제 자원은 오른쪽 위 작은 반짝임으로 원석과 구분', pairs.every(([o, b]) => px[b].tr >= px[o].tr + 8), JSON.stringify(pairs.map(([o, b]) => `${o}:${px[o].tr} ${b}:${px[b].tr}`)));
    const hud = await g(() => [...document.querySelectorAll('#stock-row img.ri')].map(i => ({ src: i.getAttribute('src'), r: getComputedStyle(i).imageRendering })));
    check('창고 줄 아이콘도 그림 (부드럽게 · 이모지 아님)', hud.some(h => h.src.startsWith('assets/ores/icon_')) && hud.every(h => h.r === 'auto'), JSON.stringify(hud.filter(h => h.src.includes('ores')).slice(0, 3)));
    // 상점 창도 같은 resIcon() 을 씀 (shopPanel.ts) → 위 아이콘 주소 검사로 함께 확인

    // 비교 그림: 윗줄 컬러 · 아랫줄 흑백 · 노드 / 금 1 / 금 2 / 부스러기 / 원석 아이콘 / 정제 아이콘
    {
      const urls = await g((nodes) => { const s = window.__game.game.scene.getScene('game'); return Object.keys(nodes).map(k => [k, s.textures.getBase64(k), s.textures.getBase64(`${k}_c1`), s.textures.getBase64(`${k}_c2`), s.textures.getBase64(`${k}_remains`)]); }, NODES);
      const iconOf = { ore_vein: ['ore', 'iron'], copper_vein: ['copper_ore', 'copper'], gold_vein: ['gold_ore', 'gold'], crystal_node: ['crystal_ore', 'crystal'], rock: ['stone', null] };
      const sheet = await browser.newPage({ viewport: { width: 900, height: 700 } });
      await sheet.goto(`http://localhost:${PORT}/`);
      const row = (gray) => urls.map(([k, a, b, c, r]) => `<div class="r" style="${gray ? 'filter:grayscale(1)' : ''}"><b>${NAMES[k]}</b>${[a, b, c].map(u => `<img class="n" src="${u}">`).join('')}<img class="m" src="${r}">${iconOf[k].map(i => i ? `<img class="i" src="${icons[i]}">` : '<span class="i"></span>').join('')}</div>`).join('');
      await sheet.setContent(`<html><head><base href="http://localhost:${PORT}/"></head><body style="margin:0;background:#1c2236;color:#fff;font-family:sans-serif"><style>.r{display:flex;align-items:center;gap:10px;margin:3px 10px}.r b{width:60px}.n{width:56px}.m{width:28px}.i{width:40px;height:40px}h3{margin:6px 10px;font-size:14px}</style><h3>노드 · 금 1 · 금 2 · 다 캔 자리 · 원석 아이콘 · 정제 아이콘 (밤 배경)</h3>${row(false)}<h3>흑백</h3>${row(true)}</body></html>`);
      await sleep(400); await sheet.screenshot({ path: OUT + 'ores.png', fullPage: true }); await sheet.close();
    }
    check('페이지 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  } catch (e) { fails++; console.log('❌ 예외', e); }
  finally { await browser.close(); console.log(`fails=${fails}`); process.exit(fails ? 1 : 0); }
})();
