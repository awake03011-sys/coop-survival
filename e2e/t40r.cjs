// 40-2단계: 폰 화면 버그 — ① 메뉴 탭 작은 한 줄 + 창이 탭 아래(겹침 없음 · 불투명) ② 화면을 돌려도 캔버스가 꽉 참
// ③ UI 크기 슬라이더(50 · 70 · 100 · 120%)가 폰 배치 · 조이스틱 · 메뉴 창에 먹음 (누르는 칸 최소 36px)
const E2E = require('./lib.cjs');
const { chromium, devices } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3409), OUT = E2E.outDir('s40b');
const touch = { isMobile: true, hasTouch: true, deviceScaleFactor: 1 };
const PANELS = ['bag-panel', 'gear-panel', 'cook-panel', 'pet-panel', 'bp-panel', 'collection-modal', 'rebirth-modal', 'minimap'];

(async () => {
  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1', DAY_SECONDS: '900' });
  const browser = await chromium.launch();
  const errors = [];
  const open = async (ctxOpts, uiScale) => {
    const ctx = await browser.newContext(ctxOpts);
    const p = await ctx.newPage();
    p.on('pageerror', e => errors.push(e.message));
    await p.addInitScript((sc) => {
      localStorage.setItem('coop-survival.tutorialDone', '1');
      if (sc) localStorage.setItem('coop-survival.settings', JSON.stringify({ uiScale: sc }));
    }, uiScale || 0);
    await p.goto(`http://localhost:${PORT}/?debug=1&quick=1`);
    await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
    await p.evaluate(() => window.__game.room.send('chooseClass', { cls: 'warrior' }));
    await sleep(1500);
    return p;
  };
  // 지금 열린 메뉴 창 (탭 줄 아래 보이는 것)
  const panelInfo = (p) => p.evaluate((ids) => {
    const bar = document.getElementById('menu-tabs').getBoundingClientRect();
    for (const id of ids) {
      const e = document.getElementById(id);
      if (!e || e.hidden || getComputedStyle(e).display === 'none') continue;
      if (id === 'minimap' && !e.classList.contains('big')) continue;
      const box = id.endsWith('-modal') ? e.querySelector('.modal-card') : e;
      const r = box.getBoundingClientRect();
      const bg = getComputedStyle(box).backgroundColor;
      const alpha = /rgba/.test(bg) ? parseFloat(bg.split(',')[3]) : 1;
      return { id, top: r.top, bottom: r.bottom, left: r.left, right: r.right, barBottom: bar.bottom, alpha: id === 'minimap' ? 1 : alpha };
    }
    return null;
  }, PANELS);

  try {
    // ══ ① 메뉴 탭 · 창 (폰 세로 · 작은 폰 · 가로) ══
    for (const [name, vp] of [['폰 세로', { width: 390, height: 844 }], ['작은 폰', { width: 360, height: 740 }], ['가로', { width: 844, height: 390 }]]) {
      const P = await open({ viewport: vp, ...touch });
      await P.tap('#btn-menu'); await sleep(500);
      const bar = await P.evaluate(() => {
        const b = document.getElementById('menu-tabs'); const r = b.getBoundingClientRect();
        const tops = [...b.querySelectorAll('button[data-tab]')].map(x => Math.round(x.getBoundingClientRect().top));
        return { h: r.height, tops: [...new Set(tops)], scroll: b.scrollWidth > b.clientWidth, x: getComputedStyle(b).overflowX, tabs: [...b.querySelectorAll('button[data-tab]')].map(x => x.dataset.tab), minBtn: Math.min(...[...b.querySelectorAll('button')].map(x => x.getBoundingClientRect().height)) };
      });
      check(`${name}: 탭 줄은 작은 한 줄 (높이 ${Math.round(bar.h)}px)`, bar.h <= 50 && bar.tops.length === 1, JSON.stringify(bar.tops));
      check(`${name}: 탭 줄은 가로로 밀어서 넘김`, bar.x === 'auto' || bar.x === 'scroll');
      check(`${name}: 탭 버튼 누르는 높이 36px 이상`, bar.minBtn >= 36, `${bar.minBtn}`);
      check(`${name}: 환생 탭 있음`, bar.tabs.includes('rebirth'), bar.tabs.join(','));
      const first = await P.evaluate(() => document.querySelector('#menu-tabs button.on')?.dataset.tab);
      check(`${name}: ☰ 누르면 기본 탭(요리)이 열림 (손 뗄 때 다른 탭이 눌리지 않음)`, first === 'cook', first);
      const key = { '폰 세로': 'phone', '작은 폰': 'small', '가로': 'land' }[name];
      for (const t of bar.tabs) {
        await P.evaluate((t) => document.querySelector(`#menu-tabs button[data-tab="${t}"]`).click(), t);
        await sleep(500);
        const info = await panelInfo(P);
        const vis = await P.evaluate((t) => { const b = document.getElementById('menu-tabs'), r = b.getBoundingClientRect(), x = b.querySelector(`button[data-tab="${t}"]`).getBoundingClientRect(); return x.left >= r.left - 1 && x.right <= r.right + 1; }, t);
        const scrolled = await P.evaluate(() => window.scrollX + window.scrollY);
        check(`${name} · ${t}: 창이 탭 줄 아래 · 화면 안 · 불투명`, !!info && info.top >= info.barBottom - 0.5 && info.bottom <= vp.height + 1 && info.left >= -1 && info.right <= vp.width + 1 && info.alpha >= 0.99 && vis && scrolled === 0,
          info ? `${info.id} top=${Math.round(info.top)} bar=${Math.round(info.barBottom)} bottom=${Math.round(info.bottom)} a=${info.alpha} 탭보임=${vis}` : '창 없음');
        await P.screenshot({ path: `${OUT}t40r_menu_${key}_${t}.png` });
      }
      await P.tap('#menu-tabs .menu-close'); await sleep(400);
      check(`${name}: ✕ 로 닫힘`, await P.evaluate(() => document.getElementById('menu-tabs').hidden && !document.body.classList.contains('menu-open')));
      await P.context().close();
    }

    // ══ ② 화면 돌리기 ══
    const R = await open({ viewport: { width: 390, height: 844 }, ...touch });
    const size = () => R.evaluate(() => { const g = window.__game.game, c = g.canvas.getBoundingClientRect(), cam = g.scene.getScene('game').cameras.main; return { w: innerWidth, h: innerHeight, cw: Math.round(c.width), ch: Math.round(c.height), sw: g.scale.width, sh: g.scale.height, camw: cam.width, camh: cam.height }; });
    const full = (s) => s.cw === s.w && s.ch === s.h && s.sw === s.w && s.sh === s.h && s.camw === s.w && s.camh === s.h;
    let allFull = true; const log = [];
    for (const [w, h] of [[844, 390], [390, 844], [844, 390], [390, 844], [844, 390], [390, 844]]) {
      await R.setViewportSize({ width: w, height: h }); await sleep(700);
      const s = await size(); log.push(`${w}x${h}:${s.cw}x${s.ch}/cam ${s.camw}x${s.camh}`);
      if (!full(s)) allFull = false;
    }
    check('세로 → 가로 → 세로 여러 번: 캔버스 · 카메라가 화면을 꽉 채움', allFull, log.join(' '));
    // 돌리는 도중 옛 크기로 맞춰져 멈춘 경우 (실제 폰에서 생기던 일) → 스스로 다시 맞춤
    await R.setViewportSize({ width: 844, height: 390 }); await sleep(600);
    await R.evaluate(() => { const g = window.__game.game; g.scale.resize(390, 844); g.scene.getScene('game').cameras.main.setSize(390, 844); });
    const stuck = await size();
    await R.evaluate(() => window.dispatchEvent(new Event('orientationchange')));
    await sleep(900);
    const fixed = await size();
    check('옛 크기로 멈춰도 orientationchange 뒤 다시 꽉 참', !full(stuck) && full(fixed), `${stuck.cw}x${stuck.ch} → ${fixed.cw}x${fixed.ch} cam ${fixed.camw}x${fixed.camh}`);
    await R.evaluate(() => { const g = window.__game.game; g.scale.resize(390, 844); });
    await R.evaluate(() => window.visualViewport?.dispatchEvent(new Event('resize')));
    await sleep(900);
    check('주소창이 숨거나 나올 때(visualViewport)도 다시 맞춤', full(await size()));
    await R.evaluate(() => { const g = window.__game.game; g.scale.resize(390, 844); });
    await sleep(1600);
    check('이벤트를 놓쳐도 1초 안에 다시 맞춤', full(await size()));
    await R.screenshot({ path: `${OUT}t40r_rotate_land.png` });
    await R.setViewportSize({ width: 390, height: 844 }); await sleep(700);
    await R.screenshot({ path: `${OUT}t40r_rotate_portrait.png` });
    await R.context().close();

    // ══ ③ UI 크기 슬라이더 ══
    const TAP = ['btn-action', 'btn-skill', 'btn-dash', 'btn-interact', 'btn-skill2', 'btn-build', 'btn-chat', 'btn-emote', 'btn-menu', 'btn-pause', 'btn-collection', 'btn-settings'];
    const measure = (p) => p.evaluate((ids) => {
      const sz = (id) => { const e = document.getElementById(id); if (!e) return null; const r = e.getBoundingClientRect(); return r.width > 0 ? Math.min(r.width, r.height) : null; };
      const taps = Object.fromEntries(ids.map(id => [id, sz(id)]).filter(([, v]) => v !== null));
      const slots = [...document.querySelectorAll('#quickbar .quick-slot')].map(e => Math.round(e.getBoundingClientRect().width));
      const g = window.__game.game.scene.getScene('game');
      const rects = ['hud-mini', 'hp', 'corner-icons', 'minimap', 'quickbar', 'btn-chat', 'btn-emote', 'btn-action', 'btn-skill', 'btn-dash', 'btn-interact', 'btn-skill2', 'btn-build'].map(id => [id, document.getElementById(id)?.getBoundingClientRect()]).filter(([, r]) => r && r.width > 0);
      const jr = g.joystick.base.radius; rects.push(['조이스틱', new DOMRect(g.joystick.base.x - jr, g.joystick.base.y - jr, 2 * jr, 2 * jr)]);
      const hits = [];
      for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) { const a = rects[i][1], b = rects[j][1]; if (a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5) hits.push(rects[i][0] + '×' + rects[j][0]); }
      const out = rects.filter(([, r]) => r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1).map(([id]) => id);
      return { k: parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--hud-k')), act: taps['btn-action'], mini: document.getElementById('hud-mini').getBoundingClientRect().height, stick: jr, minTap: Math.min(...Object.values(taps), ...slots), hits, out };
    }, TAP);
    for (const [name, opts, key] of [['폰 세로', { viewport: { width: 390, height: 844 }, ...touch }, 'phone'], ['작은 폰', { viewport: { width: 360, height: 740 }, ...touch }, 'small'], ['가로', { viewport: { width: 844, height: 390 }, ...touch }, 'land'], ['아이패드', { ...devices['iPad (gen 7)'], deviceScaleFactor: 1 }, 'ipad']]) {
      const res = {};
      for (const sc of [0.5, 0.7, 1, 1.2]) {
        const p = await open(opts, sc);
        const m = await measure(p);
        res[sc] = m;
        check(`${name} ${sc * 100}%: 겹침 없음 · 화면 안 · 누르는 칸 36px 이상`, m.hits.length === 0 && m.out.length === 0 && m.minTap >= 36 - 0.5, `배율 ${m.k} 공격 ${Math.round(m.act)}px 최소 ${Math.round(m.minTap)}px ${m.hits.join(' ')} ${m.out.join(' ')}`);
        await p.screenshot({ path: `${OUT}t40r_scale_${key}_${sc * 100}.png` });
        if (key === 'phone') {
          await p.tap('#btn-menu'); await sleep(500);
          const pk = await p.evaluate(() => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--panel-k')));
          const tr = await p.evaluate(() => getComputedStyle(document.getElementById('cook-panel')).transform);
          const info = await panelInfo(p);
          check(`${name} ${sc * 100}%: 메뉴 창도 크기 따라감 (배율 ${pk}) · 탭 줄 아래`, !!info && info.top >= info.barBottom - 0.5 && info.bottom <= 845 && (sc === 0.7 ? Math.abs(pk - 1) < 0.01 : true) && Math.abs(parseFloat(tr.replace('matrix(', '')) - pk) < 0.01, `${tr} ${info && info.id}`);
          await p.screenshot({ path: `${OUT}t40r_scale_${key}_${sc * 100}_menu.png` });
        }
        await p.context().close();
      }
      check(`${name}: 50% < 70% (작아짐)`, res[0.5].k < res[0.7].k && res[0.5].mini < res[0.7].mini && res[0.5].act <= res[0.7].act && res[0.5].stick <= res[0.7].stick, `${res[0.5].k} < ${res[0.7].k}`);
      // 자동 기본값(폰 70% · 아이패드 100%)이 40단계 모양 (배율 1)
      check(`${name}: 70% 배율 = 70% ÷ 자동 기본값`, Math.abs(res[0.7].k - (key === 'ipad' ? 0.7 : 1)) < 0.01, `${res[0.7].k}`);
      check(`${name}: 100% ≥ 70% · 120% ≥ 100% (화면에 들어가는 만큼 커짐)`, res[1].k >= res[0.7].k && res[1.2].k >= res[1].k && (key === 'ipad' ? res[1.2].k > res[1].k && res[1].k > res[0.7].k : res[1].k > res[0.7].k), `${res[0.7].k} → ${res[1].k} → ${res[1.2].k}`);
      check(`${name}: 조이스틱도 크기 따라감`, Math.abs(res[0.5].stick - 50 * Math.max(res[0.5].k, 36 / 44)) < 1 && Math.abs(res[1.2].stick - 50 * Math.max(res[1.2].k, 36 / 44)) < 1 && res[1.2].stick > res[0.5].stick, `${res[0.5].stick} · ${res[1.2].stick}`);
    }

    check('페이지 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  } catch (e) {
    check('예외 없이 끝남', false, e.stack);
  }
  await browser.close();
  console.log(fails ? `❌ 실패 ${fails}` : '모두 통과');
  process.exit(fails ? 1 : 0);
})();
