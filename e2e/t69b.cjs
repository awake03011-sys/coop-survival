// 69단계 2: 초보자 안내
//  - 처음 접속한 사람에게만 자동으로: 화면 아래 작은 말풍선 + 가리키는 화살표 + [다음]/[건너뛰기], 5단계
//    1 이동·공격·채집 → 2 첫 건물 (작업대 → 농장 → 벽, B · 건설 버튼) → 3 식량 → 요리 → 먹기 → 4 밤·제단 → 5 환생 상점
//  - 안내 중에도 게임은 그대로 (걷기 · 시간 흐름)
//  - 설정 [안내 다시 보기] · 운영자 [안내 처음부터]
//  - 첫날 동안 왼쪽 위 "지금 할 일" 한 줄 (작업대 → 농장 → 벽 → 식량 → 요리), 2일차부터 없음
//  - 빨강 없음 · 부드러운 화면이면 화살표가 움직이지 않음 · 다른 화면 조각과 안 겹침 (PC · 스팀 덱 · 가로 폰)
const E2E = require('./lib.cjs');
const { chromium, devices } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const KEY = 'k' + require('crypto').randomBytes(12).toString('hex');
const PORT = E2E.port(3692), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('t69b');
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const S = (p, path) => p.evaluate((path) => path.split('.').reduce((o, k) => o?.[k], window.__game.room.state), path);
const isRed = (c) => { const m = (c.match(/\d+(\.\d+)?/g) || []).map(Number); return m.length >= 3 && m[0] >= 170 && m[1] < 110 && m[2] < 110 && (m[3] === undefined || m[3] > 0.1); };
const tut = (p) => p.evaluate(() => {
  const box = document.getElementById('tutorial'), a = document.getElementById('tut-arrow');
  const r = box.getBoundingClientRect();
  const ar = a && !a.hidden ? a.getBoundingClientRect() : null;
  return {
    hidden: box.hidden, step: document.getElementById('tutorial-step').textContent, text: document.getElementById('tutorial-text').textContent,
    next: document.getElementById('tutorial-next')?.textContent, skip: !!document.getElementById('tutorial-skip'),
    box: { top: Math.round(r.top), bottom: Math.round(r.bottom), cx: Math.round(r.left + r.width / 2) }, vh: innerHeight, vw: innerWidth,
    arrow: ar ? { x: Math.round(ar.left + ar.width / 2), y: Math.round(ar.top + ar.height / 2), target: a.dataset.target, up: a.classList.contains('up'), soft: a.classList.contains('soft'), anim: getComputedStyle(a).animationName } : null,
  };
});
const todo = (p) => p.evaluate(() => { const t = document.getElementById('todo-line'); const r = t.getBoundingClientRect(); return { hidden: t.hidden, text: t.textContent, left: Math.round(r.left), top: Math.round(r.top) }; });
const rectOf = (p, sel) => p.evaluate((sel) => { const r = document.querySelector(sel).getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), top: Math.round(r.top), bottom: Math.round(r.bottom) }; }, sel);
const near = (a, t) => a && Math.abs(a.x - t.x) <= 24 && (a.up ? Math.abs(a.y - t.bottom) <= 40 : Math.abs(a.y - t.top) <= 40);

async function open(browser, ctxOpts, { first = true, soft = true } = {}) {
  const p = await (await browser.newContext(ctxOpts)).newPage();
  await p.addInitScript(([first, soft]) => {
    sessionStorage.setItem('coop-survival.rotateHintOff', '1');
    if (!first) localStorage.setItem('coop-survival.tutorialDone', '1');
    localStorage.setItem('coop-survival.settings', JSON.stringify({ softScreen: soft }));
  }, [first, soft]);
  await p.goto(BASE + '?debug=1');
  await p.waitForSelector('#title:not([hidden])');
  await p.click('#title-create');
  await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
  await p.locator('#class-cards .class-card[data-cls="warrior"]').click();
  await E2E.confirmPick(p);
  await sleep(1200);
  await p.evaluate(() => { window.__ar = null; window.__game.room.onMessage('adminResult', (e) => (window.__ar = e)); });
  return p;
}

(async () => {
  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', ADMIN_KEY: KEY, DAY_SECONDS: '600', NO_NESTS: '1' });
  const browser = await chromium.launch();
  const errors = [];
  try {
    // ══ 1) PC 처음 접속 (부드러운 화면 끔 → 화살표가 천천히 움직임) ══
    const A = await open(browser, { viewport: { width: 1366, height: 768 } }, { first: true, soft: false });
    A.on('pageerror', e => errors.push(e.message));
    await dbg(A, { action: 'bots', on: false });
    let t = await tut(A);
    check('처음 접속: 안내가 자동으로 (1/5 이동·공격·채집)', !t.hidden && /1\/5/.test(t.step) && /WASD/.test(t.text) && /채집/.test(t.text) && /나무/.test(t.text), JSON.stringify(t));
    check('말풍선은 화면 아래쪽 가운데 · [다음] [건너뛰기]', t.box.bottom > t.vh * 0.7 && Math.abs(t.box.cx - t.vw / 2) < 30 && t.next === '다음' && t.skip, JSON.stringify(t.box));
    check('1단계 화살표는 내 캐릭터 (화면 가운데) 를 가리킴', t.arrow && t.arrow.target === 'me' && Math.abs(t.arrow.x - t.vw / 2) < 30 && t.arrow.y < t.vh / 2, JSON.stringify(t.arrow));
    check('부드러운 화면 끔: 화살표가 천천히 위아래로', t.arrow && !t.arrow.soft && t.arrow.anim !== 'none', t.arrow?.anim);
    // 안내 중에도 게임은 그대로: 걸을 수 있고 시간이 흐름
    const time0 = await S(A, 'phaseLeft');
    const posOf = () => A.evaluate(() => { const r = window.__game.room; const m = r.state.players.get(r.sessionId); return { x: m.x, y: m.y }; });
    let walked = 0;
    for (const key of ['d', 's', 'a', 'w']) {
      const p0 = await posOf();
      await A.keyboard.down(key); await sleep(600); await A.keyboard.up(key); await sleep(200);
      const p1 = await posOf();
      walked = Math.max(walked, Math.hypot(p1.x - p0.x, p1.y - p0.y));
    }
    check('안내 중에도 걸을 수 있음 (게임 진행)', walked > 60, `${Math.round(walked)}px`);
    const time1 = await S(A, 'phaseLeft');
    check('안내 중에도 시간이 흐름 (멈춤 없음)', !(await S(A, 'paused')) && time1 < time0, `${time0} → ${time1}`);
    await A.screenshot({ path: OUT + 'pc_step1.png' });

    // "지금 할 일": 첫날 · 왼쪽 위 · 작업대부터
    let td = await todo(A);
    check('왼쪽 위 "지금 할 일": 작업대를 지어 보세요', !td.hidden && /지금 할 일/.test(td.text) && /작업대를 지어 보세요/.test(td.text) && td.left < 40 && td.top < 120, JSON.stringify(td));

    // 2단계: 첫 건물 — 화살표 = 건설 버튼
    await A.click('#tutorial-next'); await sleep(500);
    t = await tut(A);
    const bb = await rectOf(A, '#btn-build');
    check('[다음] → 2/5 첫 건물 (작업대 → 농장 → 벽 · B)', /2\/5/.test(t.step) && /작업대/.test(t.text) && /농장/.test(t.text) && /벽/.test(t.text) && /\bB\b/.test(t.text), t.text);
    check('2단계 화살표 → 🔨 건설 버튼', near(t.arrow, bb) && t.arrow.target === '#btn-build', JSON.stringify({ a: t.arrow, bb }));
    await A.screenshot({ path: OUT + 'pc_step2.png' });
    // 3단계: 요리·먹기 — 화살표 = 메뉴
    await A.click('#tutorial-next'); await sleep(500);
    t = await tut(A);
    const mb = await rectOf(A, '#btn-menu');
    check('3/5 식량 → 요리 → 먹기 (어떤 버튼인지)', /3\/5/.test(t.step) && /요리/.test(t.text) && /하나 먹기/.test(t.text) && /Tab/.test(t.text), t.text);
    check('3단계 화살표 → ☰ 메뉴 버튼', near(t.arrow, mb), JSON.stringify({ a: t.arrow, mb }));
    // 4단계: 밤 · 제단 — 화살표 = 위쪽 제단 체력 (아래에서 위로)
    await A.click('#tutorial-next'); await sleep(500);
    t = await tut(A);
    const ab = await rectOf(A, '#altar-badge');
    check('4/5 밤에는 몬스터 · 제단을 지켜요', /4\/5/.test(t.step) && /밤/.test(t.text) && /몬스터/.test(t.text) && /제단/.test(t.text), t.text);
    check('4단계 화살표 → 위쪽 🔮 제단 (아래에서 위로)', near(t.arrow, ab) && t.arrow.up, JSON.stringify({ a: t.arrow, ab }));
    await A.screenshot({ path: OUT + 'pc_step4.png' });
    // 5단계: 환생 상점 — 화살표 = 환생 버튼
    await A.click('#tutorial-next'); await sleep(500);
    t = await tut(A);
    const rb = await rectOf(A, '#btn-rebirth');
    check('5/5 판이 끝나면 환생 포인트 → 환생 상점 (어디서 여는지)', /5\/5/.test(t.step) && /환생 포인트/.test(t.text) && /환생 버튼/.test(t.text) && /영구 능력/.test(t.text) && t.next === '끝', t.text);
    check('5단계 화살표 → 🦋 환생 버튼', near(t.arrow, rb), JSON.stringify({ a: t.arrow, rb }));
    // 빨강 없음
    const reds = await A.evaluate(() => {
      const out = [];
      for (const el of document.querySelectorAll('#tutorial, #tutorial *, #tut-arrow, #todo-line, #todo-line *')) {
        const cs = getComputedStyle(el);
        for (const c of [cs.color, cs.backgroundColor, cs.borderTopColor]) out.push(c);
      }
      return out;
    });
    check('안내 · 화살표 · 지금 할 일에 빨간색 없음', !reds.some(isRed), reds.filter(isRed).join(' | '));
    await A.click('#tutorial-next'); await sleep(400);
    t = await tut(A);
    check('[끝] → 안내 닫힘 · 다 봤다고 저장', t.hidden && !t.arrow && await A.evaluate(() => localStorage.getItem('coop-survival.tutorialDone') === '1'));

    // 지금 할 일: 작업대 → 농장 → 벽 → 식량
    await dbg(A, { action: 'give', res: { wood: 300, stone: 300 } });
    const build = async (kind) => {
      for (const [dx, dy] of [[3, 0], [-3, 0], [0, 3], [0, -3], [4, 3], [-4, -3], [5, 0], [0, 5], [6, 2]]) {
        const m = await A.evaluate(() => { const r = window.__game.room; const m = r.state.players.get(r.sessionId); return { x: m.x, y: m.y }; });
        await send(A, 'build', { kind, tx: Math.floor(m.x / 32) + dx, ty: Math.floor(m.y / 32) + dy }); await sleep(250);
        const n = await A.evaluate((kind) => { let c = 0; window.__game.room.state.buildings.forEach(b => { if (b.kind === kind) c++; }); return c; }, kind);
        if (n > 0) { await dbg(A, { action: 'finishBuilds' }); await sleep(700); return true; }
      }
      return false;
    };
    check('작업대 지음', await build('workbench'));
    td = await todo(A);
    check('지금 할 일 → 농장을 지어 보세요', /농장을 지어 보세요/.test(td.text), td.text);
    check('농장 지음', await build('farm'));
    td = await todo(A);
    check('지금 할 일 → 벽을 지어 보세요', /벽을 지어/.test(td.text), td.text);
    check('벽 지음', await build('wood_wall'));
    td = await todo(A);
    check('지금 할 일 → 식량 · 요리 차례', /식량|요리|제단/.test(td.text) && !/벽을 지어/.test(td.text), td.text);
    await A.screenshot({ path: OUT + 'pc_todo.png' });
    // 2일차부터 없음
    await dbg(A, { action: 'setDay', day: 2 }); await sleep(800);
    td = await todo(A);
    check('2일차부터 "지금 할 일" 없음', td.hidden, JSON.stringify(td));

    // 설정 [안내 다시 보기] → 처음부터
    await A.click('#btn-settings'); await sleep(300);
    const lbl = await A.textContent('#set-tutorial');
    await A.click('#set-tutorial'); await sleep(400);
    await A.keyboard.press('Escape'); await sleep(200);
    t = await tut(A);
    check('설정 [안내 다시 보기] → 1/5 부터 다시', /안내 다시 보기/.test(lbl) && !t.hidden && /1\/5/.test(t.step), `${lbl} · ${t.step}`);
    await A.click('#tutorial-skip'); await sleep(300);
    t = await tut(A);
    check('[건너뛰기] → 닫힘', t.hidden && !t.arrow);
    // 운영자 [안내 처음부터]
    await send(A, 'adminLogin', { key: KEY }); await sleep(400);
    await A.click('#admin-btn'); await sleep(300);
    await A.click('[data-tab=me]'); await sleep(200);
    const ab2 = await A.evaluate(() => [...document.querySelectorAll('[data-local="tutorial"]')].map(b => b.textContent));
    check('운영자 창 [안내 처음부터] 버튼 (내 화면만 · 운영자 사용 아님)', ab2.some(x => x.includes('안내 처음부터')), ab2.join('/'));
    await A.click('[data-local="tutorial"]'); await sleep(400);
    t = await tut(A);
    check('운영자 [안내 처음부터] → 1/5 · 운영자 사용 표시 없음', !t.hidden && /1\/5/.test(t.step) && (await S(A, 'adminUsed')) === false, t.step);
    await A.close();

    // ══ 2) 이미 본 사람: 자동으로 안 나옴 · 지금 할 일은 첫날 보임 ══
    const B = await open(browser, { viewport: { width: 1366, height: 768 } }, { first: false });
    B.on('pageerror', e => errors.push(e.message));
    t = await tut(B);
    check('이미 본 사람: 안내 자동으로 안 나옴', t.hidden && !t.arrow);
    check('그래도 첫날 "지금 할 일" 은 보임', !(await todo(B)).hidden);
    await B.close();

    // ══ 3) 화면 크기별: 부드러운 화면(기본) 화살표 멈춤 · 겹침 없음 ══
    for (const [name, ctx] of [['pc1366', { viewport: { width: 1366, height: 768 } }], ['deck1280', { viewport: { width: 1280, height: 800 } }], ['phone_land', { ...devices['iPhone 13 landscape'] }]]) {
      const P = await open(browser, ctx, { first: true, soft: true });
      P.on('pageerror', e => errors.push(e.message));
      await dbg(P, { action: 'bots', on: false }); await sleep(500);
      t = await tut(P);
      const touch = name === 'phone_land';
      check(`${name}: 안내 1/5 ${touch ? '(폰 문구 · ⚔️ 버튼 가리킴)' : ''}`, !t.hidden && /1\/5/.test(t.step) && (!touch || (/왼쪽 아래/.test(t.text) && t.arrow?.target === '#btn-action')), JSON.stringify({ text: t.text.slice(0, 40), a: t.arrow }));
      const onScreen = await P.evaluate(() => { const r = document.getElementById('tutorial').getBoundingClientRect(); return { ok: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, l: Math.round(r.left), r: Math.round(r.right), t: Math.round(r.top), b: Math.round(r.bottom) }; });
      check(`${name}: 말풍선이 화면 안에 다 보임`, onScreen.ok, JSON.stringify(onScreen));
      if (touch) {
        const joy = await P.evaluate(() => { const k = parseFloat(getComputedStyle(document.body).getPropertyValue('--tap-k')) || 1; const size = (22 + 2 * (50 + 46)) * k; const r = document.getElementById('tutorial').getBoundingClientRect(); return !(r.left < size && r.bottom > innerHeight - size); });
        check(`${name}: 말풍선이 조이스틱 자리를 덮지 않음`, joy);
      }
      check(`${name}: 부드러운 화면 → 화살표 움직임 없음`, t.arrow && t.arrow.soft && t.arrow.anim === 'none', t.arrow?.anim);
      for (let k = 0; k < 2; k++) {
        const ov = await P.evaluate(() => window.__overlapCheck());
        const mine = ov.filter(o => /초보자 안내|지금 할 일/.test(o.a + o.b));
        check(`${name}: 안내 ${k + 1}단계 · 지금 할 일이 다른 조각과 안 겹침`, mine.length === 0, JSON.stringify(mine));
        await P.screenshot({ path: OUT + `${name}_step${k + 1}.png` });
        await P.click('#tutorial-next'); await sleep(400);
      }
      await P.context().close();
    }
    check('화면 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  } catch (e) {
    fails++;
    console.log('❌ 예외', e);
  } finally {
    await browser.close();
  }
  console.log(fails ? `\n실패 ${fails}` : '\n모두 통과');
  process.exit(fails ? 1 : 0);
})();
