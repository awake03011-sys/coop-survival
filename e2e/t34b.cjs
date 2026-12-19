// 34단계 2: 모험(+생존) 빨간 경고 → 부드러운 화면 (보스·사냥꾼·매복·달님·요새·AI 팀 부활·토스트·체력 낮음) / 끄면 예전
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3402), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('s34');
const SAVES = OUT + 'saves_b';
fs.rmSync(SAVES, { recursive: true, force: true });
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const inGame = (p) => p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 40000 });
const red = (c) => { const m = /rgba?\((\d+), (\d+), (\d+)/.exec(c || ''); if (!m) return false; const [r, g, b] = [+m[1], +m[2], +m[3]]; return r > 170 && g < 110 && b < 110; };
const redHex = (n) => { const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255; return r > 170 && g < 110 && b < 110; };
// 카메라 번쩍임·흔들림 가로채기
const hook = (p) => p.evaluate(() => { const cam = window.__game.game.scene.getScene('game').cameras.main; window.__fx = []; const f = cam.flash.bind(cam); cam.flash = (...a) => { window.__fx.push('flash:' + a.slice(0, 4).join(',')); return f(...a); }; const s = cam.shake.bind(cam); cam.shake = (...a) => { window.__fx.push('shake'); return s(...a); }; });
const fire = (p, type, msg) => p.evaluate(([t, m]) => { window.__fx = []; window.__game.room.dispatchMessage(t, m); }, [type, msg]);
const state = (p) => p.evaluate(() => { const sn = document.getElementById('soft-notice'); const an = document.getElementById('announce'); return { soft: sn.hidden ? '' : sn.textContent, softBg: getComputedStyle(sn).backgroundColor, ann: an.hidden ? '' : an.textContent, fx: window.__fx.slice() }; });
const resetUi = (p) => p.evaluate(() => { document.getElementById('soft-notice').hidden = true; document.getElementById('announce').hidden = true; document.getElementById('toast').hidden = true; });
const setSoft = async (p, on) => { await p.evaluate(() => document.querySelector('[data-open-settings]')?.click()); await sleep(200); const cur = await p.evaluate(() => document.getElementById('set-soft').checked); if (cur !== on) await p.click('#set-soft'); await sleep(100); await p.evaluate(() => document.getElementById('settings-close').click()); await sleep(150); };

async function events(A, soft, tag, survival = false) {
  const out = {};
  const run = async (name, type, msg, wait = 400) => { await resetUi(A); await fire(A, type, msg); await sleep(wait); out[name] = await state(A);
    /* 61단계: 화면 쪽 시계(2.2초 뒤)는 느린 기계에서 밀릴 수 있어 알림이 뜰 때까지 6초 더 기다림 */
    for (let i = 0; i < 30 && name === 'rivalRevive' && !out[name].soft && !out[name].ann; i++) { await sleep(200); out[name] = await state(A); } };
  await run('boss', 'bossSpawn', { kind: 'golem', x: 0, y: 0 });
  if (survival) {
    // 생존: 사냥꾼·달님·매복·AI 팀 부활 메시지는 모험에만 있음
    await run('bossPhase', 'bossPhase', { name: '끝판왕 각성', x: 100, y: 100 });
    await resetUi(A); await A.evaluate(() => window.__game.game.scene.getScene('game').fortWarned?.clear());
    await A.evaluate(() => (window.__game.room.dispatchMessage('notice', { text: '🧪 알림 시험' })));
    await sleep(250);
    out.ambush = await A.evaluate(() => { const t = document.getElementById('toast'); return { text: t.textContent, bg: getComputedStyle(t).backgroundColor, color: getComputedStyle(t).color, anim: getComputedStyle(t).animationName }; });
    for (const k of ['boss', 'bossPhase']) { const s = out[k]; check(`[${tag}] ${k}: 연노랑 알림 · 큰 안내 없음 · 흔들림 없음`, s.soft && !red(s.softBg) && !s.ann && s.fx.length === 0, JSON.stringify(s)); }
    check(`[${tag}] 알림(토스트): 연한 주황 바탕 · 페이드`, !red(out.ambush.bg) && out.ambush.anim === 'soft-fade-in', JSON.stringify(out.ambush));
    return out;
  }
  await run('hunter', 'hunterSpawn', { region: 1 });
  await run('moonWake', 'moonWake', {});
  await run('moonPhase', 'moonPhase', { phase: 2, name: '달님 2단계', x: 100, y: 100, invulnMs: 1000 });
  await run('bossPhase', 'bossPhase', { name: '끝판왕 각성', x: 100, y: 100 });
  await run('rivalRevive', 'rivalRevive', { key: Object.keys(await A.evaluate(() => Object.fromEntries([...window.__game.room.state.rivals?.keys?.() ?? []].map(k => [k, 1]))))[0] ?? 'fox' }, 3600); /* 화면 쪽 2.2초 뒤 알림 — 느린 기계에서 여유 */
  await resetUi(A); await fire(A, 'ambush', { x: 100, y: 100, n: 3 }); await sleep(250);
  out.ambush = await A.evaluate(() => { const t = document.getElementById('toast'); return { text: t.textContent, bg: getComputedStyle(t).backgroundColor, color: getComputedStyle(t).color, anim: getComputedStyle(t).animationName }; });
  for (const k of ['boss', 'hunter', 'moonWake', 'moonPhase', 'bossPhase', 'rivalRevive']) {
    const s = out[k];
    if (soft) check(`[${tag}] ${k}: 연노랑 알림(페이드) · 큰 안내 없음 · 흔들림/번쩍임 없음`, s.soft && !red(s.softBg) && !s.ann && s.fx.length === 0, JSON.stringify(s));
    else check(`[${tag}] ${k}: 예전처럼 큰 안내`, s.ann && !s.soft, JSON.stringify(s));
  }
  if (soft) check(`[${tag}] 매복 알림: 연한 주황 바탕 · 진한 글씨 · 페이드`, !red(out.ambush.bg) && /255, 222, 160/.test(out.ambush.bg) && out.ambush.anim === 'soft-fade-in', JSON.stringify(out.ambush));
  else check(`[${tag}] 매복 알림: 예전 빨간 바탕`, red(out.ambush.bg), JSON.stringify(out.ambush));
  if (!soft) check(`[${tag}] 보스 등장: 예전처럼 흔들림`, out.boss.fx.includes('shake'), JSON.stringify(out.boss.fx));
  return out;
}

async function lowHp(A, soft, tag) {
  await dbg(A, { action: 'god' }); // 끔 (켜져 있던 것)
  await dbg(A, { action: 'safeOff' });
  for (let i = 0; i < 40; i++) { const r = await A.evaluate(() => { const room = window.__game.room; const p = room.state.players.get(room.sessionId); return p.hp / p.maxHp; }); if (r < 0.22) break; await dbg(A, { action: 'hurt', amount: 8 }); await sleep(60); }
  await sleep(1100); // 색은 0.6초 페이드
  const bg = await A.evaluate(() => getComputedStyle(document.getElementById('hp-fill')).backgroundColor);
  await dbg(A, { action: 'heal' }); await dbg(A, { action: 'god' });
  if (soft) check(`[${tag}] 체력 낮을 때 HUD 체력바: 연한 주황 (빨강 아님)`, !red(bg) && /255, 159, 64/.test(bg), bg);
  else check(`[${tag}] 체력 낮을 때 HUD 체력바: 예전 빨강`, red(bg), bg);
}

async function monsterLooks(A, soft, tag) {
  const r = await A.evaluate(() => {
    const g = window.__game.game.scene.getScene('game');
    const v = [...g.monsters.values()].find(m => !m.rivalBuilding && !m.aiCls && !m.hunterTag);
    if (!v) return null;
    v.bar.set(0.9); v.bar.set(0.1);
    const tint = v.bar.fill.tintTopLeft;
    v.setWildLook('hunter');
    const [ring, label] = v.hunterTag;
    // 36단계부터 고리는 Graphics 대신 그림 — 색은 그림 이름(hunter_ring_w_h_색)에
    const cols = [Number(String(ring.texture?.key ?? '').split('_').pop())].filter(x => x > 0xffff);
    return { tint, cols, label: label.style.color, tweens: g.tweens.getTweensOf(ring).length };
  });
  if (!r) { check(`[${tag}] 몬스터 없음 (건너뜀)`, false); return; }
  if (soft) {
    check(`[${tag}] 몬스터 체력 낮음: 주황 (빨강 아님)`, !redHex(r.tint) && r.tint === 0xff9f40, r.tint.toString(16));
    check(`[${tag}] 사냥꾼 표시: 주황 고리·글씨 · 깜박이지 않음`, r.cols.length && !r.cols.some(redHex) && r.label === '#ffb14a' && r.tweens === 0, JSON.stringify(r));
  } else {
    check(`[${tag}] 몬스터 체력 낮음: 예전 빨강`, r.tint === 0xff3b30, r.tint.toString(16));
    check(`[${tag}] 사냥꾼 표시: 예전 빨강 깜박임`, r.cols.some(redHex) && r.tweens > 0, JSON.stringify(r));
  }
}

async function fort(A, soft, tag) {
  // 실제 요새 근처로 순간이동
  const rv = await A.evaluate(() => { const out = []; window.__game.room.state.rivals?.forEach((r, k) => out.push({ k, x: r.x, y: r.y, built: r.built, terr: r.territory, sur: r.surrendered })); return out; });
  const t = rv.find(r => r.built >= 2 && !r.sur);
  if (!t) { console.log(`ℹ️ [${tag}] 지어진 AI 요새 없음: ${JSON.stringify(rv)}`); return false; }
  await resetUi(A);
  await A.evaluate(() => { const g = window.__game.game.scene.getScene('game'); g.fortWarned.clear(); window.__fx = []; });
  const d = ((t.terr || 10) + 2) * 32;
  await dbg(A, { action: 'tp', x: t.x + d, y: t.y });
  let s;
  for (let i = 0; i < 20; i++) { await sleep(200); s = await state(A); if (s.soft.includes('요새') || s.ann.includes('요새')) break; }
  if (soft) check(`[${tag}] 철벽 요새 근처: "🏰 철벽 요새 근처예요" 연노랑 알림 · 큰 ⚠️ 안내 없음`, s.soft.includes('🏰 철벽 요새 근처예요') && !s.ann.includes('요새'), JSON.stringify(s));
  else check(`[${tag}] 철벽 요새 근처: 예전 "⚠️ 철벽 요새"`, s.ann.includes('⚠️ 철벽 요새'), JSON.stringify(s));
  await dbg(A, { action: 'tp', x: t.x + d + 60 * 32, y: t.y }); await sleep(800);
  return true;
}

(async () => {
  const server = spawn('node', ['server/dist/server/src/index.js'], { cwd: E2E.ROOT, env: { ...process.env, DEBUG_COMMANDS: '1', PORT: String(PORT), SAVE_DIR: SAVES }, stdio: ['ignore', 'ignore', 'inherit'] });
  for (let i = 0; i < 50; i++) { try { await fetch(BASE + 'health'); break; } catch { await sleep(200); } }
  const browser = await chromium.launch();
  const errors = [];
  try {
    // ── 모험 ──
    const ctx = await browser.newContext({ viewport: { width: 1100, height: 760 } });
    const A = await ctx.newPage();
    A.on('pageerror', e => errors.push(e.message));
    await A.addInitScript(() => localStorage.setItem('coop-survival.tutorialDone', '1'));
    await A.goto(BASE + '?debug=1&quick=1&adv=1'); await inGame(A);
    await send(A, 'chooseClass', { cls: 'hunter' }); await sleep(600);
    await dbg(A, { action: 'god' }); await hook(A);
    check('기본: 부드러운 화면 켜짐', await A.evaluate(() => document.body.classList.contains('soft-screen')));
    await events(A, true, '모험·부드러움');
    await A.screenshot({ path: OUT + 'adv_soft_toast.png' });
    await resetUi(A); await fire(A, 'bossSpawn', { kind: 'golem', x: 0, y: 0 }); await sleep(900);
    await A.screenshot({ path: OUT + 'adv_soft_boss.png' });
    await lowHp(A, true, '모험·부드러움');
    await dbg(A, { action: 'spawn' }); await sleep(800);
    await monsterLooks(A, true, '모험·부드러움');
    const hadFort = await fort(A, true, '모험·부드러움');
    // 남은 빨간 깜박임 검사: 화면에 보이는 모든 요소의 애니메이션 · 바탕/글씨/그림자 색
    await A.evaluate(() => { for (const id of ['boss-warning', 'raid-arrow', 'danger-badge']) { const el = document.getElementById(id); if (el) el.hidden = false; } const n = document.getElementById('nest-warning'); n.hidden = false; n.textContent = '둥지'; document.getElementById('danger-badge').className = 'danger-4'; document.getElementById('combo')?.classList.add('t3'); });
    const scan = await A.evaluate(() => {
      const bad = [];
      const redc = (c) => { const m = /rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?/.exec(c || ''); if (!m) return false; const a = m[4] === undefined ? 1 : +m[4]; return a > 0.2 && +m[1] > 170 && +m[2] < 110 && +m[3] < 110; };
      for (const el of document.querySelectorAll('body *')) {
        if (el.closest('[hidden]') || el.closest('#settings-modal, #title, #help-modal, canvas')) continue;
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden') continue;
        const id = el.id || el.className || el.tagName;
        const blink = cs.animationName !== 'none' && cs.animationIterationCount === 'infinite';
        const isRed = redc(cs.backgroundColor) || redc(cs.boxShadow) || (redc(cs.color) && el.textContent.trim());
        if (blink && isRed) bad.push(`${id}: 빨간 깜박임 ${cs.animationName}`);
        if (['boss-warning', 'nest-warning', 'danger-badge', 'toast', 'soft-notice', 'raid-arrow', 'combo'].includes(el.id) && redc(cs.backgroundColor)) bad.push(`${id}: 빨간 바탕 ${cs.backgroundColor}`);
      }
      return bad;
    });
    check('[모험·부드러움] 화면에 빨간 깜박임/빨간 경고 바탕 없음', scan.length === 0, JSON.stringify(scan));
    await A.screenshot({ path: OUT + 'adv_soft_scan.png' });
    await A.evaluate(() => { for (const id of ['boss-warning', 'raid-arrow', 'nest-warning']) document.getElementById(id).hidden = true; });

    // 끄면 예전
    await setSoft(A, false);
    check('끄면 body.soft-screen 빠짐', await A.evaluate(() => !document.body.classList.contains('soft-screen')));
    await events(A, false, '모험·예전');
    await lowHp(A, false, '모험·예전');
    await A.evaluate(() => { const g = window.__game.game.scene.getScene('game'); for (const m of g.monsters.values()) if (m.hunterTag) { for (const o of m.hunterTag) o.destroy(); m.hunterTag = undefined; m.wildLook = ''; } });
    await monsterLooks(A, false, '모험·예전');
    if (hadFort) await fort(A, false, '모험·예전');
    await setSoft(A, true);
    await ctx.close();

    // ── 생존: 토스트·둥지 경고 바탕 ──
    const ctx2 = await browser.newContext({ viewport: { width: 1100, height: 760 } });
    const B = await ctx2.newPage();
    B.on('pageerror', e => errors.push(e.message));
    await B.addInitScript(() => localStorage.setItem('coop-survival.tutorialDone', '1'));
    await B.goto(BASE + '?debug=1&quick=1'); await inGame(B);
    await send(B, 'chooseClass', { cls: 'builder' }); await sleep(600);
    await dbg(B, { action: 'god' }); await hook(B);
    await B.evaluate(() => { const n = document.getElementById('nest-warning'); n.hidden = false; n.textContent = '⚠️ 둥지 근처'; n.style.setProperty('--nest-color', '#ff3b30'); });
    const nw = await B.evaluate(() => { const cs = getComputedStyle(document.getElementById('nest-warning')); return { bg: cs.backgroundColor, sh: cs.boxShadow, anim: cs.animationName, it: cs.animationIterationCount }; });
    check('[생존·부드러움] 둥지 근처 경고: 빨간 그림자 없음 · 깜박이지 않음', !red(nw.sh) && nw.it !== 'infinite', JSON.stringify(nw));
    await events(B, true, '생존·부드러움', true);
    await lowHp(B, true, '생존·부드러움');
    await B.screenshot({ path: OUT + 'surv_soft.png' });
    await ctx2.close();
  } catch (e) { fails++; console.log('❌ 예외', e.stack); }
  finally { await browser.close(); server.kill(); }
  check('페이지 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  console.log(fails ? `FAIL ${fails}` : '모두 통과');
})();
