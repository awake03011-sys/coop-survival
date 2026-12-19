// 71단계: 장터에 올릴 때 가격 직접 적기 — 버튼(무료/10/20/30/50) 그대로 + 0~50 정수 직접 적기 · 한도 밖·소수는 막힘 (화면·서버)
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${ok ? '' : extra}`); };
const OUT = E2E.outDir('t71d');
const M = require(E2E.ROOT + '/server/dist/shared/src/data/market.js');
const BPK = 'coop-survival.blueprints.v1';

const servers = [];
async function start(port, env) {
  const s = spawn('node', ['server/dist/server/src/index.js'], { cwd: E2E.ROOT, env: { ...process.env, PORT: String(port), SAVE_DIR: OUT + 'saves_' + port, UPSTASH_REDIS_REST_URL: '', UPSTASH_REDIS_REST_TOKEN: '', ...env }, stdio: ['ignore', 'ignore', 'inherit'] });
  servers.push(s);
  for (let i = 0; i < 60; i++) { try { await fetch(`http://localhost:${port}/health`); break; } catch { await sleep(200); } }
  const B = `http://localhost:${port}/api/market`;
  const post = async (p, b) => { const r = await fetch(B + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }); return { status: r.status, ...(await r.json()) }; };
  const get = async (p) => { const r = await fetch(B + p); return { status: r.status, ...(await r.json()) }; };
  return { post, get, base: `http://localhost:${port}/` };
}
const user = (n) => ({ pid: `price${n}`.padEnd(10, 'x'), key: `pkey${n}`.padEnd(24, 'k') });
const shape = (i) => [0, 1, 2, 3, 4].map(j => ({ kind: 'stone_wall', dx: -2 + j, dy: -6 })).concat([{ kind: 'farm', dx: -8 + i, dy: 5 }]);

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  try {
    check('공용: 한도 0~50 · 글 읽기', M.MARKET_PRICE_MIN === 0 && M.MARKET_PRICE_MAX === 50
      && M.parseMarketPrice('37') === 37 && M.parseMarketPrice(' 0 ') === 0 && M.parseMarketPrice('50') === 50
      && M.parseMarketPrice('51') === null && M.parseMarketPrice('-1') === null && M.parseMarketPrice('2.5') === null && M.parseMarketPrice('') === null && M.parseMarketPrice('1e1') === null);
    const S = await start(E2E.port(3714), { MARKET_STORE: 'memory', MARKET_UPLOAD_MS: '0' });
    const A = user(1);
    const up = (i, price) => S.post('/upload', { ...A, nick: '가격', bp: { v: 1, name: `집 ${i}`, mode: 'survival', parts: shape(i) }, price });
    let r = await up(0, 37);
    check('서버: 37 → 올라감', r.status === 200 && r.id, JSON.stringify(r));
    for (const [i, bad] of [[1, 51], [2, -1], [3, 2.5], [4, '20']]) {
      r = await up(i, bad);
      check(`서버: ${JSON.stringify(bad)} → 400`, r.status === 400 && r.error.includes('0~50'), JSON.stringify(r));
    }
    r = await up(5, 0);
    check('서버: 0(무료) · 버튼 가격(50)도 그대로', r.status === 200 && (await up(6, 50)).status === 200);
    const list = await S.get('/list?sort=cheap');
    check('목록에 37 가격 보임', list.items.some(x => x.price === 37), JSON.stringify(list.items.map(x => x.price)));

    // ── 화면
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const P = await ctx.newPage();
    P.on('pageerror', e => errors.push(e.message));
    P.on('dialog', d => d.accept());
    await P.addInitScript(([BPK, parts]) => {
      localStorage.setItem('coop-survival.tutorialDone', '1');
      localStorage.setItem('coop-survival.name', '올리는이');
      if (!sessionStorage.getItem('i')) { sessionStorage.setItem('i', '1'); localStorage.setItem(BPK, JSON.stringify({ version: 1, list: [{ id: 'mX', at: 1, bp: { v: 1, name: '내 성', mode: 'survival', parts } }] })); }
    }, [BPK, [0, 1, 2, 3, 4, 5].map(j => ({ kind: 'wood_wall', dx: -3 + j, dy: 7 }))]);
    await P.goto(S.base);
    await P.waitForSelector('#title:not([hidden])', { timeout: 20000 });
    await P.click('[data-open-bp-editor]');
    await sleep(500);
    await P.click('.bpe-mine .bpe-item .bpe-upl'); await sleep(400);
    const btns = await P.$$eval('.mk-dialog .mk-choices button', bs => bs.map(b => b.textContent.trim()));
    check('가격 버튼 무료/10/20/30/50 그대로', btns.join('|') === '무료|10|20|30|50', btns.join('|'));
    check('✏️ 직접 적기 칸 · 처음엔 올리기 꺼짐', !!(await P.$('.mk-price-in')) && await P.$eval('.mk-price-go', b => b.disabled));
    await P.fill('.mk-price-in', '51'); await sleep(80);
    check('51 → 안내 · 꺼짐', (await P.textContent('.mk-price-warn')).includes('0~50') && await P.$eval('.mk-price-go', b => b.disabled), await P.textContent('.mk-price-warn'));
    await P.fill('.mk-price-in', '-3'); await sleep(80);
    check('-3 → 꺼짐', await P.$eval('.mk-price-go', b => b.disabled));
    await P.fill('.mk-price-in', '37'); await sleep(80);
    const goTxt = await P.textContent('.mk-price-go');
    check('37 → 켜짐 · "37 으로 올리기"', !(await P.$eval('.mk-price-go', b => b.disabled)) && goTxt.includes('37'), goTxt);
    await P.screenshot({ path: OUT + 'price_dialog.png' });
    await P.press('.mk-price-in', 'Enter'); await sleep(800);
    check('Enter 로 올림 · 안내', (await P.textContent('.bpe-msg')).includes('37 포인트'), await P.textContent('.bpe-msg'));
    check('창 닫힘', !(await P.$('.mk-dialog')));
    const list2 = await S.get('/list?sort=new');
    check('서버 목록: 내 성 37', list2.items.some(x => x.name === '내 성' && x.price === 37), JSON.stringify(list2.items.map(x => [x.name, x.price])));
    check('페이지 오류 없음', errors.length === 0, errors.join(' | '));
  } catch (e) {
    console.log('❌ 예외', e);
    fails++;
  } finally {
    await browser.close();
    servers.forEach(s => s.kill());
  }
  console.log(fails ? `\n❌ 실패 ${fails}개` : '\n✅ 모두 통과');
  process.exit(fails ? 1 : 0);
})();
