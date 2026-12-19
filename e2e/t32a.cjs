// 32단계: 배치도 편집기 — 순서 번호 켜고 끄기 · 순서 목록(끌기·▲▼·맨 앞으로·누르면 반짝) · 순서 다시 찍기 · 되돌리기 · 건물 200개 한도(편집기·공유 코드·서버·장터) · 폰
const E2E = require('./lib.cjs');
const { chromium, devices } = require('playwright');
const { spawn } = require('child_process');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${ok ? '' : extra}`); };
const PORT = E2E.port(3351), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('s32');
const C = require(E2E.ROOT + '/server/dist/shared/src/data/customBlueprints.js');

const parts = (p) => p.evaluate(() => window.__bpe.parts());
const kinds = async (p) => (await parts(p)).map(x => `${x.kind}@${x.dx},${x.dy}`);
const msg = (p) => p.evaluate(() => document.querySelector('.bpe-msg').textContent);
const cell = (p, dx, dy) => p.evaluate(([dx, dy]) => window.__bpe.cellPos(dx, dy), [dx, dy]);
const click = async (p, dx, dy, opt = {}) => { const c = await cell(p, dx, dy); await p.mouse.click(c.x, c.y, opt); await sleep(60); };
const act = (p, a) => p.click(`#bp-editor [data-act="${a}"]`);
// 칸 200개 (본진 둘레 제외, 위에서부터)
function layout(n, kindAt = () => 'wood_wall') {
  const out = [];
  for (let dy = -12; dy <= 12 && out.length < n; dy++) for (let dx = -12; dx <= 12 && out.length < n; dx++) {
    if (Math.abs(dx) <= 1 && Math.abs(dy) <= 1) continue;
    out.push({ kind: kindAt(out.length), dx, dy });
  }
  return out;
}

(async () => {
  const server = spawn('node', ['server/dist/server/src/index.js'], { cwd: E2E.ROOT, env: { ...process.env, PORT: String(PORT), SAVE_DIR: OUT + 'saves', MARKET_STORE: 'memory', MARKET_UPLOAD_MS: '0', UPSTASH_REDIS_REST_URL: '', UPSTASH_REDIS_REST_TOKEN: '' }, stdio: ['ignore', 'ignore', 'inherit'] });
  require('fs').mkdirSync(OUT, { recursive: true });
  for (let i = 0; i < 60; i++) { try { await fetch(BASE + 'health'); break; } catch { await sleep(200); } }
  const browser = await chromium.launch();
  const errors = [];
  try {
    // ── 0. 한도: 데이터 한곳에서 200
    check('한도는 데이터 파일 한곳: CUSTOM_PARTS_MAX = 200', C.CUSTOM_PARTS_MAX === 200);
    const l200 = layout(200), l201 = layout(201);
    check('검사: 200개 통과 · 201개 거절', !!C.validateCustom({ v: 1, name: '큰성', mode: 'survival', parts: l200 }) && !C.validateCustom({ v: 1, name: '큰성', mode: 'survival', parts: l201 }));
    const code200 = C.encodeCustom({ v: 1, name: '아주 큰 요새입니다', mode: 'survival', parts: l200 });
    check('공유 코드: 200개도 풀림 (길이 ' + code200.length + ')', C.decodeCustom(code200)?.parts.length === 200);
    check('공유 코드: 201개는 거절', C.decodeCustom(C.encodeCustom({ v: 1, name: '큰성', mode: 'survival', parts: l201 })) === null);
    // 장터 서버 검사
    const post = async (p, b) => { const r = await fetch(`${BASE}api/market${p}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }); return { status: r.status, ...(await r.json()) }; };
    const u1 = { pid: 'bigseller1', key: 'bigkey1-bigkey1-bigkey1' };
    let r = await post('/upload', { ...u1, nick: '큰손', bp: { v: 1, name: '큰성 200', mode: 'survival', parts: l200 }, price: 10 });
    check('장터 서버: 건물 200개 올리기 통과', r.status === 200 && !!r.id, JSON.stringify(r));
    const u2 = { pid: 'bigseller2', key: 'bigkey2-bigkey2-bigkey2' };
    r = await post('/upload', { ...u2, nick: '큰손', bp: { v: 1, name: '큰성 201', mode: 'survival', parts: l201 }, price: 10 });
    check('장터 서버: 건물 201개는 거절 (400)', r.status === 400, JSON.stringify(r));
    r = await post('/upload', { ...u2, nick: '큰손', bp: { v: 1, name: '큰성 81', mode: 'survival', parts: layout(81, (i) => (i % 2 ? 'stone_wall' : 'wood_wall')) }, price: 0 });
    check('장터 서버: 예전 한도(80)를 넘는 81개도 이제 통과', r.status === 200, JSON.stringify(r));

    // ── 1. 편집기 (PC)
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
    const A = await ctx.newPage();
    A.on('pageerror', e => errors.push(e.message));
    A.on('dialog', d => d.accept());
    await A.addInitScript(() => localStorage.setItem('coop-survival.tutorialDone', '1'));
    await A.goto(BASE);
    await A.waitForSelector('#title:not([hidden])', { timeout: 20000 });
    await A.click('[data-open-bp-editor]'); await sleep(400);

    // 건물 6개: A..F 서로 다른 칸
    const kindsSet = ['wood_wall', 'stone_wall', 'door', 'arrow_turret', 'farm', 'campfire'];
    const spots = [[-6, -6], [-4, -6], [-2, -6], [2, -6], [4, -6], [6, -6]];
    for (let i = 0; i < 6; i++) { await A.click(`.bpe-palette button[data-kind="${kindsSet[i]}"]`); await click(A, spots[i][0], spots[i][1]); }
    let ps = await parts(A);
    check('건물 6개 놓음', ps.length === 6, JSON.stringify(ps.map(p => p.kind)));
    check('"건물 6 / 200" 표시', (await A.textContent('.bpe-ncount')).trim() === '건물 6 / 200', await A.textContent('.bpe-ncount'));

    // 번호 켜고 끄기
    const numPix = async () => A.evaluate(() => {
      const c = document.querySelector('#bp-editor canvas'); const g = c.getContext('2d'); const d = c.width / c.clientWidth;
      const p = window.__bpe.cellPos(-6, -6); const r = c.getBoundingClientRect(); const cs = window.__bpe.cs();
      const x = Math.round((p.x - r.left + cs * 0.1) * d), y = Math.round((p.y - r.top - cs * 0.5) * d);
      return Array.from(g.getImageData(x, y, Math.round(cs * 0.45 * d), Math.round(cs * 0.45 * d)).data).join(',');
    });
    check('번호 켬(기본): 켜고 끄는 버튼 있음', await A.evaluate(() => window.__bpe.nums()) === true && (await A.textContent('.bpe-nums')).includes('번호'));
    const withNums = await numPix();
    await act(A, 'nums'); await sleep(100);
    const noNums = await numPix();
    check('번호 끄면 격자에서 번호가 사라짐 (그림이 달라짐)', await A.evaluate(() => window.__bpe.nums()) === false && withNums !== noNums);
    await act(A, 'nums'); await sleep(100);
    check('다시 켜면 번호가 돌아옴', (await numPix()) === withNums);

    // 순서 목록
    const rows = await A.$$eval('.bpe-order .bpe-orow', rs => rs.map(r => ({ n: r.querySelector('.bpe-onum').textContent, icon: r.querySelector('i').textContent, name: r.querySelector('.bpe-oname').textContent })));
    check('순서 목록: 줄마다 번호·아이콘·이름', rows.length === 6 && rows[0].n === '1' && rows[5].n === '6' && rows.every(r => r.icon && r.name), JSON.stringify(rows.slice(0, 2)));
    await A.screenshot({ path: OUT + 'editor_pc_list.png' });

    // 줄을 누르면 격자에서 반짝
    await A.click('.bpe-order .bpe-orow[data-i="3"] .bpe-oname'); await sleep(120);
    check('줄을 누르면 격자에서 그 건물이 반짝 (4번)', await A.evaluate(() => window.__bpe.flash()) === 3);
    await A.screenshot({ path: OUT + 'editor_flash.png' });
    await sleep(1700);
    check('반짝임은 잠시 뒤 꺼짐', await A.evaluate(() => window.__bpe.flash()) === -1);

    // ▲ ▼ ⏫
    const base = await kinds(A);
    await A.click('.bpe-orow[data-i="2"] [data-o="up"]'); await sleep(80);
    let k = await kinds(A);
    check('▲ 한 칸 앞으로 (3번 → 2번)', k[1] === base[2] && k[2] === base[1] && k.length === 6, k.join(' '));
    await A.click('.bpe-orow[data-i="0"] [data-o="down"]'); await sleep(80);
    k = await kinds(A);
    check('▼ 한 칸 뒤로 (1번 → 2번)', k[0] === base[2] && k[1] === base[0], k.join(' '));
    await A.click('.bpe-orow[data-i="5"] [data-o="top"]'); await sleep(80);
    k = await kinds(A);
    check('⏫ 맨 앞으로 (6번 → 1번)', k[0] === base[5] && k.length === 6, k.join(' '));
    check('맨 앞 줄은 ▲·⏫ 꺼짐, 맨 뒤 줄은 ▼ 꺼짐', await A.$eval('.bpe-orow[data-i="0"] [data-o="up"]', b => b.disabled) && await A.$eval('.bpe-orow[data-i="0"] [data-o="top"]', b => b.disabled) && await A.$eval('.bpe-orow[data-i="5"] [data-o="down"]', b => b.disabled));
    // 되돌리기 ×3
    await act(A, 'undo'); await act(A, 'undo'); await act(A, 'undo'); await sleep(100);
    check('순서 바꾸기도 되돌리기 (3번 → 처음 순서)', (await kinds(A)).join() === base.join(), (await kinds(A)).join(' '));

    // 끌어서 옮기기 (PC)
    const box = async (sel) => (await A.$(sel)).boundingBox();
    const h = await box('.bpe-orow[data-i="4"] .bpe-ohandle');
    const t = await box('.bpe-orow[data-i="1"]');
    await A.mouse.move(h.x + h.width / 2, h.y + h.height / 2);
    await A.mouse.down();
    await A.mouse.move(h.x + 10, h.y - 30, { steps: 4 });
    await A.mouse.move(t.x + 40, t.y + 3, { steps: 6 });
    const marker = await A.evaluate(() => !!document.querySelector('.bpe-orow.drop-before,.bpe-orow.drop-after'));
    await A.mouse.up(); await sleep(100);
    k = await kinds(A);
    check('끌기: 위로 드롭 선이 보임', marker);
    check('끌기: 5번 건물을 2번 앞으로', k[1] === base[4] && k[0] === base[0] && k[2] === base[1] && k.length === 6, k.join(' '));
    await A.mouse.move(0, 0);
    await act(A, 'undo'); await sleep(100);
    check('끌기도 되돌리기', (await kinds(A)).join() === base.join());
    // 아래로 끌기 (1번 → 맨 뒤)
    const h0 = await box('.bpe-orow[data-i="0"] .bpe-ohandle');
    const last = await box('.bpe-orow[data-i="5"]');
    await A.mouse.move(h0.x + h0.width / 2, h0.y + h0.height / 2); await A.mouse.down();
    await A.mouse.move(h0.x + 10, h0.y + 30, { steps: 4 });
    await A.mouse.move(last.x + 40, last.y + last.height - 3, { steps: 8 });
    await A.mouse.up(); await sleep(100);
    k = await kinds(A);
    check('끌기: 1번 건물을 맨 뒤로', k[5] === base[0] && k[0] === base[1], k.join(' '));
    await act(A, 'undo'); await sleep(100);

    // ── 순서 다시 찍기
    await act(A, 'reorder'); await sleep(150);
    check('순서 다시 찍기: 완료·취소 버튼이 보임', await A.isVisible('.bpe-rbar') && await A.isVisible('.bpe-rbar [data-act="rdone"]') && await A.isVisible('.bpe-rbar [data-act="rcancel"]'));
    // 칸 → 건물: C(index2) → A(index0) → E(index4)
    await click(A, spots[2][0], spots[2][1]); await click(A, spots[0][0], spots[0][1]); await click(A, spots[4][0], spots[4][1]);
    check('탭한 순서가 쌓임 (C, A, E)', JSON.stringify(await A.evaluate(() => window.__bpe.reorder())) === '[2,0,4]', JSON.stringify(await A.evaluate(() => window.__bpe.reorder())));
    check('안내에 3/6', (await A.textContent('.bpe-rtext')).includes('3/6'), await A.textContent('.bpe-rtext'));
    await click(A, spots[2][0], spots[2][1]);
    check('이미 찍은 건물을 또 탭하면 안내만', (await msg(A)).includes('이미 1번') && (await A.evaluate(() => window.__bpe.reorder().length)) === 3, await msg(A));
    await A.screenshot({ path: OUT + 'editor_reorder.png' });
    // 모드 중에는 지우기·놓기 없음
    await click(A, 6, 6); await click(A, spots[1][0], spots[1][1], { button: 'right' });
    check('모드 중에는 새로 놓거나 지울 수 없음', (await parts(A)).length === 6);
    check('모드 중에는 저장·전체 돌리기 등이 막힘', await (async () => { await act(A, 'clear'); return (await parts(A)).length === 6 && (await msg(A)).includes('먼저 끝내'); })());
    await act(A, 'rdone'); await sleep(150);
    k = await kinds(A);
    const exp = [base[2], base[0], base[4], base[1], base[3], base[5]];
    check('완료: 찍은 건물이 1·2·3번, 안 찍은 건물은 기존 순서로 뒤에', k.join() === exp.join(), k.join(' '));
    check('완료하면 모드가 끝남', !(await A.isVisible('.bpe-rbar')) && (await A.evaluate(() => window.__bpe.reorder())) === null);
    await act(A, 'undo'); await sleep(100);
    check('순서 다시 찍기도 한 번에 되돌리기', (await kinds(A)).join() === base.join());
    // 취소
    await act(A, 'reorder'); await click(A, spots[5][0], spots[5][1]); await act(A, 'rcancel'); await sleep(100);
    check('취소: 순서 그대로', (await kinds(A)).join() === base.join() && !(await A.isVisible('.bpe-rbar')));
    // Esc 로 취소 (편집기는 열려 있음)
    await act(A, 'reorder'); await click(A, spots[1][0], spots[1][1]); await A.keyboard.press('Escape'); await sleep(100);
    check('Esc: 모드만 취소하고 편집기는 열려 있음', !(await A.isVisible('.bpe-rbar')) && await A.evaluate(() => !document.getElementById('bp-editor').hidden));
    // 되돌리기 버튼은 모드부터 취소
    await act(A, 'reorder'); await click(A, spots[1][0], spots[1][1]); await act(A, 'undo'); await sleep(100);
    check('모드 중 되돌리기 = 모드 취소 (이전 작업은 그대로)', !(await A.isVisible('.bpe-rbar')) && (await parts(A)).length === 6);
    // 하나도 안 찍고 완료
    await act(A, 'reorder'); await act(A, 'rdone'); await sleep(100);
    check('하나도 안 찍고 완료하면 그대로', (await kinds(A)).join() === base.join() && (await msg(A)).includes('그대로'));

    // 저장하면 순서가 남음
    await act(A, 'reorder'); await click(A, spots[3][0], spots[3][1]); await act(A, 'rdone');
    await A.fill('.bpe-name', '순서집'); await act(A, 'save'); await sleep(150);
    const st = await A.evaluate(() => JSON.parse(localStorage.getItem('coop-survival.blueprints.v1')).list[0].bp.parts.map(p => `${p.kind}@${p.dx},${p.dy}`));
    check('저장한 배치도에 바뀐 순서가 그대로 (4번 건물이 맨 앞)', st[0] === base[3] && st.length === 6, st.join(' '));

    // ── 200개 (공유 코드로 불러오기)
    await A.fill('.bpe-code', code200); await act(A, 'paste'); await sleep(400);
    ps = await parts(A);
    check('공유 코드로 200개 불러옴', ps.length === 200, String(ps.length));
    check('"건물 200 / 200" 표시', (await A.textContent('.bpe-ncount')).trim() === '건물 200 / 200', await A.textContent('.bpe-ncount'));
    check('순서 목록에 200줄', (await A.$$('.bpe-order .bpe-orow')).length === 200);
    await click(A, 12, 12);
    check('200개에서 더 놓으면 "최대 200개" 안내', (await parts(A)).length === 200 && (await msg(A)).includes('최대 200개'), await msg(A));
    await A.screenshot({ path: OUT + 'editor_200.png' });
    // 201개 코드는 거절
    await A.fill('.bpe-code', C.encodeCustom({ v: 1, name: '큰성', mode: 'survival', parts: l201 })); await act(A, 'paste'); await sleep(200);
    check('201개 공유 코드는 거절', (await msg(A)).includes('올바르지 않은') && (await parts(A)).length === 200, await msg(A));
    // 200개에서도 순서 바꾸기 (마지막 → 맨 앞)
    const b200 = await kinds(A);
    await A.$eval('.bpe-order', el => el.scrollTo(0, el.scrollHeight));
    await A.click('.bpe-orow[data-i="199"] [data-o="top"]'); await sleep(150);
    k = await kinds(A);
    check('200개에서 ⏫ 맨 앞으로', k[0] === b200[199] && k[1] === b200[0] && k.length === 200);
    // 200개 장터에 올리기 창
    await A.fill('.bpe-name', '큰 요새 둘'); await act(A, 'save'); await sleep(150);
    check('200개 저장', await A.evaluate(() => JSON.parse(localStorage.getItem('coop-survival.blueprints.v1')).list.some(e => e.bp.parts.length === 200)));

    // ── 폰
    const pctx = await browser.newContext({ ...devices['iPhone 13'] });
    await pctx.addInitScript(() => sessionStorage.setItem('coop-survival.rotateHintOff', '1')); // 67단계: 세로 폰 "가로로 돌려 주세요" 안내는 닫은 채로
    const P = await pctx.newPage();
    P.on('pageerror', e => errors.push(e.message));
    await P.addInitScript(() => localStorage.setItem('coop-survival.tutorialDone', '1'));
    await P.goto(BASE);
    await P.waitForSelector('#title:not([hidden])', { timeout: 20000 });
    await P.click('[data-open-bp-editor]'); await sleep(400);
    await P.fill('.bpe-code', code200.replace(/^BP1\.[^.]+\./, (m) => m)); await P.click('#bp-editor [data-act="paste"]'); await sleep(400);
    const six = C.encodeCustom({ v: 1, name: '폰 시험', mode: 'survival', parts: layout(6, (i) => ['wood_wall', 'stone_wall', 'door', 'arrow_turret', 'farm', 'campfire'][i]) });
    await P.fill('.bpe-code', six); await P.click('#bp-editor [data-act="paste"]'); await sleep(400);
    check('폰: 건물 6개 불러옴', (await P.evaluate(() => window.__bpe.parts().length)) === 6);
    await P.$eval('.bpe-order', el => el.scrollIntoView({ block: 'center' })); await sleep(200);
    const lay = await P.evaluate(() => {
      const b = (s) => document.querySelector(s).getBoundingClientRect();
      const up = b('.bpe-orow[data-i="2"] [data-o="up"]'), top = b('.bpe-orow[data-i="2"] [data-o="top"]'), dn = b('.bpe-orow[data-i="2"] [data-o="down"]');
      const row = b('.bpe-orow[data-i="2"]');
      return { w: innerWidth, sw: document.querySelector('.bpe-side').scrollWidth, uh: up.height, uw: up.width, th: top.height, dh: dn.height, rowW: row.width, within: top.right <= innerWidth + 1 };
    });
    check('폰: ▲▼ ⏫ 버튼이 크고(≥36px) 화면 안에 있음', lay.uh >= 36 && lay.dh >= 36 && lay.th >= 36 && lay.uw >= 36 && lay.within && lay.sw <= lay.w + 1, JSON.stringify(lay));
    const before = (await P.evaluate(() => window.__bpe.parts())).map(p => p.kind);
    await P.tap('.bpe-orow[data-i="2"] [data-o="up"]'); await sleep(120);
    let pk = (await P.evaluate(() => window.__bpe.parts())).map(p => p.kind);
    check('폰: ▲ 탭으로 순서 바꿈', pk[1] === before[2] && pk[2] === before[1], pk.join());
    await P.tap('.bpe-orow[data-i="4"] [data-o="top"]'); await sleep(120);
    pk = (await P.evaluate(() => window.__bpe.parts())).map(p => p.kind);
    check('폰: 맨 앞으로 탭', pk[0] === before[4], pk.join());
    await P.tap('.bpe-orow[data-i="3"] .bpe-oname'); await sleep(100);
    check('폰: 줄을 탭하면 격자에서 반짝', await P.evaluate(() => window.__bpe.flash()) === 3);
    // 폰: 순서 다시 찍기 (격자 탭)
    await P.$eval('.bpe-stage', el => el.scrollIntoView({ block: 'start' })); await sleep(150);
    await P.tap('#bp-editor [data-act="reorder"]').catch(async () => { await P.$eval('#bp-editor [data-act="reorder"]', b => b.click()); }); await sleep(150);
    check('폰: 순서 다시 찍기 안내줄', await P.evaluate(() => !document.querySelector('.bpe-rbar').hidden));
    await sleep(600);
    const cp = await P.evaluate(() => { const l = window.__bpe.parts(); return l.slice(0, 2).map(p => window.__bpe.cellPos(p.dx, p.dy)); });
    for (const c of [cp[1], cp[0]]) {
      await P.evaluate((c) => { const cv = document.querySelector('#bp-editor canvas'); const ev = (t) => cv.dispatchEvent(new PointerEvent(t, { pointerId: 31, pointerType: 'touch', clientX: c.x, clientY: c.y, bubbles: true, isPrimary: true })); ev('pointerdown'); ev('pointerup'); }, c);
      await sleep(120);
    }
    check('폰: 건물을 탭해 순서 찍기', JSON.stringify(await P.evaluate(() => window.__bpe.reorder())) === '[1,0]', JSON.stringify(await P.evaluate(() => window.__bpe.reorder())));
    await P.screenshot({ path: OUT + 'editor_phone_reorder.png' });
    await P.tap('.bpe-rbar [data-act="rdone"]'); await sleep(150);
    check('폰: 완료', await P.evaluate(() => document.querySelector('.bpe-rbar').hidden));

    check('페이지 오류 없음', errors.length === 0, errors.join(' | '));
  } catch (e) {
    fails++;
    console.log('❌ ERROR', e);
  } finally {
    await browser.close();
    server.kill();
    console.log(fails ? `FAIL ${fails}` : '모두 통과');
    process.exit(fails ? 1 : 0);
  }
})();
