// 55단계 (15): 이어받기 코드
//   ① 기기 A: [코드 보기] → ABCD-EFGH-JKLM 모양 12글자 (0·O·1·I 없음) · [복사] · 다시 눌러도 같은 코드
//   ② 기기 B: [코드 넣기] → "이 기기의 지금 기록은 바뀝니다" 확인 → 같은 사람 id · 같은 환생 포인트 · 같은 해금
//   ③ B 기록이 더 많으면 [합치기 (큰 값)] → 큰 값만 남음
//   ④ [코드 새로 만들기] → 예전 코드 막힘 · 새 코드 됨 · 서버에는 코드 글자 그대로 저장 안 됨 (해시)
//   ⑤ 틀린 코드 막힘 · 1분에 5번까지 (6번째는 맞는 코드여도 막힘)
//   ⑥ 처음 한 번 타이틀 안내
const E2E = require('./lib.cjs');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3469), OUT = E2E.outDir('t55j');
const BASE = `http://localhost:${PORT}`;
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const errors = [];
const PID_A = 'xferTestA00001', PID_B = 'xferTestB00001', PID_C = 'xferTestC00001';
const prog = (points, totalEarned, extra = {}) => JSON.stringify({ version: 1, points, totalEarned, levels: {}, claimed: [], cosmetics: [], nameColor: '', petDeco: '', bots: 0, ...extra });
const bits = (p) => p.evaluate(() => { const r = window.__game.room; return r.state.players.get(r.sessionId).unlocked; });
const waitFor = async (fn, ms = 8000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const v = await fn(); if (v) return v; await sleep(200); } return null; };
const api = async (p, body, ip = '10.0.0.1') => { const r = await fetch(BASE + p, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': ip }, body: JSON.stringify(body) }); return { status: r.status, data: await r.json().catch(() => ({})) }; };

async function open(browser, name, pid, progress, opts = {}) {
  const ctx = await browser.newContext({ viewport: opts.viewport ?? { width: 1280, height: 820 } });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE });
  const p = await ctx.newPage();
  p.on('pageerror', e => errors.push(`${name}: ${e.message}`));
  p.on('dialog', d => d.accept());
  // 처음 한 번만 심기 (다시 불러올 때는 그대로)
  await p.addInitScript(([name, pid, progress, tip]) => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem('coop-survival.tutorialDone', '1');
    localStorage.setItem('coop-survival.name', name);
    localStorage.setItem('coop-survival.pid', pid);
    if (progress) localStorage.setItem('coop-survival.progress.v1', progress);
    if (!tip) localStorage.setItem('coop-survival.xferTip', '1');
  }, [name, pid, progress, !!opts.tip]);
  await p.goto(`${BASE}/?debug=1${opts.title ? '' : '&quick=1'}`);
  if (!opts.title) await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
  return p;
}
const openSettings = (p) => p.evaluate(() => { document.getElementById('settings-modal').hidden = false; document.getElementById('set-xfer').scrollIntoView({ block: 'center' }); });
const showCode = async (p) => { await openSettings(p); await p.click('#xfer-show'); await p.waitForFunction(() => !document.getElementById('xfer-code').hidden, null, { timeout: 8000 }); return p.textContent('#xfer-code'); };
const enter = async (p, code) => {
  await openSettings(p);
  await p.fill('#xfer-input', code);
  await p.click('#xfer-go');
  await sleep(800);
  return p.evaluate(() => ({ confirm: !document.getElementById('xfer-confirm').hidden, merge: !document.getElementById('xfer-merge').hidden, compare: document.getElementById('xfer-compare').textContent, msg: document.getElementById('xfer-msg').textContent }));
};
const reloaded = async (p) => { await p.waitForURL((u) => !u.searchParams.has('quick'), { timeout: 10000 }); await p.waitForFunction(() => !document.getElementById('title').hidden, null, { timeout: 20000 }).catch(() => {}); };
const local = (p) => p.evaluate(() => ({ pid: localStorage.getItem('coop-survival.pid'), prog: JSON.parse(localStorage.getItem('coop-survival.progress.v1') || 'null'), code: localStorage.getItem('coop-survival.xferCode') }));

(async () => {
  const srv = await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1' }, { log: OUT + 'server_t55j.log' });
  const browser = await chromium.launch();
  try {
    // ── ① 기기 A ──
    const A = await open(browser, '에이', PID_A, prog(77, 120));
    await sleep(800);
    await dbg(A, { action: 'achAdd', stat: 'skills', n: 100 }); // 상자 고양이 해금 (스킬 100번)
    const unlockedA = await waitFor(async () => ((await bits(A)) & 2) !== 0);
    check('A: 업적으로 상자 고양이 해금', !!unlockedA);
    const code = await showCode(A);
    check('A: [코드 보기] → ABCD-EFGH-JKLM 모양 (0·O·1·I 없음)', /^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/.test(code), code);
    check('A: [복사] 버튼 보임', await A.isVisible('#xfer-copy'));
    await A.click('#xfer-copy'); await sleep(300);
    const clip = await A.evaluate(() => navigator.clipboard.readText().catch(() => ''));
    check('A: 복사하면 클립보드에 코드', clip === code, clip);
    await A.screenshot({ path: OUT + 'a_code.png' });
    // 같은 기기에서 다시: 같은 코드 / 다른 기기에서 서버에 다시 달라면 새로 안 줌
    const again = await api('/api/xfer/code', { pid: PID_A, renew: false });
    check('서버: 이미 있으면 새로 만들지 않음 (exists)', again.data.exists === true && !again.data.code, JSON.stringify(again.data));
    // 서버 저장소에 코드 글자가 없음
    const saveDir = E2E.outDir(`saves_${PORT}`);
    const dump = (d) => fs.existsSync(d) ? fs.readdirSync(d, { recursive: true }).filter(f => f.endsWith('.json')).map(f => f + ':' + fs.readFileSync(path.join(d, f), 'utf8')).join('\n') : '';
    const all = dump(saveDir);
    check('서버 저장소: 코드는 해시로만 (글자 그대로 없음)', all.includes(PID_A) && !all.includes(code.replace(/-/g, '')) && !all.includes(code), all.slice(0, 200));

    // ── ② 기기 B: 이어받기 ──
    const B = await open(browser, '비', PID_B, prog(5, 5));
    check('B: 처음엔 상자 고양이 잠김', ((await bits(B)) & 2) === 0);
    const bad = await enter(B, 'ABCD-EFGH-JKLM');
    check('B: 틀린 코드 → 막힘 (확인 창 없음)', !bad.confirm && /맞는 코드가 없/.test(bad.msg), bad.msg);
    const c1 = await enter(B, code.toLowerCase().replace(/-/g, ' '));
    check('B: 소문자·띄어쓰기로 넣어도 됨 → 확인 창 (지금 기록은 바뀝니다 · 77 포인트 · 숨은 친구 1)', c1.confirm && /77/.test(c1.compare) && /숨은 친구 1/.test(c1.compare) && !c1.merge, JSON.stringify(c1));
    await B.screenshot({ path: OUT + 'b_confirm.png' });
    await B.click('#xfer-yes');
    await reloaded(B);
    const lb = await local(B);
    check('B: 이어받기 → 같은 사람 id · 같은 환생 포인트', lb.pid === PID_A && lb.prog?.points === 77 && lb.prog?.totalEarned === 120, JSON.stringify(lb));
    await B.goto(`${BASE}/?debug=1&quick=1`);
    await B.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
    const unlockedB = await waitFor(async () => ((await bits(B)) & 2) !== 0);
    check('B: 같은 해금 (상자 고양이)', !!unlockedB);
    check('B: 직업 카드에서도 상자 고양이 열림', await B.evaluate(() => !!document.querySelector('#class-cards .class-card:not(.locked)[data-cls="boxcat"]')));
    const showB = await showCode(B);
    check('B: [코드 보기] 도 같은 코드', showB === code, showB);
    const same = await enter(B, code);
    check('이미 이 기기 코드면 바꾸지 않음', !same.confirm && /이미 이 기기/.test(same.msg), same.msg);

    // ── ③ 합치기 (C 가 포인트는 더 많고 total 은 적음) ──
    const C = await open(browser, '씨', PID_C, prog(300, 50, { cosmetics: [] }));
    const c3 = await enter(C, code);
    check('C: 이 기기 기록이 더 많으면 [합치기] 보임', c3.confirm && c3.merge, JSON.stringify(c3));
    await C.click('#xfer-merge');
    await reloaded(C);
    const lc = await local(C);
    check('C: 합치기 → 큰 값 (포인트 300 · 합계 120) · 같은 사람 id', lc.pid === PID_A && lc.prog?.points === 300 && lc.prog?.totalEarned === 120, JSON.stringify(lc));
    const cloud = await (await fetch(`${BASE}/api/progress?pid=${PID_A}`)).json();
    check('합친 기록은 서버에도 맡겨짐', cloud.blob?.progress?.points === 300, JSON.stringify(cloud).slice(0, 160));

    // ── ④ 새로 만들기 → 예전 코드 막힘 ──
    await openSettings(A);
    await A.click('#xfer-renew');
    await A.waitForFunction((old) => document.getElementById('xfer-code').textContent !== old, code, { timeout: 8000 });
    const code2 = await A.textContent('#xfer-code');
    check('A: [코드 새로 만들기] → 다른 코드', code2 !== code && /^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(code2), code2);
    const oldR = await api('/api/xfer/check', { code, from: 'xferProbe000001' }, '10.0.0.2');
    const newR = await api('/api/xfer/check', { code: code2, from: 'xferProbe000001' }, '10.0.0.2');
    check('예전 코드는 막힘 · 새 코드는 됨 (같은 기록)', oldR.status === 404 && newR.status === 200 && newR.data.summary?.unlocked === 1, `${oldR.status} ${newR.status} ${JSON.stringify(newR.data)}`);

    // ── ⑤ 1분에 5번까지 ──
    const st = [];
    for (let i = 0; i < 5; i++) st.push((await api('/api/xfer/check', { code: 'ZZZZ-ZZZZ-ZZZ' + 'Z', from: 'xferProbe000002' }, '10.0.0.3')).status);
    const sixth = await api('/api/xfer/check', { code: code2, from: 'xferProbe000003' }, '10.0.0.3');
    check('틀린 코드 5번 → 6번째는 맞는 코드여도 막힘 (429)', st.every(s => s === 404) && sixth.status === 429, `${st} ${sixth.status} ${sixth.data.error}`);
    const other = await api('/api/xfer/check', { code: code2, from: 'xferProbe000004' }, '10.0.0.4');
    check('다른 곳은 막히지 않음', other.status === 200, String(other.status));
    const redeemBlocked = await api('/api/xfer/redeem', { code: code2, from: 'xferProbe000002' }, '10.0.0.5');
    check('같은 기기 id 로 다른 곳에서 해도 막힘 (기기별)', redeemBlocked.status === 429, String(redeemBlocked.status));

    // ── ⑥ 처음 한 번 타이틀 안내 ──
    const T = await open(browser, '티', 'xferTestT00001', null, { title: true, tip: true, viewport: { width: 390, height: 844 } });
    await sleep(1500);
    const tip1 = await T.isVisible('#title-xfer-tip');
    await T.screenshot({ path: OUT + 'title_tip_phone.png' });
    await T.click('[data-xfer-open]');
    await sleep(300);
    const opened = await T.isVisible('#set-xfer');
    await T.screenshot({ path: OUT + 'settings_phone.png' });
    const btnH = await T.evaluate(() => Math.min(...['xfer-show', 'xfer-renew', 'xfer-go'].map(id => document.getElementById(id).getBoundingClientRect().height)));
    await T.reload(); await sleep(1500);
    const tip2 = await T.isVisible('#title-xfer-tip');
    check('타이틀: 처음 한 번 "기록을 잃지 않으려면 이어받기 코드를 적어 두세요" → 누르면 설정 → 다음엔 안 보임', tip1 && opened && !tip2, `${tip1} ${opened} ${tip2}`);
    check('폰: 버튼 높이 32px 이상', btnH >= 32, String(btnH));

    const log = fs.readFileSync(OUT + 'server_t55j.log', 'utf8');
    check('서버 로그에 코드 없음', !log.includes(code) && !log.includes(code2) && !log.includes(code.replace(/-/g, '')));
    check('페이지 오류 없음', errors.length === 0, errors.join(' | '));
  } catch (e) {
    fails++; console.log('❌ 예외', e);
  } finally {
    await browser.close();
    srv.kill();
  }
  console.log(`fails=${fails}`);
  process.exit(fails ? 1 : 0);
})();
