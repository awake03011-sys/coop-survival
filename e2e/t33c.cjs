// 33단계 3: 부드러운 화면 (몰이 알림 · 맞았을 때 · 깜박임 없음 · 설정 끄면 예전)
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3393), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('s33');
const SAVES = OUT + 'saves_c';
fs.rmSync(SAVES, { recursive: true, force: true });
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const inGame = (p) => p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
// 화면 전체 빨간 번쩍임 감시: 카메라 flash 호출을 가로챔 + 깜박이는 CSS 애니메이션
const hookFlash = (p) => p.evaluate(() => { const cam = window.__game.game.scene.getScene('game').cameras.main; window.__flashes = []; const f = cam.flash.bind(cam); cam.flash = (...a) => { window.__flashes.push(a); return f(...a); }; });
const anims = (p) => p.evaluate(() => { const out = []; for (const id of ['frenzy-banner', 'boss-warning', 'raid-arrow', 'nest-warning', 'danger-badge', 'hurt-vignette', 'soft-notice']) { const el = document.getElementById(id); if (!el || el.hidden) continue; const cs = getComputedStyle(el); out.push({ id, anim: cs.animationName, bg: cs.backgroundColor, shadow: cs.boxShadow, color: cs.color, op: cs.opacity }); } return out; });
const red = (c) => { const m = /rgba?\((\d+), (\d+), (\d+)/.exec(c || ''); if (!m) return false; const [r, g, b] = [+m[1], +m[2], +m[3]]; return r > 170 && g < 110 && b < 110; };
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
    await dbg(A, { action: 'god' }); await hookFlash(A);
    const s0 = await A.evaluate(() => ({ soft: JSON.parse(localStorage.getItem('coop-survival.settings') || '{}').softScreen, cls: document.body.classList.contains('soft-screen') }));
    check('기본: 부드러운 화면 켜짐', s0.cls && s0.soft !== false, JSON.stringify(s0));
    // 설정 창에 체크 칸
    await A.evaluate(() => document.querySelector('[data-open-settings]')?.click()); await sleep(300);
    const row = await A.evaluate(() => { const b = document.getElementById('set-soft'); return { checked: b?.checked, text: b?.closest('label')?.textContent }; });
    check('설정 창 "🌷 부드러운 화면" (켜짐)', row.checked === true && row.text.includes('부드러운 화면'), row.text);
    await A.screenshot({ path: OUT + 'settings_soft.png' });
    await A.evaluate(() => document.getElementById('settings-close').click()); await sleep(200);

    // ── 몰이 (부드러운 화면) ──
    await dbg(A, { action: 'eventNow', type: 'swarm' });
    await sleep(700);
    const n1 = await A.evaluate(() => { const el = document.getElementById('soft-notice'); return { hidden: el.hidden, text: el.textContent, cs: getComputedStyle(el).backgroundColor, ann: document.getElementById('announce').hidden ? '' : document.getElementById('announce').textContent }; });
    check('몰이: 위쪽에 "🐾 친구들이 몰려와요!" 연한 알림', !n1.hidden && n1.text.includes('🐾 친구들이 몰려와요!') && !red(n1.cs), JSON.stringify(n1));
    check('몰이: 가운데 "⚠️ 무리가 몰려와요" 큰 경고 없음', !n1.ann.includes('무리가 몰려와요'), n1.ann);
    const fl = await A.evaluate(() => window.__flashes.length);
    check('몰이: 화면 번쩍임 없음', fl === 0, `flash ${fl}`);
    const an = await anims(A);
    const banner = an.find(a => a.id === 'frenzy-banner');
    check('몰이 배너: 깜박이지 않고 빨강 아님', banner && banner.anim === 'none' && !red(banner.bg), JSON.stringify(banner));
    const bt = await A.evaluate(() => document.getElementById('frenzy-banner').textContent);
    check('몰이 배너 글: 🐾 친구들이 몰려와요', bt.includes('🐾 친구들이 몰려와요'), bt);
    await A.screenshot({ path: OUT + 'soft_swarm.png' });
    const n2 = await A.evaluate(() => getComputedStyle(document.getElementById('soft-notice')).transitionProperty);
    check('알림은 페이드로 나타남 (transition opacity)', n2.includes('opacity'), n2);

    // ── 맞았을 때 (부드러운 화면): 연노랑 · 연달아 맞아도 꺼졌다 켜지지 않음 ──
    await dbg(A, { action: 'god' }); // 끔
    await dbg(A, { action: 'safeOff' });
    const samples = [];
    for (let i = 0; i < 6; i++) { await dbg(A, { action: 'hurt', amount: 2 }); for (let k = 0; k < 3; k++) { await sleep(70); samples.push(await A.evaluate(() => document.getElementById('hurt-vignette').classList.contains('on'))); } }
    await dbg(A, { action: 'heal' }); await dbg(A, { action: 'god' });
    const sh = await A.evaluate(() => getComputedStyle(document.getElementById('hurt-vignette')).boxShadow);
    const offs = samples.slice(1).filter(v => !v).length;
    check('맞았을 때 테두리: 빨강 아님 (연노랑)', !red(sh) && /255, 226, 150/.test(sh), sh);
    check('연달아 맞아도 테두리가 꺼졌다 켜지지 않음 (깜박임 없음)', offs === 0, `꺼진 순간 ${offs}/${samples.length - 1}`);

    // 건물 맞음: 하얗게
    const me = await A.evaluate(() => { const r = window.__game.room; const p = r.state.players.get(r.sessionId); return { x: p.x, y: p.y }; });
    await A.evaluate(() => { window.__put = null; window.__game.room.onMessage('putBuilding', (e) => (window.__put = e)); });
    await dbg(A, { action: 'putBuilding', kind: 'storage', tx: Math.floor(me.x / 32) + 4, ty: Math.floor(me.y / 32) });
    await A.waitForFunction(() => window.__put);
    const bid = await A.evaluate(() => window.__put.id);
    await sleep(300);
    const tint = await A.evaluate((id) => new Promise((res) => { const g = window.__game.game.scene.getScene('game'); const v = g.buildings.get(id); const b = window.__game.room.state.buildings.get(id); v.setHp(b.hp - 5, b.maxHp, b.hp); res({ fill: v.main.tintFill, tint: v.main.tintTopLeft }); }), bid);
    check('건물이 맞으면 하얗게 짧게 (빨강 아님)', tint.fill === true && tint.tint === 0xffffff, JSON.stringify(tint));

    // 다른 경고들 (부드러운 화면): 깜박임 없음
    await A.evaluate(() => { for (const id of ['boss-warning', 'raid-arrow']) document.getElementById(id).hidden = false; const n = document.getElementById('nest-warning'); n.hidden = false; n.classList.add('inside'); });
    const an2 = await anims(A);
    check('보스 경고·습격 화살표·둥지 경고: 깜박이지 않음', ['boss-warning', 'raid-arrow', 'nest-warning'].every(id => an2.find(a => a.id === id)?.anim === 'none'), JSON.stringify(an2.map(a => `${a.id}:${a.anim}`)));
    check('보스 경고 바탕: 빨강 아님', !red(an2.find(a => a.id === 'boss-warning')?.bg), an2.find(a => a.id === 'boss-warning')?.bg);
    await A.screenshot({ path: OUT + 'soft_warnings.png' });
    await A.evaluate(() => { for (const id of ['boss-warning', 'raid-arrow']) document.getElementById(id).hidden = true; const n = document.getElementById('nest-warning'); n.hidden = true; n.classList.remove('inside'); });

    // ── 끄면 예전 효과 ──
    await A.evaluate(() => { document.querySelector('[data-open-settings]')?.click(); });
    await sleep(200);
    await A.click('#set-soft'); await sleep(200);
    await A.evaluate(() => document.getElementById('settings-close').click());
    check('끄면 body.soft-screen 빠짐 · 저장됨', await A.evaluate(() => !document.body.classList.contains('soft-screen') && JSON.parse(localStorage.getItem('coop-survival.settings')).softScreen === false));
    await sleep(15000); // 앞 몰이가 끝나도록
    await A.evaluate(() => (window.__flashes = []));
    await dbg(A, { action: 'tp', x: me.x + 40 * 32, y: me.y }); await sleep(400);
    await dbg(A, { action: 'eventNow', type: 'swarm' }); await sleep(700);
    const old = await A.evaluate(() => ({ ann: document.getElementById('announce').textContent, fl: window.__flashes.map(f => f.slice(0, 4).join(',')) }));
    check('끄면 예전: 큰 경고 + 빨간 번쩍임', old.ann.includes('무리가 몰려와요') && old.fl.some(f => f.startsWith('250,255,60,40')), JSON.stringify(old));
    let warnAnim = '';
    for (let i = 0; i < 20 && !warnAnim; i++) { warnAnim = await A.evaluate(() => { const el = document.getElementById('frenzy-banner'); return el.className === 'warn' ? getComputedStyle(el).animationName : ''; }); if (!warnAnim) await sleep(100); }
    check('끄면 예전: 몰이 배너 깜박임', warnAnim === 'frenzy-pulse', warnAnim);
    await A.screenshot({ path: OUT + 'old_swarm.png' });
  } catch (e) { fails++; console.log('❌ 예외', e.message); }
  finally { await browser.close(); server.kill(); }
  check('페이지 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  console.log(fails ? `FAIL ${fails}` : '모두 통과');
})();
