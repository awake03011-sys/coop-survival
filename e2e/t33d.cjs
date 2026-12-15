// 33단계 4: 광석 색 = 자원 아이콘 색 · 광석끼리 구별 · 이름 표시 · 비교 스크린샷
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = 3394, BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('s33');
const SAVES = OUT + 'saves_d';
fs.mkdirSync(OUT, { recursive: true });
fs.rmSync(SAVES, { recursive: true, force: true });
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const inGame = (p) => p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
const ORE = { ore_vein: ['ore', 'iron', '철'], copper_vein: ['copper_ore', 'copper', '구리'], gold_vein: ['gold_ore', 'gold', '금'], crystal_node: ['crystal_ore', 'crystal', '수정'] };
const COLORS = { ore: '#cfd6e0', copper_ore: '#c8602e', gold_ore: '#f4c430', crystal_ore: '#5fd0f7' };
(async () => {
  const server = spawn('node', ['server/dist/server/src/index.js'], { cwd: E2E.ROOT, env: { ...process.env, DEBUG_COMMANDS: '1', PORT: String(PORT), SAVE_DIR: SAVES }, stdio: ['ignore', 'ignore', 'inherit'] });
  for (let i = 0; i < 50; i++) { try { await fetch(BASE + 'health'); break; } catch { await sleep(200); } }
  const browser = await chromium.launch();
  const errors = [];
  try {
    const ctx = await browser.newContext({ viewport: { width: 1100, height: 760 } });
    const A = await ctx.newPage();
    A.on('pageerror', e => errors.push(e.message));
    await A.addInitScript(() => localStorage.setItem('coop-survival.tutorialDone', '1'));
    await A.goto(BASE + '?debug=1&quick=1'); await inGame(A);
    await send(A, 'chooseClass', { cls: 'hunter' }); await sleep(500);
    await dbg(A, { action: 'god' });

    // ── 1) 텍스처 픽셀: 아이콘 색(mid)이 박혀 있고, 옛 초록/분홍 점 없음 ──
    const px = await A.evaluate(([ORE, COLORS]) => {
      const tm = window.__game.game.textures;
      const hex = (r, g, b) => '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('');
      const out = {};
      for (const [key, [res]] of Object.entries(ORE)) {
        const img = tm.get(key).getSourceImage();
        const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
        const g = c.getContext('2d'); g.drawImage(img, 0, 0);
        const d = g.getImageData(0, 0, c.width, c.height).data;
        const cnt = {}; let green = 0;
        for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 200) continue; const h = hex(d[i], d[i + 1], d[i + 2]); cnt[h] = (cnt[h] || 0) + 1; if (['#ef914f', '#d14b34', '#f1c471', '#f2eaf1', '#5f7160', '#8d977f'].includes(h)) green++; }
        out[key] = { mid: cnt[COLORS[res]] || 0, old: green, w: c.width };
      }
      return out;
    }, [ORE, COLORS]);
    for (const [k, v] of Object.entries(px)) check(`${k}: 광석 점 = 아이콘 색 ${COLORS[ORE[k][0]]} (${v.mid}픽셀), 옛 팔레트 없음`, v.mid >= 4 && v.old === 0, JSON.stringify(v));

    // ── 2) 아이콘도 같은 색을 씀 ──
    const icon = await A.evaluate(async ([ORE, COLORS]) => {
      const out = {};
      for (const [, [res]] of Object.entries(ORE)) {
        const url = window.__game.resIconUrl(res);
        const img = new Image(); img.src = url; await img.decode();
        const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
        const g = c.getContext('2d'); g.drawImage(img, 0, 0);
        const d = g.getImageData(0, 0, c.width, c.height).data;
        const want = COLORS[res]; const [r, gg, b] = [1, 3, 5].map(i => parseInt(want.slice(i, i + 2), 16));
        let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200 && Math.abs(d[i] - r) < 4 && Math.abs(d[i + 1] - gg) < 4 && Math.abs(d[i + 2] - b) < 4) n++;
        out[res] = n;
      }
      return out;
    }, [ORE, COLORS]);
    for (const [k, n] of Object.entries(icon)) check(`아이콘 ${k}: 같은 색 ${COLORS[k]} 사용`, n > 0, `${n}픽셀`);

    // ── 3) 광석끼리 색이 확실히 다름 (RGB 거리) ──
    const rgb = (h) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
    const keys = Object.keys(COLORS); let minD = 1e9, pair = '';
    for (let i = 0; i < keys.length; i++) for (let j = i + 1; j < keys.length; j++) { const a = rgb(COLORS[keys[i]]), b = rgb(COLORS[keys[j]]); const d = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); if (d < minD) { minD = d; pair = keys[i] + '/' + keys[j]; } }
    check('광석끼리 색 거리 ≥ 90', minD >= 90, `${pair} ${minD.toFixed(0)}`);

    // ── 4) 가까이 가면 이름 ──
    const near = await A.evaluate(() => { const s = window.__game.game.scene.getScene('game'); const me = s.prediction.position; let best = null, bd = 1e12; s.resources.forEach((r) => { if (!r.oreName || !r.alive) return; const d = (r.x - me.x) ** 2 + (r.y - me.y) ** 2; if (d < bd) { bd = d; best = { x: r.x, y: r.y, name: r.oreName }; } }); return best; });
    check('맵에 광석 있음', !!near, JSON.stringify(near));
    await dbg(A, { action: 'tp', x: near.x + 40, y: near.y + 10 }); await sleep(900);
    const lab = await A.evaluate(() => { const s = window.__game.game.scene.getScene('game'); const t = s.oreLabel; return t && t.visible ? { text: t.text, color: t.style.color } : null; });
    check(`가까이 가면 이름: "${near.name}"`, lab && lab.text === near.name, JSON.stringify(lab));
    await A.screenshot({ path: OUT + 'ore_label_near.png' });
    // 멀어지면 사라짐
    await dbg(A, { action: 'tp', x: near.x + 400, y: near.y + 300 }); await sleep(900);
    const lab2 = await A.evaluate(() => { const s = window.__game.game.scene.getScene('game'); s.input.activePointer.x = 0; s.input.activePointer.y = 0; return !!s.oreLabel?.visible; });
    await sleep(300);
    const lab2b = await A.evaluate(() => !!window.__game.game.scene.getScene('game').oreLabel?.visible);
    check('멀어지면 이름 사라짐', !lab2b, String(lab2));
    // 마우스를 올리면 이름 (멀리 있어도)
    await dbg(A, { action: 'tp', x: near.x + 220, y: near.y + 120 }); await sleep(900);
    const scr = await A.evaluate(([x, y]) => { const cam = window.__game.game.scene.getScene('game').cameras.main; const c = window.__game.game.canvas.getBoundingClientRect(); return { x: c.left + (x - cam.worldView.x) * cam.zoom, y: c.top + (y - 8 - cam.worldView.y) * cam.zoom }; }, [near.x, near.y]);
    await A.mouse.move(scr.x, scr.y); await sleep(500);
    const lab3 = await A.evaluate(() => { const t = window.__game.game.scene.getScene('game').oreLabel; return t && t.visible ? t.text : null; });
    check('마우스를 올리면 이름', lab3 === near.name, String(lab3));
    await A.mouse.move(5, 700); await sleep(400);

    // ── 5) 비교 판: 광석 바위 × 4 + 광석 아이콘 + 제련 아이콘 ──
    await A.evaluate(async (ORE) => {
      const tm = window.__game.game.textures;
      const box = document.createElement('div');
      box.id = 'ore-compare';
      box.style.cssText = 'position:fixed;inset:0;z-index:99999;background:#2b3a2a;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;font:bold 18px sans-serif;color:#fff';
      box.innerHTML = '<div style="font-size:24px;margin-bottom:6px">광석 바위 (맵) ↔ 자원 아이콘 (HUD·가방)</div>';
      const row = document.createElement('div'); row.style.cssText = 'display:flex;gap:28px';
      for (const [key, [res, bar, name]] of Object.entries(ORE)) {
        const col = document.createElement('div'); col.style.cssText = 'display:flex;flex-direction:column;align-items:center;gap:10px;background:#00000040;padding:14px 18px;border-radius:12px';
        const img = tm.get(key).getSourceImage();
        const c = document.createElement('canvas'); c.width = img.width * 4; c.height = img.height * 4; c.style.imageRendering = 'pixelated';
        const g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(img, 0, 0, c.width, c.height);
        col.appendChild(c);
        const t = document.createElement('div'); t.textContent = name + ' 광맥'; col.appendChild(t);
        const ic = document.createElement('div'); ic.style.cssText = 'display:flex;gap:14px;align-items:center';
        for (const r of [res, bar]) { const i = document.createElement('img'); i.src = window.__game.resIconUrl(r); i.style.cssText = 'width:64px;height:64px;image-rendering:pixelated'; ic.appendChild(i); }
        col.appendChild(ic);
        const t2 = document.createElement('div'); t2.style.fontSize = '14px'; t2.textContent = '광석 · 제련'; col.appendChild(t2);
        row.appendChild(col);
      }
      box.appendChild(row);
      document.body.appendChild(box);
      await Promise.all([...box.querySelectorAll('img')].map(i => i.decode()));
    }, ORE);
    await A.screenshot({ path: OUT + 'ore_compare.png' });
    await A.evaluate(() => document.getElementById('ore-compare').remove());
    check('페이지 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  } catch (e) { fails++; console.log('❌ 예외', e); }
  finally { await browser.close(); server.kill(); }
  console.log(fails ? `FAIL ${fails}` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
