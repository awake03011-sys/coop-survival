// 67단계 2: 가로 화면 겹침 정리 — PC(1920×1080 · 1366×768) · 스팀 덱(1280×800) · 가로 아이패드 · 가로 폰에서
// 버튼 · 칸 · 체력 막대가 서로 안 겹치는지 (평소 · 보스+제단 알림 · 30일 히든 보스), 보스 체력 숫자 한 줄, 제단 체력 막대가 위 정보창 밑에 안 숨는지,
// 보스 체력 줄 빨강 없음, 운영자 [📐 화면 겹침 검사] 버튼. 크기별 스크린샷은 결과 폴더에 (PR 용)
const E2E = require('./lib.cjs');
const { chromium, devices } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3672), OUT = E2E.outDir('t67b');
const KEY = 'k' + require('crypto').randomBytes(12).toString('hex');
const SIZES = [
  ['pc1920', { viewport: { width: 1920, height: 1080 } }],
  ['pc1366', { viewport: { width: 1366, height: 768 } }],
  ['deck1280', { viewport: { width: 1280, height: 800 } }],
  ['ipad_land', { ...devices['iPad (gen 7) landscape'] }],
  ['phone_land', { ...devices['iPhone 13 landscape'] }],
];
const errors = [];
const isRed = (c) => { const m = (c.match(/\d+(\.\d+)?/g) || []).map(Number); return m.length >= 3 && m[0] >= 170 && m[1] < 110 && m[2] < 110 && (m[3] === undefined || m[3] > 0.1); };

// 제단 체력 글자 · 막대의 화면 상자가 위쪽 HTML 조각(정보창 · 보스 줄 · 제단 알림 · 미니맵 · 아이콘)과 겹치는지
const altarBarHit = (p) => p.evaluate(() => {
  const g = window.__game.game.scene.getScene('game');
  const t = g.altarBarText;
  if (!t || !t.visible) return { shown: false };
  const cam = g.cameras.main, v = cam.worldView, cr = g.game.canvas.getBoundingClientRect();
  const sx = cr.width / g.scale.width, sy = cr.height / g.scale.height;
  const toX = (x) => cr.left + (cam.x + (x - v.x) * cam.zoom) * sx;
  const toY = (y) => cr.top + (cam.y + (y - v.y) * cam.zoom) * sy;
  const b = t.getBounds();
  const r = { left: toX(b.x), right: toX(b.right), top: toY(b.y), bottom: toY(b.bottom + 12) };
  const onScreen = r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
  const hits = [];
  for (const id of ['hud', 'hud-mini', 'hp', 'boss-bar', 'boss-warning', 'altar-alert', 'minimap', 'corner-icons']) {
    const e = document.getElementById(id);
    if (!e || e.hidden || getComputedStyle(e).display === 'none') continue;
    if (id === 'altar-alert' && !e.classList.contains('show')) continue;
    const q = e.getBoundingClientRect();
    if (q.width < 2) continue;
    if (r.left < q.right - 2 && q.left < r.right - 2 && r.top < q.bottom - 2 && q.top < r.bottom - 2) hits.push(id);
  }
  return { shown: true, onScreen, below: g.altarBarBelow, hits, r: Object.fromEntries(Object.entries(r).map(([k, x]) => [k, Math.round(x)])) };
});

// 보스 체력 줄: 이름 · 숫자가 한 줄 · 넘치지 않음
const bossLine = (p) => p.evaluate(() => {
  const bar = document.getElementById('boss-bar');
  if (!bar || bar.hidden) return { shown: false };
  const hp = document.getElementById('boss-hp'), nm = document.getElementById('boss-name');
  const lh = (e) => parseFloat(getComputedStyle(e).lineHeight) || parseFloat(getComputedStyle(e).fontSize) * 1.3;
  const hr = hp.getBoundingClientRect(), nr = nm.getBoundingClientRect(), br = bar.getBoundingClientRect();
  return {
    shown: true, text: hp.textContent,
    hpOneLine: hr.height <= lh(hp) * 1.5, nameOneLine: nr.height <= lh(nm) * 1.5,
    inside: hr.right <= br.right + 1 && nr.left >= br.left - 1,
    trackBg: getComputedStyle(bar.querySelector('.boss-track')).backgroundColor,
    trackGlow: getComputedStyle(bar.querySelector('.boss-track')).boxShadow,
    fill: getComputedStyle(document.getElementById('boss-fill')).backgroundImage,
  };
});

// 큰 알림(보스 등장 · 부드러운 알림 · 토스트)이 보스 줄 · 제단 알림을 덮지 않는지
const noticeHits = (p) => p.evaluate(() => {
  const vis = (id) => { const e = document.getElementById(id); if (!e || e.hidden || getComputedStyle(e).display === 'none') return null; const r = e.getBoundingClientRect(); return r.width > 2 ? r : null; };
  const out = [];
  for (const a of ['announce', 'soft-notice', 'toast']) {
    const ra = vis(a); if (!ra) continue;
    for (const b of ['boss-bar', 'altar-alert']) {
      const rb = vis(b); if (!rb) continue;
      if (b === 'altar-alert' && !document.getElementById(b).classList.contains('show')) continue;
      if (ra.left < rb.right - 3 && rb.left < ra.right - 3 && ra.top < rb.bottom - 3 && rb.top < ra.bottom - 3) out.push(`${a}↔${b}`);
    }
  }
  return out;
});

(async () => {
  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1', ADMIN_KEY: KEY, DAY_SECONDS: '1500' });
  const browser = await chromium.launch();
  try {
    for (const [name, opt] of SIZES) {
      const ctx = await browser.newContext(opt);
      await ctx.addInitScript(() => { localStorage.setItem('coop-survival.tutorialDone', '1'); localStorage.setItem('coop-survival.name', '가로'); });
      const p = await ctx.newPage();
      p.on('pageerror', e => errors.push(`${name}: ${e.message}`));
      await p.goto(`http://localhost:${PORT}/?debug=1&quick=1`);
      await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
      await sleep(800);
      // 보조 직업(사냥꾼) → 전사 : [직업 바꾸기] 버튼이 보이게
      await p.evaluate(() => document.querySelector('#class-sub button[data-sub="hunter"]')?.click());
      await sleep(200);
      await p.evaluate(() => document.querySelector('[data-cls="warrior"]')?.click());
      await sleep(300);
      await E2E.confirmPick(p);
      await sleep(800);
      await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); });
      await p.evaluate(() => { window.__game.room.send('debug', { action: 'god' }); window.__game.room.send('debug', { action: 'bots', on: false }); });
      // 운영자 로그인 (🛠 버튼도 화면에 나오게)
      await p.evaluate(() => { window.__ar = []; window.__game.room.onMessage('adminResult', (e) => window.__ar.push(e)); document.getElementById('settings-modal').hidden = false; });
      await p.fill('#set-admin-key', KEY);
      await p.click('#set-admin-go'); await sleep(700);
      await p.evaluate(() => { document.getElementById('settings-modal').hidden = true; });
      await sleep(900);

      // ① 평소
      const swapShown = await p.evaluate(() => { const b = document.getElementById('btn-swap-class'); return !!b && !b.hidden && getComputedStyle(b).display !== 'none'; });
      check(`① ${name}: [직업 바꾸기] 버튼이 보임`, swapShown);
      let ov = await p.evaluate(() => window.__overlapCheck());
      check(`① ${name}: 평소 화면 겹침 없음`, ov.length === 0, JSON.stringify(ov));
      await p.screenshot({ path: `${OUT}${name}_1play.png` });

      // ② 보스 + 제단 알림
      await p.evaluate(() => window.__game.room.send('admin', { op: 'bossSpawn', which: 'fire_guardian' }));
      await p.waitForFunction(() => !document.getElementById('boss-bar').hidden, null, { timeout: 8000 }).catch(() => {});
      await p.evaluate(() => { const g = window.__game.game.scene.getScene('game'); g.altarAlertUntil = g.time.now + 9000; window.__game.room.send('admin', { op: 'altar', to: 'half' }); });
      await sleep(900);
      ov = await p.evaluate(() => window.__overlapCheck());
      check(`② ${name}: 보스 줄 + 제단 알림 겹침 없음`, ov.length === 0, JSON.stringify(ov));
      const nh = await noticeHits(p);
      check(`② ${name}: "보스 등장" 알림이 보스 줄 · 제단 알림을 안 덮음`, nh.length === 0, JSON.stringify(nh));
      const bl = await bossLine(p);
      check(`② ${name}: 보스 체력 숫자 · 이름 한 줄`, bl.shown && bl.hpOneLine && bl.nameOneLine && bl.inside, JSON.stringify(bl));
      check(`② ${name}: 보스 체력 줄 빨강 없음`, bl.shown && !isRed(bl.trackBg) && !/rgba?\((2[0-9]{2}|1[7-9][0-9]), ([0-9]|[1-9][0-9]|10[0-9]), ([0-9]|[1-9][0-9]|10[0-9])(, 0\.[1-9])?/.test(bl.trackGlow) && ![...bl.fill.matchAll(/rgba?\([^)]*\)/g)].some(m => isRed(m[0])), `${bl.trackBg} | ${bl.trackGlow} | ${bl.fill}`);
      const ab = await altarBarHit(p);
      check(`② ${name}: 제단 체력 막대가 위 정보창 · 보스 줄 밑에 안 숨음`, ab.shown && ab.hits.length === 0, JSON.stringify(ab));
      await p.screenshot({ path: `${OUT}${name}_2boss_altar.png` });

      // ③ 30일 히든 보스
      await p.evaluate(() => window.__game.room.send('admin', { op: 'bossKill' }));
      await sleep(800);
      await p.evaluate(() => window.__game.room.send('admin', { op: 'bossSpawn', which: 'sky' }));
      await p.waitForFunction(() => window.__game.room.state.run.sky.stage >= 2, null, { timeout: 20000 }).catch(() => {});
      await sleep(2500);
      ov = await p.evaluate(() => window.__overlapCheck());
      check(`③ ${name}: 30일 히든 보스 화면 겹침 없음`, ov.length === 0, JSON.stringify(ov));
      const sl = await bossLine(p);
      check(`③ ${name}: 히든 보스 체력 숫자 한 줄`, sl.shown && sl.hpOneLine && sl.nameOneLine && sl.inside, JSON.stringify({ t: sl.text, a: sl.hpOneLine, b: sl.nameOneLine, c: sl.inside }));
      await p.screenshot({ path: `${OUT}${name}_3sky.png` });

      // ④ 운영자 [📐 화면 겹침 검사] (PC 한 번)
      if (name === 'pc1920') {
        const before = await p.evaluate(() => window.__game.room.state.adminUsed);
        await p.click('#admin-btn'); await sleep(400);
        await p.evaluate(() => document.querySelector('#admin-panel [data-tab="me"]')?.click());
        await sleep(200);
        const has = await p.evaluate(() => !!document.querySelector('#admin-panel button[data-local="overlap"]'));
        check('④ 운영자 [📐 화면 겹침 검사] 버튼', has);
        /* 68단계: 히든 보스의 "갈라진 땅" 알림이 바로 뒤에 덮어쓸 수 있어 → 나온 알림을 모두 모아서 봄 */
        await p.evaluate(() => { window.__toasts = []; const t = document.getElementById('toast'); new MutationObserver(() => window.__toasts.push(t.textContent)).observe(t, { childList: true, characterData: true, subtree: true }); });
        await p.evaluate(() => document.querySelector('#admin-panel button[data-local="overlap"]')?.click());
        await p.waitForFunction(() => window.__toasts.some((x) => x.includes('겹침')), null, { timeout: 4000 }).catch(() => undefined); // 바쁠 때 느림
        const res = await p.evaluate(() => ({ toast: (window.__toasts.find((x) => x.includes('겹침')) ?? document.getElementById('toast')?.textContent) ?? '', layer: !!document.getElementById('overlap-layer'), panel: !document.getElementById('admin-panel').hidden }));
        check('④ 누르면 패널이 닫히고 결과 알림 ("겹침 없음")', !res.panel && res.toast.includes('겹침 없음'), JSON.stringify(res));
        const after = await p.evaluate(() => window.__game.room.state.adminUsed);
        check('④ 내 화면에서만 (판에 운영자 사용 표시 안 바뀜)', before === after, `${before} → ${after}`);
      }
      await ctx.close();
    }
    check('페이지 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  } catch (e) { console.error(e); fails++; }
  await browser.close();
  console.log(fails ? `❌ 실패 ${fails}` : '✅ 모두 통과');
  process.exit(fails ? 1 : 0);
})();
