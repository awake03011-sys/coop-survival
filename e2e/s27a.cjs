// 24단계: AI 플레이어 팀 — 채집 · 사냥 · 건설 수리 · 스킬 · 대시 · 레벨업 알림 · 스크린샷
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3170), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('s27');
const SAVES = OUT + 'saves_a';
fs.mkdirSync(OUT, { recursive: true });
fs.rmSync(SAVES, { recursive: true, force: true });
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const clean = async (p) => { for (let i = 0; i < 12; i++) { const c = await p.$('#perk-later'); if (c && await c.isVisible()) { await c.click(); await sleep(150); } else break; } await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); }); await sleep(200); };
const inGame = (p) => p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
const info = async (p) => { await p.evaluate(() => (window.__ri = null)); await dbg(p, { action: 'rivalInfo' }); await p.waitForFunction(() => window.__ri, null, { timeout: 5000 }); return p.evaluate(() => window.__ri); };
const team = (p, t) => p.evaluate((t) => { const out = []; window.__game.room.state.monsters.forEach((m, id) => { if (m.team === t) out.push({ id, kind: m.kind, x: m.x, y: m.y, hp: m.hp, maxHp: m.maxHp, look: m.look, lv: m.lv }); }); return out; }, t);
const hook = (p) => p.evaluate(() => {
  const r = window.__game.room;
  window.__ri = null; r.onMessage('rivalInfo', (e) => (window.__ri = e));
  window.__ev = { harvest: [], shot: [], skill: [], dash: [], proj: [], float: [], atk: [], heal: [] };
  const ev = window.__ev;
  r.onMessage('harvest', (e) => ev.harvest.push(e));
  r.onMessage('shot', (e) => ev.shot.push(e));
  r.onMessage('skill', (e) => ev.skill.push(e));
  r.onMessage('dash', (e) => ev.dash.push(e));
  r.onMessage('projectile', (e) => ev.proj.push(e));
  r.onMessage('projectiles', (a) => { for (const e of a) ev.proj.push(e); });
  r.onMessage('float', (e) => ev.float.push(e));
  r.onMessage('monsterAttack', (e) => ev.atk.push(e.id));
  r.onMessage('monsterAttacks', (a) => { for (const e of a) ev.atk.push(e.id); });
  r.onMessage('monsterHeal', (e) => ev.heal.push(e));
});
const reset = (p) => p.evaluate(() => { for (const k of Object.keys(window.__ev)) window.__ev[k] = []; });

(async () => {
  const server = spawn('node', ['server/dist/server/src/index.js'], { cwd: E2E.ROOT, env: { ...process.env, DEBUG_COMMANDS: '1', PORT: String(PORT), SAVE_DIR: SAVES }, stdio: ['ignore', 'ignore', 'inherit'] });
  for (let i = 0; i < 50; i++) { try { await fetch(BASE + 'health'); break; } catch { await sleep(200); } }
  const browser = await chromium.launch();
  const errors = [];
  try {
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 }, deviceScaleFactor: 2 });
    const A = await ctx.newPage();
    A.on('pageerror', e => errors.push(e.message));
    await A.addInitScript(() => localStorage.setItem('coop-survival.tutorialDone', '1'));
    await A.goto(BASE + '?debug=1&quick=1&adv=1'); await inGame(A); await hook(A);
    await send(A, 'chooseClass', { cls: 'warrior' }); await sleep(500);
    await dbg(A, { action: 'god' }); await clean(A);
    const P = await A.evaluate(() => { const r = window.__game.room.state.rivals.get('penguin'); return { x: r.x, y: r.y }; });
    await dbg(A, { action: 'rivalGrow', key: 'penguin', ms: 60 * 60_000 }); await sleep(300);

    // ── 멀리서 지켜보기 (aggro 밖, 불러온 거리 안): 일하는 AI ──
    await dbg(A, { action: 'tp', x: P.x + 1400, y: P.y }); await sleep(1500);
    let tm = await team(A, 1);
    const ais = tm.filter(m => m.kind === 'rv_ai');
    const idOf = (c) => ais.find(a => a.look === c)?.id;
    check('AI 4명 나타남', ais.length === 4, ais.map(a => `${a.look}${a.lv}`).join(','));
    // 벽 하나를 다치게 → 건축가가 고침
    const wall = tm.find(m => m.kind === 'rv_wall');
    await dbg(A, { action: 'nuke', amount: Math.round(wall.maxHp * 0.6 * 1.1), id: wall.id }); await sleep(300);
    const wHurt = (await team(A, 1)).find(m => m.id === wall.id)?.hp ?? 0;
    // 마을 둘레에 들판 몬스터 (사냥감): 내 위치 기준 → 마을 쪽으로
    // 들판 몬스터는 플레이어가 1000px 안에 있어야 움직임 → 마을 옆에 가만히 (AI 사냥감)
    await dbg(A, { action: 'spawn', kind: 'zombie', dx: -1400 + 300, dy: 60 });
    await dbg(A, { action: 'spawn', kind: 'zombie', dx: -1400 + 320, dy: -80 });
    // 35단계: 사냥감을 넉넉히 (전사 AI 가 먼저 다 잡으면 사냥꾼이 쏠 게 없어서 가끔 실패했음)
    await dbg(A, { action: 'spawn', kind: 'zombie', dx: -1400 + 280, dy: 160 });
    await dbg(A, { action: 'spawn', kind: 'zombie', dx: -1400 + 340, dy: -180 });
    // 사냥꾼 바로 옆에도 2마리 (사냥꾼이 다른 일을 하던 자리에서도 바로 보이게)
    { const me0 = await A.evaluate(() => { const r = window.__game.room; const q = r.state.players.get(r.sessionId); return { x: q.x, y: q.y }; });
      const hu = ais.find(a => a.look === 'hunter');
      if (hu) for (const [ox, oy] of [[130, 0], [-130, 40]]) await dbg(A, { action: 'spawn', kind: 'zombie', dx: Math.round(hu.x - me0.x + ox), dy: Math.round(hu.y - me0.y + oy) }); }
    await reset(A);
    const gid = idOf('gatherer');
    const hid0 = idOf('hunter');
    // 정해진 20초 대신: 세 가지가 다 될 때까지 최대 50초 기다림
    let ev;
    for (let i = 0; i < 50; i++) {
      await sleep(1000);
      ev = await A.evaluate(() => window.__ev);
      const z = await A.evaluate((P) => { let n = 0; window.__game.room.state.monsters.forEach((m) => { if (m.kind === 'zombie' && Math.hypot(m.x - P.x, m.y - P.y) < 600) n++; }); return n; }, P);
      if (i >= 19 && z === 0 && ev.shot.some(s => s.by === hid0 && s.kind === 'arrow') && ev.harvest.some(h => h.by === gid && h.amount === 0)) break;
    }
    check('채집가: 자원을 캠 (우리 창고엔 안 들어옴)', ev.harvest.some(h => h.by === gid && h.amount === 0), `${ev.harvest.filter(h => h.by === gid).length}번`);
    const hid = idOf('hunter');
    check('사냥꾼: 들판 몬스터를 활로 사냥', ev.shot.some(s => s.by === hid && s.kind === 'arrow'), `${ev.shot.filter(s => s.by === hid).length}발`);
    const zombies = (await A.evaluate((P) => { let n = 0; window.__game.room.state.monsters.forEach((m) => { if (m.kind === 'zombie' && Math.hypot(m.x - P.x, m.y - P.y) < 600) n++; }); return n; }, P));
    check('마을 둘레 사냥감을 잡음', zombies === 0, `마을 둘레 남은 좀비 ${zombies}`);
    const wNow = (await team(A, 1)).find(m => m.id === wall.id);
    const bid = idOf('builder');
    check('건축가: 다친 벽을 망치로 고침', wNow && wNow.hp > wHurt + wall.maxHp * 0.1 && ev.atk.includes(bid), `${wHurt} → ${wNow?.hp} / ${wall.maxHp}`);
    const lvBefore = (await info(A)).find(v => v.key === 'penguin').members;
    const ri0 = lvBefore.map(m => m.xp + m.level * 1000);
    await dbg(A, { action: 'tp', x: P.x + 260, y: P.y + 380 }); await sleep(900); await clean(A);
    await A.screenshot({ path: OUT + 'ai_team_work.png' });

    // ── 싸움: 촌장 집 둘레로 가면 스킬·대시·화살 ──
    await reset(A);
    await dbg(A, { action: 'tp', x: P.x, y: P.y + 260 }); await sleep(600);
    let shot = false;
    for (let i = 0; i < 24; i++) {
      await sleep(500);
      if (!shot) {
        const e = await A.evaluate(() => ({ s: window.__ev.skill.length, p: window.__ev.proj.filter(p => p.kind === 'arrow').length }));
        if (e.s > 0 && e.p > 0) { await clean(A); await A.screenshot({ path: OUT + 'ai_team_fight.png' }); shot = true; }
      }
    }
    // 대시는 멀리서 다가올 때
    await dbg(A, { action: 'tp', x: P.x + 340, y: P.y + 60 }); await sleep(5000);
    ev = await A.evaluate(() => window.__ev);
    const ids = new Set(ais.map(a => a.id));
    const sk = ev.skill.filter(s => ids.has(s.id));
    check('AI 직업 스킬 (cls 함께)', sk.length > 0 && sk.every(s => s.cls), [...new Set(sk.map(s => `${s.cls}:${s.skill}`))].join(','));
    check('사냥꾼: 우리에게 화살 (피할 수 있는 투사체)', ev.proj.some(p => p.kind === 'arrow'), `${ev.proj.filter(p => p.kind === 'arrow').length}발`);
    check('AI 대시', ev.dash.some(d => ids.has(d.id) && d.cls), JSON.stringify(ev.dash.slice(0, 2)));
    const meHp = await A.evaluate(() => { const r = window.__game.room; const q = r.state.players.get(r.sessionId); return q.hp; });
    check('god 모드라 안 죽음', meHp > 0);

    // ── 실제로 나타나 있을 때 레벨업 → 머리 위 알림 · 이름표 ──
    await dbg(A, { action: 'tp', x: P.x + 900, y: P.y }); await sleep(800);
    await reset(A);
    await dbg(A, { action: 'rivalGrow', key: 'penguin', ms: 30 * 60_000 }); await sleep(800);
    ev = await A.evaluate(() => window.__ev);
    const ups = ev.float.filter(f => f.text.startsWith('⬆️ AI '));
    check('레벨업 알림 (능력 이름)', ups.length >= 4 && ups.some(f => f.text.includes(' · ')), ups.slice(0, 2).map(f => f.text).join(' | '));
    const after = (await info(A)).find(v => v.key === 'penguin').members;
    const labels = await A.evaluate((ids) => ids.map(id => window.__game.game.scene.getScene('game').monsters.get(id)?.aiLabel?.text), after.map(m => m.id));
    check('이름표 레벨도 바뀜', after.every((m, i) => labels[i] === `AI ${{ warrior: '전사', hunter: '사냥꾼', builder: '건축가', gatherer: '채집가' }[m.cls]} Lv${m.level}`), labels.join(','));
    // 6곳 마을 색
    const colors = await A.evaluate(() => { const g = window.__game.game.scene.getScene('game'); return [1, 2, 3, 4, 5, 6].map(t => g.rivalTeamColor(t).toString(16)); });
    check('모험 팀 색 = 마을 색', colors.join(',') === '78beff,dc5a46,5ab4aa,f5e196,aa78dc,ffc83c', colors.join(','));
    // 클로즈업
    await dbg(A, { action: 'tp', x: P.x + 200, y: P.y + 330 }); await sleep(1200); await clean(A);
    await A.evaluate(() => window.__game.game.scene.getScene('game').cameras.main.setZoom(1.8));
    await sleep(500);
    await A.screenshot({ path: OUT + 'ai_team_closeup.png' });
    await A.evaluate(() => window.__game.game.scene.getScene('game').cameras.main.setZoom(1));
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
