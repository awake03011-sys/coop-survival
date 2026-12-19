// 68단계 ⑤: 스킬 버튼 키 글자(Q·E·R …)가 잘 보이게 — 노란 글자 + 진한 테두리 + 어두운 동그라미
//   - PC: 오른쪽 아래 버튼들(스킬 · 두 번째 스킬 · 궁극기 · 상호작용 · 메뉴 · 건설)의 키 글자 · 키 설정을 바꾸면 따라감
//   - 폰(터치): 키 글자 숨김 그대로
const E2E = require('./lib.cjs');
const { chromium, devices } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3685), OUT = E2E.outDir('t68e');
const errors = [];
const rgb = (s) => (s.match(/\d+(\.\d+)?/g) || []).map(Number);

async function open(browser, opt) {
  const ctx = await browser.newContext(opt);
  await ctx.addInitScript(() => { localStorage.setItem('coop-survival.tutorialDone', '1'); localStorage.setItem('coop-survival.name', '키'); });
  const p = await ctx.newPage();
  p.on('pageerror', e => errors.push(e.message));
  await p.goto(`http://localhost:${PORT}/?debug=1&quick=1`);
  await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
  await p.waitForSelector('#class-cards .class-card', { timeout: 15000 }); await sleep(400);
  await p.click('#class-cards .class-card[data-cls="warrior"]'); await E2E.confirmPick(p); await sleep(900);
  await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); });
  return p;
}
const keys = (p) => p.evaluate(() => ['btn-skill', 'btn-skill2', 'btn-ult', 'btn-interact', 'btn-menu', 'btn-build'].map((id) => {
  const b = document.getElementById(id);
  const k = b?.querySelector(':scope > .key');
  if (!b || !k || b.hidden) return { id, none: true };
  const cs = getComputedStyle(k), r = k.getBoundingClientRect();
  const br = b.getBoundingClientRect(), round = parseFloat(getComputedStyle(b).borderTopLeftRadius) >= br.width / 2 - 1;
  // 잘리지 않음: 버튼이 잘라내기(overflow hidden)면 키 글자가 버튼 안에 있어야 함
  const clipped = getComputedStyle(b).overflow === 'hidden' && (r.left < br.left || r.top < br.top || (round && Math.hypot(r.left + r.width / 2 - (br.left + br.width / 2), r.top + r.height / 2 - (br.top + br.height / 2)) > br.width / 2 - r.width / 2));
  return { id, clipped, text: k.textContent, color: cs.color, bg: cs.backgroundColor, radius: parseFloat(cs.borderTopLeftRadius), opacity: Number(cs.opacity), shadow: cs.textShadow, stroke: cs.webkitTextStrokeWidth, display: cs.display, w: r.width, h: r.height, inView: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight };
}));

(async () => {
  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1', DAY_SECONDS: '1500' });
  const browser = await chromium.launch();
  try {
    const p = await open(browser, { viewport: { width: 1366, height: 768 } });
    const ks = (await keys(p)).filter((k) => !k.none);
    const ok = (k) => {
      const [r, g, b] = rgb(k.color), [br, bg, bb, ba = 1] = rgb(k.bg);
      return r > 220 && g > 190 && b < 140 && br < 60 && bg < 60 && bb < 70 && ba > 0.8 && k.radius >= 9 && k.opacity === 1 && /\d+px/.test(k.shadow) && k.w >= 18 && k.h >= 18 && k.inView && !k.clipped;
    };
    check('PC: 스킬 Q · E · R 키 글자가 보임', ['btn-skill', 'btn-skill2', 'btn-ult'].every((id) => ks.some((k) => k.id === id)), JSON.stringify(ks.map((k) => k.id + ':' + k.text)));
    check('PC: 키 글자 = 노란 글자 · 진한 테두리 · 어두운 동그라미 · 또렷하게 (모든 버튼)', ks.length >= 5 && ks.every(ok), JSON.stringify(ks.filter((k) => !ok(k))));
    check('빨간 글자 없음', ks.every((k) => { const [r, g] = rgb(k.color); return !(r > 200 && g < 90); }));
    const box = await p.evaluate(() => { const r = document.getElementById('controls').getBoundingClientRect(); return { x: Math.max(0, r.left - 20), y: Math.max(0, r.top - 20), width: Math.min(innerWidth, r.width + 40), height: Math.min(innerHeight - Math.max(0, r.top - 20), r.height + 40) }; });
    await p.screenshot({ path: OUT + 't68e_keys_pc.png', clip: box });
    await p.screenshot({ path: OUT + 't68e_pc.png' });
    // 쿨타임 막은 그대로 (둥근 그라데이션 · 버튼 밖으로 안 넘침)
    await p.keyboard.press('KeyE'); await sleep(500);
    const cd = await p.evaluate(() => { const b = document.getElementById('btn-skill2'); const a = getComputedStyle(b, '::after'); return { cd: b.style.getPropertyValue('--cd'), bg: a.backgroundImage, radius: a.borderTopLeftRadius }; });
    check('쿨타임 막: 둥근 그라데이션으로 아래에서 위로', Number(cd.cd) > 0 && /linear-gradient/.test(cd.bg) && cd.radius === '50%', JSON.stringify(cd));
    await p.screenshot({ path: OUT + 't68e_keys_cd.png', clip: box });
    // 키 설정에서 바꾸면 글자도 (Q → Z)
    await p.click('#btn-settings'); await sleep(250);
    await p.click('#set-keys'); await sleep(250);
    await p.click('#key-settings .ks-row[data-action="skill"] .ks-key'); await sleep(150);
    await p.keyboard.press('KeyZ'); await sleep(200);
    const ask = await p.evaluate(() => { const a = document.querySelector('#key-settings .ks-ask'); return a && !a.hidden; });
    if (ask) { await p.click('#key-settings .ks-swap'); await sleep(200); }
    await p.click('#key-settings .ks-close'); await sleep(150);
    await p.evaluate(() => { document.getElementById('settings-modal').hidden = true; });
    await sleep(600);
    const q = await p.evaluate(() => document.querySelector('#btn-skill > .key')?.textContent);
    check('키 설정에서 스킬을 Z 로 바꾸면 버튼 글자도 Z', q === 'Z', q);

    const m = await open(browser, { ...devices['iPhone 13'] });
    const mk = (await keys(m)).filter((k) => !k.none);
    check('폰: 키 글자는 그대로 숨김', mk.every((k) => k.display === 'none'), JSON.stringify(mk.map((k) => k.id + ':' + k.display)));
  } catch (e) {
    fails++;
    console.log('❌ 예외', e.message);
  } finally {
    check('페이지 오류 없음', errors.length === 0, errors.join(' | '));
    await browser.close();
    console.log(fails ? `\n실패 ${fails}개` : '\n모두 통과');
    process.exit(fails ? 1 : 0);
  }
})();
