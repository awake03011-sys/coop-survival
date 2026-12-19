// 38단계 1: 채집 손맛 — 휘두르면 타격 순간(83ms)에 바로 "깡" (클라이언트 예측), 서버 확인은 뒤에서, 실패하면 조용히 되돌림
//   측정: 핑(왕복) · 휘두르고 서버 답이 오기까지 (= 예전에 효과가 보이던 때) · 휘두르고 효과가 보이기까지 (지금)
//   보내기·받기를 75ms 씩 늦춰서 한국 ↔ 미국 서버 정도(왕복 ~150ms)에서도 잰다
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const fs = require('fs');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3382), OUT = E2E.outDir('s38');
const C = require(E2E.ROOT + '/server/dist/shared/src/constants.js');
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const med = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? Math.round(s[Math.floor(s.length / 2)]) : NaN; };

(async () => {
  check('타격 순간 = 공격 그림 2번째 칸 (83ms)', C.SWING_IMPACT_MS === 83);
  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1', DAY_SECONDS: '900' });
  const browser = await chromium.launch();
  const errors = [];
  const results = {};
  try {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 } });
    const A = await ctx.newPage();
    A.on('pageerror', e => errors.push(e.message));
    await A.addInitScript(() => localStorage.setItem('coop-survival.tutorialDone', '1'));
    await A.goto(`http://localhost:${PORT}/?debug=1&quick=1`);
    await A.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
    await dbg(A, { action: 'safeOff' });
    await send(A, 'chooseClass', { cls: 'gatherer' }); await sleep(500);
    await A.evaluate(() => { const e = document.getElementById('bot-roles'); if (e) e.hidden = true; for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); });
    await dbg(A, { action: 'god' });

    const findTree = () => A.evaluate(() => {
      const all = []; window.__game.room.state.resources.forEach((n, id) => all.push({ id, x: n.x, y: n.y, kind: n.kind, alive: n.alive }));
      const me = window.__game.room.state.players.get(window.__game.room.sessionId);
      // 둘레에 다른 자원이 없는 나무 (맵이 판마다 달라서 150 → 110 → 아무 나무 순서로)
      const d = (a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y);
      for (const gap of [150, 110, 0]) {
        const ok = all.filter(n => n.kind === 'tree' && n.alive && all.every(o => o === n || Math.hypot(o.x - n.x, o.y - n.y) > gap)).sort(d);
        if (ok[0]) return ok[0];
      }
      return undefined;
    });
    /** 나무 옆에서 n 번 휘두르고 기록 */
    const swingN = async (tag, n) => {
      const out = [];
      for (let i = 0; i < n; i++) {
        const tree = await findTree();
        await dbg(A, { action: 'tp', x: tree.x - 50, y: tree.y }); await sleep(700);
        await A.evaluate(() => { const g = window.__game.game.scene.getScene('game'); g.harvestFxLog.length = 0; g.__fx = 0; if (!g.__wrapped) { const f = g.harvestFx.bind(g); g.harvestFx = (...a) => { g.__fx++; return f(...a); }; g.__wrapped = true; } g.lastAttackAt = 0; g.tryAttack({ x: 1, y: 0 }); });
        await sleep(1200);
        const r = await A.evaluate(() => { const g = window.__game.game.scene.getScene('game'); const l = g.harvestFxLog[0]; return l ? { fx: l.fxAt - l.swingAt, server: l.serverAt ? l.serverAt - l.swingAt : null, undone: !!l.undone, calls: g.__fx, ping: g.pingMs } : null; });
        if (r) out.push(r);
      }
      const ping = out.length ? out[out.length - 1].ping : NaN;
      results[tag] = { ping, fxMs: med(out.map(r => r.fx)), serverMs: med(out.filter(r => r.server != null).map(r => r.server)), confirmed: out.filter(r => r.server != null && !r.undone).length, n: out.length, calls: out.map(r => r.calls) };
      return results[tag];
    };

    /* 65단계: 느린 테스트 환경(헤드리스·소프트웨어 그리기)에서는 화면 프레임이 길어 83ms 타이머가 프레임 단위로 늦게 보임
       → 기준을 "83ms + 화면 2프레임 + 여유 20ms" (보통 PC 60fps 면 약 136ms, 프레임이 느리면 그만큼 늘어남) 로 */
    const frameMs = await A.evaluate(() => new Promise((res) => { const t = []; const f = (n) => { t.push(n); if (t.length < 21) requestAnimationFrame(f); else { const d = t.slice(1).map((v, i) => v - t[i]).sort((a, b) => a - b); res(d[10]); } }; requestAnimationFrame(f); }));
    const fxLimit = Math.max(130, Math.round(C.SWING_IMPACT_MS + 2 * frameMs + 20));
    console.log(`   화면 프레임 ${Math.round(frameMs)}ms → 효과 기준 ${fxLimit}ms 이하`);
    // ① 이 컴퓨터 (지연 없음)
    let r = await swingN('local', 5);
    console.log('   지연 없음:', JSON.stringify(r));
    check('효과가 타격 순간(83ms 근처, 화면 프레임 단위)에 보임', r.fxMs >= 50 && r.fxMs <= fxLimit, `${r.fxMs}ms (기준 ${fxLimit}ms)`);
    check('서버가 모두 확인 (되돌림 없음)', r.confirmed === r.n && r.n === 5, `${r.confirmed}/${r.n}`);
    check('효과는 한 번만 (서버 답이 와도 두 번 안 보임)', r.calls.every(c => c === 1), r.calls.join(','));

    // ② 한국 ↔ 미국 서버 정도 (한쪽 75ms → 왕복 약 150ms)
    // 보내기·받기를 75ms 씩 늦춤 (Chrome 의 네트워크 지연 흉내는 WebSocket 에 안 걸려서 직접)
    await A.evaluate(() => {
      const ws = window.__game.room.connection.transport.ws;
      const send = ws.send.bind(ws);
      ws.send = (d) => { const c = ArrayBuffer.isView(d) ? d.slice() : d instanceof ArrayBuffer ? d.slice(0) : d; setTimeout(() => send(c), 75); }; // Colyseus 가 보내기 버퍼를 다시 쓰므로 복사해서 늦춤
      const on = ws.onmessage;
      ws.onmessage = (ev) => setTimeout(() => on(ev), 75);
      window.__lag = { send, on, ws };
    });
    await sleep(4500); // 핑 다시 재기
    r = await swingN('us', 5);
    console.log('   지연 150ms:', JSON.stringify(r));
    check('지연이 있어도 효과는 타격 순간 (서버 답보다 먼저)', r.fxMs <= fxLimit && (Number.isNaN(r.serverMs) || r.serverMs > r.fxMs), `효과 ${r.fxMs}ms · 서버 답 ${r.serverMs}ms · 핑 ${r.ping}ms`);
    check('지연이 있어도 서버가 확인 (되돌림 없음)', r.confirmed === r.n, `${r.confirmed}/${r.n}`);
    await A.evaluate(() => { const l = window.__lag; l.ws.send = l.send; l.ws.onmessage = l.on; });
    await sleep(2500);

    // ③ 서버가 확인 안 하면 (휘두르기만 화면에서, 서버에는 안 보냄) → +숫자 조용히 사라짐
    const tree = await findTree();
    await dbg(A, { action: 'tp', x: tree.x - 50, y: tree.y }); await sleep(700);
    const undo = await A.evaluate(async (id) => {
      const g = window.__game.game.scene.getScene('game');
      g.harvestFxLog.length = 0;
      g.predictHarvest(g.resources.get(id));
      await new Promise(r => setTimeout(r, 140));
      const txt = g.children.list.filter(o => o.type === 'Text' && /^\+\d/.test(o.text || '')).map(o => ({ t: o.text, a: o.alpha }));
      await new Promise(r => setTimeout(r, 900));
      const after = g.children.list.filter(o => o.type === 'Text' && /^\+\d/.test(o.text || '') && o.active).length;
      return { shown: txt.length, after, undone: g.harvestFxLog[0]?.undone };
    }, tree.id);
    check('서버가 확인 안 하면 +숫자를 조용히 지움', undo.shown >= 1 && undo.undone === true && undo.after === 0, JSON.stringify(undo));
    await A.screenshot({ path: OUT + 'harvest_fx.png' });
    await ctx.close();
  } catch (e) { console.log('ERROR', e); fails++; }
  finally { await browser.close(); }
  fs.writeFileSync(OUT + 'harvest_timing.json', JSON.stringify(results, null, 1));
  check('페이지 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  console.log(fails ? `FAIL ${fails}` : '모두 통과');
  process.exit(fails ? 1 : 0);
})();
