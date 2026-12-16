// 40-2단계: 숨은 친구 둘째 단계 — 방향키뿐 아니라 WASD · 키 설정에서 바꾼 이동키로도 · 섞어도 인정
// (규칙 값은 shared/src/data/whisper.ts 에서 읽음 · 비밀 방법은 화면/문서에 안 씀)
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = 3406;
const RULE = require(E2E.ROOT + '/server/dist/shared/src/data/whisper.js').whisper();
const ARROW = { u: 'ArrowUp', d: 'ArrowDown', l: 'ArrowLeft', r: 'ArrowRight' };
const WASD = { u: 'KeyW', d: 'KeyS', l: 'KeyA', r: 'KeyD' };
const IJKL = { u: 'KeyI', d: 'KeyK', l: 'KeyJ', r: 'KeyL' };
const OPP = { u: 'd', d: 'u', l: 'r', r: 'l' };

(async () => {
  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1' });
  const browser = await chromium.launch();
  const errors = [];
  const open = async (keys) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 } });
    const p = await ctx.newPage();
    p.on('pageerror', e => errors.push(e.message));
    await p.addInitScript((keys) => {
      localStorage.setItem('coop-survival.tutorialDone', '1');
      if (keys) localStorage.setItem('coop-survival.keys.v1', JSON.stringify(keys));
    }, keys);
    await p.goto(`http://localhost:${PORT}/?debug=1&quick=1`);
    await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
    await sleep(500);
    return p;
  };
  const unlocked = (p) => p.evaluate(() => window.__game.room.state.hiddenOpen === true);
  // 1단계: 로고 누르기
  const press = async (p) => {
    await p.locator('#class-moon').scrollIntoViewIfNeeded();
    const b = await p.locator('#class-moon').boundingBox();
    await p.evaluate(() => window.__game.game.loop.sleep());
    for (let i = 0; i < RULE.taps; i++) { await p.mouse.click(b.x + b.width / 2, b.y + b.height / 2); await sleep(80); }
    await p.evaluate(() => window.__game.game.loop.wake());
  };
  // 2단계: 칸마다 어떤 키를 쓸지 (keyFor(i, step) → code)
  const dirs = async (p, keyFor) => { for (let i = 0; i < RULE.steps.length; i++) { await p.keyboard.press(keyFor(i, RULE.steps[i])); await sleep(50); } };
  const attempt = async (name, keys, keyFor, expect) => {
    const p = await open(keys);
    await press(p);
    await dirs(p, keyFor);
    await sleep(1200);
    const ok = await unlocked(p);
    check(name, ok === expect, `해금=${ok}`);
    return p;
  };

  try {
    const A = await attempt('WASD 만으로 → 열림', null, (i, s) => WASD[s], true);
    // 해금 직후 직업 선택 창에서 달토끼를 고를 수 있음
    await sleep(4500); // 해금 연출
    check('해금 직후 직업 칸에 달토끼', await A.evaluate(() => !!document.querySelector('#class-cards .class-card[data-cls="moonbunny"]')));
    await A.evaluate(() => window.__game.room.send('chooseClass', { cls: 'moonbunny' }));
    await sleep(700);
    check('달토끼 고르기', (await A.evaluate(() => window.__game.room.state.players.get(window.__game.room.sessionId).cls)) === 'moonbunny');
    await A.context().close();

    await (await attempt('방향키 · WASD 섞어서 → 열림', null, (i, s) => (i % 2 ? WASD[s] : ARROW[s]), true)).context().close().catch(() => {});
    await (await attempt('방향키만 (예전 그대로) → 열림', null, (i, s) => ARROW[s], true)).context().close().catch(() => {});
    const rebound = { up: 'KeyI', down: 'KeyK', left: 'KeyJ', right: 'KeyL' };
    await (await attempt('키 설정에서 바꾼 이동키(IJKL) → 열림', rebound, (i, s) => IJKL[s], true)).context().close().catch(() => {});
    await (await attempt('바꾼 이동키 · WASD · 방향키 섞어서 → 열림', rebound, (i, s) => [IJKL, WASD, ARROW][i % 3][s], true)).context().close().catch(() => {});
    await (await attempt('WASD 로 틀린 방향 → 안 열림', null, (i, s) => WASD[i === RULE.steps.length - 1 ? OPP[s] : s], false)).context().close().catch(() => {});
    await (await attempt('이동키 아닌 글자(IJKL, 안 바꿈) → 안 열림', null, (i, s) => IJKL[s], false)).context().close().catch(() => {});

    check('페이지 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  } catch (e) {
    check('예외 없이 끝남', false, e.stack);
  }
  await browser.close();
  console.log(fails ? `❌ 실패 ${fails}` : '모두 통과');
  process.exit(fails ? 1 : 0);
})();
