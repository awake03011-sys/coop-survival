// 44단계: 펫 숨기기 + 배경음악
//   ① 펫 숨기기: 펫 창 "🙈 숨기기 / 👀 보이기" → 모두의 화면에서 안 보임 · 능력은 그대로 · 위치 갱신 드물게
//      설정 "다른 사람 펫도 숨기기"(내 화면만) · 두 설정 저장 · 다시 들어와도(이어하기) 유지
//   ② 배경음: 5곡 · 처음엔 곡을 안 받음(지연 로딩) · 첫 입력 때 시작 · 장면별 곡 · 2초 크로스페이드
//      보스 → 쓰러지면 원래 곡 · 배경음 크기 슬라이더 · 화면을 숨기면 멈추고 돌아오면 다시 · 옛 소리 지움
const E2E = require('./lib.cjs');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3417), OUT = E2E.outDir('s44');
const D = E2E.ROOT + '/server/dist/shared/src';
const { PET_HIDE } = require(D + '/constants.js');
const BGM_DIR = path.join(E2E.ROOT, 'client/public/assets/audio/bgm');
// 47단계: 최종 6곡 (낮 · 밤 · 모험은 두 곡을 번갈아)
const SONGS = ['title_lullaby', 'day_a_village', 'day_b_jig', 'night_a_mystic', 'night_b_lantern', 'boss_rush'];
const OLD_SONGS = ['1_lullaby', '2_day_village', '3_night_wave', '4_boss_moon', '5_adventure_field'];

(async () => {
  // ══ 데이터 · 파일 ══
  check('최종 곡 6개 (mp3 · 루프 곡)', SONGS.every(s => fs.existsSync(path.join(BGM_DIR, s + '.mp3')) && fs.statSync(path.join(BGM_DIR, s + '.mp3')).size > 300000));
  check('옛 배경음 파일(day.ogg · night.ogg) 지움', !fs.existsSync(path.join(E2E.ROOT, 'client/public/assets/audio/music/day.ogg')) && !fs.existsSync(path.join(E2E.ROOT, 'client/public/assets/audio/music/night.ogg')));
  check('예전 곡 파일 5개 지움', OLD_SONGS.every(s => !fs.existsSync(path.join(BGM_DIR, s + '.mp3'))) && fs.readdirSync(BGM_DIR).length === 6, fs.readdirSync(BGM_DIR).join());
  const mus = fs.readFileSync(path.join(E2E.ROOT, 'client/src/audio/music.ts'), 'utf8');
  check('옛 생성음 코드 지움 · 곡 표 한곳', !/createOscillator|MOODS/.test(mus) && /fadeSec: 2\b/.test(mus) && SONGS.every(s => mus.includes(s)) && /BGM_VERSION = \d+/.test(mus) && /\.mp3\?v=\$\{BGM_VERSION\}/.test(mus));
  check('곡 주소에 버전 표시 (?v=) — 예전 파일을 기억하지 않게', /\?v=\$\{BGM_VERSION\}/.test(mus));
  check('숨긴 펫 위치는 1초에 한 번 (데이터)', PET_HIDE.syncMs === 1000 && typeof PET_HIDE.storageKey === 'string');

  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1', DAY_SECONDS: '900', NIGHT_SECONDS: '900' });
  const browser = await chromium.launch({ args: ['--autoplay-policy=user-gesture-required'] });
  const errors = [];
  const mp3 = new Map(); // page → [곡 이름]
  const noVer = []; // 버전 표시 없이 받은 곡
  const open = async (opts = {}) => {
    const ctx = opts.ctx ?? await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const p = await ctx.newPage();
    p.on('pageerror', e => errors.push(e.message));
    mp3.set(p, []);
    p.on('request', r => { const m = /bgm\/([\w]+)\.mp3(\?v=\d+)?/.exec(r.url()); if (m) { mp3.get(p).push(m[1]); if (!m[2]) noVer.push(r.url()); } });
    await p.addInitScript(() => localStorage.setItem('coop-survival.tutorialDone', '1'));
    await p.goto(`http://localhost:${PORT}/?${opts.room ? `room=${opts.room}&` : ''}debug=1${opts.title ? '' : '&quick=1'}`);
    if (!opts.title) await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
    await sleep(500);
    return p;
  };
  const dbg = (p, o) => p.evaluate((o) => window.__game.room.send('debug', o), o);
  const send = (p, t, o) => p.evaluate(([t, o]) => window.__game.room.send(t, o), [t, o]);
  const pick = async (p, cls = 'warrior') => { await p.locator(`#class-cards .class-card[data-cls="${cls}"]`).click(); await E2E.confirmPick(p); await sleep(900); };
  const mus2 = (p) => p.evaluate(() => { const { music, audio } = window.__game ?? window.__audio; const pl = music.playing; return { mood: music.currentMood, song: music.playingSong, url: music.playingUrl, file: music.playingFile, gain: pl ? pl.gain.gain.value : 0, ctx: audio.ctx?.state ?? 'none', bus: audio.musicBus?.gain.value ?? -1 }; });
  const waitMood = (p, mood, ms = 8000) => p.waitForFunction((m) => { const mu = (window.__game ?? window.__audio).music; return mu.playingFile && mu.currentMood === m; }, mood, { timeout: ms }).then(() => true, () => false);

  try {
    // ══ ② 배경음 ══
    // 타이틀: 누르기 전에는 곡을 받지 않음 · 소리 없음
    const T = await open({ title: true });
    await T.waitForSelector('#title-create');
    await sleep(800);
    const t0 = await mus2(T);
    check('타이틀: 누르기 전엔 곡을 안 받음 (지연 로딩) · 소리 꺼짐', mp3.get(T).length === 0 && t0.ctx === 'none' && t0.mood === 'title', JSON.stringify({ req: mp3.get(T), t0 }));
    await T.mouse.click(5, 5); // 첫 입력
    const okTitle = await waitMood(T, 'title');
    check('첫 입력 → 타이틀 곡 "달님 자장가"만 받아서 틂', okTitle && mp3.get(T).join() === 'title_lullaby' && (await mus2(T)).song === 'title_lullaby', JSON.stringify(mp3.get(T)));
    // 모험 모드 방 → 직업 선택(자장가) → 모험 곡
    await T.click('#title-mode .mode-btn[data-mode=adventure]');
    await T.click('#title-create');
    await T.waitForFunction(() => window.__game?.room?.state?.players?.size > 0, null, { timeout: 30000 });
    await sleep(800);
    check('직업 고르는 동안은 자장가', (await mus2(T)).mood === 'title');
    await send(T, 'chooseClass', { cls: 'warrior' });
    check('모험 모드 → 낮 곡 "마을 짓는 날"', await waitMood(T, 'adventure'), JSON.stringify(await mus2(T)));
    check('필요한 곡만 받음 (낮 · 밤 · 보스 곡은 아직 안 받음)', mp3.get(T).join() === 'title_lullaby,day_a_village' && (await mus2(T)).song === 'day_a_village', JSON.stringify(mp3.get(T)));
    await T.context().close();

    // 생존: 낮 → 밤 → 보스 → 다시 밤 · 크로스페이드 2초
    const A = await open();
    const room = await A.evaluate(() => window.__game.room.roomId);
    await A.mouse.click(640, 400);
    check('직업 선택 화면: 자장가', await waitMood(A, 'title'));
    await pick(A);
    const dayOk = await waitMood(A, 'day');
    const g0 = (await mus2(A)).gain;
    await sleep(2300);
    const g1 = await mus2(A);
    check('생존 낮: "마을 짓는 날" · 2초 동안 천천히 커짐 (크로스페이드)', dayOk && g1.song === 'day_a_village' && g0 < 0.5 && g1.gain > 0.5, `${g0.toFixed(2)} → ${g1.gain.toFixed(2)}`);
    await A.screenshot({ path: `${OUT}t44_day.png` });
    await dbg(A, { action: 'god' });
    await dbg(A, { action: 'skipPhase' });
    check('생존 밤: "신비로운 밤"', await waitMood(A, 'night') && (await mus2(A)).song === 'night_a_mystic');
    // 한 바퀴가 끝나면 같은 분위기의 다른 곡으로 (테스트: 한 바퀴를 5초로 줄임) → 다시 처음 곡
    await A.evaluate(() => { window.__game.music.testLoopSec = 5; });
    const toB = await A.waitForFunction(() => window.__game.music.playingSong === 'night_b_lantern', null, { timeout: 12000 }).then(() => true, () => false);
    const fadeB = (await mus2(A)).gain;
    const toA = await A.waitForFunction(() => window.__game.music.playingSong === 'night_a_mystic', null, { timeout: 12000 }).then(() => true, () => false);
    await A.evaluate(() => { window.__game.music.testLoopSec = 0; });
    check('밤 곡 두 개를 번갈아 ("신비로운 밤" → "등불 지키기" → 다시), 2초 크로스페이드', toB && toA && fadeB < 0.5, JSON.stringify({ toB, toA, fadeB }));
    // 옛 곡은 2초 동안 줄어들며 남아 있다가 멈춤 (바로 뚝 끊기지 않음)
    await dbg(A, { action: 'spawn', kind: 'golem', dx: 160, dy: 0 });
    check('보스가 나오면 "잠꾸러기 달님 깨어나다"', await waitMood(A, 'boss') && (await mus2(A)).song === 'boss_rush', JSON.stringify(await mus2(A)));
    await A.screenshot({ path: `${OUT}t44_boss.png` });
    await dbg(A, { action: 'nuke' });
    check('보스가 쓰러지면 원래 곡(밤)으로', await waitMood(A, 'night'));
    const reqA = mp3.get(A);
    check('돌아갈 땐 다시 안 받음 (최근 3곡은 기억)', reqA.filter(s => s === 'night_a_mystic').length === 1, JSON.stringify(reqA));
    check('모든 곡을 버전 표시(?v=)를 붙여 받음', noVer.length === 0, noVer.join());
    // 배경음 크기 슬라이더
    const vol = await A.evaluate(async () => {
      const set = (v) => { const el = document.getElementById('set-music'); el.value = String(v); el.dispatchEvent(new Event('input', { bubbles: true })); };
      set(0); await new Promise(r => setTimeout(r, 500)); const a = window.__game.audio.musicBus.gain.value;
      set(80); await new Promise(r => setTimeout(r, 500)); const b = window.__game.audio.musicBus.gain.value;
      return { a, b };
    });
    check('설정 "배경음" 크기를 따름 (0 → 조용 · 80% → 큼)', vol.a < 0.01 && vol.b > 0.3, JSON.stringify(vol));
    // 화면을 끄거나 다른 앱 → 멈춤, 돌아오면 다시
    const hid = await A.evaluate(async () => {
      const setHidden = (h) => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => h }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') }); document.dispatchEvent(new Event('visibilitychange')); };
      const ctx = window.__game.audio.ctx;
      setHidden(true); await new Promise(r => setTimeout(r, 400)); const off = ctx.state; const t1 = ctx.currentTime;
      await new Promise(r => setTimeout(r, 500)); const t2 = ctx.currentTime;
      setHidden(false); await new Promise(r => setTimeout(r, 400)); const on = ctx.state;
      return { off, on, still: t2 - t1 };
    });
    check('화면을 숨기면 음악 멈춤 · 돌아오면 다시', hid.off === 'suspended' && hid.still < 0.05 && hid.on === 'running', JSON.stringify(hid));
    // 게임이 끝나면(엔딩) 자장가
    await dbg(A, { action: 'suicide' });
    check('판이 끝나면 자장가', await waitMood(A, 'title'));
    await A.context().close();

    // ══ ① 펫 숨기기 ══
    const ctxP = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const P = await open({ ctx: ctxP });
    const room2 = await P.evaluate(() => window.__game.room.roomId);
    await pick(P);
    const Q = await open({ room: room2 });
    await pick(Q, 'hunter');
    for (const x of [P, Q]) await dbg(x, { action: 'god' });
    await dbg(P, { action: 'pet', kind: 'pet_jelly' });
    await dbg(Q, { action: 'pet', kind: 'pet_squirrel' });
    await sleep(800);
    const pid = await P.evaluate(() => window.__game.room.sessionId);
    const qid = await Q.evaluate(() => window.__game.room.sessionId);
    const viewOf = (p, key) => p.evaluate((k) => { const v = window.__game.game.scene.getScene('game').pets.get(k); return v ? { vis: v.container.visible, hidden: v.hidden } : null; }, key);
    check('처음엔 펫이 다 보임', (await viewOf(Q, pid))?.vis && (await viewOf(P, qid))?.vis);
    // 펫 창 → 🙈 숨기기
    await P.evaluate(() => window.__game.game.scene.getScene('game').togglePetPanel());
    await sleep(400);
    const btn0 = await P.evaluate(() => document.querySelector('#pet-panel .pet-hide')?.textContent);
    check('펫 창에 "🙈 숨기기" 버튼', btn0 === '🙈 숨기기', String(btn0));
    await P.screenshot({ path: `${OUT}t44_pet_panel.png` });
    await P.click('#pet-panel .pet-hide'); await sleep(700);
    const st1 = await P.evaluate((k) => window.__game.room.state.pets.get(k)?.hidden, pid);
    const btn1 = await P.evaluate(() => document.querySelector('#pet-panel .pet-hide')?.textContent);
    check('누르면 숨김 · 버튼은 "👀 보이기"', st1 === true && btn1 === '👀 보이기', `${st1} ${btn1}`);
    check('내 화면 · 다른 사람 화면 모두에서 안 보임', (await viewOf(P, pid))?.vis === false && (await viewOf(Q, pid))?.vis === false);
    check('다른 사람 펫은 그대로 보임', (await viewOf(P, qid))?.vis === true);
    check('브라우저에 저장', await P.evaluate((k) => localStorage.getItem(k), PET_HIDE.storageKey) === '1');
    await P.evaluate(() => { const c = document.querySelector('#pet-panel .pet-close'); c?.click(); });
    // 능력은 그대로: 숨긴 말랑 젤리가 몬스터를 때림
    await P.evaluate(() => { window.__pa = []; window.__game.room.onMessage('petAct', e => window.__pa.push(e)); });
    await dbg(P, { action: 'spawn', kind: 'zombie', dx: 70, dy: 0 });
    await sleep(4000);
    const acts = await P.evaluate((id) => window.__pa.filter(e => e.owner === id).length, pid);
    check('숨겨도 펫 능력 그대로 (몬스터 공격)', acts >= 1, String(acts));
    await dbg(P, { action: 'nuke' });
    // 위치 갱신 줄이기: 걸어 다니는 동안 Q 가 받는 펫 위치 바뀜 횟수
    const countMoves = async () => {
      await Q.evaluate((k) => { window.__pm = 0; const pet = window.__game.room.state.pets.get(k); window.__lastPx = `${pet.x},${pet.y}`; window.__pmT = setInterval(() => { const s = `${pet.x},${pet.y}`; if (s !== window.__lastPx) { window.__pm++; window.__lastPx = s; } }, 30); }, pid);
      const me0 = await P.evaluate(() => { const r = window.__game.room; const m = r.state.players.get(r.sessionId); return { x: m.x, y: m.y }; });
      for (let i = 0; i < 25; i++) { await dbg(P, { action: 'tp', x: me0.x + (i % 2 ? 40 : -40) + i * 4, y: me0.y }); await sleep(100); }
      await sleep(300);
      return Q.evaluate(() => { clearInterval(window.__pmT); return window.__pm; });
    };
    const movesHidden = await countMoves();
    await P.evaluate(() => window.__game.room.send('petHide', { on: false })); await sleep(500);
    const movesShown = await countMoves();
    check('숨긴 펫은 위치를 드물게 보냄 (렉 줄이기)', movesHidden <= 6 && movesShown >= movesHidden * 3, `숨김 ${movesHidden}번 · 보임 ${movesShown}번`);
    check('다시 보이기', (await viewOf(Q, pid))?.vis === true && (await viewOf(P, pid))?.vis === true);
    // 설정: 다른 사람 펫도 숨기기 (내 화면에서만)
    await Q.evaluate(() => { document.getElementById('settings-modal').hidden = false; });
    await Q.click('#set-hidepets'); await sleep(400);
    await Q.evaluate(() => { document.getElementById('settings-modal').hidden = true; });
    check('설정 "다른 사람 펫도 숨기기": 내 화면에서 남의 펫만 숨김', (await viewOf(Q, pid))?.vis === false && (await viewOf(Q, qid))?.vis === true && (await viewOf(P, pid))?.vis === true);
    check('설정 저장', await Q.evaluate(() => JSON.parse(localStorage.getItem('coop-survival.settings')).hideOtherPets === true));
    await Q.screenshot({ path: `${OUT}t44_hide_others.png` });
    // 내 펫 다시 숨기고 → 나갔다가 다시 들어와도(이어하기 저장) 숨김 유지
    await P.evaluate(() => window.__game.room.send('petHide', { on: true }));
    await P.evaluate((k) => localStorage.setItem(k, '1'), PET_HIDE.storageKey);
    await sleep(500);
    await P.close();
    await sleep(1500);
    const P2 = await open({ ctx: ctxP, room: room2 });
    await sleep(1500);
    const back = await P2.evaluate(() => { const r = window.__game.room; const pet = r.state.pets.get(r.sessionId); return pet ? { kind: pet.kind, hidden: pet.hidden } : null; });
    check('다시 들어와도 펫 숨김 유지', back && back.kind === 'pet_jelly' && back.hidden === true, JSON.stringify(back));
    // 저장값 없이 이어하기 데이터만으로도 유지 (다른 기기)
    await P2.evaluate((k) => localStorage.removeItem(k), PET_HIDE.storageKey);
    await P2.close(); await sleep(1500);
    const P3 = await open({ ctx: ctxP, room: room2 });
    await sleep(1500);
    const back2 = await P3.evaluate(() => { const r = window.__game.room; const pet = r.state.pets.get(r.sessionId); return pet ? pet.hidden : null; });
    check('이어하기 저장에도 숨김이 들어 있음 (브라우저 값 없어도 유지)', back2 === true, String(back2));
    // 새로고침 뒤 설정 그대로
    await Q.reload(); await Q.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 }); await sleep(800);
    check('새로고침 뒤에도 "다른 사람 펫도 숨기기" 켜짐', await Q.evaluate(() => document.getElementById('set-hidepets').checked));
    await Q.context().close(); await ctxP.close();

    check('페이지 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  } catch (e) {
    check('예외 없이 끝남', false, e.stack);
  }
  await browser.close();
  console.log(fails ? `❌ 실패 ${fails}` : '모두 통과');
  process.exit(fails ? 1 : 0);
})();
