// 38단계 4: 🦄 유니콘 — 개인 봇(자기가 산 봇) + 팀 봇. 혼자 유니콘 봇 3 → 6대.
//   팀 봇 수 = min(모든 사람이 산 봇 합(유니콘 포함), 4 - 사람 수) · 개인 봇은 주인 이름표 · 전투봇은 주인을 따라다님 · 방 전체 8대
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3381), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('s38');
const KEY = 'coop-survival.progress.v1';
const progress = (bots) => JSON.stringify({ version: 1, points: 0, levels: {}, totalEarned: 0, claimed: [], cosmetics: [], nameColor: '', petDeco: '', bots });
const BD = require(E2E.ROOT + '/server/dist/shared/src/data/bots.js');
const list = (p) => p.evaluate(() => { const o = []; window.__game.room.state.bots.list.forEach((b, id) => o.push({ id, role: b.role, owner: b.owner, name: b.name, x: b.x, y: b.y })); return o; });
const waitN = async (p, n, ms = 8000) => { const t0 = Date.now(); let b = []; while (Date.now() - t0 < ms) { b = await list(p); if (b.length === n) return b; await sleep(250); } return b; };
const inGame = (p) => p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const summary = (b) => { const m = {}; for (const x of b) { const k = x.owner ? 'own' : 'team'; m[k] = (m[k] || 0) + 1; } return `팀 ${m.team || 0} · 개인 ${m.own || 0} (${b.map(x => (x.owner ? '🦄' : '') + x.role).join(',')})`; };

(async () => {
  // ── 데이터 ──
  const P = BD.botPlan;
  const s = (r) => `팀 ${r.team} + 개인 ${r.personal.join('+') || 0} = ${r.total}`;
  check('혼자 유니콘 봇 3 → 개인 3 + 팀 3 = 6', P(3, 1, [3]).total === 6 && P(3, 1, [3]).team === 3, s(P(3, 1, [3])));
  check('혼자 다른 직업 봇 3 → 팀 3 (지금 규칙)', P(3, 1, []).total === 3, s(P(3, 1, [])));
  check('팀 봇 계산에 유니콘이 산 봇도 셈 (유니콘 3 + 전사 3, 2명 → 팀 2)', P(6, 2, [3]).team === 2 && P(6, 2, [3]).total === 5, s(P(6, 2, [3])));
  check('4명 · 유니콘 둘 → 팀 0 + 개인 3+3 = 6', P(6, 4, [3, 3]).total === 6, s(P(6, 4, [3, 3])));
  check('방 전체 상한 8 (개인 봇 먼저)', P(6, 2, [3, 3]).total === 8 && P(9, 3, [3, 3, 3]).total === 8 && P(9, 3, [3, 3, 3]).personal.join(',') === '3,3,2', `${s(P(6, 2, [3, 3]))} · ${s(P(9, 3, [3, 3, 3]))}`);
  check('상한은 데이터 파일에 그대로 8', BD.BOTS.roomMax === 8);
  check('개인 봇 이름표', BD.personalBotName('하늘') === '🦄 하늘의 봇');

  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1', DAY_SECONDS: '600' });
  const browser = await chromium.launch();
  const errors = [];
  const page = async (prog) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 } });
    const p = await ctx.newPage();
    p.on('pageerror', e => errors.push(e.message));
    await p.addInitScript(([k, v]) => { localStorage.setItem('coop-survival.tutorialDone', '1'); localStorage.setItem(k, v); }, [KEY, prog]);
    return { ctx, p };
  };
  try {
    // ── ① 혼자 유니콘 ──
    {
      const { ctx, p } = await page(progress(3));
      await p.goto(BASE + '?debug=1&quick=1'); await inGame(p);
      await send(p, 'chooseClass', { cls: 'unicorn' });
      let b = await waitN(p, 6);
      const me = await p.evaluate(() => { const r = window.__game.room; const pl = r.state.players.get(r.sessionId); return { id: r.sessionId, name: pl.name }; });
      const mine = b.filter(x => x.owner === me.id);
      check('혼자 유니콘 (봇 3) → 6대', b.length === 6, summary(b));
      check('개인 봇 3대: 주인 = 나, 이름표 "🦄 (내 이름)의 봇"', mine.length === 3 && mine.every(x => x.name === `🦄 ${me.name}의 봇`), mine.map(x => x.name).join(' / '));
      check('개인 봇 역할: 호위 · 화살 · 채집', mine.map(x => x.role).sort().join(',') === 'archer,gatherer,guard');
      const label = await p.evaluate((id) => { const g = window.__game.game.scene.getScene('game'); const v = g.botViews.get(id); const texts = []; v.container.each?.((c) => { if (c.text) texts.push(c.text); }); return texts.join('|'); }, mine[0].id);
      check('화면 이름표에도 주인 이름', label.includes(`${me.name}의 봇`), label);
      // 주인을 따라다님 (낮) — 본진에서 멀리 순간이동
      await send(p, 'debug', { action: 'god' });
      const base = await p.evaluate(() => { const r = window.__game.room; const pl = r.state.players.get(r.sessionId); return { x: pl.x, y: pl.y }; });
      const far = { x: base.x + 520, y: base.y };
      await send(p, 'debug', { action: 'tp', x: far.x, y: far.y });
      await sleep(9000);
      b = await list(p);
      const d = (x) => Math.round(Math.hypot(x.x - far.x, x.y - far.y));
      const fighters = b.filter(x => x.owner && (x.role === 'guard' || x.role === 'archer'));
      const workers = b.filter(x => x.role === 'builder' || x.role === 'gatherer');
      check('낮: 개인 호위·화살봇이 주인 곁으로 (150px 안)', fighters.length === 2 && fighters.every(x => d(x) < 150), fighters.map(x => `${x.role} ${d(x)}px`).join(' · '));
      check('건축·채집봇은 기지 쪽에서 일함 (주인 따라가지 않음)', workers.every(x => d(x) > 200), workers.map(x => `${x.owner ? '🦄' : ''}${x.role} ${d(x)}px`).join(' · '));
      await p.screenshot({ path: OUT + 'unicorn_solo.png' });
      // 밤에도 주인 곁
      await send(p, 'debug', { action: 'skipPhase' }); await sleep(500);
      const far2 = { x: base.x - 480, y: base.y + 120 };
      await send(p, 'debug', { action: 'tp', x: far2.x, y: far2.y });
      await sleep(9000);
      b = await list(p);
      const f2 = b.filter(x => x.owner && (x.role === 'guard' || x.role === 'archer'));
      const teamGuard = b.filter(x => !x.owner && x.role === 'guard');
      const d2 = (x) => Math.round(Math.hypot(x.x - far2.x, x.y - far2.y));
      check('밤: 개인 전투봇은 본진이 아니라 주인 곁', f2.every(x => d2(x) < 160), f2.map(x => `${x.role} ${d2(x)}px`).join(' · ') + ` / 팀 호위 ${teamGuard.map(d2).join(',')}px`);
      await ctx.close();
    }
    // ── ② 여럿 ──
    {
      const A = await page(progress(3));
      await A.p.goto(BASE + '?debug=1&quick=1'); await inGame(A.p);
      const code = await A.p.evaluate(() => window.__game.room.roomId);
      await send(A.p, 'chooseClass', { cls: 'unicorn' });
      const B = await page(progress(3));
      await B.p.goto(BASE + `?debug=1&quick=1&room=${code}`); await inGame(B.p);
      await send(B.p, 'chooseClass', { cls: 'warrior' });
      let b = await waitN(A.p, 5);
      check('2명 (유니콘 3 · 전사 3) → 팀 min(6, 2)=2 + 개인 3 = 5', b.length === 5, summary(b));
      const C = await page(progress(3));
      await C.p.goto(BASE + `?debug=1&quick=1&room=${code}`); await inGame(C.p);
      await send(C.p, 'chooseClass', { cls: 'unicorn' });
      b = await waitN(A.p, 7);
      const ids = await Promise.all([A, C].map(x => x.p.evaluate(() => window.__game.room.sessionId)));
      const per = ids.map(id => b.filter(x => x.owner === id).length);
      check('3명 · 유니콘 둘 → 팀 min(9, 1)=1 + 각자 3 = 7', b.length === 7 && per.join(',') === '3,3', `${summary(b)} · 주인별 ${per.join(',')}`);
      const D = await page(progress(3));
      await D.p.goto(BASE + `?debug=1&quick=1&room=${code}`); await inGame(D.p);
      await send(D.p, 'chooseClass', { cls: 'unicorn' });
      b = await waitN(A.p, 8);
      const idD = await D.p.evaluate(() => window.__game.room.sessionId);
      const per3 = [...ids, idD].map(id => b.filter(x => x.owner === id).length);
      check('4명 · 유니콘 셋 (3+3+3) → 상한 8 (팀 0 · 개인 3+3+2)', b.length === 8 && per3.join(',') === '3,3,2' && b.filter(x => !x.owner).length === 0, `${summary(b)} · 주인별 ${per3.join(',')}`);
      await D.ctx.close();
      b = await waitN(A.p, 7);
      check('한 명이 나가면 그 사람 개인 봇은 사라짐 → 7', b.length === 7 && !b.some(x => x.owner === idD), summary(b));
      await A.p.screenshot({ path: OUT + 'unicorn_multi.png' });
      for (const x of [A, B, C]) await x.ctx.close();
    }
  } catch (e) { console.log('ERROR', e); fails++; }
  finally { await browser.close(); }
  check('페이지 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  console.log(fails ? `FAIL ${fails}` : '모두 통과');
  process.exit(fails ? 1 : 0);
})();
