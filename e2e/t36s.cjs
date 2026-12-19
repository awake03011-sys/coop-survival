// 36단계 2: 이어하기 목록 지우기 — 🗑️(확인 창) · 오래된 것 모두 삭제(최근 3개 남김) · 10개 넘으면 가장 오래된 것 자동 삭제 · 서버 저장도 같이
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3372), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('s36');
const SAVES = path.join(OUT, 'saves_t36s');
fs.rmSync(SAVES, { recursive: true, force: true });
fs.mkdirSync(SAVES, { recursive: true });
const KEY = 'coop-survival.saves';
const now = Date.now();
/** 가짜 저장 n개 (서버 파일 + 브라우저 목록). i 가 클수록 오래됨 */
const fake = (n) => Array.from({ length: n }, (_, i) => ({ code: `ZZ${String.fromCharCode(65 + i)}${String.fromCharCode(65 + i)}`, day: 10 - i, savedAt: now - (i + 1) * 3600_000, players: ['테스트'], cores: 0 }));
const writeServer = (list) => { for (const m of list) { fs.writeFileSync(path.join(SAVES, `${m.code}.meta.json`), JSON.stringify(m)); fs.writeFileSync(path.join(SAVES, `${m.code}.save.json`), '{}'); } };
const onServer = (code) => fs.existsSync(path.join(SAVES, `${code}.meta.json`));
const local = (p) => p.evaluate((KEY) => JSON.parse(localStorage.getItem(KEY) || '[]').map(m => m.code), KEY);
const rows = (p) => p.evaluate(() => [...document.querySelectorAll('.save-row .save-item')].filter(b => b.offsetParent).map(b => b.dataset.code));

(async () => {
  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1', SAVE_DIR: SAVES });
  const browser = await chromium.launch();
  const errors = [];
  try {
    // ── 10개 넘으면 가장 오래된 것부터 자동 삭제 (서버도) ──
    const ten = fake(10);
    writeServer(ten);
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 } });
    await ctx.addInitScript(([KEY, list]) => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem(KEY, JSON.stringify(list)); sessionStorage.setItem('seeded', '1'); } localStorage.setItem('coop-survival.tutorialDone', '1'); }, [KEY, ten]);
    const A = await ctx.newPage();
    A.on('pageerror', e => errors.push(e.message));
    const dialogs = [];
    A.on('dialog', async (d) => { dialogs.push(d.message()); await d.accept(); });
    await A.goto(BASE + '?debug=1&quick=1&adv=1');
    await A.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
    await sleep(1500);
    let l = await local(A);
    const oldest = ten[9].code;
    check('11번째 판이 생기면 목록은 10개', l.length === 10 && !l.includes(oldest), `${l.length}개 · 가장 오래된 ${oldest} ${l.includes(oldest) ? '남음' : '빠짐'}`);
    check('밀려난 가장 오래된 판은 서버 저장도 삭제', !onServer(oldest) && onServer(ten[8].code));

    // ── 타이틀의 이어하기 목록: 🗑️ (확인 창) ──
    const T = await ctx.newPage();
    T.on('pageerror', e => errors.push(e.message));
    T.on('dialog', async (d) => { dialogs.push(d.message()); await d.accept(); });
    await T.goto(BASE);
    await T.waitForFunction(() => document.querySelectorAll('.save-row').length > 0, null, { timeout: 15000 }).catch(() => {});
    // 이어하기 목록이 다른 탭에 있으면 열기
    let r = await rows(T);
    if (!r.length) { await T.evaluate(() => { for (const b of document.querySelectorAll('button')) if (/이어하기/.test(b.textContent) && b.offsetParent) { b.click(); break; } }); await sleep(500); r = await rows(T); }
    // 서버에 있는 것만 보임 (새로 만든 모험 판은 아직 서버 저장 전일 수 있음)
    check('이어하기 목록에 판들 + 🗑️ 버튼', r.length >= 9 && (await T.$$('.save-row .save-del')).length === r.length, `${r.length}개`);
    await T.screenshot({ path: OUT + '/saves_list.png' });
    const target = ten[0].code;
    const nd = dialogs.length;
    await T.click(`.save-row:has(.save-item[data-code="${target}"]) .save-del`); await sleep(800);
    check('🗑️ 누르면 확인 창', dialogs.length === nd + 1 && dialogs[nd].includes('지울까요'), dialogs[nd]);
    check('지운 판은 목록·브라우저·서버에서 모두 사라짐', !(await rows(T)).includes(target) && !(await local(T)).includes(target) && !onServer(target));
    // 확인 창에서 "취소"하면 안 지워짐
    T.removeAllListeners('dialog');
    T.on('dialog', async (d) => { dialogs.push(d.message()); await d.dismiss(); });
    const keep = ten[1].code;
    await T.click(`.save-row:has(.save-item[data-code="${keep}"]) .save-del`); await sleep(600);
    check('확인 창에서 취소하면 그대로', (await rows(T)).includes(keep) && onServer(keep));
    T.removeAllListeners('dialog');
    T.on('dialog', async (d) => { dialogs.push(d.message()); await d.accept(); });

    // ── 오래된 것 모두 삭제 (최근 3개 남김) ──
    const before = await rows(T);
    const cleanTxt = await T.evaluate(() => document.querySelector('.save-clean')?.textContent ?? '');
    check('"오래된 것 모두 삭제" 버튼 (최근 3개는 남김)', cleanTxt.includes('오래된 것 모두 삭제') && cleanTxt.includes('3개'), cleanTxt);
    await T.click('.save-clean'); await sleep(1000);
    const after = await rows(T);
    const metaOf = (c) => ten.find(m => m.code === c);
    const newest3 = before.map(c => metaOf(c) ?? { code: c, savedAt: now }).sort((a, b) => b.savedAt - a.savedAt).slice(0, 3).map(m => m.code);
    check('오래된 것 모두 삭제 → 최근 3개만 남음', after.length === 3 && newest3.every(c => after.includes(c)), `${before.length} → ${after.join(',')}`);
    const gone = before.filter(c => !after.includes(c));
    check('지운 판은 서버 저장도 삭제', gone.length > 0 && gone.every(c => !onServer(c)), gone.join(','));
    check('3개 이하면 "오래된 것 모두 삭제" 버튼 없음', !(await T.$('.save-clean')));
    await T.screenshot({ path: OUT + '/saves_cleaned.png' });
    check('페이지 오류 없음', errors.length === 0, errors.slice(0, 2).join(' | '));
  } finally {
    await browser.close();
  }
  console.log(fails ? `FAILS ${fails}` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
