// 68단계 ⑧: 짓기 목록 · 짓기 미리보기 설명에 수치 (체력 · 공격력 · 공격 속도 · 사거리 · 효과 · 비용 · 건설 시간)
//   - 숫자는 shared 데이터(BUILDINGS)와 같아야 함 (데이터에서 자동)
//   - 건설 바 · B/V/N 메뉴에 커서를 올리면 · 미리보기 위에 커서를 잠깐 멈추면 (움직이면 숨김)
//   - 운영자 도구 [마을] 건물 수치 설명 보기
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const B = require(E2E.ROOT + '/server/dist/shared/src/data/buildings.js');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3688), OUT = E2E.outDir('t68h');
const KEY = 'k68h';
const errors = [];
const n1 = (v) => (Math.round(v * 10) / 10).toLocaleString('ko-KR');

const tip = (p) => p.evaluate(() => {
  const t = document.getElementById('build-tip');
  if (!t || t.hidden) return null;
  const rows = {};
  for (const dd of t.querySelectorAll('.tip-stats dd')) rows[dd.previousElementSibling.textContent] = (rows[dd.previousElementSibling.textContent] ? rows[dd.previousElementSibling.textContent] + ' / ' : '') + dd.textContent;
  const r = t.getBoundingClientRect();
  const colors = [...t.querySelectorAll('*')].map((e) => getComputedStyle(e).color);
  return { box: [r.left, r.top, r.right, r.bottom].map(Math.round), title: t.querySelector('b')?.textContent, rows, cost: [...t.querySelectorAll('.tip-row')].map((e) => e.textContent).join(' | '), inView: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, colors };
});
const isRed = (c) => { const [r, g, b] = (c.match(/\d+/g) || []).map(Number); return r > 200 && g < 90 && b < 90; };

(async () => {
  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1', DAY_SECONDS: '1500', ADMIN_KEY: KEY });
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    await ctx.addInitScript(() => { localStorage.setItem('coop-survival.tutorialDone', '1'); localStorage.setItem('coop-survival.name', '수치'); });
    const p = await ctx.newPage();
    p.on('pageerror', e => errors.push(e.message));
    p.on('dialog', d => d.accept());
    await p.goto(`http://localhost:${PORT}/?debug=1&quick=1`);
    await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
    await p.waitForSelector('#class-cards .class-card', { timeout: 15000 }); await sleep(400);
    await p.click('#class-cards .class-card[data-cls="warrior"]'); await E2E.confirmPick(p); await sleep(900);
    await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); });
    await p.evaluate(() => { const r = window.__game.room; r.send('debug', { action: 'god' }); r.send('debug', { action: 'bots', on: false }); });
    await sleep(500);
    const diff = await p.evaluate(() => window.__game.game.scene.getScene('game').controls.lastInfo?.difficulty ?? 'normal');
    const speed = await p.evaluate(() => window.__game.game.scene.getScene('game').controls.lastInfo?.buildSpeedMul ?? 1);
    const timeOf = (k) => `${n1(B.buildTimeOf(k, diff) / Math.max(0.1, speed))}초`;

    // ① B/V/N 메뉴: 화살 포탑에 커서 → 체력 · 공격력 · 공격 속도 · 사거리 · 비용 · 건설 시간
    await p.mouse.click(683, 300); await sleep(200);
    await p.keyboard.press('KeyV'); await sleep(400);
    await p.hover('#hk-menu button[data-kind="arrow_turret"]'); await sleep(300);
    let t = await tip(p);
    const at = B.BUILDINGS.arrow_turret;
    const want = { 체력: at.maxHp.toLocaleString('ko-KR'), 공격력: n1(at.turret.damage), '공격 속도': `초당 ${n1(1000 / at.turret.cooldownMs)}번 (${n1(at.turret.cooldownMs / 1000)}초마다)`, 사거리: `${n1(at.turret.range / 32)}칸`, '건설 시간': timeOf('arrow_turret') };
    check('① V 메뉴 화살 포탑: 설명이 나옴', !!t && /화살/.test(t.title ?? ''), JSON.stringify(t?.title));
    check('① 수치가 데이터와 같음 (체력 · 공격력 · 공격 속도 · 사거리 · 건설 시간)', !!t && Object.entries(want).every(([k, v]) => t.rows[k] === v), JSON.stringify({ got: t?.rows, want }));
    check('① 비용 줄', !!t && /비용/.test(t.cost));
    check('① 화면 안 · 빨간 글자 없음', !!t && t.inView && !t.colors.some(isRed), JSON.stringify({ inView: t?.inView, box: t?.box, red: t?.colors.filter(isRed) }));
    await p.screenshot({ path: OUT + 't68h_menu_tip.png' });

    // ② 효과 수치: 대포(둘레) · 마법(번개) · 얼음 · 함정 · 회복 · 농장 생산
    const effOk = [];
    for (const [k, re] of [['cannon_turret', /둘레/], ['magic_turret', /번개/], ['spike_trap', /공격력/], ['farm', /마다/]]) {
      if (!B.BUILDINGS[k]) continue;
      await p.evaluate((k) => window.__game.game.scene.getScene('game').controls.showTipFor(k, 3000), k); await sleep(150);
      const x = await tip(p);
      const all = x ? Object.entries(x.rows).map(([a, b]) => a + ' ' + b).join(' · ') : '';
      effOk.push({ k, ok: re.test(all) && x.rows['건설 시간'] === timeOf(k), all });
    }
    check('② 효과 수치 (대포 둘레 · 마법 번개 · 함정 피해 · 농장 생산)', effOk.length >= 3 && effOk.every((e) => e.ok), JSON.stringify(effOk));
    const cn = B.BUILDINGS.cannon_turret;
    await p.evaluate(() => window.__game.game.scene.getScene('game').controls.showTipFor('cannon_turret', 3000)); await sleep(150);
    t = await tip(p);
    check('② 대포 둘레 칸 = splash 데이터', !!t && (t.rows['효과'] ?? '').includes(`${n1(cn.turret.splash / 32)}칸`), JSON.stringify(t?.rows));

    // ③ 미리보기: 화살 포탑을 고르고 커서를 멈추면 설명 · 움직이면 숨김
    await p.click('#hk-menu button[data-kind="arrow_turret"]'); await sleep(300);
    await p.evaluate(() => { document.getElementById('build-tip').hidden = true; });
    await p.mouse.move(900, 420); await sleep(80); await p.mouse.move(905, 422); await sleep(1100);
    t = await tip(p);
    check('③ 미리보기 위에 커서를 멈추면 설명', !!t && /화살/.test(t.title ?? '') && t.rows['공격력'] === want.공격력, JSON.stringify(t?.rows));
    await p.screenshot({ path: OUT + 't68h_preview_tip.png' });
    await p.mouse.move(700, 300); await sleep(150);
    check('③ 커서를 움직이면 숨김', !(await tip(p)));
    await p.evaluate(() => window.__game.game.scene.getScene('game').setBuildMode(false)); await sleep(200);
    await p.evaluate(() => { const o = document.getElementById('pause-overlay'); if (o && !o.hidden) o.hidden = true; });

    // ④ 건설 바(아래 목록)에 커서 → 같은 설명
    await p.evaluate(() => window.__game.game.scene.getScene('game').setBuildMode(true)); await sleep(400);
    const first = await p.evaluate(() => document.querySelector('#build-items button[data-kind]')?.dataset.kind);
    if (first) {
      await p.hover(`#build-items button[data-kind="${first}"]`); await sleep(300);
      t = await tip(p);
      check('④ 건설 바에 커서 → 체력 · 건설 시간', !!t && t.rows['체력'] === B.BUILDINGS[first].maxHp.toLocaleString('ko-KR') && t.rows['건설 시간'] === timeOf(first), JSON.stringify({ first, rows: t?.rows }));
    } else check('④ 건설 바 버튼', false);
    await p.evaluate(() => window.__game.game.scene.getScene('game').setBuildMode(false)); await sleep(300);

    // ⑤ 운영자 도구 [마을] 건물 수치 설명 보기
    await p.evaluate(() => { document.getElementById('settings-modal').hidden = false; });
    await p.fill('#set-admin-key', KEY); await p.click('#set-admin-go'); await sleep(700);
    await p.evaluate(() => { document.getElementById('settings-modal').hidden = true; });
    await p.click('#admin-btn'); await sleep(300);
    await p.click('#admin-panel [data-tab="town"]'); await sleep(200);
    await p.selectOption('#admin-tip-kind', 'magic_turret');
    await p.click('#admin-panel button[data-local="buildTip"]'); await sleep(400);
    t = await tip(p);
    check('⑤ 운영자 [마을] 건물 수치 설명 보기', !!t && /마법/.test(t.title ?? '') && t.rows['공격력'] === n1(B.BUILDINGS.magic_turret.turret.damage), JSON.stringify(t?.rows));
    check('⑤ 판에 운영자 사용 표시 안 바뀜 (내 화면에서만)', !(await p.evaluate(() => window.__game.room.state.adminUsed)));
    await p.screenshot({ path: OUT + 't68h_admin_tip.png' });
  } catch (e) {
    fails++;
    console.log('❌ 예외', e.message);
  } finally {
    check('페이지 오류 없음', errors.length === 0, errors.join(' | '));
    await browser.close();
    console.log(fails ? `\n실패 ${fails}개` : '\n모두 통과');
    process.exit(fails ? 1 : 0);
  }
})();
