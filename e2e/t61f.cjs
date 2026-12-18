// 61단계 끝: 직업마다 같은 수호자 보스(불꽃 불새 14000)를 혼자 상대한 피해량 → 혼자 깨는 시간 (측정)
//   60초 동안 무적으로 붙어 싸움 (기본 공격 + Q · X · R 을 쓸 수 있을 때마다) · 근접은 붙어서, 원거리는 거리를 두고
//   초당 피해(DPS) 로 14000 을 깨는 시간을 계산해 표로 (out/t61f/times.json). 건물 · 봇 · 펫 없이
//   63단계: 62단계부터 불새는 화로가 타는 동안 보호막 (피해 ×0.1) → 운영자 [화로 끄기]로 끄고 잼 (다시 켜지면 또 끔)
//           혼자일 때 체력 ×1.2 (인원별 세기) — 깨는 시간은 실제 최대 체력으로 계산
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3615), OUT = E2E.outDir('t61f');
const KEY = 'k' + require('crypto').randomBytes(12).toString('hex');
const C = require(E2E.ROOT + '/server/dist/shared/src/data/classes.js');
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const errors = [];
const meP = (p) => p.evaluate(() => { const r = window.__game.room; const m = r.state.players.get(r.sessionId); return { x: m.x, y: m.y, dashCharges: m.dashCharges, dashMax: m.dashMax, ultGauge: m.ultGauge, hp: m.hp, maxHp: m.maxHp }; });
const ev = (p, k) => p.evaluate((k) => window.__ev[k] || [], k);

async function open(browser, name, url, cls) {
  const p = await (await browser.newContext({ viewport: { width: 1280, height: 820 } })).newPage();
  p.on('pageerror', e => errors.push(`${name}: ${e.message}`));
  await p.addInitScript((name) => {
    if (sessionStorage.getItem('__init')) return;
    sessionStorage.setItem('__init', '1');
    localStorage.setItem('coop-survival.tutorialDone', '1');
    localStorage.setItem('coop-survival.name', name);
  }, name);
  await p.goto(url);
  await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
  await p.evaluate(() => {
    window.__ev = {};
    const r = window.__game.room;
    for (const t of ['skill', 'skillError', 'shot']) { window.__ev[t] = []; r.onMessage(t, (e) => window.__ev[t].push(e)); }
  });
  await send(p, 'chooseClass', { cls }); await sleep(400);
  await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); });
  await dbg(p, { action: 'bots', on: false });
  return p;
}

const fs = require('fs');
const FIGHT_MS = Number(process.env.FIGHT_MS || 60000);
const CLASSES = (process.env.CLASSES || 'warrior,hunter,builder,gatherer,unicorn').split(',');
const BOSS = 'fire_guardian';

(async () => {
  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1', DAY_SECONDS: '1500', NIGHT_SECONDS: '900', ADMIN_KEY: KEY });
  const browser = await chromium.launch();
  const rows = [];
  try {
    for (const cls of CLASSES) {
      const A = await open(browser, cls, `http://localhost:${PORT}/?debug=1&quick=1`, cls);
      await dbg(A, { action: 'god' });
      await dbg(A, { action: 'spawn', kind: BOSS, dx: 180, dy: 0 }); await sleep(600);
      await send(A, 'adminLogin', { key: KEY }); await sleep(400);
      const fireOff = () => send(A, 'admin', { op: 'guardGim', g: 'brazierOff' });
      await fireOff(); await sleep(400);
      const boss = () => A.evaluate((k) => { const r = window.__game.room; const m = [...r.state.monsters.values()].find(m => m.kind === k); const me = r.state.players.get(r.sessionId); return m ? { hp: m.hp, maxHp: m.maxHp, x: m.x, y: m.y, mx: me.x, my: me.y, shield: m.shield } : null; }, BOSS);
      const b0 = await boss();
      const def = C.CLASSES[cls];
      const ranged = !!(def.bow || def.beam || def.tteok);
      const off = ranged ? Math.min(220, (def.bow?.range ?? def.beam?.range ?? 240) - 40) : 62;
      const t0 = Date.now();
      let last = b0, tpAt = 0, sAt = 0, killedAt = 0;
      while (Date.now() - t0 < FIGHT_MS) {
        const b = await boss();
        if (!b) { killedAt = Date.now() - t0; break; }
        last = b;
        if (b.shield) await fireOff(); // 화로에 다시 불이 붙으면 또 끔
        let dx = b.x - b.mx, dy = b.y - b.my; const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
        if (Date.now() - tpAt > 400 && Math.abs(d - off) > 25) {
          tpAt = Date.now();
          await dbg(A, { action: 'tp', x: Math.round(b.x - dx * off), y: Math.round(b.y - dy * off) });
        }
        await send(A, 'attack', { x: dx, y: dy });
        if (Date.now() - sAt > 500) {
          sAt = Date.now();
          const m = { ax: dx, ay: dy, d: Math.round(d) };
          await send(A, 'skill', m); await send(A, 'skill2', m); await send(A, 'ult', m);
        }
        await sleep(360);
      }
      const dealt = b0.hp - (killedAt ? 0 : last.hp);
      const sec = (killedAt || FIGHT_MS) / 1000;
      const dps = dealt / sec;
      const full = dps > 0 ? b0.maxHp / dps : Infinity;
      rows.push({ cls, name: def.name, dealt, sec, dps: Math.round(dps * 10) / 10, fullSec: Math.round(full), maxHp: b0.maxHp });
      console.log(`${def.icon} ${def.name}: ${sec}초 동안 ${dealt} 피해 · DPS ${dps.toFixed(1)} · 혼자 깨는 시간 약 ${Math.floor(full / 60)}분 ${Math.round(full % 60)}초`);
      check(`${def.name}: 수호자에게 피해를 줌`, dealt > 0);
      await A.screenshot({ path: OUT + `fight_${cls}.png` });
      await A.context().close();
    }
    fs.writeFileSync(OUT + 'times.json', JSON.stringify(rows, null, 1));
    const ds = rows.map(r => r.dps).filter(x => x > 0);
    console.log(`DPS 가장 높음 / 낮음 = ${(Math.max(...ds) / Math.min(...ds)).toFixed(2)}`);
    check('페이지 오류 없음', errors.length === 0, errors.join(' | '));
  } catch (e) {
    fails++; console.log('❌ 예외', e.stack || e);
  } finally {
    await browser.close();
  }
  console.log(fails ? `❌ ${fails}개 실패` : '✅ 모두 통과');
  process.exit(fails ? 1 : 0);
})();
