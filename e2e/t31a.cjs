// 31단계: 배치도 장터 서버 API — 올리기 검사·사기·포인트 이동·중복 결제 방지·베끼기 차단·신고 숨김·👍·내리기·속도 제한·캐시·꺼짐
const E2E = require('./lib.cjs');
const { spawn } = require('child_process');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${ok ? '' : extra}`); };
const OUT = E2E.outDir('s31');
const M = require(E2E.ROOT + '/server/dist/shared/src/data/market.js');
const BW = require(E2E.ROOT + '/server/dist/shared/src/data/badwords.js');

const servers = [];
async function start(port, env) {
  const s = spawn('node', ['server/dist/server/src/index.js'], { cwd: E2E.ROOT, env: { ...process.env, PORT: String(port), SAVE_DIR: OUT + 'saves_' + port, UPSTASH_REDIS_REST_URL: '', UPSTASH_REDIS_REST_TOKEN: '', ...env }, stdio: ['ignore', 'ignore', 'inherit'] });
  servers.push(s);
  for (let i = 0; i < 60; i++) { try { await fetch(`http://localhost:${port}/health`); break; } catch { await sleep(200); } }
  const B = `http://localhost:${port}/api/market`;
  const post = async (p, b) => { const r = await fetch(B + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }); return { status: r.status, ...(await r.json()) }; };
  const get = async (p) => { const r = await fetch(B + p); return { status: r.status, ...(await r.json()) }; };
  return { post, get };
}
const user = (n) => ({ pid: `user${n}`.padEnd(10, 'x'), key: `key${n}`.padEnd(24, 'k') });
const row = (n, kind = 'stone_wall', y = -5, x0 = -2) => Array.from({ length: n }, (_, i) => ({ kind, dx: x0 + i, dy: y }));
const bp = (name, parts, mode = 'survival') => ({ v: 1, name, mode, parts });
// 모양이 서로 다른 배치도 (i 로 구분)
const shape = (i) => [...row(5, 'stone_wall', -6), { kind: 'farm', dx: -8 + (i % 6), dy: 5 + Math.floor(i / 6) % 4 }, ...Array.from({ length: Math.floor(i / 24) }, (_, j) => ({ kind: 'wood_wall', dx: 8, dy: -8 + j }))];

(async () => {
  try {
    // ── 0. 공용: 모양 해시 · 나쁜 말
    const base = [...row(5), { kind: 'fence_h', dx: 4, dy: 4 }, { kind: 'arrow_turret', dx: -5, dy: 5 }];
    const rot = base.map(p => ({ kind: p.kind === 'fence_h' ? 'fence_v' : p.kind, dx: -p.dy, dy: p.dx }));
    const mir = base.map(p => ({ ...p, dx: -p.dx }));
    const moved = base.map(p => ({ ...p, dy: p.dy + 1 }));
    const other = [...base.slice(0, 6), { kind: 'arrow_turret', dx: 5, dy: 5 }];
    check('해시: 옮기기·돌리기·뒤집기는 같은 모양', M.shapeHash(base) === M.shapeHash(rot) && M.shapeHash(base) === M.shapeHash(mir) && M.shapeHash(base) === M.shapeHash(moved));
    check('해시: 건물 하나 위치가 다르면 다른 모양', M.shapeHash(base) !== M.shapeHash(other));
    check('나쁜 말 필터 (한국어·영어·띄어쓰기·숫자 바꾸기)', BW.hasBadWord('시 발') && BW.hasBadWord('F.u.c.k') && BW.hasBadWord('sh1t') && BW.hasBadWord('병신집'));
    check('나쁜 말 필터: 멀쩡한 이름은 통과', !BW.hasBadWord('새끼 고양이 집') && !BW.hasBadWord('시바견 마을') && !BW.hasBadWord('튼튼한 성') && !BW.hasBadWord('Castle'));

    // ── 1. 꺼짐 (Redis 없음)
    const off = await start(E2E.port(3311), {});
    const st = await off.get('/status');
    check('Redis 없으면 장터 꺼짐 (status.enabled=false)', st.enabled === false);
    const ol = await off.get('/list');
    check('꺼진 장터: 목록 503 "장터를 쓸 수 없어요"', ol.status === 503 && ol.error === '장터를 쓸 수 없어요', JSON.stringify(ol));

    // ── 2. 메인 서버 (메모리 저장소, 올리기 1.5초 제한, 사기·👍 1초, 캐시 2초)
    const S = await start(E2E.port(3312), { MARKET_STORE: 'memory', MARKET_UPLOAD_MS: '1500', MARKET_CACHE_MS: '2000' });
    check('메모리 저장소로 켜짐', (await S.get('/status')).enabled === true);
    const A = user(1), Bu = user(2), C = user(3), D = user(4), E = user(5);

    // 서버 검사
    const bad = [
      ['없는 건물 종류', bp('집', [...row(4), { kind: 'dragon_nest', dx: 5, dy: 5 }])],
      ['좌표 범위 밖', bp('집', [...row(4), { kind: 'farm', dx: 13, dy: 0 }])],
      ['최대 건물 수 초과 (201)', bp('집', Array.from({ length: 201 }, (_, i) => ({ kind: 'wood_wall', dx: -12 + (i % 25), dy: -12 + Math.floor(i / 25) })))],
      ['버전이 다름 (v:2)', { ...bp('집', row(5)), v: 2 }],
      ['본진 자리에 건물', bp('집', [...row(4), { kind: 'farm', dx: 0, dy: 0 }])],
    ];
    for (const [n, b] of bad) {
      const r = await S.post('/upload', { ...A, nick: '철수', bp: b, price: 10 });
      check(`서버 검사: ${n} → 거절`, r.status === 400, JSON.stringify(r));
    }
    let r = await S.post('/upload', { ...A, nick: '철수', bp: bp('작은집', row(4)), price: 10 });
    check('건물 5개 미만은 못 올림', r.status === 400 && r.error.includes('5개'), JSON.stringify(r));
    r = await S.post('/upload', { ...A, nick: '철수', bp: bp('집', row(5)), price: 55 });
    check('가격은 0~50 정수만 (71단계: 직접 적기)', r.status === 400 && r.error.includes('0~50'), JSON.stringify(r));
    r = await S.post('/upload', { ...A, nick: '철수', bp: bp('씨발성', row(5)), price: 10 });
    check('이름 나쁜 말 → 거절', r.status === 400 && r.error.includes('이름'), JSON.stringify(r));
    r = await S.post('/upload', { ...A, nick: 'fuck', bp: bp('성', row(5)), price: 10 });
    check('닉네임 나쁜 말 → 거절', r.status === 400 && r.error.includes('닉네임'), JSON.stringify(r));
    const B0 = require(E2E.ROOT + '/server/dist/shared/src/data/blueprints.js');
    r = await S.post('/upload', { ...A, nick: '철수', bp: bp('추천복사', B0.BLUEPRINTS[B0.BLUEPRINT_IDS[0]].parts.map(p => ({ kind: p.kind, dx: p.dx, dy: p.dy }))), price: 10 });
    check('추천 배치도 그대로는 못 올림', r.status === 409 || r.status === 400, JSON.stringify(r));
    const Z = user(9);
    await S.post('/claim', Z);
    r = await S.post('/claim', { pid: Z.pid, key: 'other-key-other-key-other' });
    check('다른 열쇠로 남의 pid 쓰기 → 403', r.status === 403, JSON.stringify(r));
    const A2 = A;
    const castle = bp('튼튼한 성', base);
    await sleep(1600);
    r = await S.post('/upload', { ...A2, nick: '철수', bp: castle, price: 20 });
    check('올리기 성공', r.status === 200 && !!r.id, JSON.stringify(r));
    const idCastle = r.id;
    r = await S.post('/upload', { ...A2, nick: '철수', bp: bp('두번째', shape(1)), price: 10 });
    check('올리기는 1분에 1번 (바로 또 올리면 429)', r.status === 429 && r.error.includes('한 번'), JSON.stringify(r));

    // 베끼기 차단
    for (const [n, ps] of [['똑같은 배치', base], ['옮긴 것', moved], ['돌린 것', rot], ['뒤집은 것', mir]]) {
      r = await S.post('/upload', { ...Bu, nick: '영희', bp: bp('내 성', ps), price: 0 });
      check(`베끼기 차단: ${n} → 409`, r.status === 409 && r.error.includes('이미'), JSON.stringify(r));
    }

    // 목록
    let l = await S.get(`/list?sort=hot&pid=${Bu.pid}`);
    const it = l.items.find(i => i.id === idCastle);
    check('목록에 보임 (이름·만든 사람·모드·가격·건물)', it && it.name === '튼튼한 성' && it.author === '철수' && it.mode === 'survival' && it.price === 20 && it.parts.length === 7, JSON.stringify(it));

    // 사기
    r = await S.post('/buy', { ...A2, id: idCastle, have: 999 });
    check('내 배치도는 못 삼', r.status === 400, JSON.stringify(r));
    r = await S.post('/buy', { ...Bu, id: idCastle, have: 10 });
    check('포인트가 모자라면 못 삼', r.status === 400 && r.error.includes('모자'), JSON.stringify(r));
    r = await S.post('/buy', { ...Bu, id: idCastle, have: 50 });
    check('사기 성공: 20 차감', r.status === 200 && r.charged === 20 && r.already === false && r.item.parts.length === 7, JSON.stringify(r));
    r = await S.post('/buy', { ...Bu, id: idCastle, have: 30 });
    check('이미 산 것은 다시 결제 안 됨 (charged 0)', r.status === 200 && r.charged === 0 && r.already === true, JSON.stringify(r));

    // 포인트 이동: 만든 사람의 받을 포인트
    let mine = await S.post('/mine', A2);
    check('만든 사람: 받을 포인트 +20 · 판매 1 · 받은 포인트 20', mine.pending === 20 && mine.items[0].sales === 1 && mine.items[0].earned === 20, JSON.stringify(mine));
    r = await S.post('/claim', A2);
    check('받기: +20', r.points === 20, JSON.stringify(r));
    r = await S.post('/claim', A2);
    check('두 번 받기는 0', r.points === 0, JSON.stringify(r));

    // 산 것을 그대로 다시 올리기 막기
    r = await S.post('/upload', { ...Bu, nick: '영희', bp: bp('산 성', rot), price: 10 });
    check('산 배치도는 다시 못 올림', r.status === 409, JSON.stringify(r));

    // 👍
    r = await S.post('/like', { ...C, id: idCastle });
    check('👍: 안 산 사람은 못 누름', r.status === 403 || r.status === 400, JSON.stringify(r));
    r = await S.post('/like', { ...Bu, id: idCastle });
    check('👍: 산 사람은 누름', r.status === 200 && r.likes === 1, JSON.stringify(r));
    await sleep(1100);
    r = await S.post('/like', { ...Bu, id: idCastle });
    check('👍: 한 번만', r.status === 409 || (r.status === 200 && r.likes === 1), JSON.stringify(r));

    // 캐시 (2초)
    l = await S.get(`/list?pid=${Bu.pid}`);
    let li = l.items.find(i => i.id === idCastle);
    const cachedLikes = li.likes;
    await sleep(2100);
    l = await S.get(`/list?pid=${Bu.pid}`);
    li = l.items.find(i => i.id === idCastle);
    check('목록 캐시: 시간이 지나면 새 값 (👍 1, 판매 1, 보유·👍 표시)', li.likes === 1 && li.sales === 1 && li.owned === true && li.liked === true, `${cachedLikes} → ${JSON.stringify(li)}`);

    // 1초에 1번: 사기
    const free1 = await (async () => { await sleep(1600); return S.post('/upload', { ...C, nick: '민수', bp: bp('무료집', shape(2)), price: 0 }); })();
    const free2 = await S.post('/upload', { ...D, nick: '지우', bp: bp('무료집2', shape(3)), price: 0 });
    check('무료 배치도 올리기', free1.status === 200 && free2.status === 200, JSON.stringify([free1, free2]));
    r = await S.post('/buy', { ...E, id: free1.id, have: 0 });
    const r2 = await S.post('/buy', { ...E, id: free2.id, have: 0 });
    check('사기는 1초에 1번 (바로 또 사면 429)', r.status === 200 && r.charged === 0 && r2.status === 429, JSON.stringify([r, r2]));
    r = await S.post('/like', { ...E, id: free1.id });
    check('무료는 받은 사람이 👍', r.status === 200 && r.likes === 1, JSON.stringify(r));

    // 신고 → 3명이면 숨김
    const bad1 = await S.post('/upload', { ...E, nick: '은지', bp: bp('이상한이름', shape(4)), price: 10 });
    r = await S.post('/report', { ...E, id: bad1.id, reason: 'name' });
    check('내 것은 신고 못 함', r.status === 400, JSON.stringify(r));
    r = await S.post('/report', { ...A2, id: bad1.id, reason: 'what' });
    check('신고 이유는 이름/베끼기만', r.status === 400, JSON.stringify(r));
    r = await S.post('/report', { ...A2, id: bad1.id, reason: 'name' });
    check('신고 1', r.status === 200 && r.hidden === false, JSON.stringify(r));
    await sleep(1100);
    r = await S.post('/report', { ...A2, id: bad1.id, reason: 'copy' });
    l = await S.get('/list?sort=new');
    check('같은 사람이 또 신고해도 1번으로 셈 (숨김 아님)', r.status !== 200 || r.hidden === false, JSON.stringify(r));
    r = await S.post('/report', { ...Bu, id: bad1.id, reason: 'copy' });
    check('신고 2 (다른 사람) — 아직 보임', r.hidden === false, JSON.stringify(r));
    r = await S.post('/report', { ...C, id: bad1.id, reason: 'name' });
    check('신고 3 (세 번째 다른 사람) → 자동 숨김', r.hidden === true, JSON.stringify(r));
    l = await S.get('/list?sort=new');
    check('숨겨진 배치도는 목록에 없음', !l.items.some(i => i.id === bad1.id));
    r = await S.post('/buy', { ...D, id: bad1.id, have: 99 });
    check('숨겨진 배치도는 새로 못 삼', r.status === 410, JSON.stringify(r));
    mine = await S.post('/mine', E);
    const mh = mine.items.find(i => i.id === bad1.id);
    check('만든 사람 "내 장터": 숨김·신고 수 보임', mh && mh.hidden === true && mh.reports === 3, JSON.stringify(mh));

    // 한 사람 5개 + 내리기 후 다시 올리기
    const F = user(6);
    const up = [];
    for (let i = 0; i < 6; i++) {
      if (i) await sleep(1600);
      up.push(await S.post('/upload', { ...F, nick: '도윤', bp: bp(`집${i}`, shape(10 + i)), price: 10 }));
    }
    check('한 사람당 5개까지 (6번째 거절)', up.slice(0, 5).every(u => u.status === 200) && up[5].status === 409 && up[5].error.includes('5'), JSON.stringify(up.map(u => u.status + (u.error || ''))));
    // 하나 팔고 내리기 → 산 사람은 계속 보유
    r = await S.post('/buy', { ...C, id: up[0].id, have: 10 });
    check('F의 배치도 C가 삼', r.charged === 10, JSON.stringify(r));
    r = await S.post('/unlist', { ...C, id: up[0].id });
    check('남의 것은 못 내림', r.status === 403 || r.status === 400, JSON.stringify(r));
    r = await S.post('/unlist', { ...F, id: up[0].id });
    check('내리기', r.status === 200, JSON.stringify(r));
    l = await S.get(`/list?sort=new&pid=${C.pid}`);
    check('내린 것은 목록에 없음', !l.items.some(i => i.id === up[0].id));
    r = await S.post('/buy', { ...C, id: up[0].id, have: 0 });
    check('내린 뒤에도 산 사람은 계속 보유 (다시 받기 가능, 결제 0)', r.status === 200 && r.already === true && r.charged === 0 && r.item.parts.length > 0, JSON.stringify(r));
    r = await S.post('/buy', { ...D, id: up[0].id, have: 99 });
    check('내린 것은 새로 못 삼', r.status === 410, JSON.stringify(r));
    await sleep(1600);
    r = await S.post('/upload', { ...F, nick: '도윤', bp: bp('집0 다시', shape(10)), price: 20 });
    check('내린 뒤 다시 올릴 수 있음 (자리·모양 풀림)', r.status === 200, JSON.stringify(r));
    mine = await S.post('/mine', F);
    check('F 받을 포인트 10 (내려도 이미 번 것은 그대로)', mine.pending === 10, JSON.stringify(mine.pending));

    // 페이지 (20개씩)
    const G = Array.from({ length: 22 }, (_, i) => user(100 + i));
    await Promise.all(G.map((g, i) => S.post('/upload', { ...g, nick: `상인${i}`, bp: bp(`가게${i}`, shape(30 + i)), price: M.MARKET_PRICES[i % 5] })));
    const p1 = await S.get('/list?sort=new&offset=0');
    const p2 = await S.get('/list?sort=new&offset=20');
    check('20개씩 불러오기 (more · 다음 쪽)', p1.items.length === 20 && p1.more === true && p2.items.length === p1.total - 20 && !p2.items.some(i => p1.items.some(j => j.id === i.id)), `${p1.items.length} ${p1.more} ${p2.items.length} ${p1.total}`);
    const ch = await S.get('/list?sort=cheap');
    check('가격 낮은순', ch.items.every((x, i) => !i || ch.items[i - 1].price <= x.price));
    const nw = await S.get('/list?sort=new');
    check('최신순', nw.items.every((x, i) => !i || nw.items[i - 1].at >= x.at));
    const hot = await S.get('/list?sort=hot');
    check('인기순 (👍+판매)', hot.items.every((x, i) => !i || hot.items[i - 1].likes + hot.items[i - 1].sales >= x.likes + x.sales) && hot.items.slice(0, 2).some(x => x.id === idCastle), JSON.stringify(hot.items.slice(0, 3).map(x => [x.name, x.likes, x.sales])));
    await S.post('/upload', { ...user(200), nick: '모험가', bp: bp('모험집', shape(60), 'adventure'), price: 0 });
    const adv = await S.get('/list?mode=adventure');
    check('모드 필터 (모험)', adv.items.length >= 1 && adv.items.every(x => x.mode === 'adventure'));

    // ── 3. 중복 결제 방지 (속도 제한 없이, 동시에 10번)
    const X = await start(E2E.port(3313), { MARKET_STORE: 'memory', MARKET_UPLOAD_MS: '0', MARKET_BUY_MS: '0', MARKET_LIKE_MS: '0', MARKET_CACHE_MS: '0' });
    const seller = user(300), buyer = user(301);
    const u = await X.post('/upload', { ...seller, nick: '판매자', bp: bp('비싼 성', base), price: 50 });
    const many = await Promise.all(Array.from({ length: 10 }, () => X.post('/buy', { ...buyer, id: u.id, have: 50 })));
    const charged = many.reduce((a, m) => a + (m.charged || 0), 0);
    check('동시에 10번 사도 결제는 한 번 (총 50)', charged === 50 && many.filter(m => m.charged === 50).length === 1, JSON.stringify(many.map(m => m.charged)));
    const sm = await X.post('/mine', seller);
    check('만든 사람 판매 1 · 받을 포인트 50 (두 번 안 쌓임)', sm.items[0].sales === 1 && sm.pending === 50, JSON.stringify(sm));
    const claims = await Promise.all(Array.from({ length: 5 }, () => X.post('/claim', seller)));
    check('동시에 5번 받아도 한 번만 (+50)', claims.reduce((a, c) => a + c.points, 0) === 50, JSON.stringify(claims.map(c => c.points)));
    const likes = await Promise.all(Array.from({ length: 5 }, () => X.post('/like', { ...buyer, id: u.id })));
    const lm = await X.get('/list');
    check('동시에 👍 5번 눌러도 1', lm.items[0].likes === 1, JSON.stringify(likes.map(l => l.status)));
    const reps = await Promise.all([user(310), user(311), user(312)].map(p => X.post('/report', { ...p, id: u.id, reason: 'copy' })));
    check('서로 다른 3명 동시 신고 → 숨김', reps.some(r => r.hidden === true) && !(await X.get('/list')).items.some(i => i.id === u.id), JSON.stringify(reps));
  } catch (e) {
    fails++;
    console.log('❌ ERROR', e);
  } finally {
    servers.forEach(s => s.kill());
    console.log(fails ? `FAIL ${fails}` : '모두 통과');
    process.exit(fails ? 1 : 0);
  }
})();
