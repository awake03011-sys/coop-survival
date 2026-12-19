// 67단계 3: 30일 히든 보스를 화면 크기에 맞게 크게 — 운영자 [보스] 탭에서 불러서
// 머리+앞발 전체가 화면 폭 약 80% · 높이는 위쪽 약 1/3 (난간 30~42%) · 앞발 두 개가 화면 안 · 확대 배율이 바뀌어도 화면에선 같은 크기
// 위쪽 정보창 반투명 (끝나면 원래대로) · 보스 체력 줄이 용 얼굴을 안 가림 · 내려찍는 앞발 그림이 실제 판정 자리(노란 원)에 닿음
// PC(1920×1080 · 1366×768) · 스팀 덱(1280×800) 스크린샷 (PR 용)
const E2E = require('./lib.cjs');
const { chromium, devices } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3673), OUT = E2E.outDir('t67c');
const KEY = 'k' + require('crypto').randomBytes(12).toString('hex');
const SIZES = [
  ['pc1920', { viewport: { width: 1920, height: 1080 } }, true],
  ['pc1366', { viewport: { width: 1366, height: 768 } }, true],
  ['deck1280', { viewport: { width: 1280, height: 800 } }, true],
  ['phone_land', { ...devices['iPhone 13 landscape'] }, false],
];
const errors = [];

// 하늘에 그려진 용(머리 + 하늘 앞발)의 화면 속 상자 (CSS px) · 난간 높이
const dragonBox = (p) => p.evaluate(() => {
  const g = window.__game.game.scene.getScene('game');
  const v = g.skyView, r = v.rig;
  const cam = g.cameras.main, wv = cam.worldView, cr = g.game.canvas.getBoundingClientRect();
  const sx = cr.width / g.scale.width, sy = cr.height / g.scale.height;
  const toS = (b) => ({ l: cr.left + (cam.x + (b.x - wv.x) * cam.zoom) * sx, r: cr.left + (cam.x + (b.right - wv.x) * cam.zoom) * sx, t: cr.top + (cam.y + (b.y - wv.y) * cam.zoom) * sy, b: cr.top + (cam.y + (b.bottom - wv.y) * cam.zoom) * sy });
  const head = toS(r.head.getBounds());
  const pl = toS(r.paws.L.getBounds()), pr = toS(r.paws.R.getBounds());
  const all = { l: Math.min(head.l, pl.l, pr.l), r: Math.max(head.r, pl.r, pr.r), t: Math.min(head.t, pl.t, pr.t) };
  const round = (o) => Object.fromEntries(Object.entries(o).map(([k, x]) => [k, Math.round(x)]));
  const rail = (v.railWorld - wv.y) / wv.height;
  return { W: innerWidth, H: innerHeight, zoom: cam.zoom, rail, head: round(head), pawL: round(pl), pawR: round(pr), all: round(all), wFrac: (all.r - all.l) / innerWidth, pawsUp: v.pawAnim.L.drop < 0.05 && v.pawAnim.R.drop < 0.05, desc: v.desc };
});
// 앞발이 하늘에서 쉬는 중 (공격 · 들어 올림 없음)
const waitIdle = (p) => p.waitForFunction(() => { const v = window.__game.game.scene.getScene('game').skyView; return v.desc > 0.99 && v.pawAnim.L.drop < 0.02 && v.pawAnim.R.drop < 0.02 && v.pawAnim.L.wind < 0.03 && v.pawAnim.R.wind < 0.03 && !v.tracks.L && !v.tracks.R; }, null, { timeout: 25000 }).catch(() => {});
// 난간(몸 아래 가로선) 화면 높이 비율 = 머리 그림 아래 끝
const railFrac = (d) => d.rail;

(async () => {
  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1', ADMIN_KEY: KEY, DAY_SECONDS: '1500' });
  const browser = await chromium.launch();
  try {
    for (const [name, opt, pc] of SIZES) {
      const ctx = await browser.newContext(opt);
      await ctx.addInitScript(() => { localStorage.setItem('coop-survival.tutorialDone', '1'); localStorage.setItem('coop-survival.name', '용'); localStorage.setItem('coop-survival.skyHintSeen', '1'); });
      const p = await ctx.newPage();
      p.on('dialog', (dlg) => dlg.accept()); // "운영자 사용으로 표시돼요" 확인
      p.on('pageerror', e => errors.push(`${name}: ${e.message}`));
      await p.goto(`http://localhost:${PORT}/?debug=1&quick=1`);
      await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
      await sleep(600);
      await p.evaluate(() => document.querySelector('[data-cls="warrior"]')?.click());
      await sleep(300);
      await E2E.confirmPick(p);
      await sleep(800);
      await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); });
      await p.evaluate(() => { window.__game.room.send('debug', { action: 'god' }); window.__game.room.send('debug', { action: 'bots', on: false }); });
      await p.evaluate(() => { window.__ar = []; window.__game.room.onMessage('adminResult', (e) => window.__ar.push(e)); document.getElementById('settings-modal').hidden = false; });
      await p.fill('#set-admin-key', KEY);
      await p.click('#set-admin-go'); await sleep(700);
      await p.evaluate(() => { document.getElementById('settings-modal').hidden = true; });
      const op0 = await p.evaluate(() => getComputedStyle(document.getElementById(document.body.classList.contains('touch') ? 'hud-mini' : 'hud')).opacity);

      // 운영자 [보스] 탭 → 30일 히든 보스 → [바로 부르기]
      await p.click('#admin-btn'); await sleep(300);
      await p.click('#admin-panel [data-tab="boss"]'); await sleep(200);
      await p.selectOption('#admin-boss', 'sky');
      await p.click('#admin-panel button[data-op="bossSpawn"]'); await sleep(300);
      await p.evaluate(() => { const x = document.querySelector('#admin-panel .admin-close, #admin-panel [data-close]'); if (x) x.click(); else document.getElementById('admin-panel').hidden = true; });
      await p.waitForFunction(() => window.__game.room.state.run.sky.stage >= 2, null, { timeout: 25000 }).catch(() => {});
      await waitIdle(p);
      await sleep(700);
      const ar = await p.evaluate(() => window.__ar.map(a => a.op + ':' + a.ok));
      check(`${name}: 운영자 [보스] 탭에서 30일 히든 보스를 부름`, ar.includes('bossSpawn:true'), ar.join(','));

      // ① 크기 · 위치
      const d = await dragonBox(p);
      const rf = railFrac(d);
      if (pc) {
        check(`① ${name}: 머리+앞발 전체 폭 ≈ 화면 폭 80%`, d.wFrac > 0.74 && d.wFrac < 0.86, `${(d.wFrac * 100).toFixed(1)}% ${JSON.stringify(d.all)}`);
        check(`① ${name}: 높이는 화면 위쪽 약 1/3 (난간 30~42%)`, rf > 0.30 && rf < 0.42, `${(rf * 100).toFixed(1)}%`);
      } else {
        check(`① ${name}: 폰 가로도 화면 위쪽 (난간 ≤ 42%) · 폭 60% 넘게`, rf <= 0.42 && d.wFrac > 0.6, `${(d.wFrac * 100).toFixed(1)}% · ${(rf * 100).toFixed(1)}%`);
      }
      check(`① ${name}: 앞발 두 개가 화면 안에 다 보임`, d.pawL.l >= 0 && d.pawR.r <= d.W && d.pawL.b < d.H * 0.5 && d.pawR.b < d.H * 0.5, JSON.stringify({ L: d.pawL, R: d.pawR }));
      check(`① ${name}: 가운데 (좌우 여백 같음)`, Math.abs(d.all.l - (d.W - d.all.r)) < d.W * 0.03, JSON.stringify(d.all));

      // ② 위쪽 정보창 반투명 · 보스 줄이 얼굴을 안 가림
      const ui = await p.evaluate(() => {
        const touch = document.body.classList.contains('touch');
        const op = (id) => { const e = document.getElementById(id); return e && getComputedStyle(e).display !== 'none' ? Number(getComputedStyle(e).opacity) : null; };
        const bar = document.getElementById('boss-bar').getBoundingClientRect();
        return { fight: document.body.classList.contains('sky-fight'), hud: op(touch ? 'hud-mini' : 'hud'), hp: op('hp'), corner: op('corner-icons'), minimap: op('minimap'), bar: { t: Math.round(bar.top), b: Math.round(bar.bottom), l: Math.round(bar.left), r: Math.round(bar.right) }, atBottom: document.getElementById('boss-bar').classList.contains('at-bottom') };
      });
      check(`② ${name}: 용 전투 중 위쪽 정보창 · 메뉴 반투명`, ui.fight && ui.hud !== null && ui.hud < 0.6 && (ui.hp === null || ui.hp < 0.6) && (ui.minimap === null || ui.minimap < 0.6), JSON.stringify(ui));
      const faceHit = ui.bar.t < d.head.b && ui.bar.b > d.head.t && ui.bar.l < d.head.r && ui.bar.r > d.head.l;
      check(`② ${name}: 보스 체력 줄이 용 얼굴을 안 가림 (화면 아래)`, !faceHit && ui.atBottom, JSON.stringify({ bar: ui.bar, head: d.head }));
      const ov = await p.evaluate(() => window.__overlapCheck());
      check(`② ${name}: 화면 겹침 없음`, ov.length === 0, JSON.stringify(ov));
      await p.screenshot({ path: `${OUT}${name}_sky.png` });

      // ③ 확대 배율이 바뀌어도 화면 속 크기는 그대로
      if (name === 'pc1920') {
        await p.evaluate(() => { const g = window.__game.game.scene.getScene('game'); window.__z0 = g.userZoom; g.userZoom = window.__z0 * 1.35; });
        await sleep(1500);
        await waitIdle(p);
        const d2 = await dragonBox(p);
        // 앞발은 공격 중이면 땅으로 내려가 있을 수 있어서 늘 하늘에 있는 머리 폭으로 비교
        const hw = (x) => (x.head.r - x.head.l) / x.W;
        check('③ 확대 배율 ×1.35 에도 화면 속 크기 · 난간 높이 그대로', Math.abs(d2.zoom / d.zoom - 1.35) < 0.03 && Math.abs(hw(d2) - hw(d)) < 0.01 && Math.abs(railFrac(d2) - rf) < 0.015, `${d.zoom.toFixed(2)}→${d2.zoom.toFixed(2)} · 머리 ${(hw(d) * 100).toFixed(1)}%→${(hw(d2) * 100).toFixed(1)}% · 난간 ${(rf * 100).toFixed(1)}%→${(railFrac(d2) * 100).toFixed(1)}%`);
        await p.evaluate(() => { window.__game.game.scene.getScene('game').userZoom = window.__z0; });
        await sleep(1800);
      }

      // ④ 앞발 내려찍기: 하늘 앞발 그림이 서버 판정 자리(노란 원)로 내려옴
      if (pc) {
        // (가) 실제 공격: 앞발 목표 = 노란 원 자리 (스스로 쓰는 공격이든 운영자 버튼이든)
        await p.evaluate(() => { window.__lock = []; window.__game.room.onMessage('skyCast', (e) => { if (e.p === 'paw') { const v = window.__game.game.scene.getScene('game').skyView; setTimeout(() => window.__lock.push({ side: e.side, x: e.x, y: e.y, at: v.slamAt[e.side] && { ...v.slamAt[e.side] } }), 50); } }); });
        await waitIdle(p);
        await p.evaluate(() => window.__game.room.send('admin', { op: 'skyCast', p: 'paws' }));
        await p.waitForFunction(() => window.__lock.length > 0, null, { timeout: 20000 }).catch(() => {});
        const locks = await p.evaluate(() => window.__lock);
        check(`④ ${name}: 앞발이 내려올 목표 = 노란 원 자리`, locks.length > 0 && locks.every(k => k.at && Math.hypot(k.at.x - k.x, k.at.y - k.y) < 1), JSON.stringify(locks.slice(0, 2)));
        if (name === 'pc1920') {
          await p.waitForFunction(() => { const v = window.__game.game.scene.getScene('game').skyView; return v.pawAnim.L.drop > 0.3 || v.pawAnim.R.drop > 0.3; }, null, { timeout: 8000 }).catch(() => {});
          await p.screenshot({ path: `${OUT}${name}_sky_paw.png` });
        }
        // (나) 그림: 내려찍기가 거의 끝난 순간(drop 0.999)의 앞발 발바닥 자리가 목표와 같음 (빠른 연출이라 멈춰 놓고 잼)
        await waitIdle(p);
        const land = await p.evaluate(() => {
          const g = window.__game.game.scene.getScene('game');
          const v = g.skyView, wv = g.cameras.main.worldView, sky = window.__game.room.state.run.sky;
          const out = [];
          for (const [s, fx, fy] of [['L', 0.3, 0.75], ['R', 0.7, 0.6]]) {
            // 68단계: 용이 앞발 공격을 이어서 하면 앞발이 땅에 있을 수 있음 → 그때는 땅 앞발 자리(서버)가 목표
            const grounded = s === 'L' ? sky.pawLDown : sky.pawRDown;
            const gp = grounded ? v.host.monsterPos(s === 'L' ? sky.pawL : sky.pawR) : null;
            if (grounded && !gp) { out.push({ s, skip: '땅에 있음' }); continue; }
            const an = v.pawAnim[s];
            const keep = { drop: an.drop, wind: an.wind, slam: v.slamAt[s] };
            an.tween?.stop();
            const target = gp ? { x: gp.x, y: gp.y, at: g.time.now } : { x: wv.x + wv.width * fx, y: wv.y + wv.height * fy, at: g.time.now };
            v.slamAt[s] = target;
            an.drop = 0.999; an.wind = 0;
            // 같은 순간에 한 번 그려서 바로 잼 (진짜 공격이 끼어들지 않게)
            v.lastNow = 0;
            v.frame(g.time.now + 0.5);
            const sp = v.rig.paws[s];
            const part = s === 'L' ? { w: 801, h: 863 } : { w: 803, h: 862 };
            const foot = { x: sp.x + (s === 'L' ? -0.07 : 0.07) * part.w * sp.scale, y: sp.y + part.h * sp.scale * 0.62 - 8 };
            out.push({ s, gap: Math.round(Math.hypot(foot.x - target.x, foot.y - target.y)), scale: +(sp.scale / 0.26).toFixed(2) });
            an.drop = keep.drop; an.wind = keep.wind; v.slamAt[s] = keep.slam;
          }
          return out;
        });
        const measured = land.filter(l => !l.skip);
        check(`④ ${name}: 내려찍은 앞발 그림이 그 자리에 닿고 땅 앞발 크기가 됨`, measured.length > 0 && measured.every(l => l.gap <= 6 && l.scale > 1 && l.scale < 1.3), JSON.stringify(land));
      }

      // ⑤ 끝나면 위쪽 정보창 원래대로
      await p.evaluate(() => window.__game.room.send('admin', { op: 'bossKill' }));
      await p.waitForFunction(() => !document.body.classList.contains('sky-fight'), null, { timeout: 15000 }).catch(() => {});
      await sleep(1600);
      const op1 = await p.evaluate(() => ({ fight: document.body.classList.contains('sky-fight'), hud: getComputedStyle(document.getElementById(document.body.classList.contains('touch') ? 'hud-mini' : 'hud')).opacity }));
      check(`⑤ ${name}: 보스가 끝나면 위쪽 정보창 다시 또렷하게`, !op1.fight && Number(op1.hud) > 0.99 && Number(op0) > 0.99, `${op0} → ${JSON.stringify(op1)}`);
      await ctx.close();
    }
    check('페이지 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  } catch (e) { console.error(e); fails++; }
  await browser.close();
  console.log(fails ? `❌ 실패 ${fails}` : '✅ 모두 통과');
  process.exit(fails ? 1 : 0);
})();
