// 64단계 ⑥: 직업 2개 (주 직업 + 보조 직업)
//   - 직업 고르기 화면: 보조 직업 줄에서 고르고 → 주 직업 카드 → [▶ 시작] (68단계)
//   - 혼자일 때만 [직업 바꾸기] (70단계: 쿨타임 5초 · 혼자 시작해 보조 직업을 고른 사람은 사람이 들어와도 계속 · 싸우는 중이면 3초 동안 바꾸는 동작)
//   - 체력 비율 유지 · 스킬 쿨타임은 직업마다 따로
//   - 사람이 2명 이상이면 주 직업만 · 버튼 안 보임 · 다시 혼자가 되면 다시 씀
//   - 이어하기 저장도 두 직업을 기억
//   - 운영자 [나] 탭: 보조 직업 정하기 · 바로 바꾸기 · 바꾸기 쿨타임 0
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const fs = require('fs');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3642), OUT = E2E.outDir('t64b');
const KEY = 'k' + require('crypto').randomBytes(12).toString('hex');
const C = require(E2E.ROOT + '/server/dist/shared/src/data/classes.js');
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const errors = [];
const me = (p) => p.evaluate(() => { const r = window.__game.room; const m = r.state.players.get(r.sessionId); return { cls: m.cls, cls2: m.cls2, onSub: m.onSub, swapping: m.swapping, hp: m.hp, maxHp: m.maxHp, picking: m.picking, subKeep: m.subKeep, x: m.x, y: m.y }; });
const ev = (p, k) => p.evaluate((k) => window.__ev[k] || [], k);
const swapBtn = (p) => p.evaluate(() => { const b = document.getElementById('btn-swap-class'); if (!b) return null; const r = b.getBoundingClientRect(); return { hidden: b.hidden, shown: !b.hidden && r.width > 0, icon: b.querySelector('.icon')?.textContent, cd: b.querySelector('.cd-text')?.textContent, title: b.title }; });

async function open(ctx, name, url) {
  const p = await ctx.newPage();
  p.on('pageerror', e => errors.push(`${name}: ${e.message}`));
  await p.goto(url);
  await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
  await p.evaluate(() => {
    window.__ev = {};
    const r = window.__game.room;
    for (const t of ['skill', 'skillError', 'swapError', 'swapStart', 'classSwapped', 'adminResult']) { window.__ev[t] = []; r.onMessage(t, (e) => window.__ev[t].push(e)); }
  });
  return p;
}
async function newCtx(browser, name) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 } });
  await ctx.addInitScript((name) => {
    localStorage.setItem('coop-survival.tutorialDone', '1');
    localStorage.setItem('coop-survival.name', name);
  }, name);
  return ctx;
}
const skipModals = (p) => p.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); });

(async () => {
  check('데이터: 쿨타임 5초 · 싸우는 중 3초', C.CLASS_SWAP.cooldownMs === 5000 && C.CLASS_SWAP.channelMs === 3000);
  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1', DAY_SECONDS: '1500', NIGHT_SECONDS: '900', ADMIN_KEY: KEY });
  const browser = await chromium.launch();
  const URL = `http://localhost:${PORT}/?debug=1&quick=1`;
  try {
    const ctxA = await newCtx(browser, '두직업');
    let A = await open(ctxA, 'A', URL);
    // ── 직업 고르기: 보조 직업 줄
    const row = await A.evaluate(() => { const r = document.getElementById('class-sub'); return r ? [...r.querySelectorAll('button')].map(b => b.dataset.sub) : null; });
    check('직업 고르기 화면에 보조 직업 줄 (없음 + 직업들)', !!row && row[0] === '' && row.includes('hunter') && row.includes('warrior'), JSON.stringify(row));
    await A.click('#class-sub button[data-sub="hunter"]');
    await A.screenshot({ path: OUT + 'picker_sub.png' });
    await A.click('#class-cards .class-card[data-cls="warrior"]');
    await E2E.confirmPick(A);
    await sleep(800); await skipModals(A);
    await dbg(A, { action: 'bots', on: false });
    await dbg(A, { action: 'nuke' }); await sleep(300);
    let a = await me(A);
    check('주 직업 전사 · 보조 직업 사냥꾼 (혼자 골랐음 → subKeep)', a.cls === 'warrior' && a.cls2 === 'hunter' && !a.onSub && !a.picking && a.subKeep, JSON.stringify(a));
    let sb = await swapBtn(A);
    check('혼자: [직업 바꾸기] 버튼 보임 (보조 직업 아이콘)', sb?.shown && sb.icon === C.CLASSES.hunter.icon, JSON.stringify(sb));
    await A.screenshot({ path: OUT + 'swap_button.png' });

    // ── 스킬 쿨타임 따로: 전사 Q 쓰고 바꿈
    await send(A, 'skill', { ax: 1, ay: 0 }); await sleep(300);
    const sid = await A.evaluate(() => window.__game.room.sessionId);
    const q1 = (list) => list.filter(e => e.id === sid && (e.slot ?? 1) === 1);
    const wq = q1(await ev(A, 'skill')).length;
    // 체력 절반쯤
    await dbg(A, { action: 'hurt', amount: 60 }); await sleep(300);
    a = await me(A);
    const ratio0 = a.hp / a.maxHp;
    await A.click('#btn-swap-class'); await sleep(600);
    let b = await me(A);
    const sw1 = (await ev(A, 'classSwapped')).length;
    check('싸우지 않을 때: 바로 사냥꾼으로', b.cls === 'hunter' && b.cls2 === 'warrior' && b.onSub && sw1 === 1, JSON.stringify(b));
    check('체력 비율 유지', Math.abs(b.hp / b.maxHp - ratio0) < 0.02 && b.maxHp === 100 + C.CLASSES.hunter.hpBonus, `${a.hp}/${a.maxHp} → ${b.hp}/${b.maxHp}`);
    await send(A, 'skill', { ax: 1, ay: 0 }); await sleep(300);
    const hq = q1(await ev(A, 'skill'));
    check('스킬 쿨타임 직업마다 따로: 사냥꾼 Q 는 바로 씀', wq >= 1 && hq.length === wq + 1 && hq[hq.length - 1].skill === C.CLASSES.hunter.skill.id, JSON.stringify(hq.map(e => e.skill)));
    sb = await swapBtn(A);
    check('바꾼 뒤 버튼: 전사 아이콘 · 쿨타임 숫자', sb?.shown && sb.icon === C.CLASSES.warrior.icon && /^\d+$/.test(sb.cd || ''), JSON.stringify(sb));
    // 쿨타임 5초
    await send(A, 'swapClass', {}); await sleep(300);
    const se = await ev(A, 'swapError');
    check('쿨타임 5초 동안은 못 바꿈', se.length >= 1 && /초 뒤/.test(se[se.length - 1].reason) && (await me(A)).cls === 'hunter', JSON.stringify(se));

    // ── 운영자: 쿨타임 0 → 싸우는 중 바꾸기 (3초)
    await send(A, 'adminLogin', { key: KEY }); await sleep(400);
    await send(A, 'admin', { op: 'swapCd' }); await sleep(300);
    check('운영자 [직업 바꾸기 쿨타임 0]', (await ev(A, 'adminResult')).some(e => e.op === 'swapCd' && e.ok));
    await dbg(A, { action: 'god', on: true });
    await dbg(A, { action: 'spawn', kind: 'slime', dx: 120, dy: 0 }); await sleep(400);
    await send(A, 'swapClass', {}); await sleep(500);
    const mid = await me(A);
    const st = await ev(A, 'swapStart');
    check('싸우는 중(가까이 몬스터): 3초 동안 바꾸는 동작', st.length === 1 && st[0].ms === 3000 && mid.swapping && mid.cls === 'hunter', JSON.stringify({ st, mid }));
    sb = await swapBtn(A);
    check('바꾸는 동안 버튼에 남은 초', /^\d$/.test(sb?.cd || '') || sb?.cd === '…', JSON.stringify(sb));
    await A.screenshot({ path: OUT + 'swapping.png' });
    await sleep(3000);
    b = await me(A);
    check('3초 뒤 전사로 돌아옴 (주 직업)', b.cls === 'warrior' && b.cls2 === 'hunter' && !b.onSub && !b.swapping, JSON.stringify(b));
    // 전사 Q 는 아직 쿨타임 (따로 기억)
    const ne = (await ev(A, 'skillError')).length;
    await send(A, 'skill', { ax: 1, ay: 0 }); await sleep(300);
    const qe = (await ev(A, 'skillError')).slice(ne);
    const wqCd = C.CLASSES.warrior.skill.cooldownMs;
    check(`전사 Q 쿨타임은 그대로 남아 있음 (${wqCd / 1000}초)`, wqCd > 6000 ? qe.length >= 1 : true, JSON.stringify(qe));
    await dbg(A, { action: 'nuke' }); await dbg(A, { action: 'god', on: true }); await sleep(300);

    // ── 운영자: 보조 직업 정하기 · 바로 바꾸기
    await send(A, 'admin', { op: 'setSub', cls: 'builder' }); await sleep(300);
    b = await me(A);
    check('운영자 [보조 직업 정하기] 건축가', b.cls2 === 'builder' && b.cls === 'warrior', JSON.stringify(b));
    await send(A, 'admin', { op: 'swapNow' }); await sleep(400);
    b = await me(A);
    check('운영자 [주↔보조 바로 바꾸기]', b.cls === 'builder' && b.cls2 === 'warrior' && b.onSub, JSON.stringify(b));
    await send(A, 'admin', { op: 'swapNow' }); await sleep(400);
    b = await me(A);
    check('다시 바꾸면 주 직업 전사', b.cls === 'warrior' && b.cls2 === 'builder' && !b.onSub, JSON.stringify(b));
    await send(A, 'admin', { op: 'setSub', cls: 'hunter' }); await sleep(300);
    // 보조로 바꿔 둔 채로 둘째 사람이 들어옴
    await send(A, 'admin', { op: 'swapNow' }); await sleep(400);
    check('(보조 사냥꾼으로 바꿔 둠)', (await me(A)).cls === 'hunter');

    // ── 사람이 2명: 주 직업만 · 버튼 안 보임
    const code = await A.evaluate(() => window.__game.room.roomId);
    const ctxB = await newCtx(browser, '친구');
    const B = await open(ctxB, 'B', `${URL}&room=${code}`);
    await send(B, 'chooseClass', { cls: 'gatherer', cls2: 'unicorn' }); await sleep(800); await skipModals(B);
    a = await me(A);
    let forced = (await ev(A, 'classSwapped')).filter(e => e.forced);
    check('70단계: 혼자 시작해 보조 직업을 고른 A 는 둘이 되어도 보조(사냥꾼) 그대로', a.cls === 'hunter' && a.onSub && a.subKeep && forced.length === 0, JSON.stringify(a));
    await A.bringToFront(); await sleep(500);
    sb = await swapBtn(A);
    await B.bringToFront(); await sleep(500);
    const sbB = await swapBtn(B);
    const b0 = await me(B);
    check('둘일 때: A 는 [직업 바꾸기] 보임 · 여럿일 때 들어온 B 는 안 보임', sb?.shown && sbB && !sbB.shown && !b0.subKeep, JSON.stringify([sb, sbB, b0.subKeep]));
    await dbg(A, { action: 'nuke' }); await send(A, 'admin', { op: 'swapCd' }); await sleep(200);
    await send(A, 'swapClass', {});
    await A.waitForFunction(() => { const r = window.__game.room; const m = r.state.players.get(r.sessionId); return m.cls === 'warrior' && !m.swapping; }, null, { timeout: 5000 }).catch(() => {});
    a = await me(A);
    check('둘일 때도 A 는 계속 바꿈 (사냥꾼 → 전사)', a.cls === 'warrior' && !a.onSub, JSON.stringify(a));
    await send(B, 'swapClass', {}); await sleep(300);
    const seB = await ev(B, 'swapError');
    check('B 는 바꾸려 하면 거절', seB.length >= 1 && /여럿/.test(seB[0].reason) && (await me(B)).cls === 'gatherer', JSON.stringify(seB));
    // 운영자 [여럿이어도 계속 직업 바꾸기] 끄기 → 보조로 쓰던 중이면 주 직업으로
    await send(A, 'admin', { op: 'swapNow' }); await sleep(300);
    await send(A, 'admin', { op: 'subKeep' }); await sleep(600);
    a = await me(A);
    forced = (await ev(A, 'classSwapped')).filter(e => e.forced);
    check('운영자 [여럿이어도 계속 바꾸기] 끄면 주 직업(전사)으로 돌아감', a.cls === 'warrior' && a.cls2 === 'hunter' && !a.onSub && !a.subKeep && forced.length >= 1, JSON.stringify(a));
    await A.bringToFront(); await sleep(500);
    sb = await swapBtn(A);
    check('끈 뒤 A 도 버튼 안 보임', sb && !sb.shown, JSON.stringify(sb));
    await send(A, 'admin', { op: 'subKeep' }); await sleep(300);
    check('다시 켜기', (await me(A)).subKeep);
    await A.screenshot({ path: OUT + 'two_players.png' });
    // B 가 나가면 다시 혼자
    await B.evaluate(() => window.__game.room.leave()).catch(() => {});
    await B.close(); await ctxB.close();
    const n1 = await A.waitForFunction(() => window.__game.room.state.players.size === 1, null, { timeout: 10000 }).then(() => 1, () => A.evaluate(() => window.__game.room.state.players.size));
    check('B 가 나가면 A 혼자', n1 === 1, `${n1}`);
    await A.bringToFront(); await sleep(800);
    sb = await swapBtn(A);
    await A.waitForFunction(() => { const b = document.getElementById('btn-swap-class'); return b && !b.hidden; }, null, { timeout: 6000 }).catch(() => {});
    sb = await swapBtn(A);
    check('다시 혼자가 되면 버튼이 다시 보임', sb?.shown, JSON.stringify(sb));

    // ── 이어하기 저장: 보조로 바꿔 둔 채로 저장 → 주 직업 · 보조 직업 그대로
    await send(A, 'admin', { op: 'swapNow' }); await sleep(400);
    { const m2 = await me(A); check('(보조 사냥꾼으로 바꿔 둠)', m2.cls === 'hunter', JSON.stringify({ m2, ar: (await ev(A, 'adminResult')).slice(-2), sw: (await ev(A, 'classSwapped')).slice(-2), n: await A.evaluate(() => [...window.__game.room.state.players.values()].map(p => p.name)) })); }
    await dbg(A, { action: 'saveNow' }); await sleep(800);
    const dir = E2E.outDir(`saves_${PORT}`);
    const files = fs.readdirSync(dir).filter(f => f.endsWith('.save.json'));
    let saved = null;
    for (const f of files) { const raw = fs.readFileSync(dir + f, 'utf8'); const j = JSON.parse(raw.startsWith('z1:') ? require('zlib').inflateRawSync(Buffer.from(raw.slice(3), 'base64')).toString('utf8') : raw); const pl = (j.players || []).find(p => p.name === '두직업'); if (pl) saved = pl; }
    check('저장 파일: 주 직업 전사 · 보조 직업 사냥꾼 · 계속 바꾸기', saved && saved.cls === 'warrior' && saved.cls2 === 'hunter' && saved.subKeep === true, JSON.stringify(saved && { cls: saved.cls, cls2: saved.cls2, files }));
    await A.close(); await sleep(2500);
    A = await open(ctxA, 'A2', `${URL}&room=${code}`);
    await sleep(800); await skipModals(A);
    a = await me(A);
    check('이어하기: 주 직업 전사 · 보조 사냥꾼으로 되살아남', a.cls === 'warrior' && a.cls2 === 'hunter' && !a.onSub && !a.picking && a.subKeep, JSON.stringify(a));
    sb = await swapBtn(A);
    check('이어하기 뒤에도 [직업 바꾸기] 보임', sb?.shown, JSON.stringify(sb));
    check('페이지 오류 없음', errors.length === 0, errors.join(' | '));
  } catch (e) {
    fails++; console.log('❌ 예외', e.stack || e);
  } finally {
    await browser.close();
  }
  console.log(fails ? `❌ ${fails}개 실패` : '✅ 모두 통과');
  process.exit(fails ? 1 : 0);
})();
