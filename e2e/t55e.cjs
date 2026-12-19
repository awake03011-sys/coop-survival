// 55단계 (8): 숨은 친구는 업적으로 영구 해금 (여러 판에 걸쳐 쌓임 · 서버가 세고 서버에 저장)
//   ① 데이터: 조건 4개 (스킬 100 · 몬스터 10,000 · 무한 생존 30일 · 자원 각각 100,000) · 진행도 글씨
//   ② 처음엔 숨은 친구 4칸이 "?" · 누르면 조건과 진행도 (예: 몬스터 3,240 / 10,000) · 서버도 거절
//   ③ 실제로 센다: 스킬을 쓰면 서버 기록이 늘어남
//   ④ 해금 → 축하(업적 달성) + 연출 · 다른 방(새 판)에 같은 사람으로 들어와도 그대로 · 다른 사람은 여전히 잠김
//   ⑤ 게임 중에 해금되면 한 번만 그 친구로 바꿀 수 있음
//   ⑥ 옛 비밀 해금 정리: 비밀 규칙 파일 · 로고 누르는 자리 · "secret" 메시지 없음 · 이어하기 저장에 방 해금 기록 없음
const E2E = require('./lib.cjs');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3459), OUT = E2E.outDir('t55e');
const A = require(E2E.ROOT + '/server/dist/shared/src/data/achievements.js');
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const bits = (p) => p.evaluate(() => { const r = window.__game.room; return r.state.players.get(r.sessionId).unlocked; });
const cls = (p) => p.evaluate(() => { const r = window.__game.room; return r.state.players.get(r.sessionId).cls; });
const ach = (p) => p.evaluate(() => window.__ach || null);
const waitFor = async (fn, ms = 8000, step = 200) => { const t = Date.now(); let v; while (Date.now() - t < ms) { v = await fn(); if (v) return v; await sleep(step); } return v; };
const errors = [];

async function open(browser, name, pid, room = '', pick = false) {
  const p = await (await browser.newContext({ viewport: { width: 1280, height: 820 } })).newPage();
  p.on('pageerror', e => errors.push(`${name}: ${e.message}`));
  await p.addInitScript(([name, pid]) => {
    localStorage.setItem('coop-survival.tutorialDone', '1');
    localStorage.setItem('coop-survival.name', name);
    localStorage.setItem('coop-survival.pid', pid);
  }, [name, pid]);
  await p.goto(`http://localhost:${PORT}/?${room ? `room=${room}&` : ''}debug=1&quick=1`);
  await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
  await p.evaluate(() => { window.__ce = []; window.__unl = []; const r = window.__game.room; r.onMessage('classError', (e) => window.__ce.push(e.reason)); r.onMessage('achUnlock', (e) => window.__unl.push(e)); });
  await sleep(800);
  if (pick) { await send(p, 'chooseClass', { cls: 'warrior' }); await sleep(400); }
  return p;
}

(async () => {
  // ══ ① 데이터 ══
  const H = A.HIDDEN_ACH;
  check('조건: 상자 고양이 스킬 100 · 달토끼 몬스터 10,000 · 여우신사 무한 30일 · 화가 자원 각각 100,000',
    H.box.stat === 'skills' && H.box.goal === 100 && H.moon.stat === 'kills' && H.moon.goal === 10000 && H.fox.stat === 'endlessDays' && H.fox.goal === 30 && H.admin.stat === 'gather' && H.admin.goal === 100000, JSON.stringify(H));
  const s0 = A.emptyAchStats(); s0.kills = 3240;
  const pr = A.achProgress('moon', s0);
  check('진행도 글씨: "몬스터 3,240 / 10,000"', pr.line === '몬스터 3,240 / 10,000' && !pr.done, pr.line);
  const s1 = A.emptyAchStats(); s1.gather = { wood: 100000, stone: 100000, ore: 99999, food: 200000 };
  check('화가: 가장 적은 자원 기준 (하나라도 모자라면 안 됨)', !A.achProgress('admin', s1).done && A.achProgress('admin', { ...s1, gather: { ...s1.gather, ore: 100000 } }).done);

  // ══ ⑥ 옛 비밀 해금 정리 (파일) ══
  const R = (f) => { try { return fs.readFileSync(path.join(E2E.ROOT, f), 'utf8'); } catch { return ''; } };
  check('비밀 규칙 파일 없음 · 로고 누르는 자리 없음', !fs.existsSync(path.join(E2E.ROOT, 'shared/src/data/whisper.ts')) && !/class-moon|class-critters/.test(R('client/index.html')));
  check('서버·화면에 "secret" 메시지 · 방 해금 저장 없음', !/onMessage\("secret"/.test(R('server/src/rooms/GameRoom.ts')) && !/send\("secret"/.test(R('client/src/ui/classPicker.ts')) && !/hidden2|hidden3|hidden4/.test(R('shared/src/save.ts')));

  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1', DAY_SECONDS: '1200', NIGHT_SECONDS: '900' });
  const browser = await chromium.launch();
  try {
    // ══ ② 처음엔 "?" ══
    const P1 = await open(browser, '하나', 'achTester0001');
    const locked = await P1.evaluate(() => [...document.querySelectorAll('#class-cards .class-card.locked')].map(c => ({ cls: c.dataset.cls, txt: c.innerText })));
    check('숨은 친구 4칸이 "?" (이름 안 보임)', locked.length === 4 && locked.every(l => /\?/.test(l.txt) && !/고양이|토끼|화가|여우/.test(l.txt)), JSON.stringify(locked));
    await send(P1, 'chooseClass', { cls: 'moonbunny' }); await sleep(500);
    check('잠긴 친구는 서버도 거절', (await cls(P1)) !== 'moonbunny' && (await P1.evaluate(() => window.__ce)).some(r => /만나지 못한/.test(r)));
    await dbg(P1, { action: 'achAdd', stat: 'kills', n: 3240 });
    await waitFor(async () => (await ach(P1))?.kills === 3240);
    await P1.click('#class-cards .class-card.locked[data-cls="moonbunny"]'); await sleep(300);
    const d1 = await P1.evaluate(() => document.getElementById('class-detail').innerText);
    check('"?" 를 누르면 조건 · 진행도 (몬스터 3,240 / 10,000)', /해금 조건/.test(d1) && /몬스터 10,000마리/.test(d1) && /몬스터 3,240 \/ 10,000/.test(d1) && !/이 친구로 시작/.test(d1), d1.replace(/\n/g, ' · '));
    await P1.screenshot({ path: `${OUT}t55e_locked.png` });

    // ══ ③ 실제로 셈: 스킬 ══
    await send(P1, 'chooseClass', { cls: 'warrior' }); await sleep(400);
    const sk0 = (await ach(P1))?.skills ?? 0;
    await dbg(P1, { action: 'god' });
    for (let i = 0; i < 3; i++) { await dbg(P1, { action: 'skillReset' }); await send(P1, 'skill', { ax: 1, ay: 0 }); await sleep(350); }
    await dbg(P1, { action: 'achAdd', stat: 'skills', n: 0 }); // 모아 둔 수를 바로 저장
    const sk1 = await waitFor(async () => { const a = await ach(P1); return a && a.skills > sk0 ? a.skills : 0; });
    check('스킬을 쓰면 서버 기록이 늘어남', sk1 >= sk0 + 1, `${sk0} → ${sk1}`);

    // ══ ⑤ 게임 중 해금 → 64단계: 짧은 한 줄만 (큰 연출은 다음 직업 고르기 화면에서) ══
    await dbg(P1, { action: 'achAdd', stat: 'skills', n: 100 });
    const u1 = await waitFor(async () => (await bits(P1)) & 2);
    await sleep(500);
    const mid = await P1.evaluate(() => ({ toast: document.body.innerText, line: window.__unlockLine || 0, reveal: !!document.getElementById('hidden-reveal'), modal: !document.getElementById('class-modal').hidden, pending: localStorage.getItem('coop-survival.pendingReveal.v1') || '', card: !!document.querySelector('#class-cards .class-card:not(.locked)[data-cls="boxcat"]') }));
    check('스킬 100번 → 상자 고양이 해금 (서버)', !!u1 && (await P1.evaluate(() => window.__unl.map(u => u.cls))).includes('boxcat'));
    check('판 도중: "🎉 새 친구가 해금됐어요!" 한 줄만 · 큰 연출·직업 창 없음', /새 친구가 해금됐어요/.test(mid.toast) && mid.line === 1 && !mid.reveal && !mid.modal, JSON.stringify({ ...mid, toast: undefined }));
    check('직업 칸은 조용히 열림 · 큰 연출은 다음으로 미룸 (브라우저에 기억)', mid.card && /boxcat/.test(mid.pending), mid.pending);
    const code1 = await P1.evaluate(() => window.__game.room.roomId);

    // 같은 방 다른 사람은 여전히 잠김 (사람마다)
    const P2 = await open(browser, '둘', 'achTester0002', code1);
    check('같은 방 다른 사람: 상자 고양이는 여전히 "?"', (await bits(P2)) === 0 && await P2.evaluate(() => !!document.querySelector('.class-card.locked[data-cls="boxcat"]')));
    await P2.context().close();

    // 64단계: 다음에 직업 고르기 화면을 열면 큰 연출 한 번 (같은 브라우저)
    await P1.goto(`http://localhost:${PORT}/?debug=1&quick=1`);
    await P1.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
    const seen = await P1.waitForFunction(() => !!document.getElementById('hidden-reveal'), null, { timeout: 6000 }).then(() => true).catch(() => false);
    const left = await P1.evaluate(() => localStorage.getItem('coop-survival.pendingReveal.v1'));
    check('다음 직업 고르기 화면에서 큰 축하 연출 한 번 · 기억 지움', seen && !left, JSON.stringify({ seen, left }));
    await P1.screenshot({ path: `${OUT}t64_reveal_next.png` });

    // ══ ④ 해금 연출 (선택 화면에서) · 영구 ══
    await P1.context().close();
    await sleep(800);
    const P3 = await open(browser, '하나', 'achTester0001'); // 새 방 · 같은 사람
    const code3 = await P3.evaluate(() => window.__game.room.roomId);
    check('새 방에 같은 사람으로: 상자 고양이 해금 그대로 · 기록도 그대로', code3 !== code1 && ((await bits(P3)) & 2) !== 0 && (await ach(P3))?.kills === 3240 && await P3.evaluate(() => !!document.querySelector('#class-cards .class-card:not(.locked)[data-cls="boxcat"]')), JSON.stringify({ code1, code3, a: await ach(P3) }));
    await dbg(P3, { action: 'achAdd', stat: 'kills', n: 10000 - 3240 });
    const u3 = await waitFor(async () => (await bits(P3)) & 1);
    await sleep(1500);
    const rv = await P3.evaluate(() => ({ root: !!document.getElementById('hidden-reveal'), txt: document.getElementById('hidden-reveal')?.innerText || '' }));
    check('몬스터 10,000 → 달토끼 해금 연출 ("업적 달성")', !!u3 && rv.root && /업적 달성/.test(rv.txt), JSON.stringify(rv).slice(0, 200));
    await P3.screenshot({ path: `${OUT}t55e_reveal.png` });
    await sleep(5000);
    await P3.click('#class-cards .class-card[data-cls="moonbunny"]'); await E2E.confirmPick(P3); await sleep(600);
    check('해금 뒤 달토끼로 시작', (await cls(P3)) === 'moonbunny');
    await P3.context().close();

    // 서버 재시작 없이 다른 기기(같은 사람 id)에서도 — 서버 저장소 파일 확인
    const dir = path.join(E2E.outDir(`saves_${PORT}`), 'endless');
    const f = path.join(dir, 'ach-achTester0001.json');
    const saved = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null;
    check('서버 저장소에 사람 id 로 기록 (해금 · 수)', saved && saved.unlocked.includes('box') && saved.unlocked.includes('moon') && saved.kills >= 10000 && saved.skills >= 101, JSON.stringify(saved));

    // 이어하기 저장에 방 해금 기록 없음
    await dbg(await open(browser, '셋', 'achTester0003'), { action: 'saveNow' });
    await sleep(1200);
    const saves = fs.readdirSync(E2E.outDir(`saves_${PORT}`)).filter(n => n.endsWith('.save.json'));
    const zlib = require('zlib');
    const any = saves.map(n => { const t = fs.readFileSync(path.join(E2E.outDir(`saves_${PORT}`), n), 'utf8'); return t.startsWith('z1:') ? zlib.inflateRawSync(Buffer.from(t.slice(3), 'base64')).toString('utf8') : t; });
    check('이어하기 저장: 방 해금 기록(hidden*) 없음', any.length > 0 && any.every(t => !/"hidden[234]"\s*:/.test(t)), `${any.length}개`);

    check('페이지 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  } catch (e) {
    fails++;
    console.log('❌ 예외', e.stack || e);
  } finally {
    await browser.close();
  }
  console.log(`fails=${fails}`);
  process.exit(fails ? 1 : 0);
})();
