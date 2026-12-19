// 22단계 3부: 생존 모드 악몽 전용 꼬마용 마을 — 다른 난이도에는 없음 · 12시 · 세기(날짜) · 밤 부대 · 무한 부활 · 촌장 집 → 이틀 조용 → 다시 · 저장
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3152), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('s25');
const SAVES = OUT + 'saves_c';
fs.mkdirSync(OUT, { recursive: true });
fs.rmSync(SAVES, { recursive: true, force: true });
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const clean = async (p) => { for (let i = 0; i < 12; i++) { const c = await p.$('#perk-later'); if (c && await c.isVisible()) { await c.click(); await sleep(150); } else break; } await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); }); await sleep(200); };
const inGame = (p) => p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
const hook = (p) => p.evaluate(() => {
  const r = window.__game.room; window.__ev = { sur: [], raid: [], err: [], notice: [], ri: null };
  r.onMessage('rivalSurrender', (e) => window.__ev.sur.push(e)); r.onMessage('rivalRaid', (e) => window.__ev.raid.push(e));
  r.onMessage('buildError', (e) => window.__ev.err.push(e.reason)); r.onMessage('notice', (e) => window.__ev.notice.push(e.text));
  r.onMessage('rivalInfo', (e) => (window.__ev.ri = e)); window.__ev.rev = []; r.onMessage('rivalRevive', (e) => window.__ev.rev.push(e));
});
const info = async (p) => { await p.evaluate(() => (window.__ev.ri = null)); await dbg(p, { action: 'rivalInfo' }); await p.waitForFunction(() => window.__ev.ri, null, { timeout: 5000 }); return p.evaluate(() => window.__ev.ri); };
const rivals = (p) => p.evaluate(() => { const out = {}; window.__game.room.state.rivals.forEach((r, k) => (out[k] = { x: r.x, y: r.y, mult10: r.mult10, surrendered: r.surrendered, built: r.built, relation: r.relation })); return out; });
const team = (p) => p.evaluate(() => { const out = []; window.__game.room.state.monsters.forEach((m, id) => { if (m.team > 0) out.push({ id, kind: m.kind, x: m.x, y: m.y, hp: m.hp, maxHp: m.maxHp, look: m.look, lv: m.lv }); }); return out; });

(async () => {
  const server = spawn('node', ['server/dist/server/src/index.js'], { cwd: E2E.ROOT, env: { ...process.env, DEBUG_COMMANDS: '1', DAY_SECONDS: '900', NIGHT_SECONDS: '600', PORT: String(PORT), SAVE_DIR: SAVES }, stdio: ['ignore', 'ignore', 'inherit'] });
  for (let i = 0; i < 50; i++) { try { await fetch(BASE + 'health'); break; } catch { await sleep(200); } }
  const browser = await chromium.launch();
  const errors = [];
  const open = async (url, ls) => {
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
    const p = await ctx.newPage(); p.on('pageerror', e => errors.push(e.message));
    await p.addInitScript((ls) => { localStorage.setItem('coop-survival.tutorialDone', '1'); if (ls) for (const [k, v] of Object.entries(ls)) localStorage.setItem(k, v); }, ls);
    await p.goto(BASE + url); await inGame(p); await hook(p);
    return { ctx, p };
  };
  try {
    // 다른 난이도에는 없음
    for (const d of ['easy', 'hard']) {
      const { ctx, p } = await open(`?debug=1&quick=1&diff=${d}`);
      await sleep(800);
      const n = await p.evaluate(() => window.__game.room.state.rivals.size);
      const m = (await team(p)).length;
      check(`생존 ${d}: AI 마을 없음`, n === 0 && m === 0, `${n} / ${m}`);
      await ctx.close();
    }

    let { ctx, p: A } = await open('?debug=1&quick=1&diff=nightmare');
    await send(A, 'chooseClass', { cls: 'warrior' }); await sleep(500);
    await dbg(A, { action: 'god' }); await clean(A);
    const code = await A.evaluate(() => window.__game.room.roomId);
    let rs = await rivals(A);
    const W = await A.evaluate(() => window.__game.room.state.mapWidth);
    const D = rs.dragon;
    check('악몽: 꼬마용 마을 1곳 (12시 = 위쪽 가운데)', Object.keys(rs).length === 1 && D && Math.abs(D.x - W / 2) < 40 && D.y === 13 * 32, JSON.stringify(rs));
    check('1일차 세기 ×2 · 적', D.mult10 === 20 && D.relation === 'enemy');
    await sleep(1500);
    let tm = await team(A);
    const res = tm.filter(m => m.kind === 'rv_ai');
    check('늘 실제로 움직임 (멀리 있어도) · AI 플레이어 4명', tm.some(m => m.kind === 'rv_hall') && res.length === 4, `건물 ${tm.length - res.length} · AI ${res.map(r => r.look + ' Lv' + r.lv).join(',')}`);
    /* 64단계: 직업별 체력이 바뀌어 기대값은 데이터(aiStats)에서 */
    const aiHp = (look) => require(E2E.ROOT + '/server/dist/shared/src/data/rivals.js').aiStats(look, 1, [], 2).hp;
    check(`1일차 체력 (×2, Lv1): 전사 ${aiHp('warrior')} · 건축가 ${aiHp('builder')} · 사냥꾼 ${aiHp('hunter')}`, res.every(r => Math.abs(r.maxHp - aiHp(r.look)) <= 1), res.map(r => r.look + ':' + r.maxHp + '/' + aiHp(r.look)).join(','));
    const red = await A.evaluate((id) => { const v = window.__game.game.scene.getScene('game').monsters.get(id); return v ? { label: v.aiLabel?.text, color: v.aiLabel?.style.color } : null; }, res[0].id);
    check('생존 악몽 AI 팀은 빨강 이름표', red && red.color === '#e84a4a' && red.label.startsWith('AI '), JSON.stringify(red));
    const nodes = await A.evaluate(([x, y]) => { let n = 0; window.__game.room.state.resources.forEach((r) => { if (Math.abs(r.x - x) < 12 * 32 && Math.abs(r.y - y) < 12 * 32) n++; }); return n; }, [D.x, D.y]);
    check('마을 자리의 나무·돌은 치움', nodes === 0, `${nodes}`);
    // 마을 땅에는 못 지음
    await dbg(A, { action: 'give', res: { wood: 300, stone: 300 } });
    await dbg(A, { action: 'tp', x: D.x, y: D.y + 14 * 32 }); await sleep(400);
    await send(A, 'build', { kind: 'wood_wall', tx: Math.floor(D.x / 32) + 2, ty: Math.floor(D.y / 32) + 10 }); await sleep(500);
    const err = await A.evaluate(() => window.__ev.err);
    // 36단계: AI 마을 땅에도 지을 수 있음 (AI 건물 바로 위·바로 옆 1칸만 막음)
    check('꼬마용 마을 땅에도 지을 수 있음 (36단계, 건물 옆 1칸만 막음)', !err.some(e => e.includes('꼬마용 마을')), JSON.stringify(err));
    const hall = tm.find(m => m.kind === 'rv_hall');
    await A.evaluate(() => { window.__ev.err = []; });
    await send(A, 'build', { kind: 'wood_wall', tx: Math.floor(hall.x / 32), ty: Math.floor(hall.y / 32) + 1 }); await sleep(500);
    const err2 = await A.evaluate(() => window.__ev.err);
    check('꼬마용 마을 건물 바로 옆에는 못 지음', err2.some(e => e.includes('바로 옆')), JSON.stringify(err2));

    // 날짜가 지날수록 세짐 (7일차 ×8)
    await dbg(A, { action: 'setDay', day: 4 }); await sleep(2600);
    rs = await rivals(A);
    check('4일차 세기 ×5', rs.dragon.mult10 === 50, `${rs.dragon.mult10 / 10}`);
    await dbg(A, { action: 'setDay', day: 7 }); await sleep(2600);
    rs = await rivals(A);
    tm = await team(A);
    check('7일차 세기 ×8 (AI 체력 ×4 이상)', rs.dragon.mult10 === 80 && tm.filter(m => m.kind === 'rv_ai').every(r => r.maxHp >= (r.look === 'warrior' ? 660 : 360)), `${rs.dragon.mult10 / 10} / ${tm.filter(m => m.kind === 'rv_ai').map(r => r.maxHp).join(',')}`);
    // 낮에 기지를 지음 (빨리 감기)
    const b0 = (await info(A))[0].built;
    await dbg(A, { action: 'rivalGrow', ms: 20 * 60_000 }); await sleep(800);
    const ri = (await info(A))[0];
    tm = await team(A);
    check('기지가 자라고 업그레이드', ri.built > b0 + 10 && ri.level >= 2 && tm.filter(m => m.kind !== 'rv_ai').length === ri.built - ri.destroyed, `built ${b0} → ${ri.built}, lv ${ri.level}`);
    await dbg(A, { action: 'tp', x: D.x, y: D.y + 12 * 32 }); await sleep(1500); await clean(A);
    await A.screenshot({ path: OUT + 'survival_dragon_base.png' });

    // 27단계부터 AI 습격 없음: 낮이 지나가도 경고·부대 없음
    await dbg(A, { action: 'tp', x: W / 2, y: W / 2 }); await sleep(400);
    const dur = await A.evaluate(() => window.__game.room.state.phaseDuration);
    await dbg(A, { action: 'skipPhase', ms: Math.round(dur * 0.6) }); await sleep(1200);
    await dbg(A, { action: 'rivalRaid', key: 'dragon' }); await sleep(1200);
    let ev = await A.evaluate(() => window.__ev);
    const tm2 = await team(A);
    check('낮: 꼬마용 AI 팀 습격 없음 (27단계)', ev.raid.length === 0 && !tm2.some(m => m.kind === 'rv_ai' && m.y > D.y + 500), `${JSON.stringify(ev.raid)} / 아래로 온 AI ${tm2.filter(m => m.kind === 'rv_ai' && m.y > D.y + 500).length}`);
    // 무한 부활: 하나 쓰러뜨리면 15초 뒤 촌장 집에서 다시
    const one = tm2.filter(m => m.kind === 'rv_ai').sort((a, b) => b.y - a.y)[0];
    const cnt = (l) => l.filter(m => m.kind === 'rv_ai').length;
    const c0 = cnt(tm2);
    // 능력 "살랑 피하기"로 피할 수 있으니 쓰러질 때까지
    for (let i = 0; i < 8 && (await team(A)).some(m => m.id === one.id); i++) { await dbg(A, { action: 'nuke', amount: 9999999, id: one.id }); await sleep(300); }
    await sleep(500);
    const c1 = cnt(await team(A));
    await sleep(16000);
    const tm3 = await team(A);
    const c2 = cnt(tm3);
    check('쓰러진 AI 는 본부에서 다시 나옴 (무한 부활)', c1 === c0 - 1 && c2 >= c0, `${c0} → ${c1} → ${c2}`);
    // 밤이 되면 부대는 돌아감
    await dbg(A, { action: 'skipPhase' }); await sleep(1000);
    const raid0 = (await info(A))[0].raiders;
    await sleep(16000);
    const far = (await team(A)).filter(m => m.kind === 'rv_ai' && Math.hypot(m.x - D.x, m.y - D.y) > 700).length;
    check('밤: AI 팀은 걸어서 집으로 돌아감', raid0 === 0 && far === 0, `습격 ${raid0} · 먼 곳 ${far}`);

    // 저장 → 이어하기
    const before = (await info(A))[0];
    const ls = await A.evaluate(() => Object.fromEntries(Object.keys(localStorage).map(k => [k, localStorage.getItem(k)])));
    await send(A, 'saveAndExit', {}); await sleep(2500);
    await ctx.close(); await sleep(1500);
    ({ ctx, p: A } = await open(`?room=${code}&debug=1&quick=1`, ls));
    await sleep(1500);
    const after = (await info(A))[0];
    check('이어하기: 꼬마용 마을 그대로', after && after.key === 'dragon' && after.built === before.built && after.level === before.level, `${before.built}/${before.level} → ${after?.built}/${after?.level}`);
    const lvs = (i) => i.members.map(mb => `${mb.cls}${mb.level}/${mb.perks}`).join(',');
    check('이어하기: AI 레벨·능력 그대로', lvs(after) === lvs(before) && before.members.every(mb => mb.level > 1), `${lvs(before)} → ${lvs(after)}`);
    await dbg(A, { action: 'god' }); await clean(A);

    // 촌장 집 → 큰 보상 + 이틀 조용 → 처음부터 다시
    const day = await A.evaluate(() => window.__game.room.state.day);
    const hall2 = (await team(A)).find(m => m.kind === 'rv_hall');
    const s0 = await A.evaluate(() => ({ wood: window.__game.room.state.wood, gold: window.__game.room.state.gold }));
    await dbg(A, { action: 'nuke', amount: 99999999, id: hall2.id }); await sleep(1000);
    ev = await A.evaluate(() => window.__ev);
    const s1 = await A.evaluate(() => ({ wood: window.__game.room.state.wood, gold: window.__game.room.state.gold }));
    rs = await rivals(A);
    check('촌장 집을 부수면 큰 보상', ev.sur.length === 1 && ev.sur[0].quietDays === 2 && s1.wood - s0.wood === 200 && s1.gold - s0.gold === 15, JSON.stringify(ev.sur[0]));
    check('조용해짐 (기지·AI 없음 · 무너진 촌장 집)', rs.dragon.surrendered && (await team(A)).length === 0);
    await dbg(A, { action: 'tp', x: D.x, y: D.y + 8 * 32 }); await sleep(1500); await clean(A);
    await A.screenshot({ path: OUT + 'survival_dragon_ruined.png' });
    await dbg(A, { action: 'setDay', day: day + 1 }); await sleep(800);
    check('다음 날도 조용', (await rivals(A)).dragon.surrendered);
    await dbg(A, { action: 'setDay', day: day + 2 }); await sleep(1500);
    rs = await rivals(A);
    const ri2 = (await info(A))[0];
    tm = await team(A);
    ev = await A.evaluate(() => window.__ev);
    check('이틀 뒤 처음부터 다시 짓기 시작 (없앨 수 없음)', !rs.dragon.surrendered && ri2.built <= 3 && tm.some(m => m.kind === 'rv_hall') && ev.rev.length === 1, `built ${ri2.built} · ${tm.length}`);
    check('AI 팀은 레벨 1부터 4명 다시', ri2.members.every(mb => mb.level === 1 && mb.perks === 0) && tm.filter(m => m.kind === 'rv_ai').length === 4, lvs(ri2));

    check('페이지 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  } catch (e) {
    fails++; console.log('❌ 예외', e);
  } finally {
    await browser.close();
    server.kill();
    console.log(fails === 0 ? 'ALL PASS' : `FAILS: ${fails}`);
    process.exit(fails ? 1 : 0);
  }
})();
