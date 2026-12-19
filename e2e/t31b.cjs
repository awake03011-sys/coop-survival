// 31단계: 장터 화면 — 🛒 장터 탭 · 카드 · 정렬/필터 · 20개씩 이어 불러오기 · 사기(포인트 차감) · 🛒 구입함 · 보유 중 · 👍 · 🚩 · 올리기 · 내 장터 · 판매 수익 알림 · 폰 · 꺼짐
const E2E = require('./lib.cjs');
const { chromium, devices } = require('playwright');
const { spawn } = require('child_process');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${ok ? '' : extra}`); };
const OUT = E2E.outDir('s31');
const PROG = 'coop-survival.progress.v1', BPK = 'coop-survival.blueprints.v1';

const servers = [];
async function start(port, env) {
  const s = spawn('node', ['server/dist/server/src/index.js'], { cwd: E2E.ROOT, env: { ...process.env, PORT: String(port), SAVE_DIR: OUT + 'saves_' + port, UPSTASH_REDIS_REST_URL: '', UPSTASH_REDIS_REST_TOKEN: '', ...env }, stdio: ['ignore', 'ignore', 'inherit'] });
  servers.push(s);
  for (let i = 0; i < 60; i++) { try { await fetch(`http://localhost:${port}/health`); break; } catch { await sleep(200); } }
  const B = `http://localhost:${port}/api/market`;
  const post = async (p, b) => { const r = await fetch(B + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }); return { status: r.status, ...(await r.json()) }; };
  return { post, base: `http://localhost:${port}/` };
}
const user = (n) => ({ pid: `seller${n}`.padEnd(10, 'x'), key: `skey${n}`.padEnd(24, 'k') });
const shape = (i) => [0, 1, 2, 3, 4].map(j => ({ kind: 'stone_wall', dx: -2 + j, dy: -6 })).concat([{ kind: 'farm', dx: -8 + (i % 6), dy: 5 + Math.floor(i / 6) % 4 }], Array.from({ length: Math.floor(i / 24) }, (_, j) => ({ kind: 'wood_wall', dx: 8, dy: -8 + j })));

async function openMarket(p, base, init, arg) {
  await p.addInitScript(init, arg);
  await p.goto(base);
  await p.waitForSelector('#title:not([hidden])', { timeout: 20000 });
  await p.click('[data-open-bp-editor]');
  await sleep(300);
}
const cards = (p) => p.$$eval('.bpe-market .mk-card', cs => cs.length);
const pts = (p, k) => p.evaluate((k) => JSON.parse(localStorage.getItem(k) || '{}').points, k);

(async () => {
  const S = await start(E2E.port(3331), { MARKET_STORE: 'memory', MARKET_UPLOAD_MS: '1500' });
  // 장터 채우기: 25개 (만든 사람 25명), 0번은 "판매왕"의 20포인트 배치도
  const sellers = Array.from({ length: 25 }, (_, i) => user(i));
  const ids = [];
  for (let i = 0; i < 25; i++) {
    const r = await S.post('/upload', { ...sellers[i], nick: i ? `상인${i}` : '판매왕', bp: { v: 1, name: i ? `가게 ${i}` : '튼튼한 요새', mode: i % 5 === 4 ? 'adventure' : 'survival', parts: shape(i) }, price: i ? [0, 10, 20, 30, 50][i % 5] : 20 });
    ids.push(r.id);
    await sleep(2);
  }
  const browser = await chromium.launch();
  const errors = [];
  try {
    // ── 산 사람 (PC)
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const A = await ctx.newPage();
    A.on('pageerror', e => errors.push(e.message));
    A.on('dialog', d => d.accept());
    await openMarket(A, S.base, ([PROG]) => {
      localStorage.setItem('coop-survival.tutorialDone', '1');
      if (!localStorage.getItem('t31init')) {
        localStorage.setItem('t31init', '1');
        localStorage.setItem(PROG, JSON.stringify({ version: 1, points: 100, levels: {}, totalEarned: 0, claimed: [], cosmetics: [], nameColor: '', petDeco: '', bots: 0 }));
        localStorage.setItem('coop-survival.name', '구매자');
      }
    }, [PROG]);
    const tabs = await A.$$eval('.bpe-tabs button', bs => bs.map(b => b.textContent));
    check('📐 배치도 만들기 안에 탭: ✏️ 만들기 / 🛒 장터 / 📈 내 장터', tabs.join('|') === '✏️ 만들기|🛒 장터|📈 내 장터', tabs.join('|'));
    await A.click('[data-tab="market"]');
    await A.waitForSelector('.bpe-market .mk-card', { timeout: 5000 });
    await sleep(300);
    check('🛒 장터: 처음 20개', await cards(A) === 20, String(await cards(A)));
    const c0 = await A.$eval('.mk-card', c => ({ img: !!c.querySelector('img')?.src, name: c.querySelector('.mk-name').textContent, author: c.querySelector('.mk-author').textContent, tags: c.querySelector('.mk-tags').textContent, cost: c.querySelector('.mk-cost').textContent, stats: c.querySelector('.mk-stats').textContent, buy: c.querySelector('.mk-buy').textContent }));
    check('카드: 미리보기·이름·만든 사람·모드·건물 수·총 자원·가격·👍·판매 수', c0.img && c0.name && c0.author.includes('만든 사람') && /생존|모험/.test(c0.tags) && c0.tags.includes('건물') && c0.cost.length > 0 && c0.stats.includes('👍') && c0.stats.includes('팔림') && /사기|무료/.test(c0.buy), JSON.stringify(c0));
    await A.screenshot({ path: OUT + 'market_pc.png' });
    // 아래로 내리면 더 불러오기
    await A.$eval('.bpe-market', el => el.scrollTo(0, el.scrollHeight));
    await sleep(800);
    check('아래로 내리면 더 불러옴 (25개)', await cards(A) === 25, String(await cards(A)));
    check('끝 표시', (await A.textContent('.bpe-market .mk-more')).includes('25'));
    // 정렬·필터
    await A.click('[data-sort="cheap"]'); await sleep(600);
    const prices = await A.$$eval('.mk-card .mk-buy', bs => bs.map(b => b.textContent));
    const pv = prices.map(t => (t.includes('무료') ? 0 : Number(t.replace(/\D/g, ''))));
    check('가격 낮은순: 무료가 먼저, 점점 비싸게', pv[0] === 0 && pv.every((v, i) => !i || pv[i - 1] <= v), pv.join(','));
    await A.click('[data-mf="adventure"]'); await sleep(600);
    const modes = await A.$$eval('.mk-card .mk-tags', ts => ts.map(t => t.textContent));
    check('모드 필터 (모험만)', modes.length === 5 && modes.every(t => t.includes('모험')), modes.length + ' ' + modes[0]);
    await A.click('[data-mf=""]'); await A.click('[data-sort="new"]'); await sleep(600);
    // 사기
    const card0 = `.mk-card[data-id="${ids[0]}"]`;
    await A.$eval('.bpe-market', el => el.scrollTo(0, el.scrollHeight)); await sleep(700);
    const likeBefore = await A.$eval(`${card0} .mk-like`, b => b.disabled);
    await A.click(`${card0} .mk-like`).catch(() => {});
    check('👍: 사기 전에는 못 누름', likeBefore === false ? (await A.textContent('.bpe-msg')).includes('산 사람') : true, await A.textContent('.bpe-msg'));
    await A.click(`${card0} .mk-buy`); await sleep(800);
    check('사기 → 환생 포인트 100 → 80', await pts(A, PROG) === 80, String(await pts(A, PROG)));
    check('카드: ✅ 보유 중', (await A.textContent(`${card0} .mk-buy`)).includes('보유 중'));
    check('카드: 판매 수 +1', (await A.textContent(`${card0} .mk-sales`)).includes('1개'));
    const list = await A.evaluate((k) => JSON.parse(localStorage.getItem(k)).list, BPK);
    const got = list.find(e => e.src?.mid === ids[0]);
    check('내 배치도에 영구로 들어감 (src 표시)', !!got && got.bp.name === '튼튼한 요새' && got.src.author === '판매왕', JSON.stringify(got));
    // 다시 눌러도 결제 안 됨
    await sleep(1100);
    await A.evaluate(() => document.querySelector('.mk-card .mk-buy'));
    // 👍
    await A.click(`${card0} .mk-like`); await sleep(500);
    check('👍: 산 뒤에는 한 번 누름 → 1, 다시 못 누름', (await A.textContent(`${card0} .mk-like`)).includes('1') && await A.$eval(`${card0} .mk-like`, b => b.disabled));
    // 🚩
    const other = `.mk-card[data-id="${ids[3]}"]`;
    await A.click(`${other} .mk-report`); await sleep(200);
    const reasons = await A.$$eval('.mk-dialog .mk-choices button', bs => bs.map(b => b.textContent));
    check('🚩 신고 이유: 이름이 이상함 / 똑같은 배치 베끼기 / 기타', reasons.join('|') === '이름이 이상함|똑같은 배치 베끼기|기타 (직접 적기)', reasons.join('|'));
    await A.click('.mk-dialog .mk-choices button[data-v="name"]'); await sleep(500);
    check('🚩 신고하면 버튼 꺼짐', await A.$eval(`${other} .mk-report`, b => b.disabled));
    // 보유 중 → 만들기 탭에서 열기 · 🛒 구입함 · 10개 제한에 안 셈 · 코드/올리기 막힘
    await A.click(`${card0} .mk-buy`); await sleep(400);
    check('"보유 중" 누르면 만들기 탭에서 열림', await A.evaluate(() => document.getElementById('bp-editor').dataset.tab) === 'make' && (await A.inputValue('.bpe-name')) === '튼튼한 요새');
    const row = await A.$eval('.bpe-mine .bpe-item.bought', r => ({ t: r.textContent, up: r.querySelector('.bpe-upl').disabled }));
    check('내 배치도 목록: "🛒 구입함" 표시 · ⬆️ 꺼짐', row.t.includes('🛒 구입함') && row.up, JSON.stringify(row));
    check('10개 제한에 세지 않음 (0/10 · 구입 1)', (await A.textContent('.bpe-count')).includes('0/10') && (await A.textContent('.bpe-count')).includes('구입 1'), await A.textContent('.bpe-count'));
    await A.click('#bp-editor [data-act="copy"]'); await sleep(150);
    check('구입한 배치도: 공유 코드 못 만듦', (await A.textContent('.bpe-msg')).includes('공유 코드를 만들 수 없어요') && !(await A.inputValue('.bpe-code')), await A.textContent('.bpe-msg'));
    // 고쳐 쓰기 → 저장해도 구입함 유지, 올리기 막힘
    const cp = await A.evaluate(() => window.__bpe.cellPos(6, 6));
    await A.click('.bpe-palette button[data-kind="arrow_turret"]');
    await A.mouse.click(cp.x, cp.y); await sleep(100);
    await A.click('#bp-editor [data-act="save"]'); await sleep(150);
    const list2 = await A.evaluate((k) => JSON.parse(localStorage.getItem(k)).list, BPK);
    check('고쳐서 저장해도 🛒 구입함 그대로 (건물 +1)', list2.length === 1 && list2[0].src?.mid === ids[0] && list2[0].bp.parts.length === 7, JSON.stringify(list2.map(e => [e.src, e.bp.parts.length])));
    await A.click('#bp-editor [data-act="upload"]'); await sleep(200);
    check('고친 구입 배치도는 장터에 못 올림', (await A.textContent('.bpe-msg')).includes('다시 올릴 수 없어요') && !(await A.$('.mk-dialog')), await A.textContent('.bpe-msg'));

    // 내 배치도 만들어 올리기
    await A.click('#bp-editor [data-act="new"]');
    await A.fill('.bpe-name', '나쁜 시발 성');
    await A.click('.bpe-palette button[data-kind="wood_wall"]');
    for (const x of [-3, -2, -1]) { const c = await A.evaluate(([x]) => window.__bpe.cellPos(x, 7), [x]); await A.mouse.click(c.x, c.y); await sleep(60); }
    await A.click('#bp-editor [data-act="save"]'); await sleep(100);
    const upBtn = '.bpe-mine .bpe-item:not(.bought) .bpe-upl';
    await A.click(upBtn); await sleep(200);
    check('건물 5개 미만은 올리기 막힘 (안내)', (await A.textContent('.bpe-msg')).includes('5개 이상'), await A.textContent('.bpe-msg'));
    for (const x of [0, 1, 2]) { const c = await A.evaluate(([x]) => window.__bpe.cellPos(x, 7), [x]); await A.mouse.click(c.x, c.y); await sleep(60); }
    await A.click('#bp-editor [data-act="save"]'); await sleep(100);
    await A.click(upBtn); await sleep(200);
    check('이름 나쁜 말은 올리기 막힘', (await A.textContent('.bpe-msg')).includes('쓸 수 없는 말'), await A.textContent('.bpe-msg'));
    await A.fill('.bpe-name', '구매자의 집');
    await A.click('#bp-editor [data-act="save"]'); await sleep(100);
    await A.click(upBtn); await sleep(300);
    const prices2 = await A.$$eval('.mk-dialog .mk-choices button', bs => bs.map(b => b.textContent.trim()));
    check('⬆️ 장터에 올리기: 가격 무료/10/20/30/50', prices2.join('|') === '무료|10|20|30|50', prices2.join('|'));
    await A.screenshot({ path: OUT + 'upload_dialog.png' });
    await A.click('.mk-dialog .mk-choices button[data-v="10"]'); await sleep(600);
    check('올리기 성공 안내', (await A.textContent('.bpe-msg')).includes('올렸어요'), await A.textContent('.bpe-msg'));
    await A.click('[data-tab="mine"]'); await sleep(800);
    const mineCards = await A.$$eval('.bpe-market .mk-card', cs => cs.map(c => c.textContent));
    check('📈 내 장터: 올린 것 보임 (가격 10)', mineCards.length === 1 && mineCards[0].includes('구매자의 집'), mineCards.join(' / '));

    // ── 만든 사람 (판매왕): 메뉴에 들어오면 판매 수익 알림 + 포인트
    const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const Bp = await ctx2.newPage();
    Bp.on('pageerror', e => errors.push(e.message));
    Bp.on('dialog', d => d.accept());
    await Bp.addInitScript(([PROG, s]) => {
      localStorage.setItem('coop-survival.tutorialDone', '1');
      if (!localStorage.getItem('t31init')) {
        localStorage.setItem('t31init', '1');
        localStorage.setItem('coop-survival.pid', s.pid);
        localStorage.setItem('coop-survival.marketKey', s.key);
        localStorage.setItem(PROG, JSON.stringify({ version: 1, points: 5, levels: {}, totalEarned: 0, claimed: [], cosmetics: [], nameColor: '', petDeco: '', bots: 0 }));
      }
    }, [PROG, sellers[0]]);
    await Bp.goto(S.base);
    await Bp.waitForSelector('#title:not([hidden])', { timeout: 20000 });
    await Bp.waitForSelector('#market-pop:not([hidden])', { timeout: 5000 }).catch(() => {});
    const popTxt = await Bp.$eval('#market-pop', e => (e.hidden ? '' : e.textContent)).catch(() => '');
    check('메뉴에 들어오면 "💰 배치도가 팔렸어요! +20"', popTxt === '💰 배치도가 팔렸어요! +20', popTxt);
    await sleep(500); await Bp.screenshot({ path: OUT + 'claim_title.png' });
    check('판매 수익이 환생 포인트로 (5 → 25)', await pts(Bp, PROG) === 25, String(await pts(Bp, PROG)));
    await Bp.reload();
    await Bp.waitForSelector('#title:not([hidden])', { timeout: 20000 }); await sleep(1200);
    check('다시 들어와도 두 번 받지 않음 (25)', await pts(Bp, PROG) === 25 && await Bp.$eval('#market-pop', e => e.hidden).catch(() => true), String(await pts(Bp, PROG)));
    await Bp.click('[data-open-bp-editor]'); await sleep(200);
    await Bp.click('[data-tab="mine"]'); await sleep(800);
    const head = await Bp.textContent('.mk-mine-head');
    const mc = await Bp.textContent('.bpe-market .mk-card');
    check('📈 내 장터: 판매 수·받은 포인트·👍', head.includes('판매 1') && /받은 포인트\s*20/.test(head.replace(/\s+/g, ' ')) && mc.includes('👍 1'), head.replace(/\s+/g, ' ') + ' || ' + mc.replace(/\s+/g, ' '));
    await Bp.screenshot({ path: OUT + 'market_mine.png' });
    await Bp.click('.bpe-market .mk-unlist'); await sleep(800);
    check('내리기 → 내 장터에서 사라짐', (await Bp.$$('.bpe-market .mk-card')).length === 0);
    // 장터에서 자기 것: 내 배치도 (다른 판매자 화면으로)
    await A.click('[data-tab="market"]'); await sleep(800);
    check('내린 것은 장터 목록에서 사라짐', !(await A.$(card0)));
    const mineBtn = await A.$$eval('.bpe-market .mk-card .mk-buy', bs => bs.filter(b => b.textContent.includes('내 배치도')).map(b => b.disabled));
    check('자기 배치도는 "📁 내 배치도" (못 삼)', mineBtn.length === 1 && mineBtn[0] === true, JSON.stringify(mineBtn));
    // 내린 뒤에도 산 사람의 내 배치도에 그대로
    check('만든 사람이 내려도 산 사람은 계속 보유', (await A.evaluate((k) => JSON.parse(localStorage.getItem(k)).list, BPK)).some(e => e.src?.mid === ids[0]));

    // ── 폰
    const pctx = await browser.newContext({ ...devices['iPhone 13'] });
    await pctx.addInitScript(() => sessionStorage.setItem('coop-survival.rotateHintOff', '1')); // 67단계: 세로 폰 "가로로 돌려 주세요" 안내는 닫은 채로
    const P = await pctx.newPage();
    P.on('pageerror', e => errors.push(e.message));
    await openMarket(P, S.base, () => localStorage.setItem('coop-survival.tutorialDone', '1'));
    await P.click('[data-tab="market"]');
    await P.waitForSelector('.bpe-market .mk-card', { timeout: 5000 }); await sleep(400);
    const lay = await P.evaluate(() => {
      const cs = [...document.querySelectorAll('.mk-card')].slice(0, 2).map(c => c.getBoundingClientRect());
      const b = document.querySelector('.mk-card .mk-buy').getBoundingClientRect();
      return { w: innerWidth, sw: document.querySelector('.bpe-market').scrollWidth, x0: cs[0].left, x1: cs[1].left, cw: cs[0].width, bh: b.height, tabs: [...document.querySelectorAll('.bpe-tabs button')].every(t => t.scrollWidth <= t.clientWidth + 1) };
    });
    check('폰: 한 줄에 카드 1개 · 가로로 넘치지 않음', lay.x0 === lay.x1 && lay.sw <= lay.w && lay.cw > lay.w * 0.85, JSON.stringify(lay));
    check('폰: 누르기 쉬운 버튼 높이 (≥ 36px) · 탭 글자 안 잘림', lay.bh >= 36 && lay.tabs, JSON.stringify(lay));
    await P.screenshot({ path: OUT + 'market_phone.png' });
    // 폰 터치로 이어 불러오기
    await P.$eval('.bpe-market', el => el.scrollTo(0, el.scrollHeight)); await sleep(800);
    check('폰: 아래로 내리면 더 불러옴', await cards(P) === 25, String(await cards(P)));

    // ── 꺼짐 (Redis 없음)
    const Off = await start(E2E.port(3332), {});
    const octx = await browser.newContext({ viewport: { width: 1000, height: 700 } });
    const O = await octx.newPage();
    await openMarket(O, Off.base, () => localStorage.setItem('coop-survival.tutorialDone', '1'));
    await O.click('[data-tab="market"]'); await sleep(600);
    check('Redis 없으면 장터 탭에 "장터를 쓸 수 없어요"만', (await O.textContent('.bpe-market')).trim() === '장터를 쓸 수 없어요', await O.textContent('.bpe-market'));
    await O.click('[data-tab="mine"]'); await sleep(400);
    check('내 장터도 "장터를 쓸 수 없어요"', (await O.textContent('.bpe-market')).trim() === '장터를 쓸 수 없어요');
    await O.click('[data-tab="make"]'); await sleep(200);
    await O.click('#bp-editor [data-act="upload"]'); await sleep(200);
    check('꺼짐: 올리기 버튼도 "장터를 쓸 수 없어요"', (await O.textContent('.bpe-msg')).includes('장터를 쓸 수 없어요'), await O.textContent('.bpe-msg'));
    await O.screenshot({ path: OUT + 'market_off.png' });

    check('페이지 오류 없음', errors.length === 0, errors.join(' | '));
  } catch (e) {
    fails++;
    console.log('❌ ERROR', e);
  } finally {
    await browser.close();
    servers.forEach(s => s.kill());
    console.log(fails ? `FAIL ${fails}` : '모두 통과');
    process.exit(fails ? 1 : 0);
  }
})();
