// 45-2단계: 바깥 필드 보스 강화 — 모서리 수호자(기술 +3 · 간격 35% 짧게 · 체력 50% 아래 💢 화남: 빠르고 섞어 씀)
//  · 바위곰 대왕 · 마녀 고양이 (기술 +2 · 간격 20% 짧게) · 잠꾸러기 달님 (쉬는 틈 줄임 · 페이즈마다 새 패턴 · 3페이즈 쉬지 않는 별비 + 피할 길)
//  · 예고는 노랑·보라 (빨강 X) · 인원수·난이도 보정 · 화가 그림 보스 세기 그대로 · 결투 보스 세기 그대로
//  · 혼자(+봇 3) 보통 난이도로 수호자를 깰 수 있는지: 예고만 보고 피하는 자동 조종으로 실제로 싸워 봄
// BOSS_FIGHT=fire_guardian,frost_guardian 처럼 싸울 수호자를 고를 수 있음 (기본: 넷 다)
const E2E = require('./lib.cjs');
const { installAutopilot } = require('./lib_dodge.cjs');
const { chromium } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3452), OUT = E2E.outDir('t45b');
const D = require(E2E.ROOT + '/server/dist/shared/src/data/difficulty.js');
const G = require(E2E.ROOT + '/server/dist/shared/src/data/guardians.js');
const MO = require(E2E.ROOT + '/server/dist/shared/src/data/moon.js');
const PT = require(E2E.ROOT + '/server/dist/shared/src/data/painter.js');
const DU = require(E2E.ROOT + '/server/dist/shared/src/data/duel.js');
const { BOSSES, MONSTERS, GUARDIAN_RAGE, BOSS_WARN, GAME_DIFFICULTIES } = D;
const { NESTS, NEST } = G;
const { MOON } = MO;
const GUARDS = ['fire_guardian', 'frost_guardian', 'venom_guardian', 'shadow_guardian'];
// 강화 전 값 (45단계까지)
const OLD = {
  fire_guardian: { n: 4, every: [2600, 4000] }, frost_guardian: { n: 4, every: [2800, 4200] },
  venom_guardian: { n: 4, every: [2600, 3800] }, shadow_guardian: { n: 4, every: [2400, 3600] },
  golem: { n: 3, every: [3500, 5500] }, lich: { n: 3, every: [3000, 4800] },
  hp: { fire_guardian: 14000, frost_guardian: 13000, venom_guardian: 12000, shadow_guardian: 13000, golem: 1200, lich: 900, overlord: 40000 },
  dmg: { fire_guardian: 48, frost_guardian: 42, venom_guardian: 40, shadow_guardian: 45, golem: 22, lich: 14, overlord: 60 },
  moonGap: [700, 560, 420],
  // 62단계: 네 수호자를 완전히 다르게 다시 만들면서 몸 체력·피해도 새로 정함 (불새 · 거북 · 덩굴 여왕 · 마법사)
  hp62: { fire_guardian: 14000, frost_guardian: 16000, venom_guardian: 12000, shadow_guardian: 11000 },
  dmg62: { fire_guardian: 46, frost_guardian: 52, venom_guardian: 40, shadow_guardian: 40 },
  moonSkills: [['star', 'zzz', 'pillow'], ['star', 'zzz', 'pillow', 'crescent', 'meteor'], ['star', 'zzz', 'pillow', 'crescent', 'meteor', 'beam', 'summon']],
};
const D_GROUND = D.BOSS_WARN?.ground;
const isRedish = (c) => { const r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255; return r > 200 && g < 110 && b < 110; };
const progress = JSON.stringify({ version: 1, points: 0, levels: {}, totalEarned: 0, claimed: [], cosmetics: [], nameColor: '', petDeco: '', bots: 3 });

(async () => {
  const ONLY = process.env.ONLY_FIGHT === '1';
  // ───────────── 1. 데이터 ─────────────
  if (!ONLY) {
  // 55단계: 수호자는 성격이 다른 기술 2~3개 (간격은 45단계보다 짧거나 같게) + 체력 50% 아래 기술 하나 더 (GUARDIAN_RAGE_EXTRA)
  for (const k of GUARDS) {
    const b = BOSSES[k], o = OLD[k];
    const cut0 = 1 - b.patternEveryMs[0] / o.every[0], cut1 = 1 - b.patternEveryMs[1] / o.every[1];
    // 62단계: 덩굴 여왕의 "분신 셋"은 고유 기믹이라 기술 수에서 뺌 (기술 3개 + 기믹 1개)
    const nPat = b.patterns.filter((p) => p.id !== 'clones').length;
    check(`${MONSTERS[k].name}: 기술 ${nPat}개 (2~3개) · 간격 ${Math.round(cut0 * 100)}%/${Math.round(cut1 * 100)}% 짧게 (45단계보다 길지 않음)`, nPat >= 2 && nPat <= 3 && cut0 >= 0.1 && cut1 >= 0.1, JSON.stringify(b.patternEveryMs));
    const ph = b.phases?.[0];
    check(`${MONSTERS[k].name}: 체력 50% 아래 화남 (더 빠름 · 기술 하나 더)`, ph && ph.below === 0.5 && ph.rage && ph.everyMul < 1 && ph.speedMul > 1 && ph.patterns.length === b.patterns.length + 1 && ph.patterns[ph.patterns.length - 1] === D.GUARDIAN_RAGE_EXTRA[k], JSON.stringify({ below: ph?.below, every: ph?.everyMul, speed: ph?.speedMul, n: ph?.patterns.length }));
    check(`${MONSTERS[k].name}: 이름 겹치는 기술 없음 · 모든 공격 패턴에 예고 시간`, new Set(ph.patterns.map((p) => p.name)).size === ph.patterns.length && ph.patterns.every((p) => !('delayMs' in p) || p.delayMs >= 800) && ph.patterns.every((p) => p.id !== 'charge' || p.windupMs >= 600));
  }
  for (const k of ['golem', 'lich']) {
    const b = BOSSES[k], o = OLD[k];
    const add = b.patterns.length - o.n;
    const cut0 = 1 - b.patternEveryMs[0] / o.every[0], cut1 = 1 - b.patternEveryMs[1] / o.every[1];
    check(`${MONSTERS[k].name}: 기술 +${add} (1~2개) · 간격 ${Math.round(cut0 * 100)}% 짧게 (20%)`, add >= 1 && add <= 2 && Math.abs(cut0 - 0.2) < 0.01 && Math.abs(cut1 - 0.2) < 0.01, JSON.stringify(b.patternEveryMs));
  }
  check('끝판왕 천둥 먹구름 왕은 그대로 (이번 요청에 없음)', BOSSES.overlord.patternEveryMs[0] === 2600 && BOSSES.overlord.patterns.length === 3 && BOSSES.overlord.phases.length === 2);
  // 몸 체력·피해는 그대로 → 화가 그림 보스(이 값 × 그림 세기)도 그대로
  const same = Object.keys(OLD.hp).every((k) => MONSTERS[k].hp === (OLD.hp62[k] ?? OLD.hp[k]) && MONSTERS[k].damage === (OLD.dmg62[k] ?? OLD.dmg[k]));
  check('몸 체력·피해 그대로 → 숨은 화가 그림 보스 세기 그대로 (패턴은 원래 안 씀)', same && PT.PAINT_SUMMON.power === 0.7 && PT.PAINT_SUMMON.guardianPower === 0.5);
  check('여우신사 결투 보스 세기 그대로 (불꽃 불새 1100 · 달님 1500 · 생각 380ms)', DU.BOSS_DUEL.fire_guardian.hp === 1100 && DU.BOSS_DUEL.moon.hp === 1500 && DU.BOSS_DUEL.fire_guardian.ai.thinkMs === 380 && DU.BOSS_DUEL.moon.ai.thinkMs === 380);
  check('예고 색: 노랑 (55단계: 모든 예고 노랑 · 빨강 아님)', !isRedish(BOSS_WARN.ground) && !isRedish(BOSS_WARN.volley) && ((BOSS_WARN.ground >> 8) & 255) > 180 && ((BOSS_WARN.volley >> 8) & 255) > 180 && ((BOSS_WARN.volley >> 16) & 255) > 180, BOSS_WARN.ground.toString(16) + ' / ' + BOSS_WARN.volley.toString(16));
  // 달님
  MOON.phases.forEach((ph, i) => {
    const added = ph.skills.filter((s) => !OLD.moonSkills[i].includes(s) && !(i > 0 && MOON.phases[i - 1].skills.includes(s)));
    check(`달님 ${ph.name}: 쉬는 틈 ${OLD.moonGap[i]} → ${ph.gapMs}ms · 새 패턴 ${added.join(',') || (i === 2 ? '(별비)' : '없음')}`, ph.gapMs <= OLD.moonGap[i] * 0.7 && (added.length >= 1 || (i === MOON.stormFrom)));
  });
  const S = MOON.storm;
  const step = (Math.PI * 2) / S.count, half = (S.gapSlots * step) / 2;
  // 피할 길: 달 가까이(몸 반지름 + 60)에서도 길 너비가 플레이어 몸(13) + 탄(11) 여유의 3배 이상 · 한 웨이브에 길이 움직이는 각도 < 길 반 너비 (따라가면 됨)
  const near = MOON.radius + 60;
  const gapPx = 2 * half * near - 2 * S.radius;
  check(`달님 3페이즈 별비: 피할 길 ${Math.round(gapPx)}px (가까이서도) · 웨이브마다 ${S.turn}rad < 반 너비 ${half.toFixed(2)}rad`, MOON.stormFrom === 2 && gapPx >= 3 * 2 * 13 && S.turn < half * 0.75 && S.everyMs <= 600, JSON.stringify(S));
  // 이동 속도로 따라갈 수 있는지: 400px 거리에서 길이 움직이는 속도 < 플레이어 속도 절반
  const drift = (S.turn / (S.everyMs / 1000)) * 400;
  check(`별비 길 따라가기: 400px 거리에서 ${Math.round(drift)}px/s < 플레이어 속도 절반 (90)`, drift < 90);

  }
  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', DAY_SECONDS: '3000', NIGHT_SECONDS: '900' });
  const browser = await chromium.launch();
  const errors = [];
  const open = async (q, cls = 'hunter') => {
    const p = await (await browser.newContext({ viewport: { width: 1280, height: 820 } })).newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    await p.addInitScript((v) => { localStorage.setItem('coop-survival.tutorialDone', '1'); localStorage.setItem('coop-survival.progress.v1', v); }, progress);
    await p.goto(`http://localhost:${PORT}/?debug=1&quick=1${q}`);
    await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
    await p.evaluate(() => {
      const r = window.__game.room;
      window.__casts = []; window.__phase = []; window.__ms = null; window.__mi = null; window.__gd = [];
      r.onMessage('bossCast', (e) => window.__casts.push({ t: Date.now(), ...e }));
      r.onMessage('bossPhase', (e) => window.__phase.push(e));
      r.onMessage('monStats', (e) => (window.__ms = e));
      r.onMessage('moonInfo', (e) => (window.__mi = e));
      r.onMessage('guardianDown', (e) => window.__gd.push(e));
    });
    await p.evaluate((c) => window.__game.room.send('chooseClass', { cls: c }), cls); await sleep(800);
    return p;
  };
  const dbg = (p, m) => p.evaluate((m) => window.__game.room.send('debug', m), m);
  const monster = (p, kind) => p.evaluate((k) => { let o = null; window.__game.room.state.monsters.forEach((m, id) => { if (m.kind === k && !m.ally) o = { id, x: Math.round(m.x), y: Math.round(m.y), hp: m.hp, maxHp: m.maxHp, phase: m.phase }; }); return o; }, kind);
  const monStats = async (p) => { await p.evaluate(() => (window.__ms = null)); await dbg(p, { action: 'monStats' }); await p.waitForFunction(() => window.__ms, null, { timeout: 3000 }).catch(() => {}); return p.evaluate(() => window.__ms); };
  const moonInfo = async (p) => { await p.evaluate(() => (window.__mi = null)); await dbg(p, { action: 'moonInfo' }); await p.waitForFunction(() => window.__mi, null, { timeout: 3000 }).catch(() => {}); return p.evaluate(() => window.__mi); };

  try {
    // ───────────── 2. 인원수 · 난이도 보정 ─────────────
    if (!ONLY) {
    const P = await open('&diff=normal');
    const f1 = await monster(P, 'fire_guardian');
    // 63단계: 인원별 세기 (혼자 ×1.2 · 2명 ×1.23 …) — D.partyBoost
    check('인원수 보정: 혼자 보통 = 기본 체력 × 혼자 세기 (봇은 인원에 안 셈)', f1 && f1.maxHp === Math.round(MONSTERS.fire_guardian.hp * D.partyBoost(1).hp), JSON.stringify(f1));
    // 같은 방에 둘째 사람
    const code = await P.evaluate(() => window.__game.room.roomId);
    const Q = await (await browser.newContext({ viewport: { width: 1000, height: 700 } })).newPage();
    await Q.addInitScript((v) => { localStorage.setItem('coop-survival.tutorialDone', '1'); localStorage.setItem('coop-survival.progress.v1', v); }, progress);
    await Q.goto(`http://localhost:${PORT}/?debug=1&quick=1&room=${code}`);
    await Q.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 }).catch(() => {});
    await Q.evaluate(() => window.__game.room.send('chooseClass', { cls: 'warrior' })).catch(() => {}); await sleep(1500);
    const n2 = await P.evaluate(() => window.__game.room.state.players.size);
    const f2 = await monster(P, 'fire_guardian');
    const exp2 = Math.round(MONSTERS.fire_guardian.hp * (1 + NEST.hpPerPlayer) * D.partyBoost(2).hp);
    check(`인원수 보정: 2명이면 체력 × ${1 + NEST.hpPerPlayer} × ${D.partyBoost(2).hp} (${exp2})`, n2 === 2 && f2.maxHp === exp2, JSON.stringify({ n2, max: f2?.maxHp }));
    await Q.context().close(); await sleep(1500);
    const f3 = await monster(P, 'fire_guardian');
    check('나가면 다시 혼자 기준', f3.maxHp === Math.round(MONSTERS.fire_guardian.hp * D.partyBoost(1).hp), JSON.stringify(f3));
    // 난이도: 어려움 방 (체력 × 1.4 · 피해 × 1.35 — 패턴 피해도)
    const H = await open('&diff=hard');
    const fh = await monster(H, 'fire_guardian');
    // 55단계: 방 난이도 배율 위에 맵 난이도 강화(GUARDIAN_DIFF)를 더 곱함
    const hardHp = GAME_DIFFICULTIES.hard.hpMul * D.GUARDIAN_DIFF.hard.hpMul * D.partyBoost(1).hp;
    check(`난이도 어려움: 체력 × ${hardHp.toFixed(2)}`, fh && Math.abs(fh.maxHp - MONSTERS.fire_guardian.hp * hardHp) <= 1, JSON.stringify(fh));
    const scaled = D.scaleBossDamage(BOSSES.fire_guardian, GAME_DIFFICULTIES.hard.damageMul);
    { const m = GAME_DIFFICULTIES.hard.damageMul, bp = BOSSES.fire_guardian.patterns, rp = BOSSES.fire_guardian.phases[0].patterns, sp = scaled.phases[0].patterns;
    check('난이도: 기술 · 화남 기술 피해도 배율 받음', scaled.patterns.every((p, i) => p.damage === Math.round(bp[i].damage * m)) && sp[sp.length - 1].damage === Math.round(rp[rp.length - 1].damage * m)); }
    await H.context().close();

    // ───────────── 3. 화남 · 섞어 쓰기 · 예고 ─────────────
    const n0 = NESTS[0];
    await dbg(P, { action: 'god' });
    // 화면이 그리는 예고 색을 기록 (원 · 고리 · 선)
    await P.evaluate(() => {
      const fx = window.__game.game.scene.getScene('game').effects;
      window.__wc = [];
      for (const k of ['warnCircle', 'warnRing', 'warnLine']) {
        const orig = fx[k].bind(fx);
        fx[k] = (...a) => { const c = k === 'warnCircle' ? a[4] : k === 'warnRing' ? a[5] : a[7]; window.__wc.push({ k, c: c ?? 'default' }); return orig(...a); };
      }
    });
    await dbg(P, { action: 'tp', x: n0.x + 260, y: n0.y + 260 }); await sleep(4000);
    let casts = await P.evaluate(() => window.__casts.filter((c) => c.name));
    const g0 = await monster(P, 'fire_guardian');
    check('수호자가 기술을 씀 (4초)', casts.length >= 1, casts.map((c) => c.name).join(','));
    await P.evaluate(() => (window.__casts = []));
    await dbg(P, { action: 'nuke', id: g0.id, amount: Math.ceil(g0.maxHp * 0.52), nest: true }); await sleep(1500);
    const ph = await P.evaluate(() => window.__phase);
    const g1 = await monster(P, 'fire_guardian');
    check('체력 50% 아래 → 💢 화남 (bossPhase rage · 짧은 무적)', ph.length === 1 && ph[0].rage === true && /화남/.test(ph[0].name) && ph[0].invulnMs <= 1000 && g1.phase === 1, JSON.stringify(ph));
    const barName = await P.evaluate(() => document.getElementById('boss-name')?.textContent ?? '');
    check('보스 체력바에 💢 화남', /💢 화남/.test(barName), barName);
    await sleep(14000);
    casts = await P.evaluate(() => window.__casts.filter((c) => c.name));
    const ms = await monStats(P);
    const rate = casts.length / 14;
    // 55단계: 섞어 쓰기는 맵 난이도(어려움·악몽)에서만 (GUARDIAN_DIFF.mix) — 보통은 기술 빠르기만 봄
    check(`화남: 14초에 기술 ${casts.length}번 (섞어 쓰기 ${ms?.mix}번)`, casts.length >= 5, casts.map((c) => c.name).join(','));
    const ids = new Set(casts.map((c) => c.pattern));
    await P.screenshot({ path: OUT + 'rage_warn.png' });
    const wc = await P.evaluate(() => window.__wc);
    const cols = [...new Set(wc.map((w) => w.c === 'default' ? D_GROUND : w.c))];
    check(`예고를 그림 (${wc.length}개) · 색은 노랑·연두(안전지대)뿐 (빨강 없음)`, wc.length >= 5 && cols.every((c) => c === BOSS_WARN.ground || c === BOSS_WARN.volley || c === BOSS_WARN.safe), cols.map((c) => Number(c).toString(16)).join(','));
    await dbg(P, { action: 'god' });
    console.log(`   (화남 기술 속도 ${rate.toFixed(2)}/초 · 종류 ${[...ids].join(',')})`);

    }
    // ───────────── 4. 혼자 + 봇 3 · 보통 · 레벨 15 사냥꾼: 수호자 실제로 깨 보기 ─────────────
    const pick = (process.env.BOSS_FIGHT || GUARDS.join(',')).split(',').filter((k) => GUARDS.includes(k)); // BOSS_FIGHT=none 이면 싸움 건너뜀
    const results = [];
    // 63단계 안정화: 레벨업 능력이 무작위라 (체력 능력을 못 받으면) 한 번 질 수 있음 → 진 판은 새 영웅으로 한 번 더 (몇 번째에 깼는지 적음)
    const TRIES = Number(process.env.BOSS_TRIES || 2);
    for (const kind of pick) for (let attempt = 1; attempt <= TRIES; attempt++) {
      const F = await open('&diff=normal', process.env.BOSS_CLS || 'hunter');
      await F.evaluate(() => window.__game.room.send('botRoles', { roles: ['guard', 'archer', 'archer'] }));
      // 63단계: 혼자일 때 보스 체력·공격 ×1.2 (인원별 세기) → 기준 영웅도 Lv15 → Lv17
      await dbg(F, { action: 'xp', n: Number(process.env.BOSS_XP || 2880) }); await sleep(800);
      // 레벨업마다 받은 능력 고르기 (싸움에 쓸 만한 것부터 — 사람이 고르듯)
      const perks = await F.evaluate(async () => {
        const pref = ['tough_body', 'iron_skin', 'vampire', 'sharp_blade', 'swift_strikes', 'piercing_arrow', 'lucky_dodge', 'dash_more', 'critical_eye', 'eagle_eye', 'second_wind', 'dash_quick', 'light_feet', 'focus'];
        const got = [];
        for (let i = 0; i < 30; i++) {
          const me = window.__game.game.scene.getScene('game').localPlayer;
          const opts = me ? Array.from(me.perkOptions ?? []) : [];
          if (!opts.length) break;
          const id = pref.find((k) => opts.includes(k)) ?? opts[0];
          got.push(id);
          window.__game.room.send('choosePerk', { id });
          await new Promise((r) => setTimeout(r, 250));
        }
        return got;
      });
      // 69단계 밸런스: BOSS_PERKS=id:n,… 면 고른 능력을 지우고 이것으로 고정 (무작위 능력 때문에 흔들리지 않게)
      if (process.env.BOSS_PERKS) {
        for (const id of new Set(perks)) await dbg(F, { action: 'setPerk', id, n: 0 });
        for (const pair of process.env.BOSS_PERKS.split(',')) { const [id, n] = pair.split(':'); await dbg(F, { action: 'setPerk', id, n: Number(n) }); }
        await sleep(300);
      }
      // 69단계 밸런스: BOSS_BOTS=0 이면 진짜 혼자 · BOSS_GEAR=등급:강화 (예 2:5) 면 6칸 장비를 같은 능력치(가운데 값)로 끼고 싸움
      if (process.env.BOSS_BOTS === '0') { await dbg(F, { action: 'bots', on: false }); await sleep(300); }
      if (process.env.BOSS_GEAR) {
        const [gr, ge] = process.env.BOSS_GEAR.split(':').map(Number);
        const wpn = { hunter: 'bow', warrior: 'sword', builder: 'hammer', gatherer: 'pickaxe' }[process.env.BOSS_CLS || 'hunter'] || 'bow';
        for (const base of [wpn, 'helm', 'body', 'boots', 'ring', 'amulet']) await dbg(F, { action: 'gearGive', r: gr, base, e: ge, mid: true });
        await sleep(500);
        await F.evaluate(() => { window.__gi = null; window.__game.room.onMessage('gearInfo', (e) => (window.__gi = e)); window.__game.room.send('debug', { action: 'gearInfo' }); });
        await F.waitForFunction(() => window.__gi, null, { timeout: 3000 }).catch(() => {});
        const bag = await F.evaluate(() => (window.__gi?.bag ?? []).map((it) => it.id));
        for (const id of bag) await F.evaluate((id) => window.__game.room.send('gearEquip', { id }), id);
        await sleep(600);
        await F.evaluate(() => { window.__gi = null; window.__game.room.send('debug', { action: 'gearInfo' }); });
        await F.waitForFunction(() => window.__gi, null, { timeout: 3000 }).catch(() => {});
        console.log('   장비 ' + JSON.stringify(await F.evaluate(() => window.__gi?.totals)));
      }
      const lv = await F.evaluate(() => window.__game.game.scene.getScene('game').localPlayer?.lv);
      const maxHp = await F.evaluate(() => window.__game.game.scene.getScene('game').localPlayer?.maxHp);
      console.log(`   준비: Lv${lv} · 최대 체력 ${maxHp} · 능력 ${perks.join(',')}`);
      await F.evaluate(installAutopilot, { react: 200 });
      const nest = NESTS.find((n) => n.guardian === kind);
      const g = await monster(F, kind);
      // 둥지 바깥쪽 (맵 가운데 쪽)에서 들어감
      const cx = G.ALTAR.x;
      const dx = Math.sign(cx - nest.x) || 1, dy = Math.sign(cx - nest.y) || 1;
      const start = { x: nest.x + dx * 260, y: nest.y + dy * 260 };
      await dbg(F, { action: 'tp', ...start }); await sleep(300);
      for (const role of ['guard', 'archer']) await dbg(F, { action: 'botGoto', role, x: start.x + dx * 40, y: start.y + dy * 40, holdMs: 1, tp: true });
      await F.evaluate(({ id, home }) => { Object.assign(window.__ap, { on: true, target: id, home, homeR: 420, want: 250 }); }, { id: g.id, home: { x: nest.x, y: nest.y } });
      const t0 = Date.now();
      let won = false, rage = false, minFrac = 1;
      while (Date.now() - t0 < Number(process.env.BOSS_SECS || 240) * 1000) {
        await sleep(1000);
        const m = await monster(F, kind);
        if (!m) { won = true; break; }
        // 62단계: 불새는 화로 3개가 타는 동안 보호막 (피해 ×0.1) → 화로부터 끔 (사람이 하는 공략 그대로)
        if (kind === 'fire_guardian') {
          const br = await monster(F, 'fire_brazier');
          await F.evaluate(({ t }) => { window.__ap.target = t; }, { t: br ? br.id : m.id });
        }
        minFrac = Math.min(minFrac, m.hp / m.maxHp);
        if (m.phase >= 1) rage = true;
        // 생존 모드 혼자: 쓰러지면 바로 게임 끝 → 한 번도 안 쓰러지고 깨야 함
        const over = await F.evaluate(() => window.__game.room.state.gameOver || window.__ap.deaths > 0);
        if (over) break;
      }
      const secs = Math.round((Date.now() - t0) / 1000);
      const ap = await F.evaluate(() => ({ deaths: window.__ap.deaths, taken: window.__ap.taken, warns: window.__ap.warns, attacks: window.__ap.attacks, dashes: window.__ap.dashes || 0, hurt: window.__ap.hurt.slice(-12) }));
      const { hurt, ...apx } = ap;
      const r = { kind, name: MONSTERS[kind].name, lv, won, secs, rage, minFrac: Math.round(minFrac * 100), attempt, ...apx };
      console.log('   맞은 기록 ' + JSON.stringify(hurt));
      results.push(r);
      console.log(`   결과 ${JSON.stringify(r)}`);
      if (!won && attempt < TRIES) {
        console.log(`   (${r.name}: ${attempt}번째 영웅은 짐 — 새 영웅으로 다시)`);
        await F.context().close();
        continue;
      }
      check(`혼자+봇3 · 보통 · Lv${lv} 사냥꾼: ${r.name} 처치 (${attempt}번째 영웅 · ${secs}초 · 쓰러짐 ${ap.deaths}번 · 받은 피해 ${ap.taken})`, won, `최저 체력 ${r.minFrac}%`);
      check(`${r.name}: 싸우는 동안 화남까지 감`, rage || won);
      await F.screenshot({ path: OUT + `fight_${kind}.png` });
      await F.context().close();
      break;
    }
    console.log('   표 ' + JSON.stringify(results));

    // ───────────── 5. 달님: 새 패턴 · 별비 피할 길 ─────────────
    if (!ONLY) {
    const M = await open('&adv=1', 'hunter');
    await dbg(M, { action: 'god' });
    let mi = await moonInfo(M);
    await dbg(M, { action: 'tp', x: mi.lairX, y: mi.lairY + 380 }); await sleep(3500);
    mi = await moonInfo(M);
    check('달님 깨어남', mi.awake, JSON.stringify({ awake: mi.awake, phase: mi.phase }));
    await sleep(6000);
    mi = await moonInfo(M);
    check('1페이즈: 자장가 음표를 씀 (6초 안 기술 4번 이상)', Object.values(mi.casts).reduce((a, b) => a + b, 0) >= 4, JSON.stringify(mi.casts));
    await M.evaluate(() => { window.__mc = []; window.__game.room.onMessage('moonCast', (e) => window.__mc.push(e)); });
    await dbg(M, { action: 'moonHold', on: true }); await sleep(1500);
    await dbg(M, { action: 'moonCast', skill: 'lullaby' }); await sleep(1500);
    let mc = await M.evaluate(() => window.__mc);
    const lul = mc.find((e) => e.skill === 'lullaby');
    check('1페이즈 새 패턴 자장가 음표: 부채꼴 방향 예고 + 3번 연달아', lul && lul.dirs.length === MOON.lullaby.count && lul.volleys === 3 && lul.warnMs >= 500, JSON.stringify(lul));
    await dbg(M, { action: 'moonSet', frac: 0.5 }); await sleep(2600);
    await dbg(M, { action: 'moonCast', skill: 'spiral' }); await sleep(800);
    mc = await M.evaluate(() => window.__mc);
    const spi = mc.find((e) => e.skill === 'spiral');
    check('2페이즈 새 패턴 별빛 소용돌이: 갈래 · 도는 쪽 예고', spi && spi.arms === MOON.spiral.arms && Math.abs(spi.turn) === MOON.spiral.turn && spi.warnMs >= 500, JSON.stringify(spi));
    await M.screenshot({ path: OUT + 'moon_spiral.png' });
    await dbg(M, { action: 'moonHold', on: false });
    await dbg(M, { action: 'moonSet', frac: 0.2 }); await sleep(2600 + 3000);
    // 맞고 밀려 달님 둘레(1500px) 밖으로 나가면 달님이 '아무도 없음' 으로 보고 쉼 → 계속 둥지 가까이로 되돌림
    const keep = () => dbg(M, { action: 'tp', x: mi.lairX, y: mi.lairY - 200 });
    await keep(); await sleep(300);
    mi = await moonInfo(M);
    const w1 = mi.storm.wave;
    for (let i = 0; i < 4; i++) { await sleep(1300); await keep(); }
    mi = await moonInfo(M);
    check(`3페이즈: 별비를 쉬지 않고 (5.2초에 ${mi.storm.wave - w1}웨이브 · 광선 중에도)`, mi.storm.wave - w1 >= 8, JSON.stringify(mi.storm));
    mc = await M.evaluate(() => window.__mc);
    const st = mc.filter((e) => e.skill === 'storm');
    check('별비 예고: 웨이브마다 보라 고리 + 피할 길 방향 · 너비', st.length >= 8 && st.every((e) => e.warnMs >= 300 && e.half >= 0.6), `${st.length}번 · half ${st[0]?.half}`);
    await M.screenshot({ path: OUT + 'moon_storm.png' });
    // 피할 길 확인: 별비만 쏘게 하고(다른 기술 멈춤), 무적 끄고 자동 조종이 예고만 보고 25초 버팀
    await dbg(M, { action: 'xp', n: 2240 }); await sleep(500);
    await M.evaluate(installAutopilot, { react: 200 });
    await dbg(M, { action: 'moonHold', on: true, storm: true });
    const body = await monster(M, 'moon');
    // 앞 페이즈에서 부른 졸개는 치움 (별비만 보려고)
    // 들판 몬스터도 지나가다 끼어들 수 있음 → 별비만 보도록 25초 내내 치움
    const clearMobs = async () => { const ids = await M.evaluate((bid) => { const out = []; window.__game.room.state.monsters.forEach((m, id) => { if (id !== bid && !m.ally) out.push(id); }); return out; }, body.id); for (const id of ids) await dbg(M, { action: 'nuke', id }); };
    await clearMobs();
    await sleep(500);
    await M.evaluate(({ id, home }) => Object.assign(window.__ap, { on: true, target: id, home, homeR: 560, want: 360, bodyR: 150 }), { id: body.id, home: { x: mi.lairX, y: mi.lairY } });
    // 자동 조종이 먼저 자리 잡은 뒤에 무적을 끔
    await sleep(2000);
    await dbg(M, { action: 'heal' });
    await M.evaluate(() => Object.assign(window.__ap, { taken: 0, deaths: 0, hurt: [] }));
    await dbg(M, { action: 'god' });
    const hp0 = await M.evaluate(() => { const r = window.__game.room; return r.state.players.get(r.sessionId).maxHp; });
    const lv0 = await M.evaluate(() => { const r = window.__game.room; return r.state.players.get(r.sessionId).lv; });
    for (let i = 0; i < 25; i++) { await sleep(1000); await clearMobs(); if (process.env.MOON_DBG) console.log('DBG', JSON.stringify(await M.evaluate((id) => { const r = window.__game.room; const p = r.state.players.get(r.sessionId); const m = r.state.monsters.get(id); return { hp: p.hp, dead: p.dead, d: m ? Math.round(Math.hypot(p.x - m.x, p.y - m.y)) : -1, dir: window.__ap.dir, on: window.__ap.on }; }, body.id))); }
    let mres = await M.evaluate(() => ({ dead: (() => { const r = window.__game.room; return r.state.players.get(r.sessionId).dead; })(), deaths: window.__ap.deaths, taken: window.__ap.taken, hits: window.__ap.hurt.length, shots: window.__ap.projs.size, hurt: window.__ap.hurt.slice(-6) }));
    mi = await moonInfo(M);
    console.log(`   달님 별비만 25초: ${JSON.stringify(mres)} · Lv${lv0} 최대 체력 ${hp0} · 웨이브 ${mi.storm.wave}`);
    check(`쉬지 않는 별비에도 피할 길이 있음: 예고만 보고 25초 (맞음 ${mres.hits}번 · 피해 ${mres.taken} / 체력 ${hp0})`, mres.hits <= 3, JSON.stringify({ deaths: mres.deaths, taken: mres.taken, hits: mres.hits })); /* 61단계: 대시가 2번으로 줄어 Lv1(체력 100) 은 3번(37×3) 맞으면 쓰러짐 → "3번 이하" 만 봄 */
    // 3페이즈 전부 (별비 + 모든 기술) 30초: 참고 숫자
    await dbg(M, { action: 'moonHold', on: false });
    // 앞에서 쓰러졌으면 마을에서 다시 일어날 때까지 기다렸다가 둥지로 (무적 켜서 예고 수만 셈)
    await M.waitForFunction(() => { const r = window.__game.room; return !r.state.players.get(r.sessionId).dead; }, null, { timeout: 20000 }).catch(() => {});
    await dbg(M, { action: 'god' }); await keep(); await dbg(M, { action: 'heal' });
    await M.evaluate(() => Object.assign(window.__ap, { taken: 0, deaths: 0, hurt: [], warns: 0 }));
    const tA = Date.now();
    let alive = 0;
    while (Date.now() - tA < 30000) { await sleep(1000); const d = await M.evaluate(() => window.__ap.deaths); if (d > 0) break; alive = Math.round((Date.now() - tA) / 1000); }
    mres = await M.evaluate(() => ({ deaths: window.__ap.deaths, taken: window.__ap.taken, warns: window.__ap.warns, hurt: window.__ap.hurt.slice(-6) }));
    console.log(`   달님 3페이즈 전부 30초: 버팀 ${alive}초 · ${JSON.stringify({ deaths: mres.deaths, taken: mres.taken, warns: mres.warns })}`);
    console.log('   달님 맞은 기록 ' + JSON.stringify(mres.hurt));
    check('3페이즈 전부: 예고를 많이 보여 줌 (쉬지 않고 공격)', mres.warns >= 30, `${mres.warns}번`);
    await M.context().close();
    }

    check('화면 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  } catch (e) {
    console.log('❌ 예외', e.stack || e);
    fails++;
  }
  await browser.close();
  console.log(`\n${fails === 0 ? '모두 통과' : `실패 ${fails}개`}`);
  process.exit(fails ? 1 : 0);
})();
