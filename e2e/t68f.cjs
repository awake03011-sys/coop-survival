// 68단계 ⑥: 보스 체력 줄 여러 개 (동시에 싸우는 보스 최대 3개 · 가까운 순 · 위아래로 쌓기) + 제단 체력
//   - 운영자 [보스] 탭: 보스 3마리 같이 → 줄 3개 (첫 줄은 크게, 2·3번째는 작게) · 가까운 순
//   - 제단 체력: 위쪽 정보 줄에 늘 작게 · 맞으면 잠깐 노랗게 (깜빡임 · 빨강 없음) — 운영자 [마을] 탭 "제단 조금 맞히기"
//   - 폰: 한 줄 정보(#hud-mini)에도 제단 체력
const E2E = require('./lib.cjs');
const { chromium, devices } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3686), OUT = E2E.outDir('t68f');
const KEY = 'k' + require('crypto').randomBytes(12).toString('hex');
const errors = [];
const rgb = (s) => (s.match(/\d+(\.\d+)?/g) || []).map(Number);

async function open(browser, opt, name) {
  const ctx = await browser.newContext(opt);
  await ctx.addInitScript((n) => { localStorage.setItem('coop-survival.tutorialDone', '1'); localStorage.setItem('coop-survival.name', n); }, name);
  const p = await ctx.newPage();
  p.on('pageerror', e => errors.push(`${name}: ${e.message}`));
  p.on('dialog', d => d.accept());
  return p;
}
async function start(p, url) {
  await p.goto(url);
  await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
  await p.waitForSelector('#class-cards .class-card', { timeout: 15000 }); await sleep(400);
  await p.click('#class-cards .class-card[data-cls="warrior"]'); await E2E.confirmPick(p); await sleep(800);
  await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); });
  await p.evaluate(() => { const r = window.__game.room; r.send('debug', { action: 'god' }); r.send('debug', { action: 'bots', on: false }); r.send('debug', { action: 'nuke' }); });
}
async function adminLogin(p) {
  await p.evaluate(() => { window.__ar = []; window.__game.room.onMessage('adminResult', (e) => window.__ar.push(e)); document.getElementById('settings-modal').hidden = false; });
  await p.fill('#set-admin-key', KEY); await p.click('#set-admin-go'); await sleep(600);
  await p.evaluate(() => { document.getElementById('settings-modal').hidden = true; });
}
async function adminClick(p, tab, sel) {
  await p.click('#admin-btn'); await sleep(300);
  await p.click(`#admin-panel [data-tab="${tab}"]`); await sleep(200);
  await p.click(`#admin-panel ${sel}`); await sleep(500);
  await p.evaluate(() => { document.getElementById('admin-panel').hidden = true; });
}

(async () => {
  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1', DAY_SECONDS: '1500', NIGHT_SECONDS: '900', ADMIN_KEY: KEY });
  const browser = await chromium.launch();
  const URL = `http://localhost:${PORT}/?debug=1&quick=1`;
  try {
    const p = await open(browser, { viewport: { width: 1366, height: 768 } }, '보스');
    await start(p, URL);
    await adminLogin(p);

    // ── 제단 체력 ──
    const badge = () => p.evaluate(() => { const e = document.getElementById('altar-badge'); const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); const run = window.__game.room.state.run; return { shown: !e.hidden && r.width > 0, text: e.textContent, hit: e.classList.contains('hit'), bg: cs.backgroundColor, anim: cs.animationName, top: r.top, hp: run.altarHp, max: run.altarMax, inHud: !!e.closest('#hud') }; });
    let b = await badge();
    check('제단 체력이 위쪽 정보 줄에 늘 보임 ("🔮 제단 N/M")', b.shown && b.inHud && b.top < 120 && b.text.includes('제단') && b.text.includes(String(b.max.toLocaleString('ko-KR'))), JSON.stringify(b));
    const hp0 = b.hp;
    await adminClick(p, 'town', 'button[data-op="altar"][data-to="hit"]');
    await sleep(150);
    b = await badge();
    const [r, g, bl, a] = rgb(b.bg);
    check('운영자 [제단 조금 맞히기] → 체력 줄고 잠깐 노랗게 강조 (빨강 · 깜빡임 없음)', b.hp < hp0 && b.hit && r > 200 && g > 160 && bl < 140 && (a ?? 1) > 0.1 && b.anim === 'none' && b.text.includes(b.hp.toLocaleString('ko-KR')), JSON.stringify(b));
    await p.screenshot({ path: OUT + 't68f_altar_hit.png', clip: { x: 300, y: 0, width: 760, height: 110 } });
    await sleep(1600);
    check('1초쯤 뒤 강조가 천천히 풀림', !(await badge()).hit);

    // ── 보스 3마리 ──
    await adminClick(p, 'boss', 'button[data-op="bossStack"]');
    await sleep(900);
    const bars = await p.evaluate(() => {
      const r = window.__game.room, me = r.state.players.get(r.sessionId);
      const bar = document.getElementById('boss-bar');
      const names = [document.getElementById('boss-name').textContent, ...[...document.querySelectorAll('#boss-more .boss-row:not([hidden]) .br-name')].map((e) => e.textContent)];
      const bosses = [...r.state.monsters.values()].filter((m) => ['golem', 'lich', 'fire_guardian'].includes(m.kind)).map((m) => ({ kind: m.kind, d: Math.hypot(m.x - me.x, m.y - me.y) })).sort((a, b) => a.d - b.d);
      const rows = [...document.querySelectorAll('#boss-more .boss-row:not([hidden])')].map((e) => e.getBoundingClientRect());
      const main = document.querySelector('#boss-bar .boss-track').getBoundingClientRect();
      return { hidden: bar.hidden, count: bar.dataset.count, names, bosses, rowsBelow: rows.every((x) => x.top >= main.bottom - 1), small: rows.every((x) => x.height < 40) };
    });
    const NAME = { golem: '바위곰', lich: '마녀', fire_guardian: '불' };
    const ordered = bars.bosses.length === 3 && bars.bosses.every((x, i) => (bars.names[i] || '').includes(NAME[x.kind]));
    check('보스 3마리 → 체력 줄 3개 (첫 줄 아래에 작게 쌓임)', !bars.hidden && bars.count === '3' && bars.names.length === 3 && bars.rowsBelow && bars.small, JSON.stringify(bars));
    check('가까운 순서대로', ordered, JSON.stringify({ names: bars.names, bosses: bars.bosses }));
    await p.screenshot({ path: OUT + 't68f_boss_bars.png' });
    // 겹침 검사 (화면 겹침 도구)
    const ov = await p.evaluate(() => window.__overlapCheck ? window.__overlapCheck() : []);
    check('화면 겹침 없음', !ov || ov.length === 0, JSON.stringify(ov));
    await adminClick(p, 'boss', 'button[data-op="bossKill"]');
    await sleep(700);
    check('보스를 모두 없애면 체력 줄도 없어짐', await p.evaluate(() => document.getElementById('boss-bar').hidden));

    // ── 폰: 한 줄 정보에도 제단 ──
    const m = await open(browser, { ...devices['iPhone 13 landscape'] }, '폰');
    const code = await p.evaluate(() => window.__game.room.roomId);
    await start(m, `${URL}&room=${code}`);
    await sleep(800);
    const mini = await m.evaluate(() => { const e = document.querySelector('#hud-mini .hm-altar'); return e ? e.textContent : null; });
    check('폰: 위쪽 한 줄 정보에 🔮 제단 체력', !!mini && /🔮\d/.test(mini.replace(/,/g, '')), String(mini));
    await m.screenshot({ path: OUT + 't68f_phone.png' });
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
