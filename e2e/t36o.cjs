// 36단계 12: 광석 모양 — 철 네모 · 구리 동글 · 수정 뾰족 · 금 별 (맵의 광석 바위 + 자원 아이콘)
// 컬러/흑백 비교 그림을 만들고, 흑백에서도 네 모양이 서로 다른지(실루엣 차이) 검사
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = 3369, BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('s36');
const C = require(E2E.ROOT + '/server/dist/shared/src/constants.js');
const ORES = [['ore', 'ore_vein', '철 · 네모'], ['copper_ore', 'copper_vein', '구리 · 동글'], ['crystal_ore', 'crystal_node', '수정 · 뾰족'], ['gold_ore', 'gold_vein', '금 · 별']];

(async () => {
  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1' });
  const browser = await chromium.launch();
  const errors = [];
  try {
    const p = await (await browser.newContext({ viewport: { width: 1280, height: 820 }, deviceScaleFactor: 2 })).newPage();
    p.on('pageerror', e => errors.push(e.message));
    await p.addInitScript(() => localStorage.setItem('coop-survival.tutorialDone', '1'));
    await p.goto(BASE + '?debug=1&quick=1');
    await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
    await sleep(800);
    // 자원 아이콘(<img class="ri">)은 문구 안 자원 이모지를 그림으로 바꿔 줌 → 알림 한 줄에 광석 이모지를 넣어 아이콘을 얻음
    const icons = await p.evaluate((list) => {
      const out = {};
      for (const [id, label] of list) {
        const img = [...document.querySelectorAll('img.ri')].find(i => i.alt === label);
        if (img) out[id] = img.src;
      }
      return out;
    }, ORES.map(([id]) => [id, C.RESOURCE_TYPES[id].label]));
    // HUD 에 아직 없는 광석 아이콘은 건설 바·도움말 등에서 못 찾을 수 있으니, 페이지 모듈을 통해 직접 그림
    const missing = ORES.map(o => o[0]).filter(id => !icons[id]);
    if (missing.length) {
      const more = await p.evaluate(async (ids) => {
        const m = await import('/src/ui/resIcons.ts').catch(() => null);
        const o = {};
        if (m) for (const id of ids) o[id] = m.resIconUrl(id);
        return o;
      }, missing);
      Object.assign(icons, more);
    }
    const rocks = await p.evaluate((keys) => { const g = window.__game.game.scene.getScene('game'); const o = {}; for (const k of keys) o[k] = g.textures.exists(k) ? g.textures.getBase64(k) : null; return o; }, ORES.map(o => o[1]));
    check('광석 바위 그림 4개', ORES.every(o => rocks[o[1]]), JSON.stringify(Object.keys(rocks).filter(k => rocks[k])));
    check('광석 자원 아이콘 4개', ORES.every(o => icons[o[0]]), JSON.stringify(Object.keys(icons)));

    // 비교 그림: 윗줄 컬러, 아랫줄 흑백 (바위 + 아이콘)
    const sheet = await browser.newPage({ viewport: { width: 980, height: 560 }, deviceScaleFactor: 2 });
    const cell = (o, gray) => `<div class="c"><div class="row"><img class="rock" src="${rocks[o[1]]}" style="${gray ? 'filter:grayscale(1)' : ''}"><img class="ico" src="${icons[o[0]]}" style="${gray ? 'filter:grayscale(1)' : ''}"></div><div class="t">${o[2]}</div></div>`;
    await sheet.setContent(`<html><body style="margin:0;background:#3d5a3a;font-family:sans-serif;color:#fff">
      <style>.c{display:inline-block;width:230px;text-align:center;margin:6px 0}.row{display:flex;align-items:center;justify-content:center;gap:14px}.rock{width:120px;height:120px;image-rendering:pixelated}.ico{width:64px;height:64px}.t{font-size:18px;margin-top:4px}h3{margin:10px 16px 0;font-size:18px}</style>
      <h3>컬러</h3><div>${ORES.map(o => cell(o, false)).join('')}</div>
      <h3>흑백 (색을 빼도 모양으로 구분)</h3><div style="filter:grayscale(1)">${ORES.map(o => cell(o, true)).join('')}</div></body></html>`);
    await sleep(300);
    await sheet.screenshot({ path: OUT + '/ore_shapes_gray.png' });

    // 흑백 실루엣 차이: 아이콘을 흑백으로 바꿔 어두운 테두리(모양)만 남긴 뒤 서로 다른 칸 비율
    const masks = await sheet.evaluate(async (urls) => {
      const res = {};
      for (const [id, url] of Object.entries(urls)) {
        const img = new Image(); img.src = url; await img.decode();
        const c = document.createElement('canvas'); c.width = c.height = 48;
        const x = c.getContext('2d'); x.drawImage(img, 0, 0, 48, 48);
        const d = x.getImageData(0, 0, 48, 48).data; const m = [];
        for (let i = 0; i < d.length; i += 4) { const g = 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]; m.push(d[i + 3] > 128 ? (g < 60 ? 2 : 1) : 0); }
        res[id] = m;
      }
      return res;
    }, icons);
    const ids = ORES.map(o => o[0]);
    let minDiff = 1, pair = '';
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
      const a = masks[ids[i]], b = masks[ids[j]]; let n = 0, on = 0;
      for (let k = 0; k < a.length; k++) { if (a[k] || b[k]) { on++; if (a[k] !== b[k]) n++; } }
      const r = n / Math.max(1, on);
      if (r < minDiff) { minDiff = r; pair = `${ids[i]}-${ids[j]}`; }
    }
    check('흑백에서도 아이콘 모양이 서로 다름 (가장 비슷한 두 개도 8% 이상 차이)', minDiff >= 0.08, `${Math.round(minDiff * 100)}% (${pair})`);
    check('페이지 오류 없음', errors.length === 0, errors.slice(0, 2).join(' | '));
  } finally {
    await browser.close();
  }
  console.log(fails ? `FAILS ${fails}` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
