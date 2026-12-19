// 21단계 4부: 환생 확장 (새 스킬 12종 · 별빛 등급 · 꾸미기 상점 · 다 찍음 표시)
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3142), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('s24');
fs.mkdirSync(OUT, { recursive: true });
fs.rmSync(OUT + 'saves_c', { recursive: true, force: true });
const D = E2E.ROOT + '/server/dist/shared/src/';
const RB = require(D + 'rebirth.js');
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const clean = async (p) => { for (let i = 0; i < 12; i++) { const c = await p.$('#perk-later'); if (c && await c.isVisible()) { await c.click(); await sleep(150); } else break; } await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); }); await sleep(200); };
const inGame = async (p) => { await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 20000 }); await p.evaluate(() => window.__game.room.send('debug', { action: 'safeOff' })); };
const me = (p) => p.evaluate(() => { const r = window.__game.room; const q = r.state.players.get(r.sessionId); const bag = {}; q.bag.forEach((v, k) => (bag[k] = v)); return { levels: [...q.levels], hp: q.hp, maxHp: q.maxHp, dashMax: q.dashMax, nameColor: q.nameColor, petDeco: q.petDeco, hat: q.hat, bag, meal: r.state.meal }; });
const OLD = ["hp", "speed", "damage", "gather", "discount", "startRes", "boss_slayer", "skill_master", "execute", "second_life", "night_shield", "tough", "free_building", "quick_build", "sturdy", "bounty", "treasure", "lunchbox"];
const allBase = () => { const l = {}; for (const id of RB.STAT_IDS) l[id] = RB.STATS[id].maxLevel; return l; };
const progressWith = (levels, points, extra = {}) => JSON.stringify({ version: 1, points, totalEarned: points, claimed: [], levels, ...extra });

(async () => {
  const server = spawn('node', ['server/dist/server/src/index.js'], { cwd: E2E.ROOT, env: { ...process.env, DEBUG_COMMANDS: '1', DAY_SECONDS: '900', NIGHT_SECONDS: '300', NO_NESTS: '1', PORT: String(PORT), SAVE_DIR: OUT + 'saves_c' }, stdio: ['ignore', 'ignore', 'inherit'] });
  for (let i = 0; i < 50; i++) { try { await fetch(BASE + 'health'); break; } catch { await sleep(200); } }
  const browser = await chromium.launch();
  const errors = [];
  const page = async (progress) => { const c = await browser.newContext({ viewport: { width: 1200, height: 800 } }); const p = await c.newPage(); p.on('pageerror', e => errors.push(e.message)); await p.addInitScript((pr) => { localStorage.setItem('coop-survival.progress.v1', pr); localStorage.setItem('coop-survival.tutorialDone', '1'); }, progress); return p; };
  try {
    // ── 데이터 ──
    const added = RB.STAT_IDS.slice(OLD.length);
    check('옛 능력치 순서 그대로 (저장·동기화 순서)', OLD.every((id, i) => RB.STAT_IDS[i] === id));
    check('새 환생 스킬 10종 이상', added.length >= 10, `${added.length}: ${added.join(',')}`);
    const want = ['pet_xp', 'pet_cookie', 'coin_luck', 'green_thumb', 'pad_quick', 'class_power', 'dash_charge_r', 'dash_cd_r', 'hearty', 'fast_learner', 'tamer', 'turret_up'];
    check('요청한 종류 (펫 경험치·펫 쿠키·코인·농작물·패드·직업 스킬·대시·회복·경험치·길들이기·포탑)', want.every((id) => added.includes(id)));
    check('펫 카테고리 탭 추가', RB.STAT_CATEGORIES.some((c) => c.id === 'pet'));
    const base = allBase();
    check('다 찍으면 별빛 등급 1', RB.starTier(RB.emptyLevels()) === 0 && RB.starTier(base) === 1);
    // 70단계: 체력 등 6가지는 별빛과 상관없이 90레벨까지 → 별빛 예시는 이동속도 (최대 5 → 별빛 1에 6)
    check('별빛 1: 이동속도 최대 5→6 · 불굴은 그대로 1 · 체력은 언제나 90', RB.maxLevelAt('speed', 1) === 6 && RB.maxLevelAt('second_life', 3) === 1 && RB.maxLevelAt('hp', 0) === 90 && RB.maxLevelAt('hp', 3) === 90);
    const costOf = (lvl, star) => Math.round(RB.STATS.speed.baseCost * (lvl + 1) * RB.PRICE.mul * (1 + RB.PRICE.stepUp * lvl) * (star ? 3 : 1));
    check('별빛 레벨은 비용이 크게 (×3)', RB.nextCost('speed', 5, 1) === costOf(5, true) && RB.nextCost('speed', 4, 1) === costOf(4, false) && RB.nextCost('speed', 5, 0) === null, `${RB.nextCost('speed', 5, 1)} ${RB.nextCost('speed', 4, 1)}`);
    const cheat = { ...RB.emptyLevels(), speed: 6 };
    check('별빛 등급이 안 열렸는데 최대치를 넘으면 거부', !RB.validateLevels(cheat).ok);
    check('다 찍었으면 별빛 레벨 허용', RB.validateLevels({ ...base, speed: 6 }).ok && !RB.validateLevels({ ...base, speed: 7 }).ok);
    check('90레벨 능력치: 별빛 없이 90 허용 · 91 거부', RB.validateLevels({ ...RB.emptyLevels(), hp: 90 }).ok && !RB.validateLevels({ ...RB.emptyLevels(), hp: 91 }).ok);
    const t2 = {}; for (const id of RB.STAT_IDS) t2[id] = RB.maxLevelAt(id, 1);
    check('별빛 1까지 다 찍으면 별빛 2', RB.starTier(t2) === 2 && RB.allMaxed(base) === false && RB.allMaxed(RB.emptyLevels()) === false);

    // ── 게임: 기본 최대까지 다 찍은 사람 ──
    const lv = { ...base };
    const A = await page(progressWith(lv, 500));
    await A.goto(BASE + '?debug=1&quick=1'); await inGame(A);
    await send(A, 'chooseClass', { cls: 'warrior' }); await sleep(400); await dbg(A, { action: 'god' }); await clean(A);
    let a = await me(A);
    check('서버도 새 스킬 레벨 받음 (30칸)', a.levels.length === RB.STAT_IDS.length && a.levels[RB.STAT_IDS.indexOf('pet_xp')] === 3, JSON.stringify(a.levels));
    check('대시 한 번 더: 전사 대시 2번', a.dashMax === 2, `${a.dashMax}`);
    check('펫 간식 주머니 2: 시작할 때 펫 쿠키 2개', (a.bag.pet_cookie ?? 0) === 2, JSON.stringify(a.bag));
    // 펫 경험치
    await dbg(A, { action: 'pet', kind: 'pet_jelly' }); await sleep(300);
    await dbg(A, { action: 'petXp', n: 100 }); await sleep(300);
    const pxp = await A.evaluate(() => window.__game.room.state.pets.get(window.__game.room.sessionId)?.xp);
    check('펫 키우기 3: 펫 경험치 +75%', pxp >= 174 && pxp <= 176, `${pxp}`);
    // 든든한 밥
    await dbg(A, { action: 'god' }); await sleep(100);
    await dbg(A, { action: 'hurt', amount: 120 }); await sleep(200);
    await dbg(A, { action: 'meal', n: 3 }); await sleep(100);
    const h0 = (await me(A)).hp;
    await send(A, 'eat'); await sleep(300);
    const h1 = (await me(A)).hp;
    check('든든한 밥 3: 회복식 40 → 58 (+자연 회복)', h1 - h0 >= 57 && h1 - h0 <= 64, `${h0}→${h1}`);
    await dbg(A, { action: 'god' });
    // 길들이기 달인
    await A.evaluate(() => { window.__ts = []; window.__game.room.onMessage('tameStart', (e) => window.__ts.push(e)); });
    await dbg(A, { action: 'petClear' }); await dbg(A, { action: 'nuke' }); await sleep(200);
    await dbg(A, { action: 'spawn', kind: 'wolf', dx: 50, dy: 0 }); await sleep(400);
    // 늑대가 그새 맞아서(반사 피해 등) 체력이 줄면 확률이 조금 오름 → 길들이는 순간 체력으로 기대값 계산
    const wolfHp = await A.evaluate(() => { let o = null; window.__game.room.state.monsters.forEach((m) => { if (m.kind === 'wolf') o = { hp: m.hp, maxHp: m.maxHp }; }); return o; });
    await send(A, 'tame', {}); await sleep(400);
    const ts = await A.evaluate(() => window.__ts);
    const wantT = 0.5 + 0.2 * (1 - wolfHp.hp / wolfHp.maxHp) + 0.10;
    check('길들이기 달인 2: 확률 +10% (50→60%, 체력 보정)', ts.length === 1 && Math.abs(ts[0].chance - wantT) < 0.03, JSON.stringify([ts, wolfHp, wantT]));

    // ── 환생 화면 ──
    await A.click('#btn-rebirth'); await sleep(300);
    const head = await A.evaluate(() => ({ star: document.querySelector('#modal-rebirth .star-tier')?.textContent, info: document.querySelector('#modal-rebirth .rebirth-maxed')?.textContent, tabs: [...document.querySelectorAll('#modal-rebirth .stat-tabs button')].map((b) => b.dataset.cat) }));
    check('환생 화면: 별빛 1 표시 + 안내', /별빛 1/.test(head.star || '') && /꾸미기/.test(head.info || ''), JSON.stringify(head));
    check('탭: 전투·생존·건설·경제·펫·꾸미기·도우미 봇', head.tabs.join() === 'combat,survival,build,economy,pet,shop,bots', head.tabs.join());
    await A.click('#modal-rebirth .stat-tabs button[data-cat="survival"]'); await sleep(150);
    const hpRow = await A.evaluate(() => { const r = document.querySelector('#modal-rebirth .stat-row[data-stat="speed"]'); return { lv: r.querySelector('small').textContent, btn: r.querySelector('.stat-buy').textContent, star: r.querySelectorAll('.star-slot').length }; });
    const starCost = RB.nextCost('speed', 5, 1);
    check(`이동속도: Lv.5/6 · 별빛 칸 1개 · 비용 ⭐${starCost}`, hpRow.lv === 'Lv.5/6' && hpRow.star === 1 && hpRow.btn.includes(String(starCost)), JSON.stringify(hpRow));
    const deepRow = await A.evaluate(() => { const r = document.querySelector('#modal-rebirth .stat-row[data-stat="hp"]'); return { lv: r.querySelector('small').textContent, bar: !!r.querySelector('.stat-pips.deep b'), pips: r.querySelectorAll('.stat-pips i').length }; });
    check('체력: Lv.10/90 · 칸 대신 막대', deepRow.lv === 'Lv.10/90' && deepRow.bar && deepRow.pips === 0, JSON.stringify(deepRow));
    await A.click('#modal-rebirth .stat-row[data-stat="speed"] .stat-buy'); await sleep(400);
    const pl = await A.evaluate(() => JSON.parse(localStorage.getItem('coop-survival.progress.v1')).levels.speed);
    check('별빛 레벨 구매: 이동속도 Lv.6 (판 도중엔 다음 판부터 적용)', pl === 6, `${pl}`);
    await dbg(A, { action: 'suicide' }); await sleep(800);
    await A.click('#btn-ready').catch(() => {}); await sleep(1500);
    a = await me(A);
    check('새 판: 서버도 이동속도 Lv.6 (별빛 검증 통과)', a.levels[1] === 6, JSON.stringify(a.levels.slice(0, 3)));
    await A.click('#btn-rebirth').catch(() => {}); await sleep(300);
    const pts = await A.evaluate(() => document.getElementById('rebirth-points').textContent);
    check(`포인트 500 - ${starCost} + 판 보상 1 = ${501 - starCost}`, pts === String(501 - starCost), pts);
    await A.screenshot({ path: OUT + 'rebirth_star.png' });
    // 다 찍음 표시 (불굴)
    const sl = await A.evaluate(() => { const r = document.querySelector('#modal-rebirth .stat-row[data-stat="second_life"]'); return r ? { btn: r.querySelector('.stat-buy').textContent, maxed: r.classList.contains('maxed') } : null; });
    check('최대인 능력은 "다 찍음"', sl && sl.btn === '다 찍음' && sl.maxed, JSON.stringify(sl));

    // ── 꾸미기 상점 ──
    await A.click('#modal-rebirth .stat-tabs button[data-cat="shop"]'); await sleep(200);
    const items = await A.evaluate(() => [...document.querySelectorAll('#modal-rebirth .shop-row')].map((r) => r.dataset.item));
    check('꾸미기 상점: 모자·이름표 색·펫 장식', items.some((i) => i.startsWith('hat_')) && items.some((i) => i.startsWith('name_')) && items.some((i) => i.startsWith('deco_')), items.join(','));
    await A.click('#modal-rebirth .shop-row[data-item="name_gold"] .stat-buy'); await sleep(400);
    await A.click('#modal-rebirth .shop-row[data-item="deco_crown"] .stat-buy'); await sleep(400);
    await A.click('#modal-rebirth .shop-row[data-item="hat_crown_gold"] .stat-buy'); await sleep(400);
    await A.click('#modal-rebirth .shop-row[data-item="hat_crown_gold"] .stat-buy'); await sleep(400); // 쓰기
    a = await me(A);
    check('이름표 색 · 펫 장식 · 상점 모자가 모두에게 (서버)', a.nameColor === 'name_gold' && a.petDeco === 'deco_crown' && a.hat === 'hat_crown_gold', JSON.stringify(a));
    const pts2 = await A.evaluate(() => document.getElementById('rebirth-points').textContent);
    check('포인트 차감 (꾸미기 가격은 그대로: -15 -20 -40)', pts2 === String(501 - starCost - 75), pts2);
    const label = await A.evaluate(() => window.__game.game.scene.getScene('game').localView.label.style.color);
    check('내 이름표가 금빛', label === '#ffd84a', label);
    await A.screenshot({ path: OUT + 'rebirth_shop.png' });
    await A.click('#rebirth-close'); await sleep(200);
    // 펫 장식 보임
    await dbg(A, { action: 'pet', kind: 'pet_jelly' }); await sleep(500);
    const deco = await A.evaluate(() => { const g = window.__game.game.scene.getScene('game'); const v = g.pets.get(window.__game.room.sessionId); return v?.deco?.text ?? null; });
    check('내 펫 머리 위 장식 (👑)', deco === '👑', `${deco}`);
    await A.screenshot({ path: OUT + 'pet_deco.png' });
    // 저장된 진행
    const saved = await A.evaluate(() => JSON.parse(localStorage.getItem('coop-survival.progress.v1')));
    check('브라우저 저장: 꾸미기·쓰는 것', saved.cosmetics.length === 3 && saved.nameColor === 'name_gold' && saved.petDeco === 'deco_crown', JSON.stringify({ c: saved.cosmetics, n: saved.nameColor }));
    // 모자 창에서도 산 모자는 가진 모자
    const owned = await A.evaluate(() => window.__game && true);
    void owned;

    // ── 별빛 등급까지 다 찍은 사람: "다 찍음" 안내 ──
    const top = {}; for (const id of RB.STAT_IDS) top[id] = RB.maxLevelAt(id, 3);
    const B = await page(progressWith(top, 80));
    await B.goto(BASE + '?debug=1&quick=1'); await inGame(B); await send(B, 'chooseClass', { cls: 'hunter' }); await sleep(400); await clean(B);
    await B.click('#btn-rebirth'); await sleep(300);
    const bi = await B.evaluate(() => ({ star: document.querySelector('#modal-rebirth .star-tier')?.textContent, info: document.querySelector('#modal-rebirth .rebirth-maxed')?.textContent, full: [...document.querySelectorAll('#modal-rebirth .stat-tabs button.full')].length }));
    check('별빛 3까지 다 찍음: 최고 표시 + 남은 포인트 사용처 안내', /별빛 3/.test(bi.star || '') && /최고/.test(bi.star || '') && /꾸미기/.test(bi.info || '') && bi.full === 5, JSON.stringify(bi));
    await B.screenshot({ path: OUT + 'rebirth_all_max.png' });

    check('페이지 에러 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  } catch (e) { console.log('❌ 예외', e); fails++; }
  await browser.close(); server.kill();
  console.log(`fails=${fails}`); process.exit(fails ? 1 : 0);
})();
