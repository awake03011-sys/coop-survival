// 55단계 (12): 운영자 모드 (서버 환경변수 ADMIN_KEY)
//   ① ADMIN_KEY 가 없으면 완전히 꺼짐 (확인 거절 · 명령 거절 · 🛠 없음)
//   ② 틀린 암호 거절 · 확인 전 명령 거절 · 1분에 5번까지 (6번째는 맞아도 막힘)
//   ③ 맞으면 🛠 버튼판 (손가락 크기 버튼) · 플레이어 목록 · 방 목록(코드·인원·날짜·난이도) · 서버 틱·몹 수 · 모두에게 공지(다른 방까지)
//      → 읽기·공지만으로는 "운영자 사용" 아님
//   ④ n일째로 가기 · 밤/낮 · 자원 가득 · 몬스터 모두 없애기 · 보스 부르기 · 무적 · 최종 보스 이기기 · 무한 +1/+10 · 강퇴
//      → "운영자 사용" 표시 · 환생 점수·업적 없음
//   ⑤ 운영자 아닌 사람의 명령은 서버가 거절 · 서버 로그에 암호가 없음
const E2E = require('./lib.cjs');
const fs = require('fs');
const crypto = require('crypto');
const { chromium } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PK = E2E.port(3466), PR = E2E.port(3467), PN = E2E.port(3468), OUT = E2E.outDir('t55i');
const LOG = OUT + 'server_t55i.log';
// 테스트마다 새로 만든 암호 (저장소에 남지 않음)
const KEY = 'k' + crypto.randomBytes(12).toString('hex');
const KEY2 = 'r' + crypto.randomBytes(12).toString('hex');
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const S = (p, fn) => p.evaluate(fn);
const last = (p, op) => p.evaluate((op) => [...window.__ar].reverse().find(r => r.op === op) || null, op);
const admin = async (p, m, wait = 500) => { const n0 = await p.evaluate(() => window.__ar.length); await send(p, 'admin', m); await sleep(wait); return p.evaluate(([n0, op]) => window.__ar.slice(n0).find(r => r.op === op || r.op === 'denied') || null, [n0, m.op]); };
const vis = (p, sel) => p.evaluate((s) => { const e = document.querySelector(s); if (!e) return false; let n = e; while (n) { if (n.hidden) return false; n = n.parentElement; } return getComputedStyle(e).display !== 'none'; }, sel);
const errors = [];

async function open(browser, port, name, room = '') {
  const p = await (await browser.newContext({ viewport: { width: 1280, height: 820 } })).newPage();
  p.on('pageerror', e => errors.push(`${name}: ${e.message}`));
  p.on('dialog', d => d.accept());
  await p.addInitScript(([name]) => {
    localStorage.setItem('coop-survival.tutorialDone', '1');
    localStorage.setItem('coop-survival.name', name);
  }, [name]);
  await p.goto(`http://localhost:${port}/?${room ? `room=${room}&` : ''}debug=1&quick=1`);
  await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
  await send(p, 'chooseClass', { cls: 'warrior' }); await sleep(300);
  await p.evaluate(() => {
    window.__ar = []; window.__notice = []; window.__rw = []; window.__kicked = 0;
    const r = window.__game.room;
    r.onMessage('adminResult', (e) => window.__ar.push(e));
    r.onMessage('adminNotice', (e) => window.__notice.push(e.text));
    r.onMessage('rebirthReward', (e) => window.__rw.push(e));
    r.onMessage('kicked', () => window.__kicked++);
  });
  return p;
}
const login = async (p, key) => {
  await p.evaluate(() => { document.getElementById('settings-modal').hidden = false; });
  await p.fill('#set-admin-key', key);
  await p.click('#set-admin-go');
  await sleep(600);
  const r = await last(p, 'login');
  await p.evaluate(() => { document.getElementById('settings-modal').hidden = true; });
  return r;
};

(async () => {
  await E2E.startServer(PN, { DEBUG_COMMANDS: '1', NO_NESTS: '1', ADMIN_KEY: '' });
  await E2E.startServer(PR, { DEBUG_COMMANDS: '1', NO_NESTS: '1', ADMIN_KEY: KEY2 });
  await E2E.startServer(PK, { DEBUG_COMMANDS: '1', NO_NESTS: '1', DAY_SECONDS: '1500', NIGHT_SECONDS: '900', ADMIN_KEY: KEY }, { log: LOG });
  const browser = await chromium.launch();
  try {
    // ══ ① ADMIN_KEY 없음 ══
    const N = await open(browser, PN, '없음');
    const n1 = await login(N, 'anything');
    const n2 = await admin(N, { op: 'rooms' });
    check('ADMIN_KEY 없으면 완전히 꺼짐 (확인·명령 거절 · 🛠 없음)', n1 && !n1.ok && /꺼져/.test(n1.reason) && n2 && !n2.ok && !n2.rooms && !(await vis(N, '#admin-btn')), JSON.stringify([n1, n2]));
    await N.context().close();

    // ══ ② 1분에 5번 ══
    const R = await open(browser, PR, '시도');
    const tries = [];
    for (let i = 0; i < 5; i++) tries.push(await login(R, 'wrong' + i));
    const sixth = await login(R, KEY2);
    check('틀린 암호 5번 거절', tries.every(t => t && !t.ok && /맞지 않/.test(t.reason)), JSON.stringify(tries.map(t => t?.reason)));
    check('6번째는 맞는 암호여도 막힘 (1분에 5번)', sixth && !sixth.ok && /잠시 뒤/.test(sixth.reason) && !(await vis(R, '#admin-btn')), JSON.stringify(sixth));
    await R.context().close();

    // ══ ③ 운영자 ══
    const A = await open(browser, PK, '운영자');
    const code = await S(A, () => window.__game.room.roomId);
    const B = await open(browser, PK, '친구', code);
    const C = await open(browser, PK, '다른방');
    const codeC = await S(C, () => window.__game.room.roomId);
    const pre = await admin(A, { op: 'players' });
    check('확인 전 명령은 서버가 거절', pre && !pre.ok && !pre.players, JSON.stringify(pre));
    const bad = await login(A, 'nope');
    check('틀린 암호 → "암호가 맞지 않아요"', bad && !bad.ok && /맞지 않/.test(bad.reason));
    const good = await login(A, KEY);
    check('맞는 암호 → 확인 · 🛠 버튼', good?.ok && (await vis(A, '#admin-btn')), JSON.stringify(good));
    check('입력한 암호는 화면에 남지 않음', (await A.inputValue('#set-admin-key')) === '' && !(await S(A, () => JSON.stringify(localStorage))).includes(KEY));

    // 🛠 → 버튼판 (손가락 크기)
    await A.click('#admin-btn'); await sleep(300);
    // 59-2단계: 탭마다 눌러서 보이는 버튼을 모음
    const btns = [];
    for (const tab of await S(A, () => [...document.querySelectorAll('#admin-panel [data-tab]')].map(b => b.dataset.tab))) {
      await A.click(`#admin-panel [data-tab="${tab}"]`); await sleep(100);
      btns.push(...await S(A, () => [...document.querySelectorAll('#admin-panel button[data-op]')].filter(b => b.offsetParent).map(b => ({ t: b.textContent.trim(), h: b.getBoundingClientRect().height }))));
    }
    await A.click('#admin-panel [data-tab="server"]'); await sleep(100);
    const need = ['최종 보스 이기기', '무한 +1일', '무한 +10일', 'n일째로 가기', '밤/낮 바꾸기', '자원 가득', '몬스터 모두 없애기', '보스 부르기', '플레이어 목록', '지금 열린 방 목록', '서버 틱·몹 수', '모두에게 공지 보내기'];
    check('버튼판: 모든 버튼 · 44px 이상', need.every(n => btns.some(b => b.t.includes(n))) && btns.every(b => b.h >= 44), JSON.stringify(btns.filter(b => b.h < 44)));
    await A.click('#admin-panel button[data-op="players"]'); await sleep(600);
    const rows = await S(A, () => [...document.querySelectorAll('#admin-players .admin-row-p')].map(r => r.textContent));
    check('플레이어 목록 (나 · 친구) + 강퇴·무적 버튼', rows.length === 2 && rows.some(r => r.includes('친구') && r.includes('강퇴')) && rows.every(r => r.includes('무적')), JSON.stringify(rows));
    await A.click('#admin-panel button[data-op="rooms"]'); await sleep(600);
    const rr = await last(A, 'rooms');
    const mine = rr?.rooms?.find(x => x.code === code);
    check('방 목록: 두 방 · 코드·인원·날짜·난이도', rr?.ok && rr.rooms.length === 2 && mine?.n === 2 && mine.day >= 1 && !!mine.diff && rr.rooms.some(x => x.code === codeC), JSON.stringify(rr?.rooms));
    check('방 목록이 표로 보임', (await S(A, () => document.querySelector('#admin-out table')?.innerText || '')).includes(code));
    await A.click('#admin-panel button[data-op="stats"]'); await sleep(600);
    const st = await last(A, 'stats');
    check('서버 틱·몹 수', st?.ok && typeof st.stats.tickAvg === 'number' && typeof st.stats.mons === 'number' && st.stats.rooms === 2, JSON.stringify(st?.stats));
    await A.fill('#admin-notice-text', '곧 서버 점검이 있어요');
    await A.click('#admin-panel button[data-op="notice"]'); await sleep(700);
    check('공지: 같은 방 · 다른 방 모두에게', (await S(B, () => window.__notice)).includes('곧 서버 점검이 있어요') && (await S(C, () => window.__notice)).includes('곧 서버 점검이 있어요'));
    check('공지 화면 표시 (부드러운 알림)', (await S(C, () => document.getElementById('soft-notice').textContent)).includes('곧 서버 점검'));
    check('읽기·공지만으로는 "운영자 사용" 아님', (await S(A, () => window.__game.room.state.adminUsed)) === false && !(await vis(A, '#admin-used-badge')));
    await A.screenshot({ path: `${OUT}t55i_panel.png` });

    // ══ ⑤ 운영자가 아닌 친구의 명령 ══
    const bDay = await S(B, () => window.__game.room.state.day);
    const bx = await admin(B, { op: 'gotoDay', n: 9 });
    check('운영자 아닌 사람의 명령은 서버가 거절', bx && !bx.ok && (await S(B, () => window.__game.room.state.day)) === bDay);

    // ══ ④ 판에 손대는 명령 ══
    await B.evaluate(() => { window.__ach0 = window.__ach ? { ...window.__ach } : null; });
    const g1 = await admin(A, { op: 'gotoDay', n: 5 });
    check('n일째로 가기 → 5일째 · "운영자 사용"', g1?.ok && (await S(A, () => window.__game.room.state.day)) === 5 && (await S(A, () => window.__game.room.state.adminUsed)) === true, JSON.stringify(g1));
    check('"🛠 운영자 사용" 표시 (모두에게)', (await vis(A, '#admin-used-badge')) && (await vis(B, '#admin-used-badge')));
    const ph0 = await S(A, () => window.__game.room.state.phase);
    await admin(A, { op: 'phase' }, 900);
    check('밤/낮 바꾸기', (await S(A, () => window.__game.room.state.phase)) !== ph0);
    await admin(A, { op: 'fillRes' });
    check('자원 가득', await S(A, () => { const s = window.__game.room.state; return s.wood >= s.storageCap && s.stone >= s.storageCap; }));
    await dbg(A, { action: 'spawn', kind: 'zombie', n: 12 }); await sleep(500);
    const before = await S(A, () => [...window.__game.room.state.monsters.keys()]);
    const k = await admin(A, { op: 'killAll' }, 900);
    // 밤이라 새로 나오는 몹은 있을 수 있음 → 있던 몹이 모두 사라졌는지
    const left = await S(A, () => [...window.__game.room.state.monsters.keys()]);
    check('몬스터 모두 없애기', k?.ok && before.length >= 12 && before.every(id => !left.includes(id)), `${before.length} → 남은 ${before.filter(id => left.includes(id)).length} · ${k?.text}`);
    const bs = await admin(A, { op: 'boss' }, 900);
    check('보스 부르기', bs?.ok && (await S(A, () => [...window.__game.room.state.monsters.values()].some(m => m.kind === 'golem' || m.kind === 'lich'))), JSON.stringify(bs));
    await admin(A, { op: 'killAll' }, 600);
    const bId = await S(B, () => window.__game.room.sessionId);
    const gd = await admin(A, { op: 'god', id: bId, on: true });
    check('무적 켜기 (친구)', gd?.ok && gd.god === true && gd.id === bId);
    // 업적: 운영자 사용 판은 쌓이지 않음
    await dbg(B, { action: 'achAdd', stat: 'kills', n: 7 }); await sleep(800);
    const achNow = await S(B, () => window.__ach?.kills ?? 0);
    const ach0 = await S(B, () => window.__ach0?.kills ?? 0);
    check('운영자 사용 판: 업적 기록 안 쌓임', achNow === ach0, `${ach0} → ${achNow}`);
    // 최종 보스 이기기 → 환생 점수 없음
    const w = await admin(A, { op: 'winFinal' }, 1500);
    check('최종 보스 이기기 → 클리어', w?.ok && (await S(A, () => window.__game.room.state.victory)) === true, JSON.stringify(w));
    check('운영자 사용 판: 환생 점수 없음 (안내 글)', (await S(A, () => window.__rw.length)) === 0 && (await S(B, () => window.__rw.length)) === 0 && (await vis(A, '#admin-used-note')));
    await A.screenshot({ path: `${OUT}t55i_over.png` });
    // 무한 생존 → +1 / +10
    await send(A, 'endlessChoice', { go: true }); await sleep(1200);
    const d0 = await S(A, () => window.__game.room.state.day);
    await admin(A, { op: 'endless', n: 1 });
    await admin(A, { op: 'endless', n: 10 });
    check('무한 +1일 · +10일', (await S(A, () => window.__game.room.state.day)) === d0 + 11, `${d0} → ${await S(A, () => window.__game.room.state.day)}`);
    // 강퇴
    const kk = await admin(A, { op: 'kick', id: bId }, 1200);
    check('강퇴 → 친구가 나감 ("운영자가 내보냄")', kk?.ok && (await S(B, () => window.__kicked)) === 1, JSON.stringify(kk));
    // 다른 방은 그대로
    check('다른 방은 운영자 사용 아님', (await S(C, () => window.__game.room.state.adminUsed)) === false);

    // ⑤ 로그에 암호 없음
    await sleep(300);
    const log = fs.readFileSync(LOG, 'utf8');
    check('서버 로그에 암호 없음 · 로그인 기록은 있음', !log.includes(KEY) && /admin login ok/.test(log) && /admin login failed/.test(log));
  } catch (e) {
    fails++;
    console.log('❌ 예외', e.stack || e);
  } finally {
    await browser.close();
  }
  check('화면 오류 없음', errors.length === 0, errors.join(' | '));
  console.log(`fails=${fails}`);
  process.exit(fails ? 1 : 0);
})();
