// 42단계: 히든 캐릭터 3 "숨은 화가" (숨은 관리자)
//   ① 데이터: 값은 데이터 파일 한곳 · 규칙 값 인코딩 (비밀 방법은 화면/문서에 안 씀)
//   ② 직업 선택 화면: 8칸이 스크롤 없이 한 화면 (PC·아이패드·폰 세로·작은 폰·폰 가로)
//   ③ 해금: 혼자 · 직업 선택 중에만 · 틀리면 안 열림 · "관리자 모드" 연출 (빨강 없음 · 번쩍임 적음 · 부드러운 화면 약하게)
//   ④ 방마다: 새 방은 다시 숨김 · 이어하기에서 유지
//   ⑤ 능력: 128 LINEAR 그림 · 공격 없음 · 액자 테두리 · 그림 소환(우리 편 · 50% · 1마리 · 30초) · 오늘의 영감 · 그림 복권 이젤
const E2E = require('./lib.cjs');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { chromium } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = 3414, OUT = E2E.outDir('s42');
const D = E2E.ROOT + '/server/dist/shared/src';
const W = require(D + '/data/whisper.js');
const RULE = W.whisper3();
const { CLASSES } = require(D + '/data/classes.js');
const PT = require(D + '/data/painter.js');
const { MONSTERS } = require(D + '/data/difficulty.js');
const { BUILDINGS } = require(D + '/data/buildings.js');
const TILE = 32;

function watchReveal() {
  window.__rv = { flashes: [], start: 0 };
  const op = (css) => { const m = /opacity:\s*([\d.]+)/.exec(css || ''); return m ? parseFloat(m[1]) : 0; };
  const go = () => new MutationObserver((ms) => {
    for (const m of ms) {
      const t = m.target;
      if (m.type === 'attributes' && t.classList?.contains('hr-flash')) {
        const o = Math.max(op(m.oldValue), parseFloat(t.style.opacity || '0'));
        if (o > 0.1) window.__rv.flashes.push({ at: performance.now(), o, bg: t.style.background });
      }
      for (const n of m.addedNodes || []) if (n.id === 'hidden-reveal') window.__rv.start = performance.now();
    }
  }).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeOldValue: true, attributeFilter: ['style', 'class'] });
  if (document.documentElement) go(); else document.addEventListener('DOMContentLoaded', go);
}

(async () => {
  // ══ ① 데이터 ══
  const P0 = CLASSES.painter;
  check('규칙 값 (데이터 파일 · 인코딩)', RULE.taps === 7 && RULE.tapMs === 5000 && RULE.steps.length === 0);
  const src = ['client/src/ui/classPicker.ts', 'server/src/rooms/GameRoom.ts', 'shared/src/data/whisper.ts', 'client/index.html', 'README.md'].map(f => fs.readFileSync(path.join(E2E.ROOT, f), 'utf8')).join('\n');
  check('README 에 해금 방법이 안 보임', !/버전[^\n]{0,20}(7|일곱)\s*번|7\s*번[^\n]{0,20}버전/.test(fs.readFileSync(path.join(E2E.ROOT, 'README.md'), 'utf8')) && !/taps:\s*7/.test(src));
  check('화가 데이터: 숨은 친구 · 공격 없음 · 액자 · 체력 +20', P0 && P0.hidden && P0.secret === 'admin' && P0.noAttack && P0.paintFrame && P0.hpBonus === 20 && !P0.aura);
  // 43-2단계: 쿨 40 → 30초 · 30 → 45초 · 50 → 70% · 동시에 2마리
  check('그림 소환: 쿨 30초 · 45초 · 70% · 동시에 2마리 · 끝판왕/모서리 보스 없음',
    P0.skill.id === 'paint_summon' && P0.skill.cooldownMs === 30000 && PT.PAINT_SUMMON.power === 0.7 && PT.PAINT_SUMMON.lifeMs === 45000 && PT.PAINT_SUMMON.max === 2
    && PT.PAINT_SUMMON.pool.every(k => MONSTERS[k]?.boss && !/guardian|moon|final|king/.test(k)), JSON.stringify(PT.PAINT_SUMMON.pool));
  // 43단계 보완: 모서리 수호자(끝판왕 빼고)도 그림으로 — 원래 강함의 35% · 구역 규칙 없음
  check('그림 소환 목록에 모서리 수호자 4 (끝판왕 없음) · 50%', ['fire_guardian', 'frost_guardian', 'venom_guardian', 'shadow_guardian'].every(k => PT.PAINT_SUMMON.guardians.includes(k))
    && PT.PAINT_SUMMON.guardians.every(k => MONSTERS[k]?.boss && k !== 'overlord') && PT.PAINT_SUMMON.guardianPower === 0.5, JSON.stringify(PT.PAINT_SUMMON.guardians));
  const G = PT.INSPIRE_GROUP_CHANCE;
  check('오늘의 영감: 쿨 20초 · 좋은 50 · 나쁜 15 · 이상한 35 · 12가지', P0.skill2.id === 'inspire' && P0.skill2.cooldownMs === 20000 && G.good === 0.5 && G.bad === 0.15 && G.odd === 0.35 && PT.INSPIRES.length === 12);
  const roll = { good: 0, bad: 0, odd: 0 };
  for (let i = 0; i < 20000; i++) roll[PT.rollInspire().group]++;
  check('오늘의 영감: 뽑기 비율이 확률대로 (2만 번)', Math.abs(roll.good / 20000 - 0.5) < 0.02 && Math.abs(roll.bad / 20000 - 0.15) < 0.02 && Math.abs(roll.odd / 20000 - 0.35) < 0.02, JSON.stringify(roll));
  check('영감 이름에 무서운 말 · 빨강 없음', PT.INSPIRES.every(d => !/피|죽|저주|공포|무서/.test(d.name)) && !/#f00\b|#ff0000|0xff0000/i.test(fs.readFileSync(path.join(E2E.ROOT, 'client/src/scenes/PainterFx.ts'), 'utf8')));
  const lw = PT.LOTTERY_PRIZES.reduce((s, p) => s + p.weight, 0);
  check('그림 복권: 하루 3장 · 꽝 "다음 기회에! 🍀" · 장비는 낮은 확률', PT.LOTTERY.perDay === 3 && PT.LOTTERY_PRIZES.some(p => p.id === 'none' && p.name === '다음 기회에! 🍀')
    && PT.LOTTERY_PRIZES.find(p => p.id === 'gear').weight / lw <= 0.1, `장비 ${(PT.LOTTERY_PRIZES.find(p => p.id === 'gear').weight / lw * 100).toFixed(0)}%`);
  check('이젤: 화가만 · 한 판에 하나', BUILDINGS.easel && BUILDINGS.easel.classOnly === 'painter' && BUILDINGS.easel.unique && BUILDINGS.easel.lottery);

  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1', DAY_SECONDS: '900', NIGHT_SECONDS: '900' });
  const browser = await chromium.launch();
  const errors = [];
  const open = async (ctxOpts = {}, room = '', soft = false) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, ...ctxOpts });
    const p = await ctx.newPage();
    p.on('pageerror', e => errors.push(e.message));
    await p.addInitScript((soft) => {
      localStorage.setItem('coop-survival.tutorialDone', '1');
      localStorage.setItem('coop-survival.settings', JSON.stringify({ softScreen: soft }));
    }, soft);
    await p.addInitScript(watchReveal);
    await p.goto(`http://localhost:${PORT}/?${room ? `room=${room}&` : ''}debug=1&quick=1`);
    await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
    await sleep(500);
    return p;
  };
  const dbg = (p, o) => p.evaluate((o) => window.__game.room.send('debug', o), o);
  const send = (p, t, o) => p.evaluate(([t, o]) => window.__game.room.send(t, o), [t, o]);
  const bits = (p) => p.evaluate(() => window.__game.room.state.hidden);
  const me = (p) => p.evaluate(() => { const r = window.__game.room; const m = r.state.players.get(r.sessionId); return { cls: m.cls, hp: m.maxHp, x: m.x, y: m.y, hat: m.hat, paint: m.paint }; });
  const pause = (p, on) => p.evaluate((on) => { const l = window.__game.game.loop; on ? l.sleep() : l.wake(); }, on);
  const openSettings = async (p, touch) => {
    const sel = '#class-settings';
    if (touch) await p.locator(sel).tap(); else await p.click(sel);
    await sleep(300);
  };
  const tapVersion = async (p, n, touch, gap = 120) => {
    await p.locator('#set-version').scrollIntoViewIfNeeded();
    const b = await p.locator('#set-version').boundingBox();
    await pause(p, true);
    for (let i = 0; i < n; i++) { const x = b.x + b.width / 2, y = b.y + b.height / 2; if (touch) await p.touchscreen.tap(x, y); else await p.mouse.click(x, y); await sleep(gap); }
    await pause(p, false);
  };
  const closeSettings = (p) => p.evaluate(() => { const m = document.getElementById('settings-modal'); if (m && !m.hidden) m.querySelector('[data-close], .modal-close, button.close')?.click(); if (m) m.hidden = true; });
  const info = async (p) => {
    await p.evaluate(() => { window.__ai = null; if (!window.__aiHook) { window.__aiHook = 1; window.__game.room.onMessage('allyInfo', (e) => (window.__ai = e)); } });
    await dbg(p, { action: 'allyInfo' });
    await p.waitForFunction(() => window.__ai, null, { timeout: 5000 });
    return p.evaluate(() => window.__ai);
  };
  const monHp = (p, id) => p.evaluate((id) => { const m = window.__game.room.state.monsters.get(id); return m ? { hp: m.hp, x: m.x, y: m.y, ally: m.ally } : null; }, id);
  const monIds = (p) => p.evaluate(() => [...window.__game.room.state.monsters.entries()].map(([id, m]) => ({ id, kind: m.kind, x: m.x, y: m.y, hp: m.hp, ally: m.ally })));

  try {
    // ══ ② 직업 선택 화면 (8칸 · 스크롤 없음) ══
    const DEV = [
      ['PC', { viewport: { width: 1280, height: 800 } }],
      ['아이패드', { viewport: { width: 1024, height: 768 }, hasTouch: true, isMobile: true }],
      ['폰 세로', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }],
      ['작은 폰', { viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }],
      ['폰 가로', { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }],
    ];
    for (const [name, opt] of DEV) {
      const p = await open(opt);
      for (const k of [undefined, 'box', 'admin']) await dbg(p, { action: 'hiddenOpen', k });
      await sleep(700);
      const fit = await p.evaluate(() => {
        const card = document.querySelector('#class-modal .modal-card');
        const cs = [...document.querySelectorAll('#class-cards .class-card')];
        const vh = innerHeight, vw = innerWidth;
        const gear = document.getElementById('class-settings')?.getBoundingClientRect();
        return { n: cs.length, scroll: card.scrollHeight > card.clientHeight + 1, inView: cs.every(c => { const r = c.getBoundingClientRect(); return r.top >= 0 && r.bottom <= vh && r.left >= 0 && r.right <= vw && r.width > 0; }),
          painter: !!document.querySelector('#class-cards .class-card[data-cls="painter"]'), gear: !!gear && gear.width > 0 && gear.top >= 0 && gear.bottom <= vh };
      });
      check(`${name}: 8칸 · 스크롤 없이 한 화면 · ⚙️ 보임`, fit.n === 8 && !fit.scroll && fit.inView && fit.painter && fit.gear, JSON.stringify(fit));
      await p.screenshot({ path: `${OUT}t42_picker_${name.replace(/ /g, '')}.png` });
      if (name === '폰 세로') {
        await p.locator('#class-cards .class-card[data-cls="painter"]').tap(); await sleep(400);
        const t = await p.evaluate(() => document.getElementById('class-detail').innerText);
        check('폰 세로: 화가 칸 누르면 설명 펼침', /그림 소환/.test(t) && /오늘의 영감/.test(t));
        await p.screenshot({ path: `${OUT}t42_picker_detail.png` });
      }
      await p.context().close();
    }

    // ══ ③ 해금 ══
    const X = await open();
    check('처음엔 화가 칸 없음', !(await X.evaluate(() => !!document.querySelector('.class-card[data-cls="painter"]'))));
    await openSettings(X, false);
    const top = await X.evaluate(() => {
      const v = document.getElementById('set-version'); v.scrollIntoView({ block: 'center' }); const r = v.getBoundingClientRect();
      return { txt: v.textContent, hit: document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === v, cls: !document.getElementById('class-modal').hidden };
    });
    check('직업 선택 창 위에 설정 창 · 맨 아래 작은 버전 글씨', top.hit && top.cls && /^v\d/.test(top.txt), JSON.stringify(top));
    await tapVersion(X, RULE.taps - 1, false);
    await sleep(800);
    check('모자라게 누름 → 안 열림', (await bits(X)) === 0);
    await sleep(RULE.tapMs + 200);
    await tapVersion(X, RULE.taps, false, Math.ceil(RULE.tapMs / (RULE.taps - 1)) + 60);
    await sleep(800);
    check('너무 천천히 누름 → 안 열림', (await bits(X)) === 0);
    await X.context().close();

    // 직업을 이미 고른 뒤 (선택 창 닫힘) → 안 열림
    const Y = await open();
    await Y.click('#class-cards .class-card[data-cls="warrior"]'); await sleep(700);
    await Y.click('#btn-settings'); await sleep(300);
    await tapVersion(Y, RULE.taps, false);
    await sleep(800);
    check('직업 선택 창이 닫혀 있으면 → 안 열림', (await bits(Y)) === 0);
    await Y.context().close();

    // PC 혼자: 맞게 → 열림 + 연출
    const A = await open();
    const code = await A.evaluate(() => window.__game.room.roomId);
    await openSettings(A, false);
    await tapVersion(A, RULE.taps, false);
    await sleep(900);
    check('PC 혼자: 열림 (화가만)', (await bits(A)) === 4, String(await bits(A)));
    const ty = await A.evaluate(() => ({ root: !!document.querySelector('#hidden-reveal.painter-reveal'), type: document.querySelector('.pr-type')?.textContent || '', settings: document.getElementById('settings-modal').hidden }));
    check('연출: 위쪽에 "관리자 모드…" 타자기 · 설정 창 닫힘', ty.root && /관리자/.test(ty.type) && ty.settings, JSON.stringify(ty));
    await A.screenshot({ path: `${OUT}t42_reveal_type.png` });
    await sleep(700);
    await A.screenshot({ path: `${OUT}t42_reveal_sweep.png` });
    await sleep(1800);
    const rv = await A.evaluate(() => {
      const root = document.getElementById('hidden-reveal');
      const html = root ? root.innerHTML : '';
      return { txt: root?.innerText || '', art: root?.querySelector('.pr-art')?.getAttribute('src') || '', sweep: !!root?.querySelector('.pr-sweep'), type: root?.querySelector('.pr-type')?.textContent || '',
        red: /#f00\b|#ff0000|rgb\(255,\s*0,\s*0\)|\bred\b/i.test(html), flashes: window.__rv.flashes };
    });
    check('연출: 붓 자국 · 화가 등장 · "✨ 히든 캐릭터 해금! 숨은 화가 ✨"', rv.sweep && /painter_reveal/.test(rv.art) && /✨ 히든 캐릭터 해금! 숨은 화가 ✨/.test(rv.txt) && /관리자 모드/.test(rv.type), JSON.stringify({ ...rv, txt: rv.txt.slice(0, 80), flashes: rv.flashes.length }));
    const fl = rv.flashes;
    const perSec = fl.length ? Math.max(...fl.map(f => fl.filter(g => g.at >= f.at && g.at < f.at + 1000).length)) : 0;
    check('연출: 빨강 없음 · 번쩍임 1초에 2번 이하', !rv.red && perSec <= 2 && fl.every(f => !/255,\s*0,\s*0|#f00/i.test(f.bg)), `번쩍임 ${fl.length}회`);
    await A.screenshot({ path: `${OUT}t42_reveal_title.png` });
    await sleep(3500);
    check('연출 뒤 직업 칸에 화가', await A.evaluate(() => !!document.querySelector('#class-cards .class-card[data-cls="painter"]') && !document.getElementById('hidden-reveal')));

    // 같은 방에 들어온 다른 사람도 고를 수 있음
    const B2 = await open({}, code);
    check('같은 방 다른 사람도 화가 칸', await B2.evaluate(() => !!document.querySelector('#class-cards .class-card[data-cls="painter"]')));
    await B2.context().close();

    // 이어하기 저장
    await dbg(A, { action: 'saveNow' }); await sleep(1500);
    const f = path.join(E2E.outDir(`saves_${PORT}`), `${code}.save.json`);
    let saved = null;
    if (fs.existsSync(f)) { const t = fs.readFileSync(f, 'utf8'); saved = JSON.parse(t.startsWith('z1:') ? zlib.inflateRawSync(Buffer.from(t.slice(3), 'base64')).toString('utf8') : t); }
    check('이어하기 저장: 화가 해금 기록', saved && saved.hidden3 === true && !saved.hidden && !saved.hidden2, JSON.stringify(saved && { h: saved.hidden, h2: saved.hidden2, h3: saved.hidden3 }));

    // 새 방은 다시 숨김
    const N = await open();
    await N.evaluate(() => { window.__ce = []; window.__game.room.onMessage('classError', (e) => window.__ce.push(e.reason)); window.__game.room.send('chooseClass', { cls: 'painter' }); });
    await sleep(600);
    const nn = await N.evaluate(() => ({ h: window.__game.room.state.hidden, card: !!document.querySelector('.class-card[data-cls="painter"]'), err: window.__ce }));
    check('새 방: 다시 숨김 · 못 고름', nn.h === 0 && !nn.card && nn.err.length > 0 && (await me(N)).cls !== 'painter', JSON.stringify(nn));
    await N.context().close();

    // 이어하기: 모두 나간 뒤 같은 코드 → 유지
    await A.context().close();
    await sleep(1500);
    const R = await open({}, code);
    await sleep(500);
    check('이어하기: 같은 판이면 해금 유지', (await R.evaluate(() => window.__game.room.roomId)) === code && ((await bits(R)) & 4) !== 0 && await R.evaluate(() => !!document.querySelector('.class-card[data-cls="painter"]')));
    await R.context().close();

    // 폰 혼자 (손가락) · 부드러운 화면이면 약하게
    const T = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }, '', true);
    await openSettings(T, true);
    await tapVersion(T, RULE.taps, true);
    await sleep(3200);
    const tr = await T.evaluate(() => ({ h: window.__game.room.state.hidden, fl: window.__rv.flashes.map(f => f.o), soft: document.getElementById('hidden-reveal')?.classList.contains('soft') ?? null }));
    check('폰 혼자 (손가락): 열림', tr.h === 4, JSON.stringify(tr));
    check('부드러운 화면: 번쩍임 약하게', tr.fl.every(o => o <= 0.3), JSON.stringify(tr));
    await T.screenshot({ path: `${OUT}t42_reveal_phone.png` });
    await T.context().close();

    // ══ ⑤ 능력 ══
    const P = await open();
    const room = await P.evaluate(() => window.__game.room.roomId);
    await dbg(P, { action: 'hiddenOpen', k: 'admin' }); await sleep(800);
    await P.click('#class-cards .class-card[data-cls="painter"]'); await sleep(800);
    const m0 = await me(P);
    const look = await P.evaluate(() => {
      const g = window.__game.game.scene.getScene('game'); const v = g.localView;
      const gl = g.renderer.gl;
      const mag = (key) => { const src = g.textures.get(key).source[0]; const prev = gl.getParameter(gl.TEXTURE_BINDING_2D); gl.bindTexture(gl.TEXTURE_2D, src.glTexture.webGLTexture); const f = gl.getTexParameter(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER); gl.bindTexture(gl.TEXTURE_2D, prev); return f === gl.LINEAR ? 'LINEAR' : f === gl.NEAREST ? 'NEAREST' : f; };
      return { key: v.spriteKey, filter: mag('painter_walk'), easel: mag('easel_lottery'), brush: mag('brush_stroke'), fw: g.textures.get('painter_walk').get(0).width, sx: v.body?.scaleX ?? null };
    });
    check('화가로 시작 · 체력 +20', m0.cls === 'painter' && m0.hp === 120, JSON.stringify(m0));
    check('그림: 128칸 LINEAR · 이젤 · 붓 자국도 LINEAR', look.key === 'painter' && look.fw === 128 && look.filter === 'LINEAR' && look.easel === 'LINEAR' && look.brush === 'LINEAR', JSON.stringify(look));
    await dbg(P, { action: 'god' });
    await P.evaluate(() => { const r = window.__game.room; window.__ev = { splash: [], melt: [], inspire: [] }; r.onMessage('paintSplash', e => window.__ev.splash.push(e)); r.onMessage('paintMelt', e => window.__ev.melt.push(e)); r.onMessage('inspire', e => window.__ev.inspire.push(e)); });

    // 공격 없음 + 액자 테두리
    await dbg(P, { action: 'spawn', kind: 'troll', dx: 44, dy: 0 });
    await sleep(400);
    const troll = (await monIds(P)).find(m => m.kind === 'troll');
    const h0 = (await monHp(P, troll.id)).hp;
    const t0 = Date.now();
    for (let i = 0; i < 6; i++) { await send(P, 'attack', { ax: 1, ay: 0 }); await sleep(450); }
    const h1 = (await monHp(P, troll.id))?.hp ?? 0;
    const sec = (Date.now() - t0) / 1000;
    const lost = h0 - h1;
    const frameMax = PT.PAINT_FRAME.dps * (sec + 0.6) + 2;
    check('공격 없음: 붓 휘둘러도 액자 피해만 (근접 피해 0)', lost > 0 && lost <= frameMax, `잃은 체력 ${lost.toFixed(1)} · 액자만이면 최대 ${frameMax.toFixed(1)} (${sec.toFixed(1)}초)`);
    const sp = await P.evaluate(() => window.__ev.splash.flat ? window.__ev.splash.flatMap(e => e.ids) : []);
    check('액자 안 적: 물감 범벅 (paintSplash)', sp.includes(troll.id), String(sp.length));
    await P.screenshot({ path: `${OUT}t42_frame.png` });
    await dbg(P, { action: 'nuke' }); await sleep(600);

    // 그림 소환 (첫 번째는 일반 보스로 고정해서 70% 확인 · 모서리 수호자는 맨 끝에서)
    await dbg(P, { action: 'paintKind', kind: PT.PAINT_SUMMON.pool[0] });
    await P.mouse.move(900, 400); await sleep(100);
    await P.keyboard.press('KeyQ'); await sleep(700);
    let ai = await info(P);
    const a1 = ai.allies[0];
    check('그림 소환: 우리 편 보스 1마리 (일반 보스)', ai.allies.length === 1 && PT.PAINT_SUMMON.pool.includes(a1.kind) && a1.owner === (await P.evaluate(() => window.__game.room.sessionId)), JSON.stringify(ai.allies));
    check('그림 소환: 피해 70% · 45초', a1.damage === Math.max(1, Math.round(MONSTERS[a1.kind].damage * 0.7)) && a1.left > 43000 && a1.left <= 45000, JSON.stringify(a1));
    const view = await P.evaluate((id) => { const g = window.__game.game.scene.getScene('game'); const v = g.monsters.get(id); return v ? { ally: v.isAlly, label: v.allyLabel?.text, outline: !!v.outline } : null; }, a1.id);
    check('그림: 무지개 테두리 · 이름표 "🎨 그림 ○○○"', view && view.ally && view.outline && view.label === `🎨 그림 ${MONSTERS[a1.kind].name}`, JSON.stringify(view));
    check('그림: 보스 체력바에 안 나옴 · 적 수에 안 셈', ai.stats.by.ally === 1 && await P.evaluate(() => { const b = document.getElementById('boss-bar'); return !b || b.hidden || getComputedStyle(b).display === 'none'; }), JSON.stringify(ai.stats));
    await P.screenshot({ path: `${OUT}t42_summon.png` });

    // 진짜 보스와 체력 비교 (70%) — 멀리 소환해서 바로 치움
    await dbg(P, { action: 'spawn', kind: a1.kind, dx: 0, dy: 900 }); await sleep(400);
    const real = (await monIds(P)).find(m => m.kind === a1.kind && !m.ally);
    const realMax = real ? await P.evaluate((id) => window.__game.room.state.monsters.get(id).maxHp, real.id) : 0;
    check('그림 소환: 체력 = 원래 보스의 70%', real && Math.abs(a1.maxHp - Math.round(realMax * 0.7)) <= 1, `그림 ${a1.maxHp} · 원래 ${realMax}`);
    await dbg(P, { action: 'nuke' }); await sleep(500);
    ai = await info(P);
    check('적 전체 공격에도 그림은 안 다침', ai.allies.length === 1 && ai.allies[0].hp === a1.maxHp, JSON.stringify(ai.allies.map(a => a.hp)));

    // 다른 플레이어 (전사) 가 그림을 때려도 안 다침
    const Q = await open({}, room);
    await Q.click('#class-cards .class-card[data-cls="warrior"]'); await sleep(700);
    const ap = await monHp(P, a1.id);
    await dbg(Q, { action: 'tp', x: ap.x - 30, y: ap.y });
    await sleep(300);
    for (let i = 0; i < 4; i++) { await send(Q, 'attack', { ax: 1, ay: 0 }); await sleep(450); }
    check('그림: 플레이어 공격에 안 다침', (await monHp(P, a1.id))?.hp === a1.maxHp, JSON.stringify(await monHp(P, a1.id)));

    // 그림이 적을 때림 (처치 보상은 화가에게)
    const ap2 = await monHp(P, a1.id);
    await dbg(P, { action: 'spawn', kind: 'zombie', dx: ap2.x - m0.x + 60, dy: ap2.y - m0.y });
    await sleep(2500);
    const zs = (await monIds(P)).filter(m => m.kind === 'zombie');
    check('그림이 가까운 적과 싸움', zs.length === 0 || zs.some(z => z.hp < MONSTERS.zombie.hp), JSON.stringify(zs.map(z => z.hp)));

    // 43-2단계: 동시에 2마리 — 쿨 초기화 영감 → 다시 소환하면 2마리, 한 번 더 하면 가장 오래된 그림이 녹고 2마리
    await dbg(P, { action: 'inspire', id: 'cool_reset' }); await sleep(400);
    ai = await info(P);
    check('영감 "쿨타임 싹 초기화": 내 쿨 0', ai.skill === 0 && ai.skill2 === 0, JSON.stringify({ s: ai.skill, s2: ai.skill2 }));
    await P.keyboard.press('KeyQ'); await sleep(700);
    ai = await info(P);
    let melt = await P.evaluate(() => window.__ev.melt);
    check('그림 소환: 동시에 2마리 (앞 그림도 그대로)', ai.allies.length === 2 && ai.allies.some(a => a.id === a1.id) && !melt.some(e => e.id === a1.id), JSON.stringify({ n: ai.allies.length, melt }));
    await dbg(P, { action: 'inspire', id: 'cool_reset' }); await sleep(400);
    await P.keyboard.press('KeyQ'); await sleep(700);
    ai = await info(P);
    melt = await P.evaluate(() => window.__ev.melt);
    check('그림 소환: 3번째면 가장 오래된 그림이 물감처럼 녹고 2마리', ai.allies.length === 2 && !ai.allies.some(a => a.id === a1.id) && melt.some(e => e.id === a1.id && e.why === 'replace'), JSON.stringify({ n: ai.allies.length, melt }));
    check('그림 소환: 쿨타임 30초', ai.skill > 28000 && ai.skill <= 30000, String(ai.skill));
    const a2 = ai.allies.reduce((x, y) => (y.left > x.left ? y : x));

    // 오늘의 영감 — 하나씩 결과 고정해서 확인
    const ins = async (id) => { await dbg(P, { action: 'inspire', id }); await sleep(450); return P.evaluate(() => ({ banner: document.getElementById('inspire-banner')?.innerText || '', shown: !!document.getElementById('inspire-banner') && !document.getElementById('inspire-banner').hidden })); };
    await dbg(P, { action: 'god' }); await dbg(P, { action: 'hurt', amount: 60 }); await sleep(300); await dbg(P, { action: 'god' }); await sleep(200);
    await P.evaluate(() => (window.__hpBefore = (() => { const r = window.__game.room; return r.state.players.get(r.sessionId).hp; })()));
    let b = await ins('rainbow_rain');
    const hpAfter = await P.evaluate(() => { const r = window.__game.room; return { now: r.state.players.get(r.sessionId).hp, before: window.__hpBefore }; });
    check('영감 결과 이름이 화면 위에 (🌈 무지개 비)', b.shown && /무지개 비/.test(b.banner), b.banner);
    await P.screenshot({ path: `${OUT}t42_inspire_banner.png` });
    check('무지개 비: 주변 아군 회복', hpAfter.now > hpAfter.before, JSON.stringify(hpAfter));
    const c0 = await P.evaluate(() => window.__game.room.state.coins);
    await ins('candy_rain');
    check('별사탕 비: 별사탕 조금', (await P.evaluate(() => window.__game.room.state.coins)) > c0);
    await ins('happy_feet'); ai = await info(P);
    check('신나는 발걸음: 이동 속도 ↑ (10초)', (ai.paint & PT.PAINT_BIT.happy) !== 0 && PT.paintSpeedMul(PT.PAINT_BIT.happy) > 1);
    await ins('tiny'); await sleep(400); ai = await info(P);
    const tinyScale = await P.evaluate(() => window.__game.game.scene.getScene('game').localView.body.scaleX);
    check('꼬마 화가: 작아지고 느려짐', (ai.paint & PT.PAINT_BIT.tiny) !== 0 && PT.paintSpeedMul(PT.PAINT_BIT.tiny) < 1 && tinyScale < look.sx * 0.8, `scale ${tinyScale} / ${look.sx}`);
    await ins('slippery'); ai = await info(P);
    const qi = await info(Q);
    check('미끌미끌 물감 비: 모두 미끄러움', (ai.paint & PT.PAINT_BIT.slippery) !== 0 && (qi.paint & PT.PAINT_BIT.slippery) !== 0);
    await ins('nap'); ai = await info(P);
    const qn = await info(Q);
    check('꾸벅꾸벅 낮잠: 화가 혼자 잠듦', (ai.paint & PT.PAINT_BIT.nap) !== 0 && (qn.paint & PT.PAINT_BIT.nap) === 0 && PT.paintSpeedMul(PT.PAINT_BIT.nap) === 0);
    await P.screenshot({ path: `${OUT}t42_inspire_bad.png` });
    await sleep(5300); ai = await info(P);
    check('낮잠은 5초 뒤 깸', (ai.paint & PT.PAINT_BIT.nap) === 0, String(ai.paint));
    // 춤: 근처 몬스터가 안 움직임
    for (let i = 0; i < 3; i++) await dbg(P, { action: 'spawn', kind: 'zombie', dx: -200, dy: -150 + i * 60 });
    await sleep(300);
    await ins('dance');
    const d0 = (await monIds(P)).filter(m => m.kind === 'zombie');
    await sleep(1500);
    const d1 = (await monIds(P)).filter(m => m.kind === 'zombie');
    // 그림(우리 편)이 때려서 밀린 몬스터는 빼고 (넉백)
    const moved = d0.map(m => { const n = d1.find(k => k.id === m.id); return n && n.hp >= m.hp ? Math.hypot(n.x - m.x, n.y - m.y) : 0; });
    const danceV = await P.evaluate((ids) => { const g = window.__game.game.scene.getScene('game'); return ids.filter(id => g.monsters.get(id)?.danceTween?.isPlaying?.()).length; }, d0.map(m => m.id));
    check('몬스터 댄스 타임: 움직이지 않고 춤', d0.length >= 3 && moved.every(d => d < 4) && danceV >= 1, `이동 ${moved.map(d => d.toFixed(1))} · 춤 ${danceV}`);
    await P.screenshot({ path: `${OUT}t42_inspire_dance.png` });
    // 고무 오리: 지나간 줄의 몬스터 튕김
    await dbg(P, { action: 'nuke' }); await sleep(400);
    for (const dx of [-220, 220]) await dbg(P, { action: 'spawn', kind: 'troll', dx, dy: 0 });
    await sleep(200);
    await ins('dance'); // 제자리에 묶어 두고
    const k0 = (await monIds(P)).filter(m => m.kind === 'troll');
    await ins('duck');
    await sleep(1300);
    await P.screenshot({ path: `${OUT}t42_inspire_duck.png` });
    await sleep(1600);
    const k1 = (await monIds(P)).filter(m => m.kind === 'troll');
    const pushed = k0.filter(m => { const n = k1.find(k => k.id === m.id); return !n || (Math.abs(n.y - m.y) > 30 && n.hp < m.hp); }).length;
    check('커다란 고무 오리: 지나가며 몬스터 튕김', pushed >= 1, JSON.stringify(k0.map(m => ({ y: m.y, hp: m.hp, n: k1.find(k => k.id === m.id) && { y: k1.find(k => k.id === m.id).y, hp: k1.find(k => k.id === m.id).hp } }))));
    await dbg(P, { action: 'nuke' }); await sleep(300);
    // 모자 파티
    await ins('hats');
    const hp1 = await me(P), hq1 = await me(Q);
    check('모자 파티: 모두에게 랜덤 모자', !!hp1.hat && !!hq1.hat, `${hp1.hat} · ${hq1.hat}`);
    // 연필 스케치
    await ins('sketch');
    const sk = await P.evaluate(() => ({ cls: document.body.classList.contains('sketch-world'), f: document.querySelector('#game canvas').style.filter }));
    check('연필 스케치 세상: 흑백 화면', sk.cls && /grayscale/.test(sk.f), JSON.stringify(sk));
    await P.screenshot({ path: `${OUT}t42_inspire_sketch.png` });
    // 이름표 ???
    await ins('mystery');
    const my = await Q.evaluate(() => { const g = window.__game.game.scene.getScene('game'); const labels = [g.localView, ...g.players.values()].map(v => v.label?.text || ''); return labels; });
    check('이름표가 ???: 모든 캐릭터 머리 위', my.length >= 2 && my.every(t => /\?\?\?/.test(t)), JSON.stringify(my));
    await Q.screenshot({ path: `${OUT}t42_inspire_mystery.png` });
    const evs = await P.evaluate(() => window.__ev.inspire.map(e => e.id));
    check('영감 결과가 모두에게 전해짐', ['rainbow_rain', 'candy_rain', 'happy_feet', 'tiny', 'slippery', 'nap', 'dance', 'duck', 'hats', 'sketch', 'mystery', 'cool_reset'].every(id => evs.includes(id)), evs.join(','));
    // 진짜 버튼 (X): 쿨 20초
    await dbg(P, { action: 'inspire', id: 'cool_reset' }); await sleep(300);
    const before = (await P.evaluate(() => window.__ev.inspire.length));
    await P.keyboard.press('KeyX'); await sleep(500);
    ai = await info(P);
    check('오늘의 영감 버튼: 랜덤 하나 · 쿨 20초', (await P.evaluate(() => window.__ev.inspire.length)) === before + 1 && ai.skill2 > 18500 && ai.skill2 <= 20000, String(ai.skill2));

    // ── 그림 복권 이젤 ──
    await dbg(P, { action: 'give', res: { wood: 200, stone: 200 } });
    const pp = await me(P);
    const ptx = Math.floor(pp.x / TILE), pty = Math.floor(pp.y / TILE);
    await P.evaluate(() => { window.__be = []; window.__game.room.onMessage('buildError', (e) => window.__be.push(e.reason)); });
    await Q.evaluate(() => { window.__be = []; window.__game.room.onMessage('buildError', (e) => window.__be.push(e.reason)); });
    await send(Q, 'build', { kind: 'easel', tx: ptx - 3, ty: pty + 3 }); await sleep(400);
    const qErr = await Q.evaluate(() => window.__be);
    check('이젤: 화가가 아니면 못 지음', qErr.some(r => /숨은 화가만/.test(r)), JSON.stringify(qErr));
    let easel = null;
    for (const [dx, dy] of [[2, 0], [0, 2], [-2, 0], [0, -2], [3, 1], [1, 3]]) {
      await send(P, 'build', { kind: 'easel', tx: ptx + dx, ty: pty + dy }); await sleep(300);
      easel = await P.evaluate(() => { for (const [id, b] of window.__game.room.state.buildings.entries()) if (b.kind === 'easel') return { id, tx: b.tx, ty: b.ty }; return null; });
      if (easel) break;
    }
    check('이젤: 화가는 지을 수 있음', !!easel, JSON.stringify(await P.evaluate(() => window.__be)));
    await dbg(P, { action: 'finishBuilds' }); await sleep(500);
    await send(P, 'build', { kind: 'easel', tx: ptx - 2, ty: pty - 3 }); await sleep(400);
    const nEasel = await P.evaluate(() => [...window.__game.room.state.buildings.values()].filter(b => b.kind === 'easel').length);
    check('이젤: 한 판에 1개', nEasel === 1, String(nEasel));
    await P.screenshot({ path: `${OUT}t42_easel.png` });
    // 긁기 창: 문질러 긁기
    await dbg(P, { action: 'tp', x: (easel.tx + 0.5) * TILE, y: (easel.ty + 1.8) * TILE }); await sleep(500);
    const hint = await P.evaluate(() => document.body.innerText.includes('그림 복권 긁기'));
    await P.keyboard.press('KeyE'); await sleep(700);
    const sc = await P.evaluate(() => !!document.getElementById('scratch-card') && !document.getElementById('scratch-card').hidden);
    check('이젤 앞에서 "그림 복권 긁기" → 긁기 창', sc, `안내 ${hint}`);
    await sleep(500);
    await P.screenshot({ path: `${OUT}t42_scratch_before.png` });
    const cv = await P.locator('#scratch-card .sc-cover').boundingBox();
    for (let row = 0; row < 9; row++) {
      const y = cv.y + cv.height * (0.18 + row * 0.07);
      await P.mouse.move(cv.x + cv.width * 0.15, y); await P.mouse.down();
      for (let k = 1; k <= 8; k++) await P.mouse.move(cv.x + cv.width * (0.15 + 0.7 * k / 8), y);
      await P.mouse.up();
    }
    await sleep(500);
    const res1 = await P.evaluate(() => { const b = document.getElementById('scratch-card'); return { gone: !!b.querySelector('.sc-cover.gone'), msg: b.querySelector('.sc-msg').innerText, prize: b.querySelector('.sc-prize').textContent, open: b.querySelector('.sc-open')?.getAttribute('src') }; });
    check('문질러 긁으면 결과 (easel_lottery_open 위에 상품 아이콘)', res1.gone && !!res1.prize && /easel_lottery_open/.test(res1.open) && /2장 남았어요/.test(res1.msg), JSON.stringify(res1));
    await P.screenshot({ path: `${OUT}t42_scratch_after.png` });
    await P.click('#scratch-card .sc-close'); await sleep(200);
    // 하루 3장
    const scr = async (pg) => { await pg.evaluate(() => { window.__sr = null; if (!window.__srHook) { window.__srHook = 1; window.__game.room.onMessage('scratchResult', (e) => (window.__sr = e)); } }); await send(pg, 'scratch', { id: easel.id }); await pg.waitForFunction(() => window.__sr, null, { timeout: 4000 }); return pg.evaluate(() => window.__sr); };
    const r2 = await scr(P), r3 = await scr(P), r4 = await scr(P);
    check('한 사람당 하루 3장', r2.ok && r3.ok && r3.left === 0 && !r4.ok && /하루 3장/.test(r4.reason), JSON.stringify([r2, r3, r4].map(r => `${r.ok}/${r.left}/${r.prize || r.reason}`)));
    await dbg(Q, { action: 'tp', x: (easel.tx + 0.5) * TILE + 600, y: (easel.ty + 0.5) * TILE }); await sleep(400);
    const qFar = await scr(Q);
    check('이젤 앞이 아니면 못 긁음', !qFar.ok && /이젤 앞/.test(qFar.reason), JSON.stringify(qFar));
    await dbg(Q, { action: 'tp', x: (easel.tx + 0.5) * TILE, y: (easel.ty + 1.8) * TILE }); await sleep(400);
    const qr = await scr(Q);
    check('누구나 긁을 수 있음 (사람마다 따로 3장)', qr.ok && qr.left === 2, JSON.stringify(qr));
    // 상품 확률 (서버와 같은 함수, 1만 번)
    const cnt = {}; for (let i = 0; i < 10000; i++) { const p = PT.rollLottery(); cnt[p.id] = (cnt[p.id] || 0) + 1; }
    check('복권 상품 비율이 데이터대로', PT.LOTTERY_PRIZES.every(p => Math.abs(cnt[p.id] / 10000 - p.weight / lw) < 0.02), JSON.stringify(cnt));

    // 그림은 45초 뒤 녹아 사라짐 (먼저 그린 그림도 함께)
    ai = await info(P);
    const left = ai.allies.find(a => a.id === a2.id)?.left ?? 0;
    if (left > 0) await sleep(left + 1200);
    ai = await info(P);
    const melt2 = await P.evaluate(() => window.__ev.melt);
    check('그림: 45초 뒤 물감처럼 녹아 사라짐', ai.allies.length === 0 && !ai.allies.some(a => a.id === a2.id) && melt2.some(e => e.id === a2.id && (e.why === 'time' || e.why === 'hurt')), JSON.stringify(melt2.slice(-2)));

    // 43단계 보완: 모서리 수호자 그림 — 50%(43-2단계) · 구역 규칙 없음 (구역 밖에서 구역 있는 보스도 때림)
    await dbg(P, { action: 'inspire', id: 'cool_reset' }); await sleep(300);
    await dbg(P, { action: 'paintKind', kind: 'fire_guardian' });
    await P.keyboard.press('KeyQ'); await sleep(700);
    ai = await info(P);
    const g1 = ai.allies[0];
    check('모서리 수호자 그림: 화난 고추 · 50% (체력 · 피해) · 구역 없음', ai.allies.length === 1 && g1.kind === 'fire_guardian' && g1.power === 0.5
      && g1.maxHp === Math.max(1, Math.round(g1.base * 0.5)) && g1.damage === Math.max(1, Math.round(MONSTERS.fire_guardian.damage * 0.5)) && g1.zone === false, JSON.stringify(g1));
    const gv = await P.evaluate((id) => { const v = window.__game.game.scene.getScene('game').monsters.get(id); return v ? v.allyLabel?.text : null; }, g1.id);
    check('모서리 수호자 그림 이름표', gv === `🎨 그림 ${MONSTERS.fire_guardian.name}`, String(gv));
    await P.screenshot({ path: `${OUT}t42_summon_guardian.png` });
    const pm = await me(P);
    await dbg(P, { action: 'spawn', kind: 'golem', dx: g1.x - pm.x + 70, dy: g1.y - pm.y, zone: 8 }); await sleep(300);
    const zg = (await monIds(P)).find(m => m.kind === 'golem' && !m.ally);
    const zi = await P.evaluate(async (id) => { window.__zi = undefined; window.__game.room.onMessage('zoneInfo', (e) => (window.__zi = e)); window.__game.room.send('debug', { action: 'zoneInfo', id }); for (let i = 0; i < 20 && window.__zi === undefined; i++) await new Promise(r => setTimeout(r, 100)); return window.__zi; }, zg.id);
    const zh0 = zg.hp;
    await sleep(3500);
    const zh1 = (await monHp(P, zg.id))?.hp ?? 0;
    check('모서리 수호자 그림: 구역 있는 보스를 구역 밖에서도 때림', zi && zi.r === 8 && zh1 < zh0, `구역 ${JSON.stringify(zi)} · 체력 ${zh0} → ${zh1}`);
    await Q.context().close();
    await P.context().close();

    check('페이지 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  } catch (e) {
    check('예외 없이 끝남', false, e.stack);
  }
  await browser.close();
  console.log(fails ? `❌ 실패 ${fails}` : '모두 통과');
  process.exit(fails ? 1 : 0);
})();
