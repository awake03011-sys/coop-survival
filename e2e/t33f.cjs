// 33단계 6: F9 사진 모드 (UI 숨김 · 이름표/체력바 옵션) · F12 PNG 저장
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3396), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('s33');
const SAVES = OUT + 'saves_f';
fs.rmSync(SAVES, { recursive: true, force: true });
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const inGame = (p) => p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
// 머리 위 이름표 · 체력바가 그려지는지 (willRender)
const probe = (p) => p.evaluate(() => {
  const s = window.__game.game.scene.getScene('game'); const cam = s.cameras.main; const v = s.localView;
  const hud = document.getElementById('hud') || document.querySelector('.hud-row')?.parentElement;
  return { label: v.label.willRender(cam), bar: v.bar.bg.willRender(cam) || v.bar.fill.willRender(cam), barVisible: v.bar.bg.visible,
    hudShown: !!hud && getComputedStyle(hud).display !== 'none', ctrl: getComputedStyle(document.getElementById('controls')).display !== 'none',
    mini: getComputedStyle(document.getElementById('minimap') || document.body).display !== 'none', photo: document.body.classList.contains('photo-mode') };
});
(async () => {
  const server = spawn('node', ['server/dist/server/src/index.js'], { cwd: E2E.ROOT, env: { ...process.env, DEBUG_COMMANDS: '1', PORT: String(PORT), SAVE_DIR: SAVES }, stdio: ['ignore', 'ignore', 'inherit'] });
  for (let i = 0; i < 50; i++) { try { await fetch(BASE + 'health'); break; } catch { await sleep(200); } }
  const browser = await chromium.launch();
  const errors = [];
  try {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, acceptDownloads: true });
    const A = await ctx.newPage();
    A.on('pageerror', e => errors.push(e.message));
    await A.addInitScript(() => localStorage.setItem('coop-survival.tutorialDone', '1'));
    await A.goto(BASE + '?debug=1&quick=1'); await inGame(A);
    await send(A, 'chooseClass', { cls: 'knight' }); await sleep(600);
    await dbg(A, { action: 'safeOff' }); await dbg(A, { action: 'spawn', kind: 'zombie', count: 1 }).catch(() => {});
    // 체력바가 보이게 조금 다침
    await A.evaluate(() => { const v = window.__game.game.scene.getScene('game').localView; v.bar.set(0.6); });
    await A.mouse.move(640, 360);
    const p0 = await probe(A);
    check('평소: 이름표·체력바·HUD 보임', p0.label && p0.bar && p0.hudShown && p0.ctrl && !p0.photo, JSON.stringify(p0));
    await A.screenshot({ path: OUT + 'photo_before.png' });
    await A.keyboard.press('F9'); await sleep(300);
    const p1 = await probe(A);
    check('F9: UI 모두 숨김 (HUD·버튼·미니맵)', p1.photo && !p1.hudShown && !p1.ctrl && !p1.mini, JSON.stringify(p1));
    check('F9: 이름표·체력바도 안 그림 (기본 옵션)', !p1.label && !p1.bar, JSON.stringify(p1));
    check('사진 모드는 게임 상태를 안 바꿈 (체력바 visible 그대로)', p1.barVisible === true);
    const domVisible = await A.evaluate(() => [...document.body.children].filter(e => e.id !== 'game' && e.id !== 'photo-saved' && e.tagName !== 'SCRIPT' && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().width > 0).map(e => e.id || e.className));
    check('게임 그림 말고 화면 위 DOM 없음', domVisible.length === 0, domVisible.join(','));
    await A.screenshot({ path: OUT + 'photo_mode.png' });
    // F12: PNG 저장
    const [dl] = await Promise.all([A.waitForEvent('download', { timeout: 8000 }), A.keyboard.press('F12')]);
    const fpath = OUT + 'f10_' + dl.suggestedFilename();
    await dl.saveAs(fpath);
    const buf = fs.readFileSync(fpath);
    const isPng = buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20);
    check('F12: PNG 파일 저장 (goodnight-critters-…png)', isPng && /^goodnight-critters-\d{8}-\d{6}\.png$/.test(dl.suggestedFilename()) && w >= 1280 && h >= 720, `${dl.suggestedFilename()} ${w}x${h} ${buf.length}B`);
    // 사진이 까맣지 않음
    const notBlank = await A.evaluate(async (b64) => { const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode(); const c = document.createElement('canvas'); c.width = 64; c.height = 36; const g = c.getContext('2d'); g.drawImage(img, 0, 0, 64, 36); const d = g.getImageData(0, 0, 64, 36).data; const set = new Set(); for (let i = 0; i < d.length; i += 4) set.add(d[i] >> 4 << 8 | d[i + 1] >> 4 << 4 | d[i + 2] >> 4); return set.size; }, buf.toString('base64'));
    check('저장한 사진에 게임 그림이 담김 (색 여러 개)', notBlank > 20, `색 ${notBlank}`);
    const note = await A.evaluate(() => document.getElementById('photo-saved').textContent);
    check('사진 저장 알림', note.includes('📷'), note);
    // F9 한 번 더 = 다시 보임
    await A.keyboard.press('F9'); await sleep(300);
    const p2 = await probe(A);
    check('F9 다시: UI·이름표·체력바 돌아옴', !p2.photo && p2.hudShown && p2.ctrl && p2.label && p2.bar, JSON.stringify(p2));
    // 옵션 끄면 사진 모드에서도 이름표·체력바 보임
    await A.evaluate(() => { document.querySelector('[data-open-settings]').click(); });
    await sleep(200);
    await A.evaluate(() => { document.getElementById('set-photo-names').click(); document.getElementById('set-photo-bars').click(); document.getElementById('settings-close').click(); });
    await sleep(200);
    await A.keyboard.press('F9'); await sleep(300);
    const p3 = await probe(A);
    check('옵션 끄면: UI는 숨기고 이름표·체력바는 보임', p3.photo && !p3.hudShown && p3.label && p3.bar, JSON.stringify(p3));
    await A.keyboard.press('F9'); await sleep(200);
    check('페이지 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  } catch (e) { fails++; console.log('❌ 예외', e); }
  finally { await browser.close(); server.kill(); }
  console.log(fails ? `FAIL ${fails}` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
