// 71단계: 배치도 신고 "기타" — 사유 칸(최대 100자) · 나쁜 말 필터(화면·서버) · 만든 사람 "내 장터"에 사유 보임
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${ok ? '' : extra}`); };
const OUT = E2E.outDir('t71a');
const M = require(E2E.ROOT + '/server/dist/shared/src/data/market.js');

const servers = [];
async function start(port, env) {
  const s = spawn('node', ['server/dist/server/src/index.js'], { cwd: E2E.ROOT, env: { ...process.env, PORT: String(port), SAVE_DIR: OUT + 'saves_' + port, UPSTASH_REDIS_REST_URL: '', UPSTASH_REDIS_REST_TOKEN: '', ...env }, stdio: ['ignore', 'ignore', 'inherit'] });
  servers.push(s);
  for (let i = 0; i < 60; i++) { try { await fetch(`http://localhost:${port}/health`); break; } catch { await sleep(200); } }
  const B = `http://localhost:${port}/api/market`;
  const post = async (p, b) => { const r = await fetch(B + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }); return { status: r.status, ...(await r.json()) }; };
  return { post, base: `http://localhost:${port}/` };
}
const user = (n) => ({ pid: `rep${n}`.padEnd(10, 'x'), key: `rkey${n}`.padEnd(24, 'k') });
const shape = (i) => [0, 1, 2, 3, 4].map(j => ({ kind: 'stone_wall', dx: -2 + j, dy: -6 })).concat([{ kind: 'farm', dx: -8 + i, dy: 5 }]);

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  try {
    check('공용: 이유 3가지 (이름 · 베끼기 · 기타)', Object.keys(M.MARKET_REASONS).join(',') === 'name,copy,etc' && M.MARKET_REPORT_NOTE_MAX === 100);
    const S = await start(E2E.port(3711), { MARKET_STORE: 'memory', MARKET_UPLOAD_MS: '0', MARKET_REPORT_MS: '0' });
    const A = user(1);
    const ids = [];
    for (let i = 0; i < 3; i++) ids.push((await S.post('/upload', { ...A, nick: '만든이', bp: { v: 1, name: `집 ${i}`, mode: 'survival', parts: shape(i) }, price: 0 })).id);
    check('배치도 3개 올림', ids.every(Boolean), JSON.stringify(ids));

    // ── 서버 검사
    const B = user(2);
    let r = await S.post('/report', { ...B, id: ids[0], reason: 'etc' });
    check('서버: 기타인데 사유 없음 → 400', r.status === 400 && r.error.includes('사유'), JSON.stringify(r));
    r = await S.post('/report', { ...B, id: ids[0], reason: 'etc', note: '   ' });
    check('서버: 빈칸만 → 400', r.status === 400, JSON.stringify(r));
    r = await S.post('/report', { ...B, id: ids[0], reason: 'etc', note: '가'.repeat(101) });
    check('서버: 101자 → 400 (100자까지)', r.status === 400 && r.error.includes('100'), JSON.stringify(r));
    r = await S.post('/report', { ...B, id: ids[0], reason: 'etc', note: '이거 완전 시 발 같아요' });
    check('서버: 나쁜 말 → 400', r.status === 400 && r.error.includes('쓸 수 없는 말'), JSON.stringify(r));
    r = await S.post('/report', { ...B, id: 'admintest00', reason: 'etc', note: '좋은 사유' });
    check('서버: 사유 검사는 배치도 찾기보다 먼저 (운영자 시험 버튼이 씀) → 없는 배치도 404', r.status === 404, JSON.stringify(r));
    r = await S.post('/report', { ...B, id: ids[0], reason: 'etc', note: '가'.repeat(100) });
    check('서버: 100자 → 신고됨', r.status === 200 && r.hidden === false, JSON.stringify(r));
    r = await S.post('/report', { ...user(3), id: ids[0], reason: 'name' });
    check('서버: 다른 이유는 사유 없이 그대로', r.status === 200, JSON.stringify(r));
    const mine = await S.post('/mine', A);
    const m0 = mine.items.find(i => i.id === ids[0]);
    check('만든 사람 내 장터: 신고 2 · 기타 사유 1개 (누가 썼는지는 없음)', m0 && m0.reports === 2 && m0.notes?.length === 1 && m0.notes[0] === '가'.repeat(100) && !JSON.stringify(m0).includes(B.pid), JSON.stringify(m0));

    // ── 화면
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const P = await ctx.newPage();
    P.on('pageerror', e => errors.push(e.message));
    P.on('dialog', d => d.accept());
    await P.addInitScript(() => { localStorage.setItem('coop-survival.tutorialDone', '1'); localStorage.setItem('coop-survival.name', '신고자'); });
    await P.goto(S.base);
    await P.waitForSelector('#title:not([hidden])', { timeout: 20000 });
    await P.click('[data-open-bp-editor]');
    await sleep(300);
    await P.click('[data-tab="market"]');
    await P.waitForSelector('.bpe-market .mk-card', { timeout: 5000 });
    const card = `.mk-card[data-id="${ids[1]}"]`;
    await P.click(`${card} .mk-report`); await sleep(200);
    const reasons = await P.$$eval('.mk-dialog .mk-choices button', bs => bs.map(b => b.textContent));
    check('화면: 신고 이유에 "기타" 있음', reasons.includes('기타 (직접 적기)'), reasons.join('|'));
    await P.click('.mk-dialog .mk-choices button[data-v="etc"]'); await sleep(250);
    check('기타 → 사유 칸이 나옴', !!(await P.$('.mk-dialog.mk-note .mk-note-text')));
    check('비어 있으면 보내기 꺼짐', await P.$eval('.mk-note-send', b => b.disabled));
    await P.fill('.mk-note-text', '이건 시 발 이에요');
    await sleep(100);
    const w = await P.textContent('.mk-note-warn');
    check('나쁜 말 → 경고 · 보내기 꺼짐', w.includes('쓸 수 없는 말') && await P.$eval('.mk-note-send', b => b.disabled), w);
    await P.fill('.mk-note-text', '나'.repeat(130));
    const len = await P.$eval('.mk-note-text', t => t.value.length);
    check('100자보다 길게 못 적음 (maxlength)', len <= 100, String(len));
    await P.fill('.mk-note-text', '설명과 다른 배치예요');
    await sleep(100);
    check('글자 수 보임', (await P.textContent('.mk-note-count')) === '11/100', await P.textContent('.mk-note-count'));
    await P.screenshot({ path: OUT + 'report_note.png' });
    await P.click('.mk-note-send'); await sleep(600);
    check('보내면 창 닫힘 · 🚩 꺼짐', !(await P.$('.mk-dialog')) && await P.$eval(`${card} .mk-report`, b => b.disabled));
    const mine2 = await S.post('/mine', A);
    const m1 = mine2.items.find(i => i.id === ids[1]);
    check('서버에 사유 저장됨', m1?.notes?.[0] === '설명과 다른 배치예요', JSON.stringify(m1));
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
