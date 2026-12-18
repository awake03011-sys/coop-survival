// 59단계 (1): 운영자 모드 유지 (12시간 토큰)
//   ① 맞는 암호 → 서버가 12시간 토큰을 주고 브라우저에 저장 (암호는 저장 안 함) · [운영자 끄기] 버튼 보임
//   ② 새 판 · 다른 방 · 이어하기에 들어가면 토큰으로 자동 운영자 (서버가 다시 확인) · 명령이 됨
//   ③ 서명이 틀린 토큰 · 12시간이 지난 토큰 · 다른 ADMIN_KEY 서버 → 거절 · 저장된 토큰 지움
//   ④ [운영자 끄기] → 토큰 지움 · 🛠 숨김 · 서버도 명령 거절 · 다시 들어와도 운영자 아님
//   ⑤ 화면에서 12시간이 지난 토큰은 쓰지 않고 지움 · 서버 로그에 암호·토큰 없음
const E2E = require('./lib.cjs');
const fs = require('fs');
const crypto = require('crypto');
const { chromium } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PK = E2E.port(3591), P2 = E2E.port(3592), OUT = E2E.outDir('t59a');
const LOG = OUT + 'server_t59a.log';
const KEY = 'k' + crypto.randomBytes(12).toString('hex');
const KEY2 = 'r' + crypto.randomBytes(12).toString('hex');
const TK = 'coop-survival.adminToken';
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const S = (p, fn, a) => p.evaluate(fn, a);
const admin = async (p, m, wait = 500) => { const n0 = await p.evaluate(() => window.__ar.length); await send(p, 'admin', m); await sleep(wait); return p.evaluate(([n0, op]) => window.__ar.slice(n0).find(r => r.op === op || r.op === 'denied') || null, [n0, m.op]); };
const vis = (p, sel) => p.evaluate((s) => { const e = document.querySelector(s); if (!e) return false; let n = e; while (n) { if (n.hidden) return false; n = n.parentElement; } return getComputedStyle(e).display !== 'none'; }, sel);
const errors = [];
// 테스트가 직접 토큰을 서명 (서버와 같은 방식: HMAC(sha256(ADMIN_KEY)))
const forge = (key, exp) => { const payload = `${exp}.abcdefghijkl`; const sig = crypto.createHmac('sha256', crypto.createHash('sha256').update(key).digest()).update('admin-token:' + payload).digest('base64url'); return `${payload}.${sig}`; };

async function go(p, port, room = '') {
  await p.goto(`http://localhost:${port}/?${room ? `room=${room}&` : ''}debug=1&quick=1`);
  await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
  await p.evaluate(() => {
    window.__ar = [];
    window.__game.room.onMessage('adminResult', (e) => window.__ar.push(e));
  });
  await sleep(900);
}
const token = (p) => p.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), TK);
const isAdmin = (p) => p.evaluate(() => !!window.__admin);

(async () => {
  await E2E.startServer(PK, { DEBUG_COMMANDS: '1', NO_NESTS: '1', ADMIN_KEY: KEY }, { log: LOG });
  await E2E.startServer(P2, { DEBUG_COMMANDS: '1', NO_NESTS: '1', ADMIN_KEY: KEY2 });
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 } });
    await ctx.addInitScript(() => { localStorage.setItem('coop-survival.tutorialDone', '1'); localStorage.setItem('coop-survival.name', '운영'); });
    const A = await ctx.newPage();
    A.on('pageerror', e => errors.push(e.message));
    A.on('dialog', d => d.accept());
    await go(A, PK);
    check('처음엔 운영자 아님 · [운영자 끄기] 숨김', !(await isAdmin(A)) && !(await vis(A, '#admin-btn')) && (await S(A, () => document.getElementById('set-admin-off').hidden)));

    // ══ ① 암호 → 토큰 ══
    await S(A, () => { document.getElementById('settings-modal').hidden = false; });
    await A.fill('#set-admin-key', KEY);
    await A.click('#set-admin-go'); await sleep(700);
    const t1 = await token(A);
    const now = Date.now();
    check('① 맞는 암호 → 운영자 · 🛠', (await isAdmin(A)) && (await vis(A, '#admin-btn')));
    check('① 토큰 저장 (12시간)', t1 && typeof t1.token === 'string' && Math.abs(t1.exp - (now + 12 * 3600e3)) < 60e3, JSON.stringify(t1 && { exp: t1.exp - now }));
    check('① 암호는 브라우저에 저장 안 함', !(await S(A, () => JSON.stringify(localStorage))).includes(KEY));
    check('① [운영자 끄기] 버튼 보임 · 남은 시간 안내', (await vis(A, '#set-admin-off')) && /남음/.test(await S(A, () => document.getElementById('set-admin-msg').textContent)));
    await A.screenshot({ path: OUT + 'settings_admin.png' });
    await S(A, () => { document.getElementById('settings-modal').hidden = true; });
    const code1 = await S(A, () => window.__game.room.roomId);
    await send(A, 'debug', { action: 'saveNow' }); await sleep(500);

    // ══ ② 새 판 · 다른 방 · 이어하기 ══
    await go(A, PK);
    const code2 = await S(A, () => window.__game.room.roomId);
    const r2 = await admin(A, { op: 'rooms' });
    check('② 타이틀로 나갔다 새 판 → 자동 운영자 · 명령 됨', code2 !== code1 && (await isAdmin(A)) && (await vis(A, '#admin-btn')) && r2?.ok, JSON.stringify(r2 && r2.op));
    check('② 자동 확인 안내', /자동 확인/.test(await S(A, () => document.getElementById('set-admin-msg').textContent)));
    const B = await ctx.newPage();
    B.on('pageerror', e => errors.push(e.message));
    await go(B, PK, code2);
    const rb = await admin(B, { op: 'stats' });
    check('② 다른 창에서 같은 방에 들어가도 자동 운영자', (await isAdmin(B)) && rb?.ok);
    await B.close();
    await go(A, PK, code1);
    const r3 = await admin(A, { op: 'players' });
    check('② 예전 방(이어하기)에 다시 들어가도 자동 운영자', (await isAdmin(A)) && r3?.ok);

    // ══ ③ 나쁜 토큰 ══
    const tamper = t1.token.slice(0, -3) + (t1.token.endsWith('AAA') ? 'BBB' : 'AAA');
    await S(A, ([k, v]) => localStorage.setItem(k, JSON.stringify(v)), [TK, { token: tamper, exp: t1.exp }]);
    await go(A, PK);
    const d1 = await admin(A, { op: 'rooms' });
    check('③ 서명이 틀린 토큰 → 운영자 아님 · 명령 거절 · 토큰 지움', !(await isAdmin(A)) && d1 && !d1.ok && (await token(A)) === null, JSON.stringify(d1));
    const old = forge(KEY, Date.now() - 1000);
    const r4 = await S(A, async (tok) => { window.__game.room.send('adminToken', { token: tok }); await new Promise(r => setTimeout(r, 500)); return window.__ar.filter(e => e.op === 'token').pop(); }, old);
    check('③ 12시간이 지난 토큰 → 서버가 거절', r4 && !r4.ok, JSON.stringify(r4));
    const fresh = forge(KEY, Date.now() + 3600e3);
    const r5 = await S(A, async (tok) => { window.__game.room.send('adminToken', { token: tok }); await new Promise(r => setTimeout(r, 500)); return window.__ar.filter(e => e.op === 'token').pop(); }, fresh);
    check('③ (대조) 같은 ADMIN_KEY 로 서명한 시간 안 토큰은 통과', r5 && r5.ok);
    const C = await (await browser.newContext()).newPage();
    C.on('pageerror', e => errors.push(e.message));
    await C.addInitScript(([k, v]) => { localStorage.setItem('coop-survival.tutorialDone', '1'); localStorage.setItem(k, JSON.stringify(v)); }, [TK, { token: t1.token, exp: t1.exp }]);
    await go(C, P2);
    const d2 = await admin(C, { op: 'rooms' });
    check('③ ADMIN_KEY 가 바뀐 서버 → 옛 토큰 무효 · 지움', !(await isAdmin(C)) && d2 && !d2.ok && (await token(C)) === null, JSON.stringify(d2));
    await C.context().close();

    // ══ ④ 운영자 끄기 ══
    await S(A, ([k, v]) => localStorage.setItem(k, JSON.stringify(v)), [TK, t1]);
    await go(A, PK);
    check('④ (준비) 운영자', await isAdmin(A));
    await S(A, () => { document.getElementById('settings-modal').hidden = false; });
    await A.click('#set-admin-off'); await sleep(600);
    const d3 = await admin(A, { op: 'rooms' });
    check('④ [운영자 끄기] → 토큰 지움 · 🛠 숨김 · 서버도 거절', (await token(A)) === null && !(await isAdmin(A)) && !(await vis(A, '#admin-btn')) && d3 && !d3.ok, JSON.stringify(d3));
    check('④ 끄기 버튼 숨김', !(await vis(A, '#set-admin-off')));
    await go(A, PK);
    check('④ 다시 들어와도 운영자 아님', !(await isAdmin(A)));

    // ══ ⑤ 화면에서 12시간 지난 토큰 ══
    await S(A, ([k, v]) => localStorage.setItem(k, JSON.stringify(v)), [TK, { token: forge(KEY, Date.now() + 3600e3), exp: Date.now() - 5 }]);
    await go(A, PK);
    check('⑤ 12시간 지난 토큰은 쓰지 않고 지움', !(await isAdmin(A)) && (await token(A)) === null);
  } catch (e) {
    fails++; console.log('❌ 예외', e.stack || e.message);
  } finally {
    await browser.close();
  }
  await sleep(300);
  const log = fs.existsSync(LOG) ? fs.readFileSync(LOG, 'utf8') : '';
  check('⑤ 서버 로그에 암호·토큰 없음 (확인 기록은 있음)', !log.includes(KEY) && !/\.[A-Za-z0-9_-]{30,}/.test(log.replace(/https?:\S+/g, '')) && /admin token ok/.test(log));
  check('화면 오류 없음', errors.length === 0, errors.join(' | '));
  console.log(fails ? `❌ ${fails}개 실패` : '✅ 모두 통과');
  process.exit(fails ? 1 : 0);
})();
