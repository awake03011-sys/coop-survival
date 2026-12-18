// 47단계: 배경음악 최종 + 기본 캐릭터 새 그림
//   ① 그림 파일: 6명 걷기·공격·맞기 = 128칸 (4·3·2칸) · 큰 그림 <키>_portrait.png · 예전 픽셀 그림 없음
//   ② 게임 화면: LINEAR · 0.48배 (요청 약 0.45배 → 화가·여우신사와 맞춤) · 다른 캐릭터와 키가 비슷함 · 봇 0.8배
//   ③ 이름표·체력바·모자가 새 그림 머리에 맞음 (나란히 세운 사진: e2e/out/s47/lineup.png)
//   ④ 직업 선택 카드 · 해금 연출이 큰 그림 사용 · 결투 관중석도 같은 그림
//   ⑤ 배경음악 6곡 데이터 (자세한 재생은 t44)
const E2E = require('./lib.cjs');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { chromium } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3419), OUT = E2E.outDir('s47');
const NEW6 = ['warrior', 'hunter', 'builder', 'gatherer', 'unicorn', 'moonbunny'];
const OTHERS = ['painter', 'boxcat', 'gentfox'];
const src = (f) => fs.readFileSync(path.join(E2E.ROOT, f), 'utf8');

function pngSize(file) {
  const b = fs.readFileSync(file);
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}

(async () => {
  // ══ ① 그림 파일 ══
  const PL = path.join(E2E.ROOT, 'client/public/assets/sprites/players');
  const FR = { walk: 4, attack: 3, hit: 2 };
  const sizes = [];
  let okFiles = true;
  for (const c of NEW6) for (const [k, n] of Object.entries(FR)) {
    const f = path.join(PL, `${c}_${k}.png`);
    if (!fs.existsSync(f)) { okFiles = false; sizes.push(`${c}_${k} 없음`); continue; }
    const s = pngSize(f);
    if (s.h !== 128 || s.w !== 128 * n) { okFiles = false; sizes.push(`${c}_${k} ${s.w}x${s.h}`); }
  }
  check('6명 걷기·공격·맞기 = 128칸 새 그림 (예전 56칸 픽셀 그림 없음)', okFiles, sizes.join(' '));
  const portraits = NEW6.map(c => path.join(PL, `${c}_portrait.png`));
  check('큰 그림 <키>_portrait.png 6장', portraits.every(f => fs.existsSync(f) && pngSize(f).w >= 128), portraits.filter(f => !fs.existsSync(f)).join(' '));
  check('예전 달토끼 해금 그림(x4 픽셀) 지움', !fs.existsSync(path.join(E2E.ROOT, 'client/public/assets/hidden/moonbunny_reveal_x4.png')));
  const spr = src('client/src/assets/sprites.ts');
  check('sprites.ts: 6명 128칸 · 0.48배', NEW6.every(c => new RegExp(`${c}:\\s*\\{\\s*frame:\\s*128,\\s*scale:\\s*0\\.48`).test(spr)));

  // ══ ⑤ 배경음악 데이터 ══
  const mus = src('client/src/audio/music.ts');
  const BGM = path.join(E2E.ROOT, 'client/public/assets/audio/bgm');
  const songs = fs.readdirSync(BGM).sort();
  check('배경음악 6곡만 남음', songs.join(',') === 'boss_rush.mp3,day_a_village.mp3,day_b_jig.mp3,night_a_mystic.mp3,night_b_lantern.mp3,title_lullaby.mp3', songs.join(','));
  check('곡 주소에 버전 표시', /BGM_VERSION = \d+/.test(mus) && /\?v=\$\{BGM_VERSION\}/.test(mus));
  check('낮·밤·모험 두 곡 번갈아 · 보스 한 곡 · 타이틀 자장가',
    /day: \["day_a_village", "day_b_jig"\]/.test(mus) && /night: \["night_a_mystic", "night_b_lantern"\]/.test(mus)
    && /adventure: \["day_a_village", "day_b_jig"\]/.test(mus) && /boss: \["boss_rush"\]/.test(mus) && /title: \["title_lullaby"\]/.test(mus));

  // ══ ② ③ 게임 화면 ══
  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1', DAY_SECONDS: '900', NIGHT_SECONDS: '900' });
  const browser = await chromium.launch();
  const errors = [];
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  p.on('pageerror', e => errors.push(e.message));
  await p.addInitScript(() => localStorage.setItem('coop-survival.tutorialDone', '1'));
  await p.goto(`http://localhost:${PORT}/?debug=1&quick=1`);
  await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
  await p.waitForSelector('.class-card', { timeout: 15000 });
  await sleep(600);

  // ④ 직업 선택 카드
  const cards = await p.evaluate(() => [...document.querySelectorAll('.class-card')].map(c => {
    const a = c.querySelector('.c-art'); const cs = a ? getComputedStyle(a) : null;
    return { cls: c.dataset.cls, locked: c.classList.contains('locked'), portrait: !!a?.classList.contains('c-portrait'), bg: cs?.backgroundImage || '', w: a?.getBoundingClientRect().width || 0 };
  }));
  // 55단계: 업적으로 아직 안 열린 숨은 친구(달토끼)는 "?" 카드라 그림이 없음 → 열린 카드만
  const shown6 = cards.filter(c => NEW6.includes(c.cls) && !c.locked);
  check('직업 선택 카드: 기본 6명은 큰 그림', shown6.length >= 4 && shown6.every(c => c.portrait && c.bg.includes(`${c.cls}_portrait.png`) && c.w >= 28), JSON.stringify(shown6.map(c => [c.cls, c.portrait, c.w])));
  await p.screenshot({ path: OUT + 'cards.png' });
  await p.click('.class-card[data-cls="warrior"]'); await E2E.confirmPick(p); await sleep(600);

  const info = await p.evaluate(([NEW6, OTHERS]) => {
    const g = window.__game.game.scene.getScene('game');
    const lv = g.localView;
    const PV = lv.constructor;
    const cam = g.cameras.main;
    cam.stopFollow();
    const all = [...NEW6, ...OTHERS];
    const cx = cam.midPoint.x, cy = cam.midPoint.y;
    const out = {};
    const topRow = (key) => {
      const tex = g.textures.get(key); const fr = tex.get(0); const img = tex.getSourceImage();
      const cv = document.createElement('canvas'); cv.width = fr.width; cv.height = fr.height;
      const c2 = cv.getContext('2d'); c2.drawImage(img, fr.cutX, fr.cutY, fr.width, fr.height, 0, 0, fr.width, fr.height);
      const d = c2.getImageData(0, 0, fr.width, fr.height).data;
      let top = -1, bot = -1;
      for (let y = 0; y < fr.height && top < 0; y++) for (let x = 0; x < fr.width; x++) if (d[(y * fr.width + x) * 4 + 3] > 60) { top = y; break; }
      for (let y = fr.height - 1; y >= 0 && bot < 0; y--) for (let x = 0; x < fr.width; x++) if (d[(y * fr.width + x) * 4 + 3] > 60) { bot = y; break; }
      return { top, bot, frame: fr.height, filter: tex.source[0].scaleMode === 0 ? 'LINEAR' : 'NEAREST' };
    };
    all.forEach((cls, i) => {
      for (const row of [0, 1]) {
        const v = new PV(g, cx - 300 + i * 70, cy - 60 + row * 110, i, cls.slice(0, 6), false);
        v.setSprite(cls);
        v.setHat('hat_party');
        v.setHp(70);
        v.container.setDepth(5000);
        if (row === 1) v.markBot(0.8);
        if (row === 1) continue;
        const sp = v.spec; const b = v.body; const t = topRow(sp.base + '_walk');
        const headY = (t.top - t.frame * sp.originY) * b.scaleY;
        const footY = (t.bot - t.frame * sp.originY) * b.scaleY;
        const lb = v.label.getBounds(); const cyy = v.container.y;
        out[cls] = {
          frame: t.frame, filter: t.filter, scale: +b.scaleX.toFixed(4),
          height: +(footY - headY).toFixed(1), headY: +headY.toFixed(1),
          labelBottom: +(lb.bottom - cyy).toFixed(1), barY: +v.bar.objects[0].y.toFixed(1),
          hatY: +v.hat.y.toFixed(1), hatX: +v.hat.x.toFixed(1),
        };
      }
    });
    // 봇 한 명 (실제 markBot 결과)
    const bot = new PV(g, cx, cy + 200, 0, 'bot', false); bot.setSprite('hunter'); const s0 = bot.body.scaleX; bot.markBot(0.8);
    out._bot = { before: s0, after: bot.body.scaleX };
    out._cam = { x: cam.worldView.x, y: cam.worldView.y, zoom: cam.zoom };
    return out;
  }, [NEW6, OTHERS]);
  console.log(JSON.stringify(info));
  await sleep(400);
  await p.screenshot({ path: OUT + 'lineup.png', clip: { x: 280, y: 250, width: 720, height: 300 } });

  const PS = Number(/PLAYER_SCALE = ([\d.]+)/.exec(spr)[1]);
  const n6 = NEW6.map(c => info[c]);
  check('6명 그림 128칸 · LINEAR', n6.every(x => x.frame === 128 && x.filter === 'LINEAR'), n6.map(x => x.filter).join(','));
  check('6명 크기 = 0.48 × 기본 배율', n6.every(x => Math.abs(x.scale - 0.48 * PS) < 0.002), n6.map(x => x.scale).join(','));
  const oh = OTHERS.map(c => info[c].height); const avgO = oh.reduce((a, b) => a + b, 0) / oh.length;
  check('다른 캐릭터와 키가 비슷 (±15%)', n6.every(x => x.height > avgO * 0.85 && x.height < avgO * 1.15), `새 ${n6.map(x => x.height).join(',')} / 다른 ${oh.join(',')}`);
  check('봇은 같은 그림 0.8배', Math.abs(info._bot.after - info._bot.before * 0.8) < 1e-4, JSON.stringify(info._bot));
  check('이름표가 머리 위 (가리지 않음)', n6.every(x => x.labelBottom <= x.headY + 3), n6.map(x => `${x.labelBottom}/${x.headY}`).join(' '));
  check('체력바가 머리 근처 위 (머리에서 12px 안)', n6.every(x => x.barY <= x.headY + 2 && x.barY >= x.headY - 12), n6.map(x => `${x.barY}/${x.headY}`).join(' '));
  check('모자가 머리 위쪽 (꼭대기~키의 40% 안 · 귀·뿔 사이 포함)', n6.every(x => x.hatY >= x.headY - 2 && x.hatY <= x.headY + x.height * 0.4), n6.map(x => `${x.hatY}/${x.headY}`).join(' '));

  // ④ 결투 관중석: 같은 playerSprite → 같은 새 그림
  const duel = src('client/src/scenes/DuelScene.ts');
  check('결투 관중석이 직업 그림(playerSprite) 사용', /playerSprite\(w\.cls\)/.test(duel) && /\$\{spec\.base\}_walk/.test(duel));
  // ④ 해금 연출
  const hr = src('client/src/ui/hiddenReveal.ts');
  check('달토끼 해금 연출이 큰 그림 사용', /portraitUrl\("moonbunny"\)/.test(hr) && !/moonbunny_reveal_x4/.test(hr));
  const nearest = /NEAREST[^\n]*\n?[^\]]*\]/.exec(src('client/src/assets/index.ts'))?.[0] || '';
  check('예전 픽셀 그림 이름이 NEAREST 목록에 없음', !/moonbunny_walk|warrior_walk/.test(nearest));

  check('페이지 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
  console.log(fails ? `\n❌ ${fails}개 실패` : '\n✅ 모두 통과');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
