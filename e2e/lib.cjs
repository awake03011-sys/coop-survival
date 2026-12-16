// e2e 공용 도우미: 저장소 경로 · 결과(스크린샷·저장) 폴더 · 테스트 서버 띄우기
// 테스트는 빌드된 서버(server/dist)와 클라이언트(client/dist)를 씁니다. 먼저 `npm run build`.
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
/** 스크린샷·저장 파일이 쌓이는 곳 (git 에는 안 올라감). E2E_OUT 으로 바꿀 수 있음 */
const OUT = process.env.E2E_OUT || path.join(__dirname, 'out');

/** 결과 폴더 (없으면 만듦). 끝에 '/' 가 붙어서 'a.png' 를 바로 이어 붙이면 됨 */
function outDir(sub = '') {
  const d = path.join(OUT, sub);
  fs.mkdirSync(d, { recursive: true });
  return d.endsWith(path.sep) ? d : d + path.sep;
}

const children = new Set();
process.on('exit', () => children.forEach((c) => c.kill()));
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => process.exit(130));

/** 옛 테스트(5~9단계)처럼 서버를 따로 띄우지 않는 테스트용: 서버를 띄우고 /health 가 뜰 때까지 기다림 */
/** opts.log: 서버 출력(stdout·stderr)을 이 파일에 씀 (로그를 읽는 테스트용) */
async function startServer(port, env = {}, opts = {}) {
  const saves = outDir(`saves_${port}`);
  fs.rmSync(saves, { recursive: true, force: true });
  const child = spawn('node', ['server/dist/server/src/index.js'], {
    cwd: process.env.E2E_SERVER_ROOT || ROOT, // 46단계: 바꾸기 전 서버와 비교할 때 다른 폴더의 서버로
    env: { ...process.env, PORT: String(port), SAVE_DIR: saves, ...env },
    stdio: opts.log ? ['ignore', fs.openSync(opts.log, 'w'), fs.openSync(opts.log, 'a')] : ['ignore', 'ignore', 'inherit'],
  });
  child.unref(); // 테스트가 끝나면 node 가 바로 끝나도록 (끝날 때 exit 에서 서버도 끔)
  children.add(child);
  for (let i = 0; i < 100; i++) {
    try {
      const r = await fetch(`http://localhost:${port}/health`);
      if (r.ok) return child;
    } catch {}
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`서버가 ${port} 에서 뜨지 않음`);
}

// 41단계: 터치 기기에서 직업 카드를 누르면 설명만 펼쳐짐 → "▶ 이 친구로 시작" 을 눌러 고름 (PC 는 이미 골라져 있어 그냥 지나감)
async function confirmPick(p) {
  await new Promise((r) => setTimeout(r, 150));
  if (await p.isVisible('#class-detail .cd-go').catch(() => false)) await p.click('#class-detail .cd-go').catch(() => {});
}

module.exports = { ROOT, OUT, outDir, startServer, confirmPick };
