// 11단계: 그래픽 교체 (Ninja Adventure) — 그림·애니메이션·밤 연출·소리·크레딧
const E2E = require('./lib.cjs');
const { chromium, devices } = require('playwright');
const { spawn } = require('child_process');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3100), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('s11');
const T = 32;
const NEW_EMOJI = /[\u{1FA70}-\u{1FAFF}\u{1F971}\u{1F97B}\u{1F9A5}-\u{1F9AA}\u{1F9AE}-\u{1F9AF}\u{1F9BA}-\u{1F9BF}\u{1F9C3}-\u{1F9CA}\u{1F9CD}-\u{1F9CF}\u{1F6D5}-\u{1F6D7}\u{1F6FA}-\u{1F6FC}\u{1F7E0}-\u{1F7EB}\u{1F90C}-\u{1F90F}\u{1F972}-\u{1F976}\u{1F977}-\u{1F978}\u{1F9A3}-\u{1F9A4}\u{1F9AB}-\u{1F9AD}\u{1F9CB}-\u{1F9CC}\u{1F7F0}\u{1FAC3}-\u{1FAC5}]/u;

(async () => {
  const server = spawn('node', ['server/dist/server/src/index.js'], { cwd: E2E.ROOT, env: { ...process.env, DEBUG_COMMANDS: '1', DAY_SECONDS: '300', NIGHT_SECONDS: '300', START_RESOURCES: '60', NO_NESTS: '1', PORT: String(PORT), SAVE_DIR: OUT + 'saves' }, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { await fetch(BASE + 'health'); break; } catch { await sleep(200); } }
  const browser = await chromium.launch();
  const errors = []; const bad = [];
  const newPage = async (opts) => {
    const p = await (await browser.newContext(opts)).newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('response', (r) => { if (r.url().includes('/assets/') && r.status() >= 400) bad.push(`${r.status()} ${r.url()}`); });
    return p;
  };
  const inGame = (p) => p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 15000 });
  const dbg = (p, m) => p.evaluate((m) => window.__game.room.send('debug', m), m);
  const me = (p) => p.evaluate(() => { const r = window.__game.room; const q = r.state.players.get(r.sessionId); return { id: r.sessionId, x: q.x, y: q.y }; });

  // ───────── 1. 타이틀 크레딧 ─────────
  const A = await newPage({ viewport: { width: 1200, height: 760 } });
  await A.goto(BASE + '?debug=1');
  await A.waitForSelector('#title:not([hidden])', { timeout: 15000 });
  const credit = await A.textContent('#title .credits');
  check('타이틀 크레딧 "Ninja Adventure by pixel-boy (CC0)"', credit.includes('Ninja Adventure by pixel-boy (CC0)') && await A.isVisible('#title .credits'), credit);
  await A.click('#title [data-open-settings]'); await sleep(200);
  check('설정 창 크레딧', (await A.textContent('#settings-modal .credits')).includes('Ninja Adventure by pixel-boy (CC0)') && await A.isVisible('#settings-modal .credits'));
  await A.click('#settings-close'); await sleep(100);
  await A.fill('#title-name', 'A'); await A.click('#title-create');
  await inGame(A);

  // ───────── 2. 그림 파일 ─────────
  const tex = await A.evaluate(() => {
    const g = window.__game.game; const out = { missing: [], canvas: [], frames: {} };
    const tiles = ['grass', 'tree', 'tree_2', 'tree_3', 'stump', 'rock', 'rubble', 'ore_vein', 'copper_vein', 'crystal_node', 'wood_wall', 'stone_wall', 'door', 'workbench', 'furnace', 'blacksmith', 'storage', 'bed', 'campfire', 'arrow_turret', 'cannon_turret', 'frost_turret', 'flame_turret', 'magic_turret', 'watchtower', 'lamp_tower', 'heal_totem'];
    // 13-B 이후: 오리지널 캐릭터 시트 (<이름>_walk 4칸 / _attack 3칸 / _hit 2칸)
    const sheets = ['warrior', 'hunter', 'builder', 'gatherer', 'unicorn', 'zombie', 'skeleton', 'shield', 'shaman', 'wolf', 'troll', 'bomb_bat', 'mole', 'spider', 'slime', 'giant_bat'].flatMap((b) => [b + '_walk', b + '_attack', b + '_hit']);
    const bosses = ['golem', 'lich', 'fire_guardian', 'frost_guardian', 'venom_guardian', 'shadow_guardian', 'overlord'];
    for (const k of [...tiles, ...sheets, ...bosses.flatMap((b) => [b + '_walk', b + '_hit'])]) {
      if (!g.textures.exists(k)) { out.missing.push(k); continue; }
      const src = g.textures.get(k).source[0];
      if (!(src.image instanceof HTMLImageElement)) out.canvas.push(k);
      out.frames[k] = g.textures.get(k).frameTotal - 1;
    }
    out.grassW = g.textures.get('grass').source[0].width;
    out.anims = ['warrior_walk', 'warrior_attack', 'slime_walk', 'golem_walk', 'golem_hit', 'venom_guardian_attack', 'overlord_hit'].filter((k) => !g.anims.exists(k));
    out.nearest = g.textures.get('tree').source[0].scaleMode === 0 && g.textures.get('zombie_walk').source[0].scaleMode === 0 && g.textures.get('workbench').source[0].scaleMode === 1; // 49단계: 나무·몬스터는 부드러운 그림, 건물은 아직 픽셀 // // 13-B 캐릭터는 줄여 그리는 오리지널 그림이라 부드럽게 (타일만 최근접)
    return out;
  });
  check('팩 그림 텍스처 모두 파일에서 불러옴', tex.missing.length === 0 && tex.canvas.every(k => ['ore_vein', 'copper_vein', 'gold_vein', 'crystal_node'].includes(k)), JSON.stringify({ missing: tex.missing, canvas: tex.canvas }));
  check('캐릭터·몬스터 시트: 걷기 4칸 · 공격 3칸 · 피격 2칸', tex.frames.warrior_walk === 4 && tex.frames.warrior_attack === 3 && tex.frames.warrior_hit === 2 && tex.frames.wolf_walk === 4 && tex.frames.slime_hit === 2, `${tex.frames.warrior_walk}/${tex.frames.warrior_attack}/${tex.frames.warrior_hit}`);
  check('보스 시트도 같은 칸 수 (112px)', tex.frames.golem_walk === 4 && tex.frames.golem_hit === 2 && tex.frames.shadow_guardian_walk === 4, JSON.stringify({ g: tex.frames.golem_walk, gh: tex.frames.golem_hit, s: tex.frames.shadow_guardian_walk }));
  check('애니메이션 등록', tex.anims.length === 0, tex.anims.join(','));
  check('바닥 풀 타일 8종 (64px 칸 · 512px)', tex.grassW === 512);
  check('나무·몬스터 새 그림은 부드럽게, 건물 픽셀 그림은 최근접 필터', tex.nearest);

  // ───────── 3. 플레이어: 직업별 그림 + 걷기/공격 ─────────
  const viewOf = (p, id) => p.evaluate((id) => { const sc = window.__game.game.scene.getScene('game'); const r = window.__game.room; const v = sc.playerViews?.get(id ?? r.sessionId) ?? [...(sc.players?.values?.() ?? [])].find(() => false); return v ? { key: v.spriteKey, anim: v.body.anims.currentAnim?.key ?? '', playing: v.body.anims.isPlaying, frame: v.body.frame.name, tex: v.body.texture.key } : null; }, id);
  const viewsField = await A.evaluate(() => { const sc = window.__game.game.scene.getScene('game'); return Object.keys(sc).filter((k) => sc[k] instanceof Map); });
  console.log('   scene maps:', viewsField.join(','));
  const PV = viewsField.includes('playerViews') ? 'playerViews' : viewsField.includes('players') ? 'players' : viewsField.find((k) => k.toLowerCase().includes('player'));
  const pv = (p, id) => p.evaluate(([PV, id]) => { const sc = window.__game.game.scene.getScene('game'); const v = sc[PV].get(id ?? window.__game.room.sessionId); return v ? { key: v.spriteKey, anim: v.body.anims.currentAnim?.key ?? '', playing: v.body.anims.isPlaying, frame: v.body.frame.name, tex: v.body.texture.key } : null; }, [PV, id]);
  await A.click('.class-card[data-cls="warrior"]'); await E2E.confirmPick(A); await sleep(400);
  check('전사 → 전사 그림', (await pv(A)).tex.startsWith('warrior_'), JSON.stringify(await pv(A)));
  const swap = await A.evaluate((PV) => { const sc = window.__game.game.scene.getScene('game'); const v = sc[PV].get(window.__game.room.sessionId); const out = {}; for (const c of ['hunter', 'builder', 'gatherer', 'warrior']) { v.setSprite(c); out[c] = v.body.texture.key; } return out; }, PV);
  check('직업마다 다른 캐릭터', ['hunter', 'builder', 'gatherer', 'warrior'].every((c) => swap[c].startsWith(c + '_')), JSON.stringify(swap));
  await dbg(A, { action: 'god' });
  await dbg(A, { action: 'tp', x: 1600, y: 1376 + 12 * T }); await sleep(400);
  await A.keyboard.down('d'); await sleep(450);
  const walk = await pv(A);
  check('걸으면 걷기 애니메이션', walk.anim === 'warrior_walk' && walk.playing, JSON.stringify(walk));
  await A.keyboard.up('d'); await sleep(400);
  const idle = await pv(A);
  check('멈추면 서 있는 자세 (걷기 첫 칸)', !idle.playing && idle.frame === 0 && idle.tex === 'warrior_walk', JSON.stringify(idle));
  // 21단계: Space 는 대시 → 공격은 마우스 왼쪽 클릭
  await A.mouse.move(700, 400); await A.mouse.down(); await sleep(60); await A.mouse.up();
  const atk = await pv(A);
  check('공격하면 공격 자세', atk.tex === 'warrior_attack', JSON.stringify(atk));

  const B = await newPage({ ...devices['Galaxy S24'] });
  const code = await A.evaluate(() => window.__game.room.roomId);
  await B.goto(`${BASE}?room=${code}&debug=1&quick=1`); await inGame(B);
  await B.click('.class-card[data-cls="gatherer"]'); await E2E.confirmPick(B); await sleep(300);
  const idB = await B.evaluate(() => window.__game.room.sessionId);
  await sleep(500);
  check('다른 사람 화면에서도 직업 그림 (채집가)', (await pv(A, idB))?.tex.startsWith('gatherer_') && (await pv(B))?.tex.startsWith('gatherer_'), JSON.stringify(await pv(A, idB)));
  await B.click('.class-card[data-cls="hunter"]').catch(() => {}); await E2E.confirmPick(B);

  // ───────── 4. 몬스터: 그림·걷기·공격·그림자 (낮) ─────────
  const MV = viewsField.find((k) => k.toLowerCase().includes('monster'));
  const mons = (p) => p.evaluate((MV) => { const sc = window.__game.game.scene.getScene('game'); const out = []; sc[MV].forEach((v, id) => out.push({ id, kind: v.kind, key: v.spriteKey, anim: v.animKey, frame: v.body.frame.name, tint: v.body.tintTopLeft, tinted: v.body.isTinted, scale: v.body.scaleX, eyes: !!v.eyes && v.eyes.visible && v.eyes.alpha > 0.05, eyeTex: v.eyes?.texture?.key, shadow: !!v.shadow, halo: v.halo ? v.halo.alpha : null, flip: v.body.flipX, dir: v.dir, burrowed: v.burrowed, vis: v.container.visible })); return out; }, MV);
  const a0 = await me(A);
  const kinds = ['zombie', 'wolf', 'skeleton', 'troll', 'bomb_bat', 'mole', 'spider', 'shield', 'shaman', 'slime', 'slime_small', 'giant_bat'];
  for (let i = 0; i < kinds.length; i++) await dbg(A, { action: 'spawn', kind: kinds[i], dx: -330 + i * 60, dy: 260 });
  await sleep(1200);
  let ms = await mons(A);
  const byKind = (k) => ms.find((m) => m.kind === k);
  // 13-B: 오리지널 그림 (<종류>_walk 시트, 꼬마 슬라임은 slime 그림) · 두더지는 땅속이면 흙더미
  const wrong = kinds.filter((k) => { const m = byKind(k); const base = k === 'slime_small' ? 'slime' : k; return !m || !(m.key === base || m.key.startsWith(base + '_') || (k === 'mole' && /mole/.test(m.key))); });
  check('몬스터 12종 모두 오리지널 그림', wrong.length === 0, wrong.join(','));
  check('몬스터 걷기 애니메이션', ['zombie', 'wolf', 'slime', 'spider'].every((k) => (byKind(k)?.anim ?? '') === k + '_walk'), ['zombie', 'wolf', 'slime', 'spider'].map((k) => byKind(k)?.anim).join(','));
  check('모든 몬스터 발밑 그림자', ms.every((m) => m.shadow));
  check('낮에는 빨간 눈빛 없음', ms.every((m) => !m.eyes), JSON.stringify(ms.filter((m) => m.eyes || m.tinted).map((m) => m.kind)));
  check('꼬마 슬라임은 슬라임보다 작게 · 트롤은 좀비보다 크게', byKind('slime_small').scale < byKind('slime').scale && byKind('troll').scale > byKind('zombie').scale * 1.2, JSON.stringify(['slime_small', 'slime', 'zombie', 'troll'].map((k) => byKind(k)?.scale.toFixed(2))));
  const zombieScale = byKind('zombie').scale;
  // 공격 자세: 좀비가 플레이어를 때리는 순간
  await dbg(A, { action: 'nuke' }); await sleep(300);
  await dbg(A, { action: 'spawn', kind: 'zombie', dx: 26, dy: 0 });
  const zAtk = await A.waitForFunction((MV) => { const sc = window.__game.game.scene.getScene('game'); let ok = false; sc[MV].forEach((v) => { if (v.kind === 'zombie' && v.animKey === 'zombie_attack') ok = true; }); return ok; }, MV, { timeout: 5000, polling: 20 }).then(() => true).catch(() => false);
  check('사람형 몬스터 공격 자세 (좀비)', zAtk);
  await A.screenshot({ path: OUT + 't_day.png' });

  // ───────── 5. 보스: 크기·후광·피격 애니메이션 ─────────
  await dbg(A, { action: 'nuke' }); await sleep(300);
  await dbg(A, { action: 'spawn', kind: 'golem', dx: 60, dy: 0 }); await sleep(1500);
  ms = await mons(A);
  const golem = ms.find((m) => m.kind === 'golem');
  // 55-4단계부터 보스가 빨라져 1.5초 안에 붙어서 때리기도 함 → 걷기 또는 공격 자세 + 걷기 애니메이션이 있는지
  const hasWalk = await A.evaluate(() => window.__game.game.anims.exists('golem_walk'));
  check('골렘 → 보스 그림 + 걷기 애니메이션', hasWalk && ['golem_walk', 'golem_attack'].includes(golem?.anim) && golem?.key === golem?.anim, JSON.stringify(golem));
  // 보스 시트는 112px 칸 (일반 56px) → 화면 크기 = 배율 × 칸
  check('보스는 크게 (좀비의 2배 이상) + 붉은 후광', golem.scale * 112 >= zombieScale * 56 * 2 && golem.halo > 0.1, `scale ${golem.scale} (좀비 ${zombieScale}) halo ${golem.halo}`);
  const dayHalo = golem.halo;
  // 때리면 피격 애니메이션
  let gotHit = false;
  for (let i = 0; i < 12 && !gotHit; i++) {
    const g = await A.evaluate((MV) => { const sc = window.__game.game.scene.getScene('game'); let o; sc[MV].forEach((v) => { if (v.kind === 'golem') o = { x: v.x, y: v.y }; }); return o; }, MV);
    await dbg(A, { action: 'tp', x: g.x - 40, y: g.y }); await sleep(80);
    { const vp = A.viewportSize(); await A.mouse.move(vp.width / 2 + 60, vp.height / 2); await A.mouse.down(); await sleep(60); await A.mouse.up(); } // 21단계: Space 는 대시
    gotHit = await A.waitForFunction((MV) => { const sc = window.__game.game.scene.getScene('game'); let ok = false; sc[MV].forEach((v) => { if (v.kind === 'golem' && v.animKey === 'golem_hit') ok = true; }); return ok; }, MV, { timeout: 600, polling: 20 }).then(() => true).catch(() => false);
  }
  check('보스 피격 애니메이션 (golem_hit)', gotHit);

  // ───────── 6. 밤: 어두운 색조 + 빨간 눈 + 후광 진하게 ─────────
  await dbg(A, { action: 'tp', x: a0.x - 30 * T, y: a0.y }); await sleep(300);
  await dbg(A, { action: 'skipPhase' });
  await A.waitForFunction(() => window.__game.room.state.phase === 'night', null, { timeout: 5000 });
  await sleep(6000);
  await dbg(A, { action: 'nuke' }); await sleep(300);
  for (let i = 0; i < 6; i++) await dbg(A, { action: 'spawn', kind: kinds[i], dx: -300 + i * 110, dy: -220 });
  await dbg(A, { action: 'spawn', kind: 'lich', dx: 0, dy: 300 });
  await sleep(1500);
  ms = await mons(A);
  const normal = ms.filter((m) => m.kind !== 'lich' && m.vis); // 13-A: 화면 밖 몬스터는 그리지 않음
  const lich = ms.find((m) => m.kind === 'lich');
  const darkness = await A.evaluate(() => { const s = window.__game.room.state; return s.phase; });
  // 13-B 포근한 밤: 몬스터에 빨간 눈·어두운 색조를 쓰지 않음 (아이도 무섭지 않게)
  check('밤: 빨간 눈 없음 (포근한 밤)', normal.length >= 5 && normal.every((m) => !m.eyes) && !lich?.eyes, `${normal.length}`);
  check('밤: 보스 후광이 낮보다 진함', lich && lich.halo > dayHalo + 0.1, `${dayHalo} → ${lich?.halo}`);
  await A.screenshot({ path: OUT + 't_night.png' });

  // ───────── 7. 소리: 팩 음악·효과음 (설정 볼륨) ─────────
  await A.mouse.click(600, 600); await sleep(200);
  const snd = await A.evaluate(async () => {
    const { audio, music } = window.__game;
    const urls = ['assets/audio/bgm/day_a_village.mp3?v=47', 'assets/audio/bgm/night_a_mystic.mp3?v=47', 'assets/audio/sfx/swing.wav', 'assets/audio/sfx/monster_hit.wav', 'assets/audio/sfx/explosion.wav', 'assets/audio/sfx/heal.wav'];
    const bufs = await Promise.all(urls.map((u) => audio.load(u)));
    await new Promise((r) => setTimeout(r, 300));
    return { decoded: bufs.map((b) => (b ? Math.round(b.duration * 10) / 10 : null)), mood: music.currentMood, file: music.playingFile, ready: audio.ready };
  });
  check('팩 소리 파일 디코딩', snd.decoded.every((d) => d > 0), JSON.stringify(snd.decoded));
  // 44단계: 보스(리치)가 체력바에 나와 있으면 보스 곡
  check('밤 배경음: 곡 재생 (보스가 있으면 보스 곡)', (snd.mood === 'night' || snd.mood === 'boss') && snd.file, JSON.stringify(snd));
  // 볼륨 0 이면 버스도 0 (설정 볼륨 그대로)
  const vol = await A.evaluate(async () => {
    const { audio } = window.__game;
    const set = (k, v) => { const el = document.getElementById(k); el.value = String(v); el.dispatchEvent(new Event('input', { bubbles: true })); };
    set('set-music', 0); set('set-sfx', 0);
    await new Promise((r) => setTimeout(r, 500));
    const out = { music: audio.musicBus.gain.value, sfx: audio.sfxBus.gain.value };
    set('set-music', 40); set('set-sfx', 70);
    await new Promise((r) => setTimeout(r, 500));
    out.music2 = audio.musicBus.gain.value; out.sfx2 = audio.sfxBus.gain.value;
    return out;
  });
  check('설정 볼륨이 팩 소리에도 적용', vol.music < 0.01 && vol.sfx < 0.01 && vol.music2 > 0.05 && vol.sfx2 > 0.3, JSON.stringify(vol));

  // ───────── 8. 기타 ─────────
  const html = await A.content();
  check('새 이모지 (Win10 깨짐) 없음', !NEW_EMOJI.test(html));
  check('에셋 404 없음', bad.length === 0, bad.join(' '));
  check('페이지 에러 없음', errors.length === 0, errors.join(' | '));
  console.log(fails ? `\n❌ ${fails}개 실패` : '\n✅ 모두 통과');
  await browser.close(); server.kill('SIGKILL');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
