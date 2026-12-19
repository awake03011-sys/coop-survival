// 68단계 ⑨: 같은 사람 id(이어받기 코드로 옮긴 것 포함)는 한 번에 한 곳에서만
//   ① 같은 방에 같은 id 가 또 들어오면: 먼저 쪽에 "다른 곳에서 접속해서 연결이 끊겼어요" · 내보냄 · 새 쪽이 진행을 이어받음
//   ② 다른 방(새 판)에서 같은 id 로 들어와도 먼저 쪽을 내보냄 (먼저 판은 이어하기로 남음)
//   ③ 거의 동시에 두 곳에서 같은 방으로 들어와도 같은 사람은 하나만
//   ④ 운영자 도구 [나]: 접속한 곳 수 · "다른 곳에서 접속" 시험
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3689), OUT = E2E.outDir('t68i');
const KEY = 'k68i';
const PID = 'same-person-68i-abcdef';
const errors = [];

async function open(browser, name, url, pid, wait = true) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 760 } });
  await ctx.addInitScript(([name, pid]) => {
    localStorage.setItem('coop-survival.tutorialDone', '1');
    localStorage.setItem('coop-survival.name', name);
    if (pid) localStorage.setItem('coop-survival.pid', pid);
  }, [name, pid]);
  const p = await ctx.newPage();
  p.on('pageerror', e => errors.push(`${name}: ${e.message}`));
  p.on('dialog', d => d.accept());
  await p.goto(url);
  if (wait) await ready(p);
  return p;
}
async function ready(p) {
  await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
  await p.evaluate(() => window.__game.room.send('chooseClass', { cls: 'warrior' })); await sleep(400);
  await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); });
}
const overlay = (p) => p.evaluate(() => { const o = document.getElementById('overlay'); return o && !o.hidden ? o.textContent.replace(/\s+/g, ' ').trim() : ''; }).catch(() => 'closed');
const pidsInRoom = (p) => p.evaluate(() => { const s = window.__game.room.state; const out = []; s.players.forEach((q) => out.push(q.name)); return out; });

(async () => {
  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1', DAY_SECONDS: '1500', ADMIN_KEY: KEY });
  const browser = await chromium.launch();
  const URL = `http://localhost:${PORT}/?debug=1&quick=1`;
  try {
    // 지켜보는 다른 사람 (방장)
    const H = await open(browser, '방장', URL, 'host-person-68i-zzzz');
    const code = await H.evaluate(() => window.__game.room.roomId);
    const A = await open(browser, '나', `${URL}&room=${code}`, PID);
    await A.evaluate(() => window.__game.room.send('debug', { action: 'tp', x: 1234, y: 1555 })); await sleep(600);
    check('처음: 방에 2명', (await pidsInRoom(H)).length === 2);

    // ① 같은 방 · 같은 id 로 다른 기기(B)
    const B = await open(browser, '나', `${URL}&room=${code}`, PID);
    await sleep(800);
    const ov = await overlay(A);
    check('① 먼저 쪽(A)에 "다른 곳에서 접속해서 연결이 끊겼어요"', /다른 곳에서 접속해서 연결이 끊겼어요/.test(ov), ov);
    check('① 먼저 쪽은 다시 들어가지 않음 (타이틀로 버튼만)', await A.evaluate(() => window.__game.room.connection.isOpen === false).catch(() => true));
    await A.screenshot({ path: OUT + 't68i_elsewhere.png' });
    const names = await pidsInRoom(H);
    check('① 방에는 같은 사람이 하나만 (2명)', names.length === 2 && names.filter((n) => n === '나').length === 1, JSON.stringify(names));
    const bp = await B.evaluate(() => { const r = window.__game.room; const q = r.state.players.get(r.sessionId); return { x: Math.round(q.x), y: Math.round(q.y) }; });
    check('① 새 쪽(B)이 진행을 이어받음 (자리 그대로)', Math.hypot(bp.x - 1234, bp.y - 1555) < 40, JSON.stringify(bp));

    // ② 다른 방(새 판)으로 같은 id(C) → B 가 끊김 · 먼저 방은 이어하기로 남음
    const C = await open(browser, '나', URL, PID);
    await sleep(800);
    check('② 다른 방에서 같은 id → 먼저 쪽(B) 끊김', /다른 곳에서 접속/.test(await overlay(B)));
    check('② 먼저 방에서는 나감 (방장만)', (await pidsInRoom(H)).length === 1);
    check('② 새 방(C)은 그대로 게임', (await overlay(C)) === '' && await C.evaluate(() => window.__game.room.connection.isOpen));

    // ③ 거의 동시에 두 곳(D, E)에서 같은 방으로
    const [D, E] = await Promise.all([open(browser, '나', `${URL}&room=${code}`, PID, false), open(browser, '나', `${URL}&room=${code}`, PID, false)]);
    await sleep(4000);
    const n3 = (await pidsInRoom(H)).filter((n) => n === '나').length;
    const ovs = [await overlay(D), await overlay(E), await overlay(C)];
    const st3 = await Promise.all([D, E].map((p) => p.evaluate(() => ({ sid: window.__game?.room?.sessionId, open: window.__game?.room?.connection?.isOpen, title: !document.getElementById('title')?.hidden, terr: [...document.querySelectorAll('#title .title-error, #title [class*=err], #title-error')].map((e) => e.textContent).join('|'), ov: document.getElementById('overlay')?.hidden })).catch((e) => e.message)));
    console.log('   ③ 상태', JSON.stringify(st3));
    check('③ 동시에 들어와도 그 방에 같은 사람은 하나', n3 === 1, JSON.stringify({ n3, ovs }));
    const inGame = st3.filter((x) => x && x.open && !x.title).length;
    const told = st3.filter((x) => x && x.title && /다른 곳에서 접속 중/.test(x.terr)).length + ovs.slice(0, 2).filter((o) => /다른 곳에서 접속/.test(o)).length;
    check('③ 한 곳만 게임 · 다른 곳은 "다른 곳에서 접속" 안내 (C 도 끊김)', inGame === 1 && told === 1 && /다른 곳에서 접속/.test(ovs[2]), JSON.stringify({ st3, ovs }));

    // ④ 운영자 도구 [나]
    const live = st3[0] && st3[0].open && !st3[0].title ? D : E;
    await ready(live).catch(() => {});
    await live.evaluate(() => { window.__ar = []; window.__game.room.onMessage('adminResult', (e) => window.__ar.push(e)); document.getElementById('settings-modal').hidden = false; });
    await live.fill('#set-admin-key', KEY); await live.click('#set-admin-go'); await sleep(600);
    await live.evaluate(() => { document.getElementById('settings-modal').hidden = true; });
    await live.click('#admin-btn'); await sleep(300);
    await live.click('#admin-panel [data-tab="me"]'); await sleep(200);
    await live.click('#admin-panel button[data-op="elsewhere"]:not([data-go])'); await sleep(500);
    const r1 = await live.evaluate(() => window.__ar.filter((e) => e.op === 'elsewhere').pop());
    check('④ 운영자: 내 사람 id 로 접속한 곳 1곳', r1?.ok && r1.n === 1, JSON.stringify(r1));
    await live.click('#admin-panel button[data-op="elsewhere"][data-go]'); await sleep(1500);
    check('④ 운영자: "다른 곳에서 접속" 시험 → 끊김 안내', /다른 곳에서 접속/.test(await overlay(live)));
    check('④ 판에는 손대지 않음 (운영자 사용 표시 없음)', !(await H.evaluate(() => window.__game.room.state.adminUsed)));
  } catch (e) {
    fails++;
    console.log('❌ 예외', e.message);
  } finally {
    check('페이지 오류 없음', errors.length === 0, errors.join(' | '));
    await browser.close();
    console.log(fails ? `\n실패 ${fails}개` : '\n모두 통과');
    process.exit(fails ? 1 : 0);
  }
})();
