// 71단계: 내 배치도 순서 — 만든 것·산 것을 한 목록에서 1번·2번… · 끌어서 순서 바꾸기 · 서버에 저장 (다른 기기에서도 같은 순서) · 게임 안 📐 창도 같은 순서
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${ok ? '' : extra}`); };
const PORT = E2E.port(3712), BASE = `http://localhost:${PORT}/`, API = `http://localhost:${PORT}/api/bporder`, OUT = E2E.outDir('t71b');
const BPK = 'coop-survival.blueprints.v1', PID = 'orderpid0001';
const row = (y) => Array.from({ length: 5 }, (_, i) => ({ kind: 'stone_wall', dx: -2 + i, dy: y }));
const LIST = [
  { id: 'mA', at: 1, bp: { v: 1, name: '가 마을', mode: 'survival', parts: row(-6) } },
  { id: 'mB', at: 2, bp: { v: 1, name: '나 성벽', mode: 'survival', parts: row(-5) } },
  { id: 'mC', at: 3, bp: { v: 1, name: '다 농장', mode: 'survival', parts: row(-4) } },
  { id: 'mD', at: 4, bp: { v: 1, name: '라 산 것', mode: 'survival', parts: row(-3) }, src: { mid: 'shop123456', author: '상인' } },
];
const names = (p, sel) => p.$$eval(sel, rs => rs.map(r => (r.querySelector('.drag-n')?.textContent ?? '?') + ':' + (r.querySelector('.bpe-nm, .bp-myname')?.textContent ?? '')));

async function page(browser, list) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const p = await ctx.newPage();
  p.errors = [];
  p.on('pageerror', e => p.errors.push(e.message));
  p.on('dialog', d => d.accept());
  await p.addInitScript(([BPK, PID, list]) => {
    localStorage.setItem('coop-survival.tutorialDone', '1');
    localStorage.setItem('coop-survival.pid', PID);
    if (!sessionStorage.getItem('init')) {
      sessionStorage.setItem('init', '1');
      localStorage.setItem(BPK, JSON.stringify({ version: 1, list }));
    }
  }, [BPK, PID, list]);
  return p;
}

(async () => {
  const server = await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1' });
  const browser = await chromium.launch();
  const errors = [];
  try {
    // ── API
    let r = await fetch(API + '?pid=bad');
    check('API: 이상한 사람 id → 400', r.status === 400);
    r = await fetch(API + '?pid=' + PID);
    check('API: 처음엔 빈 순서', JSON.stringify((await r.json()).order) === '[]');
    r = await fetch(API, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pid: 'apitest00001', order: ['a', 'b', 'a', '<x>', 7, 'm:shop1', 'c'] }) });
    const j = await r.json();
    const back = await (await fetch(API + '?pid=apitest00001')).json();
    check('API: 저장 → 다시 받기 (중복·이상한 열쇠는 뺌)', r.status === 200 && j.n === 4 && back.order.join(',') === 'a,b,m:shop1,c', JSON.stringify(back));
    r = await fetch(API, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pid: PID, order: 'nope' }) });
    check('API: 순서가 배열이 아니면 400', r.status === 400);

    // ── 타이틀 📐 배치도 만들기: 한 목록 · 번호 · 끌기
    const A = await page(browser, LIST);
    await A.goto(BASE);
    await A.waitForSelector('#title:not([hidden])', { timeout: 20000 });
    await A.click('[data-open-bp-editor]');
    await sleep(500);
    let n = await names(A, '.bpe-mine .bpe-item');
    check('만든 것 3 · 산 것 1 이 한 목록에 1~4번', n.join('|') === '1:가 마을|2:나 성벽|3:다 농장|4:라 산 것', n.join('|'));
    // 3번(다 농장)을 맨 위로 끌기
    const h = await A.$('.bpe-mine .bpe-item:nth-child(3) .drag-h');
    const top = await A.$('.bpe-mine .bpe-item:nth-child(1)');
    const hb = await h.boundingBox(), tb = await top.boundingBox();
    await A.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2);
    await A.mouse.down();
    for (let i = 1; i <= 8; i++) { await A.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2 + (tb.y + 2 - (hb.y + hb.height / 2)) * i / 8); await sleep(30); }
    const mid = await A.$$eval('.bpe-mine .bpe-item.dragging', x => x.length);
    await A.screenshot({ path: OUT + 'drag.png' });
    await A.mouse.up();
    await sleep(200);
    n = await names(A, '.bpe-mine .bpe-item');
    check('끄는 동안 표시 · 놓으면 3번이 1번으로', mid === 1 && n.join('|') === '1:다 농장|2:가 마을|3:나 성벽|4:라 산 것', `${mid} ${n.join('|')}`);
    const local = await A.evaluate((k) => JSON.parse(localStorage.getItem(k)).list.map(e => e.id), BPK);
    check('브라우저 목록도 그 순서로 저장', local.join(',') === 'mC,mA,mB,mD', local.join(','));
    // 키보드: 4번(산 것)에서 ↑
    await A.focus('.bpe-mine .bpe-item:nth-child(4) .drag-h');
    await A.keyboard.press('ArrowUp');
    await sleep(700);
    n = await names(A, '.bpe-mine .bpe-item');
    check('키보드 ↑: 산 것이 3번으로', n.join('|') === '1:다 농장|2:가 마을|3:라 산 것|4:나 성벽', n.join('|'));
    const srv = await (await fetch(API + '?pid=' + PID)).json();
    check('서버에 순서 저장 (산 것은 m:장터id)', srv.order.join(',') === 'mC,mA,m:shop123456,mB', srv.order.join(','));

    // ── 다른 기기 (같은 사람 id · 브라우저 순서는 원래대로) → 서버 순서로 맞춰짐
    const B = await page(browser, LIST);
    await B.goto(BASE);
    await B.waitForSelector('#title:not([hidden])', { timeout: 20000 });
    await B.click('[data-open-bp-editor]');
    await sleep(900);
    n = await names(B, '.bpe-mine .bpe-item');
    check('다른 기기에서 열어도 서버 순서', n.join('|') === '1:다 농장|2:가 마을|3:라 산 것|4:나 성벽', n.join('|'));

    // ── 게임 안 📐 배치도 창 → 📁 내 배치도: 같은 순서 · 거기서 바꿔도 저장
    await B.goto(BASE + '?debug=1&quick=1');
    await B.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
    await B.evaluate(() => window.__game.room.send('chooseClass', { cls: 'warrior' }));
    await sleep(800);
    await B.click('.party-bp');
    await sleep(300);
    await B.click('.bp-tabs [data-tab="mine"]');
    await sleep(700);
    n = await names(B, '.bp-mine .bp-card.mine');
    check('게임 안 내 배치도도 1~4번 같은 순서', n.join('|') === '1:📁 다 농장|2:📁 가 마을|3:🛒 라 산 것 (구입함)|4:📁 나 성벽', n.join('|'));
    await B.focus('.bp-mine .bp-card.mine:nth-child(2) .drag-h').catch(() => {});
    // 잠긴 안내가 맨 앞에 있을 수 있어 "2번째 카드"를 직접 찾음
    await B.evaluate(() => document.querySelectorAll('.bp-mine .bp-card.mine')[1].querySelector('.drag-h').focus());
    await B.keyboard.press('ArrowUp');
    await sleep(800);
    n = await names(B, '.bp-mine .bp-card.mine');
    const srv2 = await (await fetch(API + '?pid=' + PID)).json();
    check('게임 안에서 ↑ → 가 마을이 1번 · 서버에도', n[0] === '1:📁 가 마을' && srv2.order[0] === 'mA', n.join('|') + ' / ' + srv2.order.join(','));
    await sleep(600);
    n = await names(B, '.bp-mine .bp-card.mine');
    check('화면이 다시 그려져도 순서 유지', n[0] === '1:📁 가 마을', n.join('|'));
    // 2칸 격자에서 마우스로 옆으로: 3번 카드(오른쪽)를 2번 카드(같은 줄 왼쪽) 앞으로
    let cards = await B.$$('.bp-mine .bp-card.mine');
    await cards[2].scrollIntoViewIfNeeded();
    await sleep(200);
    const g = await (await cards[2].$('.drag-h')).boundingBox(), f = await cards[1].boundingBox();
    await B.mouse.move(g.x + g.width / 2, g.y + g.height / 2);
    await B.mouse.down();
    for (let i = 1; i <= 10; i++) { await B.mouse.move(g.x + (f.x + 10 - g.x) * i / 10, g.y + (f.y + 10 - g.y) * i / 10); await sleep(30); }
    await B.mouse.up();
    await sleep(900);
    n = await names(B, '.bp-mine .bp-card.mine');
    const srv3 = await (await fetch(API + '?pid=' + PID)).json();
    check('2칸 격자에서 옆으로 끌기: 3번(산 것)이 2번으로 · 서버에도', n.join('|') === '1:📁 가 마을|2:🛒 라 산 것 (구입함)|3:📁 다 농장|4:📁 나 성벽' && srv3.order.join(',') === 'mA,m:shop123456,mC,mB', n.join('|') + ' / ' + srv3.order.join(','));
    await B.screenshot({ path: OUT + 'ingame.png' });
    errors.push(...A.errors, ...B.errors);
    check('페이지 오류 없음', errors.length === 0, errors.join(' | '));
  } catch (e) {
    console.log('❌ 예외', e);
    fails++;
  } finally {
    await browser.close();
    server.kill();
  }
  console.log(fails ? `\n❌ 실패 ${fails}개` : '\n✅ 모두 통과');
  process.exit(fails ? 1 : 0);
})();
