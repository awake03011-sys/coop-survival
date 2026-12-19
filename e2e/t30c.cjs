// 30단계 3부: 📐 배치도 만들기 — 타이틀 버튼 · 놓기/지우기/옮기기/돌리기/되돌리기 · 본진 자리 · 총 자원 · 방어 먼저 · 저장 10개 · 이름 12자 · 추천 복사 · 공유 코드 · 폰(두 손가락 확대·길게 눌러 지우기)
const E2E = require('./lib.cjs');
const { chromium, devices } = require('playwright');
const { spawn } = require('child_process');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3192), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('s30');
const KEY = 'coop-survival.blueprints.v1';
const C = require(E2E.ROOT + '/server/dist/shared/src/data/customBlueprints.js');
const B = require(E2E.ROOT + '/server/dist/shared/src/data/blueprints.js');

const parts = (p) => p.evaluate(() => window.__bpe.parts());
const msg = (p) => p.evaluate(() => document.querySelector('.bpe-msg').textContent);
const cell = (p, dx, dy) => p.evaluate(([dx, dy]) => window.__bpe.cellPos(dx, dy), [dx, dy]);
const click = async (p, dx, dy, opt = {}) => { const c = await cell(p, dx, dy); await p.mouse.click(c.x, c.y, opt); await sleep(80); };
const kind = (p, k) => p.click(`.bpe-palette button[data-kind="${k}"]`);
const tool = (p, t) => p.click(`#bp-editor [data-tool="${t}"]`);
const act = (p, a) => p.click(`#bp-editor [data-act="${a}"]`);
const stored = (p) => p.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), KEY);

(async () => {
  const server = spawn('node', ['server/dist/server/src/index.js'], { cwd: E2E.ROOT, env: { ...process.env, DEBUG_COMMANDS: '1', PORT: String(PORT), SAVE_DIR: OUT + 'saves_c' }, stdio: ['ignore', 'ignore', 'inherit'] });
  for (let i = 0; i < 50; i++) { try { await fetch(BASE + 'health'); break; } catch { await sleep(200); } }
  const browser = await chromium.launch();
  const errors = [];
  try {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const A = await ctx.newPage();
    A.on('pageerror', e => errors.push(e.message));
    A.on('dialog', d => d.accept());
    await A.addInitScript(() => localStorage.setItem('coop-survival.tutorialDone', '1'));
    await A.goto(BASE);
    await A.waitForSelector('#title:not([hidden])', { timeout: 20000 });
    const btn = await A.$('[data-open-bp-editor]');
    check('타이틀에 "📐 배치도 만들기" 버튼', !!btn && (await btn.textContent()).includes('배치도 만들기'));
    await btn.click(); await sleep(400);
    check('편집기 열림', await A.evaluate(() => !document.getElementById('bp-editor').hidden));

    // 놓기
    await kind(A, 'stone_wall');
    for (const x of [-2, -1, 0, 1, 2]) await click(A, x, -4);
    let ps = await parts(A);
    check('격자에 건물 놓기 (돌 벽 5)', ps.length === 5 && ps.every(p => p.kind === 'stone_wall'), JSON.stringify(ps));
    const costTxt = await A.evaluate(() => document.querySelector('.bpe-res').textContent);
    check('필요한 총 자원 실시간 (돌 25)', costTxt.includes('25'), costTxt);
    await click(A, 0, 0);
    check('본진 자리에는 못 놓음', (await parts(A)).length === 5 && (await msg(A)).includes('본진'), await msg(A));
    await click(A, 0, -4);
    check('이미 건물이 있는 칸은 안내만', (await parts(A)).length === 5);
    // 지우기 (오른쪽 클릭)
    await click(A, 2, -4, { button: 'right' });
    ps = await parts(A);
    check('오른쪽 클릭으로 지우기', ps.length === 4 && !ps.some(p => p.dx === 2), JSON.stringify(ps.map(p => p.dx)));
    // 되돌리기
    await act(A, 'undo'); await sleep(100);
    check('되돌리기', (await parts(A)).length === 5);
    // 지우기 도구
    await tool(A, 'erase'); await click(A, -2, -4);
    check('지우기 도구', (await parts(A)).length === 4);
    // 옮기기
    await tool(A, 'move'); await click(A, -1, -4); await click(A, -1, 5);
    ps = await parts(A);
    check('옮기기 (건물 → 새 자리)', ps.some(p => p.dx === -1 && p.dy === 5) && !ps.some(p => p.dx === -1 && p.dy === -4), JSON.stringify(ps));
    // 돌리기 (울타리)
    await kind(A, 'fence_h'); await click(A, 4, 4);
    await tool(A, 'rotate'); await click(A, 4, 4);
    ps = await parts(A);
    check('돌리기 (가로 울타리 → 세로)', ps.some(p => p.kind === 'fence_v' && p.dx === 4), JSON.stringify(ps.at(-1)));
    // 방어 먼저
    await kind(A, 'farm'); await click(A, -5, 5);
    await kind(A, 'arrow_turret'); await click(A, 5, -5);
    const before = (await parts(A)).map(p => p.kind);
    await act(A, 'defense'); await sleep(100);
    const after = (await parts(A)).map(p => p.kind);
    const cat = (k) => k.includes('wall') ? 0 : k.includes('turret') ? 1 : 2;
    check('"방어 먼저" 정렬 (벽 → 포탑 → 나머지)', after.every((k, i) => i === 0 || cat(after[i - 1]) <= cat(k)) && after.length === before.length, `${before.join(',')} → ${after.join(',')}`);
    // 모드
    await A.click('#bp-editor [data-mode="adventure"]'); await sleep(100);
    check('모험용 고르기', await A.evaluate(() => window.__bpe.mode()) === 'adventure');
    await A.click('#bp-editor [data-mode="survival"]'); await sleep(100);
    await A.screenshot({ path: OUT + 'editor_desktop.png' });

    // 저장: 이름 없이 → 안내
    await act(A, 'save'); await sleep(100);
    check('이름 없이 저장하면 안내', (await msg(A)).includes('이름') && !(await stored(A)), await msg(A));
    await A.fill('.bpe-name', '우리집 성벽 만들기 대작전');
    const nm = await A.inputValue('.bpe-name');
    check('이름 최대 12자', [...nm].length === 12, nm);
    await act(A, 'save'); await sleep(150);
    let s = await stored(A);
    check('저장 (브라우저) · 버전 번호', s?.version === 1 && s.list.length === 1 && s.list[0].bp.v === 1 && s.list[0].bp.parts.length === (await parts(A)).length, JSON.stringify(s)?.slice(0, 160));
    check('내 배치도 목록에 보임', await A.evaluate(() => document.querySelectorAll('.bpe-mine .bpe-item').length) === 1);
    // 덮어쓰기 (같은 배치도)
    await kind(A, 'campfire'); await click(A, 6, 0); await act(A, 'save'); await sleep(150);
    s = await stored(A);
    check('다시 저장하면 덮어쓰기', s.list.length === 1 && s.list[0].bp.parts.some(p => p.kind === 'campfire'));

    // 공유 코드
    await act(A, 'copy'); await sleep(200);
    const code = await A.inputValue('.bpe-code');
    const dec = C.decodeCustom(code);
    check('"코드 복사" → 짧은 문자열', code.startsWith('BP1.') && code.length < 200 && !!dec && dec.parts.length === (await parts(A)).length, `${code.length}자 ${code.slice(0, 40)}…`);
    await act(A, 'new'); await sleep(100);
    check('새로 만들기', (await parts(A)).length === 0);
    await A.fill('.bpe-code', code.slice(0, -3) + 'zzz');
    await act(A, 'paste'); await sleep(100);
    check('잘못된 코드는 안내만 하고 무시', (await parts(A)).length === 0 && (await msg(A)).includes('올바르지 않은'), await msg(A));
    await A.fill('.bpe-code', 'hello world'); await act(A, 'paste'); await sleep(100);
    check('엉뚱한 글자도 무시', (await parts(A)).length === 0);
    await A.fill('.bpe-code', code); await act(A, 'paste'); await sleep(150);
    ps = await parts(A);
    check('"코드 붙여넣기"로 가져오기', ps.length === dec.parts.length && (await A.inputValue('.bpe-name')) === dec.name, `${ps.length} ${await A.inputValue('.bpe-name')}`);

    // 추천 복사
    const presets = await A.evaluate(() => [...document.querySelectorAll('.bpe-presets .bpe-item')].map(e => e.dataset.preset));
    check('추천 배치도 6종', presets.length === 6, presets.join(','));
    await A.click('.bpe-presets [data-preset="turret_fort"] button'); await sleep(200);
    ps = await parts(A);
    check('추천을 복사해서 고치기', ps.length === B.BLUEPRINTS.turret_fort.parts.length && (await A.inputValue('.bpe-name')).startsWith('포탑 요새'), `${ps.length}`);
    await tool(A, 'erase'); await click(A, 0, -5);
    check('복사본 고치기 (포탑 하나 지움)', (await parts(A)).length === ps.length - 1);
    await act(A, 'save'); await sleep(150);
    check('추천 복사본 저장 → 2개', (await stored(A)).list.length === 2);

    // 10개 제한
    await A.evaluate((k) => { const s = JSON.parse(localStorage.getItem(k)); while (s.list.length < 10) s.list.push({ ...s.list[0], id: 'x' + s.list.length }); localStorage.setItem(k, JSON.stringify(s)); }, KEY);
    await act(A, 'new'); await kind(A, 'wood_wall'); await click(A, 3, 3); await A.fill('.bpe-name', '열한번째'); await act(A, 'save'); await sleep(150);
    check('최대 10개까지 저장', (await stored(A)).list.length === 10 && (await msg(A)).includes('10'), await msg(A));
    // 지우기
    await A.click('.bpe-mine .bpe-item:last-child .bpe-del'); await sleep(150);
    check('목록에서 지우기', (await stored(A)).list.length === 9);
    await act(A, 'save'); await sleep(150);
    check('하나 지우면 다시 저장됨', (await stored(A)).list.length === 10);
    // 닫기 (Esc)
    await A.keyboard.press('Escape'); await sleep(200);
    check('Esc로 닫기', await A.evaluate(() => document.getElementById('bp-editor').hidden));

    // ───── 폰 ─────
    const pctx = await browser.newContext({ ...devices['iPhone 13'] });
    await pctx.addInitScript(() => sessionStorage.setItem('coop-survival.rotateHintOff', '1')); // 67단계: 세로 폰 "가로로 돌려 주세요" 안내는 닫은 채로
    const P = await pctx.newPage();
    P.on('pageerror', e => errors.push('phone: ' + e.message));
    P.on('dialog', d => d.accept());
    await P.addInitScript(() => localStorage.setItem('coop-survival.tutorialDone', '1'));
    await P.goto(BASE);
    await P.waitForSelector('#title:not([hidden])', { timeout: 20000 });
    await P.click('[data-open-bp-editor]'); await sleep(500);
    const st = await P.evaluate(() => { const r = document.querySelector('.bpe-stage').getBoundingClientRect(); return { w: r.width, h: r.height, vw: innerWidth }; });
    check('폰: 격자가 화면 폭에 맞음', st.w <= st.vw && st.h > 200, JSON.stringify(st));
    await P.click('.bpe-palette button[data-kind="stone_wall"]');
    for (const x of [-3, 3]) { const c = await cell(P, x, -6); await P.touchscreen.tap(c.x, c.y); await sleep(120); }
    check('폰: 탭으로 놓기', (await parts(P)).length === 2, JSON.stringify(await parts(P)));
    // 두 손가락 확대 (포인터 이벤트)
    const cs0 = await P.evaluate(() => window.__bpe.cs());
    await P.evaluate(() => {
      const cv = document.querySelector('#bp-editor canvas'); const r = cv.getBoundingClientRect();
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const ev = (t, id, x, y) => cv.dispatchEvent(new PointerEvent(t, { pointerId: id, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, isPrimary: id === 11 }));
      ev('pointerdown', 11, cx - 30, cy); ev('pointerdown', 12, cx + 30, cy);
      for (let i = 1; i <= 5; i++) { ev('pointermove', 11, cx - 30 - i * 14, cy); ev('pointermove', 12, cx + 30 + i * 14, cy); }
      ev('pointerup', 11, cx - 100, cy); ev('pointerup', 12, cx + 100, cy);
    });
    const cs1 = await P.evaluate(() => window.__bpe.cs());
    check('폰: 두 손가락 확대', cs1 > cs0 * 1.5, `${cs0} → ${cs1}`);
    check('폰: 확대해도 건물 그대로', (await parts(P)).length === 2);
    // 길게 눌러 지우기
    const c3 = await cell(P, 3, -6);
    await P.evaluate((c) => { const cv = document.querySelector('#bp-editor canvas'); cv.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 21, pointerType: 'touch', clientX: c.x, clientY: c.y, bubbles: true, isPrimary: true })); }, c3);
    await sleep(700);
    await P.evaluate((c) => { const cv = document.querySelector('#bp-editor canvas'); cv.dispatchEvent(new PointerEvent('pointerup', { pointerId: 21, pointerType: 'touch', clientX: c.x, clientY: c.y, bubbles: true, isPrimary: true })); }, c3);
    await sleep(150);
    ps = await parts(P);
    check('폰: 길게 눌러 지우기', ps.length === 1 && ps[0].dx === -3, JSON.stringify(ps));
    await P.screenshot({ path: OUT + 'editor_phone.png' });
    check('페이지 에러 없음', errors.length === 0, errors.join(' | '));
  } catch (e) { fails++; console.log('ERROR', e); }
  finally { await browser.close(); server.kill(); }
  console.log(fails ? `FAIL ${fails}` : '모두 통과');
  process.exit(fails ? 1 : 0);
})();
