// 45-2단계 테스트용: 보스 예고(노랑·보라 원 · 선 · 고리)와 날아오는 탄을 보고 피하면서 싸우는 자동 조종 (브라우저 안에서 돎)
// 사람처럼: 예고가 뜬 뒤에야 피함 (서버 내부를 미리 보지 않음 — 화면이 받는 메시지만 씀)
// page.evaluate(installAutopilot, { react }) 로 깔고, window.__ap 로 켜고 끔.

function installAutopilot(opts) {
  const o = Object.assign({ react: 180, speed: 180, margin: 14, step: 0.1, look: 7, dash: true }, opts || {});
  const r = window.__game.room;
  const sc = window.__game.game.scene.getScene('game');
  const now = () => performance.now();
  const ap = (window.__ap = {
    on: false, target: null, home: null, homeR: 400, want: 250, dir: { x: 0, y: 0 },
    circles: [], rings: [], lines: [], beams: [], storms: [], zones: [], projs: new Map(),
    deaths: 0, taken: 0, lastHp: null, hurt: [], lastCast: '', warns: 0, attacks: 0, skills: 0, react: o.react,
  });
  // 사람의 반응 시간: 예고를 보고 react ms 뒤부터 알아챔
  const seen = (t) => t + ap.react;
  const addCircle = (x, y, rad, from, until) => ap.circles.push({ x, y, r: rad, from, until });
  r.onMessage('bossCast', (e) => {
    const t = now();
    const d = e.delayMs ?? 800;
    ap.warns++;
    ap.lastCast = e.name;
    const s = seen(t);
    switch (e.pattern) {
      case 'slam': addCircle(e.x, e.y, e.radius ?? 120, s, t + d + 200); break;
      case 'boulders': for (const p of e.spots ?? []) addCircle(p.x, p.y, e.radius ?? 50, s, t + d + 200); break;
      case 'puddles': for (const p of e.spots ?? []) addCircle(p.x, p.y, e.radius ?? 60, s, t + d + 6000); break;
      case 'nova': (e.rings ?? []).forEach((rr, i) => { const at = t + d + i * (e.stepMs ?? 400); ap.rings.push({ x: e.x, y: e.y, in: rr - (e.width ?? 40) / 2, out: rr + (e.width ?? 40) / 2, from: Math.max(s, at - 500), until: at + 150 }); }); break;
      // 55단계 장판: 둘레 전체가 위험 — 노란 원 안의 연두 안전지대 몇 곳만 무사 (밖으로 나가도 됨)
      case 'zones': ap.zones.push({ x: e.x, y: e.y, r: e.radius ?? 300, safe: e.spots ?? [], sr: e.safeRadius ?? 60, from: s, until: t + d + 200 }); break;
      // 62단계 수호자: 불새 급강하 (내려꽂는 자리 + 둘레 불 고리) · 덩굴 채찍 (여러 갈래 직선) · 얼음 바닥은 피해 없음
      case 'dive': for (const p of e.spots ?? []) { addCircle(p.x, p.y, e.radius ?? 110, s, t + d + 200); if (e.ring) ap.rings.push({ x: p.x, y: p.y, in: e.ring - 40, out: e.ring + 40, from: t + d, until: t + d + 2500 }); } break;
      case 'vines': for (const l of e.lines ?? []) ap.lines.push({ x: l.x1, y: l.y1, a: Math.atan2(l.y2 - l.y1, l.x2 - l.x1), len: Math.hypot(l.x2 - l.x1, l.y2 - l.y1), w: (e.width ?? 40) + 10, from: s, until: t + d + 200 }); break;
      case 'charge': ap.lines.push({ x: e.x, y: e.y, a: Math.atan2(e.dy ?? 0, e.dx ?? 1), len: (e.length ?? 400) + (e.radius ?? 30), w: (e.radius ?? 30) * 2 + 10, from: s, until: t + d + 1300 }); break;
    }
  });
  const addProj = (id, x, y, vx, vy, life, out) => ap.projs.set(id, { x, y, vx, vy, t0: now(), from: seen(now()) - ap.react * 0.5, life, out: out || 0 });
  r.onMessage('projectile', (e) => { const dx = e.x2 - e.x1, dy = e.y2 - e.y1, dist = Math.hypot(dx, dy) || 1; addProj('m' + e.id, e.x1, e.y1, dx / dist * e.speed, dy / dist * e.speed, dist / e.speed * 1000); });
  r.onMessage('projectiles', (l) => l.forEach((e) => { const dx = e.x2 - e.x1, dy = e.y2 - e.y1, dist = Math.hypot(dx, dy) || 1; addProj('m' + e.id, e.x1, e.y1, dx / dist * e.speed, dy / dist * e.speed, dist / e.speed * 1000); }));
  r.onMessage('projectileEnd', (e) => ap.projs.delete('m' + e.id));
  // 달님
  r.onMessage('moonCast', (e) => {
    const t = now();
    const s = seen(t);
    const w = e.warnMs ?? 600;
    ap.warns++;
    if (e.skill === 'pillow' || e.skill === 'meteor' || e.skill === 'summon') for (const [x, y] of e.spots ?? []) addCircle(x, y, e.radius ?? 60, s, t + w + 200);
    if (e.skill === 'zzz' || e.skill === 'crescent' || e.skill === 'lullaby') for (const a of e.dirs ?? []) ap.lines.push({ x: e.x, y: e.y, a, len: e.length ?? 500, w: 30, from: s, until: t + w + (e.skill === 'lullaby' ? 900 : 400) });
    // 별비: 피할 길(보라 고리의 밝은 틈) 밖은 별이 퍼져 나가는 띠가 위험
    if (e.skill === 'storm') ap.storms.push({ x: e.x, y: e.y, a0: e.a0, half: e.half, at: t + w, sp: e.speed ?? 250, len: e.length ?? 720, from: s, until: t + w + ((e.length ?? 720) / (e.speed ?? 250)) * 1000 });
    if (e.skill === 'beam') ap.beams.push({ x: e.x, y: e.y, r: (e.length ?? 600) + 30, from: s, until: t + w + (e.durationMs ?? 4000) });
  });
  r.onMessage('moonShots', (m) => { for (const [id, , x, y, vx, vy, life, out] of m.s) addProj('s' + id, x, y, vx, vy, life, out); });
  r.onMessage('moonShotEnd', (m) => { for (const id of m.ids) ap.projs.delete('s' + id); });

  const projAt = (p, t) => {
    let el = (t - p.t0) / 1000;
    if (p.out && el * 1000 > p.out) el = (2 * p.out - el * 1000) / 1000;
    return { x: p.x + p.vx * el, y: p.y + p.vy * el };
  };
  const danger = (x, y, t) => {
    let d = 0;
    const m = o.margin;
    for (const c of ap.circles) if (t >= c.from && t <= c.until && Math.hypot(x - c.x, y - c.y) < c.r + m) d += 100;
    for (const g of ap.rings) if (t >= g.from && t <= g.until) { const q = Math.hypot(x - g.x, y - g.y); if (q > g.in - m && q < g.out + m) d += 100; }
    for (const l of ap.lines) if (t >= l.from && t <= l.until) {
      const dx = x - l.x, dy = y - l.y;
      const along = dx * Math.cos(l.a) + dy * Math.sin(l.a);
      const side = Math.abs(-dx * Math.sin(l.a) + dy * Math.cos(l.a));
      if (along > -20 && along < l.len && side < l.w / 2 + m) d += 80;
    }
    for (const g of ap.storms) if (t >= g.from && t <= g.until) {
      const q = Math.hypot(x - g.x, y - g.y);
      const front = Math.max(0, (t - g.at) / 1000) * g.sp;
      if (Math.abs(q - front) < 40) {
        let da = Math.abs(Math.atan2(y - g.y, x - g.x) - g.a0) % (Math.PI * 2);
        if (da > Math.PI) da = Math.PI * 2 - da;
        const inGap = da * q < g.half * q - 22; // 틈 가장자리에서 몸 반쯤 안쪽
        if (!inGap) d += 100;
      }
    }
    for (const z of ap.zones) if (t >= z.from && t <= z.until && Math.hypot(x - z.x, y - z.y) < z.r + m && !z.safe.some((sp) => Math.hypot(x - sp.x, y - sp.y) < z.sr - m)) d += 100;
    for (const b of ap.beams) if (t >= b.from && t <= b.until && Math.hypot(x - b.x, y - b.y) < b.r) d += 25;
    for (const p of ap.projs.values()) {
      if (t < p.from || t > p.t0 + p.life) continue;
      const q = projAt(p, t);
      const dd = Math.hypot(x - q.x, y - q.y);
      if (dd < 30) d += 60;
      else if (dd < 46) d += 10;
    }
    return d;
  };
  const DIRS = [{ x: 0, y: 0 }];
  for (let i = 0; i < 16; i++) DIRS.push({ x: Math.cos(i / 16 * Math.PI * 2), y: Math.sin(i / 16 * Math.PI * 2) });

  sc.readMoveInput = () => (ap.on ? ap.dir : { x: 0, y: 0 });
  let lastAttack = 0, lastSkill = 0;
  setInterval(() => {
    const t = now();
    ap.circles = ap.circles.filter((c) => c.until > t);
    ap.rings = ap.rings.filter((c) => c.until > t);
    ap.lines = ap.lines.filter((c) => c.until > t);
    ap.beams = ap.beams.filter((c) => c.until > t);
    ap.storms = ap.storms.filter((c) => c.until > t);
    ap.zones = ap.zones.filter((c) => c.until > t);
    for (const [id, p] of ap.projs) if (t > p.t0 + p.life) ap.projs.delete(id);
    const me = sc.localPlayer;
    if (!me) return;
    if (ap.lastHp !== null && me.hp < ap.lastHp) {
      const dmg = ap.lastHp - me.hp;
      ap.taken += dmg;
      // 무엇에 맞았는지 기록 (테스트 결과 설명용): 최근 예고 · 가까운 탄 · 가까운 몬스터
      const p0 = sc.prediction?.position ?? { x: me.x, y: me.y };
      let pr = 0; for (const p of ap.projs.values()) { if (t >= p.t0 && t <= p.t0 + p.life) { const q = projAt(p, t); if (Math.hypot(q.x - p0.x, q.y - p0.y) < 50) pr++; } }
      let mob = 9999; r.state.monsters.forEach((m) => { if (!m.ally) mob = Math.min(mob, Math.hypot(m.x - p0.x, m.y - p0.y)); });
      ap.hurt.push({ t: Math.round(t), dmg, hp: me.hp, cast: ap.lastCast, proj: pr, mob: Math.round(mob), danger: Math.round(danger(p0.x, p0.y, t)) });
      if (ap.hurt.length > 40) ap.hurt.shift();
    }
    if (me.dead && !ap.wasDead) ap.deaths++;
    ap.wasDead = me.dead;
    ap.lastHp = me.hp;
    if (!ap.on || me.dead) { ap.dir = { x: 0, y: 0 }; return; }
    const pos = sc.prediction?.position ?? { x: me.x, y: me.y };
    let tgt = null;
    if (ap.target) { const m = r.state.monsters.get(ap.target); if (m) tgt = m; }
    // 쫓아오는 졸개: 가까우면 피하고(몸통 박치기) 먼저 잡음 — 사람처럼
    const mobs = [];
    r.state.monsters.forEach((m, id) => { if (id !== ap.target && !m.ally && m.hp > 0 && Math.hypot(m.x - pos.x, m.y - pos.y) < 260) mobs.push({ id, x: m.x, y: m.y }); });
    let best = DIRS[0], bestScore = Infinity;
    for (const dv of DIRS) {
      let score = 0;
      let x = pos.x, y = pos.y;
      for (let k = 1; k <= o.look; k++) {
        x += dv.x * o.speed * o.step;
        y += dv.y * o.speed * o.step;
        score += danger(x, y, t + k * o.step * 1000) * (1.2 - k * 0.08);
        // 큰 보스(달님 반지름 74)는 몸에 닿으면 세게 아픔 → 가는 길 내내 몸 둘레를 피함
        if (tgt && Math.hypot(x - tgt.x, y - tgt.y) < (ap.bodyR || 90)) score += 25;
        // 졸개 몸통 박치기: 가는 길에 붙어 있으면 위험 (사람도 졸개 무리 사이로는 안 감)
        for (const mb of mobs) { const dm = Math.hypot(x - mb.x, y - mb.y); if (dm < 56) score += (56 - dm) * (1.2 - k * 0.08); }
      }
      if (tgt) {
        const dd = Math.hypot(x - tgt.x, y - tgt.y);
        score += Math.abs(dd - ap.want) / 30;
        if (dd < (ap.bodyR || 90)) score += 40; // 보스 몸에 닿지 않게
      }
      for (const mb of mobs) { const dm = Math.hypot(x - mb.x, y - mb.y); if (dm < 70) score += (70 - dm) / 2; }
      // 장판: 앞을 내다보는 거리보다 멀 수 있어 가장 가까운 탈출구(안전지대 안쪽 · 원 밖)로 당김
      for (const z of ap.zones) {
        if (t < z.from) continue;
        const out = z.r + o.margin + 6 - Math.hypot(x - z.x, y - z.y);
        let need = Math.max(0, out);
        for (const sp of z.safe) need = Math.min(need, Math.max(0, Math.hypot(x - sp.x, y - sp.y) - (z.sr - o.margin - 8)));
        score += need / 3;
      }
      if (ap.home) {
        const hd = Math.hypot(x - ap.home.x, y - ap.home.y);
        if (hd > ap.homeR) score += (hd - ap.homeR) / 5;
      }
      if (dv === DIRS[0]) score -= 0.4; // 위험 없으면 가만히 (조준·공격)
      if (score < bestScore) { bestScore = score; best = dv; }
    }
    ap.dir = { x: Math.round(best.x * 100) / 100, y: Math.round(best.y * 100) / 100 };
    // 피할 곳이 마땅치 않으면 대시 (사람처럼 위험할 때만)
    if (o.dash && bestScore >= 60 && t - (ap.dashAt || 0) > 700 && (best.x || best.y)) {
      let here = 0;
      for (let k = 1; k <= 3; k++) here += danger(pos.x, pos.y, t + k * 100);
      if (here >= 60) { ap.dashAt = t; ap.dashes = (ap.dashes || 0) + 1; try { sc.tryDash(); } catch {} }
    }
    // 가까운 졸개부터 (130 안) 쏨, 없으면 보스
    let near = null, nd = 130;
    for (const mb of mobs) { const d = Math.hypot(mb.x - pos.x, mb.y - pos.y); if (d < nd) { nd = d; near = mb; } }
    if (near) tgt = near;
    if (tgt) {
      const dx = tgt.x - pos.x, dy = tgt.y - pos.y, dd = Math.hypot(dx, dy) || 1;
      const ax = Math.round(dx / dd * 100) / 100, ay = Math.round(dy / dd * 100) / 100;
      if (dd < ap.want + 120 && t - lastAttack > 110) { lastAttack = t; ap.attacks++; r.send('attack', { ax, ay }); }
      if (dd < ap.want + 80 && t - lastSkill > 1000) { lastSkill = t; ap.skills++; r.send('skill', { ax, ay }); }
    }
  }, 50);
  return true;
}

module.exports = { installAutopilot };
