const E2E = require('./lib.cjs');
const { chromium, devices } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const BASE = `http://localhost:${E2E.port(3100)}/`;
const SHOT = E2E.outDir();

const me = (p) => p.evaluate(() => { const r = window.__game.room; const q = r.state.players.get(r.sessionId); return { id: r.sessionId, x: q.x, y: q.y, hp: q.hp, name: q.name, dead: q.dead }; });
async function walkTo(p, tx, ty, stopDist = 30, timeout = 15000) {
  const t0 = Date.now(); const held = new Set();
  const set = async (k, on) => { if (on && !held.has(k)) { held.add(k); await p.keyboard.down(k); } if (!on && held.has(k)) { held.delete(k); await p.keyboard.up(k); } };
  while (Date.now() - t0 < timeout) {
    const m = await me(p); const dx = tx - m.x, dy = ty - m.y;
    if (Math.hypot(dx, dy) < stopDist) break;
    await set('ArrowRight', dx > 6); await set('ArrowLeft', dx < -6);
    await set('ArrowDown', dy > 6); await set('ArrowUp', dy < -6);
    await sleep(40);
  }
  for (const k of [...held]) await p.keyboard.up(k);
  await sleep(200);
}
async function nearest(p, kind) {
  return p.evaluate((kind) => {
    const r = window.__game.room; const m = r.state.players.get(r.sessionId); let best = null, bd = 1e9;
    r.state.resources.forEach((n, id) => { if (n.kind !== kind || !n.alive) return; const d = Math.hypot(n.x - m.x, n.y - m.y); if (d < bd) { bd = d; best = { id, x: n.x, y: n.y }; } });
    return best;
  }, kind);
}
const tut = (p) => p.evaluate(() => ({ hidden: document.getElementById('tutorial').hidden, step: document.getElementById('tutorial-step').textContent, text: document.getElementById('tutorial-text').textContent }));
const waitGame = (p) => p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 15000 });
/** sfx 호출 기록 */
const hookSfx = (p) => p.evaluate(() => {
  window.__sfx = [];
  const s = window.__game.sfx;
  for (const k of Object.keys(s)) { const f = s[k]; s[k] = (...a) => { window.__sfx.push(k); return f(...a); }; }
  const cam = window.__game.game.scene.getScene('game').cameras.main;
  window.__shakes = 0; const sh = cam.shake.bind(cam); cam.shake = (...a) => { window.__shakes++; return sh(...a); };
});
const popSfx = (p) => p.evaluate(() => { const a = window.__sfx.slice(); window.__sfx.length = 0; return a; });

(async () => {
  await E2E.startServer(E2E.port(3100), { DEBUG_COMMANDS: '1', NO_NESTS: '1', DAY_SECONDS: '300', NIGHT_SECONDS: '120', START_RESOURCES: '60' }); // 옛 테스트: 서버를 직접 띄움
  const browser = await chromium.launch();
  const errors = [];
  const page = async (opts) => { const p = await (await browser.newContext(opts)).newPage(); await p.addInitScript(() => { try { const k = 'coop-survival.settings'; const s = JSON.parse(localStorage.getItem(k) || '{}'); if (s.advancedKeys === undefined) { s.advancedKeys = true; localStorage.setItem(k, JSON.stringify(s)); } } catch {} }); /* 35단계: 옛 테스트는 R·F 등 고급 단축키를 씀 */ p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); }); return p; };

  // ── 타이틀 (PC) ──
  const A = await page({ viewport: { width: 1100, height: 720 } });
  await A.goto(BASE + '?debug=1');
  await A.waitForSelector('#title:not([hidden])');
  check('타이틀 화면 표시', await A.isVisible('#title-create') && await A.isVisible('#title-join') && await A.isVisible('#title .title-btn.ghost'));
  check('게임은 아직 시작 안 함', await A.evaluate(() => !window.__game));
  await A.screenshot({ path: SHOT + 's6_title_pc.png' });
  // 설정 열기 (타이틀)
  await A.click('#title [data-open-settings]');
  check('타이틀에서 설정 열림', await A.isVisible('#settings-modal'));
  await A.fill('#set-music', '20'); await A.dispatchEvent('#set-music', 'input');
  await A.click('#settings-close');
  check('설정 저장 (배경음 20%)', await A.evaluate(() => JSON.parse(localStorage.getItem('coop-survival.settings')).musicVolume === 0.2));
  await A.fill('#title-name', '  나무꾼  ');
  await A.click('#title-create');
  await waitGame(A);
  const code = await A.evaluate(() => window.__game.room.roomId);
  check('방 만들기 → 주소에 방 코드', A.url().includes(`room=${code}`), A.url());
  check('오디오 켜짐 (클릭으로 unlock)', await A.evaluate(() => window.__game.audio.ready));
  check('배경음: 직업 고르는 동안 자장가', await A.evaluate(() => window.__game.music.currentMood === 'title'));
  await A.click(`.class-card[data-cls="warrior"]`); await E2E.confirmPick(A);
  await sleep(300);
  check('배경음: 고른 뒤 낮 곡', await A.waitForFunction(() => window.__game.music.currentMood === 'day', null, { timeout: 3000 }).then(() => true, () => false));
  check('닉네임 표시 (앞뒤 공백 정리)', (await me(A)).name === '나무꾼', (await me(A)).name);
  const labelOk = await A.evaluate(() => { const sc = window.__game.game.scene.getScene('game'); return sc.localView.label.text; });
  check('이름표에 닉네임', labelOk.includes('나무꾼 (나)'), labelOk);
  await hookSfx(A);

  // ── 초대 링크 (폰) ──
  const B = await page({ ...devices['Galaxy S24'] });
  await B.goto(`${BASE}?room=${code}&debug=1`);
  await B.waitForSelector('#title:not([hidden])');
  check('초대 링크: 코드 미리 채움', (await B.inputValue('#title-code')) === code);
  check('초대 링크: 안내 + 참가 강조', (await B.textContent('#title-invite')).includes(code) && await B.evaluate(() => document.getElementById('title-join').classList.contains('primary')));
  await B.screenshot({ path: SHOT + 's6_title_m.png' });
  // 67단계: 세로 폰은 "가로로 돌려 주세요" 안내가 덮음 → [그래도 계속]
  await B.click('#rotate-hint .rh-go').catch(() => {});
  await B.fill('#title-name', '아주아주긴닉네임입니다요');
  await B.click('#title-join');
  await waitGame(B);
  await B.click(`.class-card[data-cls="gatherer"]`); await E2E.confirmPick(B);
  await sleep(300);
  const bname = (await me(B)).name;
  check('긴 닉네임은 10자로 자름', bname === '아주아주긴닉네임입니', bname);

  // ── 이름 없이 ──
  const C = await page({ viewport: { width: 800, height: 600 } });
  await C.goto(`${BASE}?debug=1`);
  await C.waitForSelector('#title:not([hidden])');
  await C.fill('#title-code', code.toLowerCase());
  await C.click('#title-join');
  await waitGame(C);
  check('빈 닉네임 → P3, 소문자 코드도 참가', (await me(C)).name === 'P3', (await me(C)).name);
  await C.click(`.class-card[data-cls="builder"]`); await E2E.confirmPick(C);

  // ── 없는 방 → 타이틀에 오류 ──
  const D = await page({ viewport: { width: 800, height: 600 } });
  await D.goto(`${BASE}?debug=1`);
  await D.waitForSelector('#title:not([hidden])');
  await D.click('#title-join');
  check('코드 없이 참가 → 안내', (await D.textContent('#title-error')).includes('방 코드'));
  await D.fill('#title-code', 'ZZZZ');
  await D.click('#title-join');
  await D.waitForSelector('#title:not([hidden]) #title-error:not([hidden])');
  check('없는 방 → 타이틀로 돌아와 오류 표시', (await D.textContent('#title-error')).includes('ZZZZ'), await D.textContent('#title-error'));
  await D.close();

  // ── 튜토리얼 (A) ──
  let t = await tut(A);
  check('안내 1단계 표시 (69단계: 5단계 안내)', !t.hidden && t.step.includes('1/5') && t.text.includes('WASD'), JSON.stringify(t));
  const tb = await tut(B);
  check('폰 튜토리얼 문구', !tb.hidden && tb.text.includes('왼쪽 아래'), tb.text);
  await A.keyboard.down('d'); await sleep(900); await A.keyboard.up('d'); await sleep(200);
  t = await tut(A);
  check('걸어도 안내는 [다음] 을 누를 때까지 그대로', t.step.includes('1/5'), JSON.stringify(t));
  await A.keyboard.down('d'); await A.keyboard.press('Shift'); await sleep(300); await A.keyboard.up('d'); await sleep(300);
  // 나무 베기
  for (let i = 0; i < 8; i++) {
    const n = await nearest(A, 'tree');
    await walkTo(A, n.x, n.y - 34, 10);
    for (let k = 0; k < 6; k++) { await A.mouse.click(550, 360 + 70); await sleep(420); } // 35단계: 공격 = 왼쪽 클릭 (대시는 Shift)
    if (await A.evaluate(() => window.__game.room.state.wood >= 10)) break;
  }
  const s1 = await popSfx(A);
  check('채집 효과음 (나무)', s1.includes('chopWood') && s1.includes('swing'), [...new Set(s1)].join(','));
  t = await tut(A);
  check('걷고 채집하면 1단계에 ✅', t.step.includes('1/5') && t.step.includes('✅'), JSON.stringify(t));
  await A.click('#tutorial-next'); await sleep(200);
  t = await tut(A);
  check('[다음] → 2단계 (첫 건물) · 단계 효과음', t.step.includes('2/5') && t.text.includes('작업대') && (await popSfx(A)).includes('ding'), JSON.stringify(t));
  await A.keyboard.press('b'); await sleep(200);
  await A.screenshot({ path: SHOT + 's6_tutorial_pc.png' });
  // 벽 짓기: 내 앞 빈 칸
  const tryBuild = async (kind) => {
    for (const [dx, dy] of [[2, 0], [-2, 0], [0, 2], [0, -2], [2, 2], [-2, -2], [3, 0], [0, 3]]) {
      const m = await me(A);
      await A.evaluate(([kind, tx, ty]) => window.__game.room.send('build', { kind, tx, ty }), [kind, Math.floor(m.x / 32) + dx, Math.floor(m.y / 32) + dy]);
      await sleep(250);
      const n = await A.evaluate((kind) => { let c = 0; window.__game.room.state.buildings.forEach(b => { if (b.kind === kind) c++; }); return c; }, kind);
      if (n > 0) return true;
    }
    return false;
  };
  await tryBuild('wood_wall');
  const s2 = await popSfx(A);
  check('설치 효과음', s2.includes('buildPlace'), s2.join(','));
  await sleep(5600); /* 61단계: 나무 벽 5초 */
  check('건설 완료 효과음', (await popSfx(A)).includes('buildDone'));
  await tryBuild('campfire');
  await A.evaluate(() => window.__game.room.send('debug', { action: 'finishBuilds' })); await sleep(300); /* 61단계: 건설이 길어짐 */
  await A.keyboard.press('Escape');
  await A.keyboard.press('q'); await sleep(400);
  await A.keyboard.press('e'); await sleep(400); /* 64단계: 전사 회오리는 E (흔들림 확인용) */
  await A.keyboard.press('Tab'); await sleep(300);
  check('Tab → 큰 메뉴', await A.evaluate(() => !document.getElementById('menu-tabs').hidden));
  await A.keyboard.press('Escape'); await sleep(200);
  // 방금 지은 모닥불 옆에서 E (내 건물 정보)
  const cf = await A.evaluate(() => { let p; window.__game.room.state.buildings.forEach(b => { if (b.kind === 'campfire') p = { x: b.tx * 32 + 16, y: b.ty * 32 + 16 }; }); return p; });
  await A.evaluate((p) => window.__game.room.send('debug', { action: 'tp', x: p.x + 40, y: p.y }), cf); await sleep(600);
  await A.keyboard.press('g'); await sleep(400);
  await A.keyboard.press('Escape'); await sleep(200);
  for (let i = 0; i < 4; i++) { await A.click('#tutorial-next'); await sleep(150); }
  t = await tut(A);
  check('[다음] 끝까지 → 안내 닫힘 · 다 봤다고 저장', t.hidden && await A.evaluate(() => localStorage.getItem('coop-survival.tutorialDone') === '1'), JSON.stringify(t));
  /* 61단계: 회오리 베기는 X — 튜토리얼 넘기는 중 눌린 키가 씹힐 수 있어 쿨타임을 지우고 한 번 더 */
  if (!(await A.evaluate(() => window.__shakes > 0))) { await A.evaluate(() => window.__game.room.send('debug', { action: 'skillReset' })); await sleep(200); await A.keyboard.press('e'); await sleep(600); }
  { const sx = await popSfx(A), shk = await A.evaluate(() => window.__shakes); check('스킬 효과음 + 회오리 흔들림', sx.includes('skill') && shk > 0, JSON.stringify({ sx, shk })); }

  // ── 타격감: 몬스터 ──
  await A.evaluate(() => window.__game.room.send('debug', { action: 'spawn', kind: 'zombie', dx: 40, dy: 0 }));
  await sleep(300);
  const sc = () => A.evaluate(() => {
    const scene = window.__game.game.scene.getScene('game');
    const texts = scene.children.list.filter(o => (o.type === 'Text' || o.type === 'BitmapText') && o.depth === 961 && o.visible).map(o => o.text);
    let parts = 0; scene.children.list.forEach(o => { if (o.type === 'ParticleEmitter') parts += o.getAliveParticleCount(); });
    return { texts, parts };
  });
  await A.evaluate(() => { window.__shakes = 0; });
  let killed = false; let sawNumber = false; let sawParticles = false;
  for (let i = 0; i < 12 && !killed; i++) {
    await A.mouse.click(550 + 80, 360); await sleep(150);
    const v = await sc();
    if (v.texts.length) sawNumber = true;
    if (v.parts > 0) sawParticles = true;
    await sleep(300);
    killed = await A.evaluate(() => window.__game.room.state.monsters.size === 0);
  }
  const s3 = await popSfx(A);
  check('몬스터 피격 데미지 숫자', sawNumber);
  check('피격 파티클', sawParticles);
  check('몬스터 피격/사망 효과음', s3.includes('monsterHit') && s3.includes('monsterDie'), [...new Set(s3)].join(','));
  // 내가 맞으면 흔들림 + 소리
  await A.evaluate(() => { window.__shakes = 0; });
  await A.evaluate(() => window.__game.room.send('debug', { action: 'spawn', kind: 'wolf', dx: 30, dy: 0 }));
  await sleep(2500);
  const s4 = await popSfx(A);
  const shakes = await A.evaluate(() => window.__shakes);
  check('내가 맞음: 효과음 + 화면 흔들림', s4.includes('playerHurt') && shakes > 0, `shakes=${shakes}`);
  await A.screenshot({ path: SHOT + 's6_hit_pc.png' });
  // 흔들림 끄기
  await A.click('#btn-settings');
  check('게임 중 설정 열림', await A.isVisible('#settings-modal'));
  await A.uncheck('#set-shake');
  await A.click('#settings-close');
  await A.evaluate(() => { window.__shakes = 0; });
  await sleep(2500);
  const s5 = await popSfx(A);
  const shakes2 = await A.evaluate(() => window.__shakes);
  check('흔들림 끄면 안 흔들림 (소리는 남)', s5.includes('playerHurt') && shakes2 === 0, `shakes=${shakes2}`);
  // 늑대 처리
  for (let i = 0; i < 10; i++) { await A.mouse.click(550 + 70, 360); await sleep(450); if (await A.evaluate(() => window.__game.room.state.monsters.size === 0)) break; }

  // ── 밤 경고 / 밤 / 배경음 ──
  await popSfx(A);
  await A.evaluate(() => window.__game.room.send('debug', { action: 'skipPhase', ms: 9000 }));
  await sleep(600);
  check('밤 10초 전 경고 소리 + 안내', (await popSfx(A)).includes('nightSoon') && (await A.textContent('#toast')).includes('밤이 와요'), await A.textContent('#toast'));
  await A.evaluate(() => window.__game.room.send('debug', { action: 'skipPhase' }));
  await sleep(800);
  check('밤 시작 경고음', (await popSfx(A)).includes('nightStart'));
  check('배경음 밤 분위기', await A.evaluate(() => window.__game.music.currentMood === 'night'));
  await sleep(3500);
  await A.screenshot({ path: SHOT + 's6_night_pc.png' });
  await B.screenshot({ path: SHOT + 's6_night_m.png' });
  await A.evaluate(() => window.__game.room.send('debug', { action: 'skipPhase' }));
  await sleep(800);
  check('아침 소리 + 낮 음악', (await popSfx(A)).includes('dawn') && await A.evaluate(() => window.__game.music.currentMood === 'day'));

  // ── 볼륨 0 이면 소리 버스 0 ──
  await A.click('#btn-settings');
  await A.fill('#set-sfx', '0'); await A.dispatchEvent('#set-sfx', 'input');
  await A.fill('#set-music', '0'); await A.dispatchEvent('#set-music', 'input');
  await A.click('#settings-close');
  await sleep(500);
  const gains = await A.evaluate(() => [window.__game.audio.sfxBus.gain.value, window.__game.audio.musicBus.gain.value]);
  check('볼륨 0 → 버스 음소거', gains.every(g => g < 0.01), JSON.stringify(gains));

  // ── 튜토리얼은 한 번만 ──
  await A.reload();
  await A.waitForSelector('#title:not([hidden])');
  check('새로고침: 닉네임 기억 + 초대 코드 채움', (await A.inputValue('#title-name')) === '나무꾼' && (await A.inputValue('#title-code')) === code);
  await A.click('#title-join');
  await waitGame(A);
  await sleep(500);
  check('튜토리얼 끝낸 뒤엔 안 나옴', (await tut(A)).hidden);

  // ── 텍스처: 모두 만들어졌는지 ──
  const tex = await A.evaluate(() => { const sc = window.__game.game.scene.getScene('game'); return ['tree', 'player', 'player_ring', 'spark', 'chip', 'grass', 'light', 'glow', 'furnace'].filter(k => !sc.textures.exists(k)); });
  check('텍스처 생성', tex.length === 0, tex.join(','));

  // ── 튜토리얼 건너뛰기 (C, 데스크톱) ──
  // 69단계: 안내는 날짜와 상관없이 다 보거나 건너뛸 때까지 (안내 중에도 게임은 그대로)
  const tc0 = await tut(C);
  if (!tc0.hidden) { await C.click('#tutorial-skip'); await sleep(300); }
  const tc = await tut(C);
  check('C: [건너뛰기] → 안내 닫힘 · 다시 안 나옴', !tc0.hidden && tc.hidden && await C.evaluate(() => localStorage.getItem('coop-survival.tutorialDone') === '1'), JSON.stringify(tc0));

  console.log('errors:', errors.length ? errors : 'none');
  console.log(fails ? `${fails} FAILED` : 'ALL OK');
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
