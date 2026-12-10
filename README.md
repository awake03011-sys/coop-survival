# coop-survival

2D 탑다운 온라인 협동 생존 게임 (최대 4인).

- **클라이언트**: Phaser 3 + TypeScript + Vite (`/client`)
- **서버**: Colyseus 0.16 + Node.js + TypeScript (`/server`)
- 루트에서 npm workspaces 로 두 패키지를 함께 관리합니다.

## 현재 구현 (1단계: 같이 접속해서 움직이기)

- 방(Room) 하나에 최대 4명 접속, 플레이어마다 다른 색 (빨강/파랑/노랑/보라)
- 이동: **WASD / 방향키**, 모바일은 **화면 왼쪽 절반을 터치하면 나오는 가상 조이스틱**
- **서버 권한 방식**: 클라이언트는 입력 방향(벡터)만 보내고, 위치 계산은 서버가 20Hz 로 합니다.
- **보간**: 다른 플레이어는 100ms 과거 시점을 스냅샷 사이에서 선형 보간하고, 내 캐릭터는 최신 서버 위치로 부드럽게 따라갑니다.
- 잔디 타일 맵(50×50, 코드로 그린 타일셋) + 내 캐릭터를 따라가는 카메라
- **방 코드**: 처음 들어가면 새 방이 만들어지고 주소가 `?room=ABCD` 로 바뀝니다. 이 링크(또는 상단의 "초대 링크 복사" 버튼)를 친구에게 보내면 같은 방에 들어옵니다.
  - 모두 나가면 방이 사라지고 코드도 무효가 됩니다.
  - 없는 방이거나 4명이 꽉 찬 방이면 안내 메시지와 "새 방 만들기" 버튼이 나옵니다.

## 폴더 구조

```
.
├── package.json          # npm workspaces (client, server)
├── render.yaml           # Render 배포 설정 (Blueprint)
├── client/
│   ├── index.html        # HUD(방 코드, 인원, 초대 버튼) 포함
│   └── src/
│       ├── main.ts               # 서버 접속(방 생성/참가) 후 Phaser 시작
│       ├── config.ts             # 색상, 보간 지연, 서버 주소 결정
│       ├── scenes/GameScene.ts   # 맵, 카메라, 입력 전송, 상태 동기화
│       ├── scenes/PlayerView.ts  # 캐릭터 표시 + 보간
│       └── ui/                   # 가상 조이스틱, HUD
└── server/
    └── src/
        ├── index.ts              # Express + Colyseus 서버 (프로덕션에선 client/dist 도 서빙)
        └── rooms/
            ├── GameRoom.ts       # 방 코드 생성, 입장/퇴장, 이동 시뮬레이션
            └── schema.ts         # 동기화 상태 (Player, GameState)
```

## 로컬에서 실행하기

필요한 것: **Node.js 20 이상** (22 권장)

```bash
# 1. 의존성 설치 (루트에서 한 번만)
npm install

# 2. 개발 서버 실행 (게임 서버 + Vite 동시 실행)
npm run dev
```

- 브라우저에서 <http://localhost:5173> 을 엽니다. 주소가 `?room=XXXX` 로 바뀌면 접속 성공입니다.
- 다른 탭/브라우저에서 같은 주소(`?room=XXXX` 포함)를 열면 같은 방에 들어옵니다.
- 게임 서버는 `localhost:2567` 에서 돌아갑니다. 코드를 고치면 클라이언트는 HMR, 서버는 `tsx watch` 로 자동 재시작됩니다.

### 같은 와이파이의 휴대폰으로 테스트

`npm run dev` 출력의 `Network:` 주소(예: `http://192.168.0.10:5173`)를 휴대폰에서 열면 됩니다.
클라이언트는 페이지와 같은 호스트의 2567 포트로 게임 서버에 접속하므로, PC 방화벽에서 5173/2567 포트를 허용해야 할 수 있습니다.

### 프로덕션 모드로 실행해 보기

```bash
npm run build   # client/dist 와 server/dist 생성
npm start       # http://localhost:2567 에서 게임 + 서버가 함께 뜸
```

프로덕션에서는 게임 서버가 빌드된 클라이언트 파일도 같이 서빙하므로 **포트 하나, 서비스 하나**로 동작합니다.

### 서버 주소 직접 지정 (선택)

클라이언트를 서버와 다른 곳(예: 정적 호스팅)에 올릴 경우, 빌드할 때 서버 주소를 지정하세요.

```bash
VITE_SERVER_URL=wss://my-game-server.onrender.com npm run build -w client
```

### 스크립트 모음

| 명령 | 설명 |
| --- | --- |
| `npm run dev` | 서버(2567) + 클라이언트(5173) 개발 모드 |
| `npm run build` | 클라이언트 → 서버 순서로 빌드 |
| `npm start` | 빌드된 서버 실행 (클라이언트도 함께 서빙) |
| `npm run typecheck` | 두 패키지 타입 검사 |

## Render 에 배포하기

서버가 클라이언트까지 서빙하므로 Render **Web Service 하나**면 됩니다. (WebSocket 지원됨)

### 방법 A: Blueprint (render.yaml 사용, 가장 간단)

1. 이 저장소를 GitHub 에 푸시합니다.
2. [Render 대시보드](https://dashboard.render.com) → **New +** → **Blueprint** 를 선택합니다.
3. 이 저장소를 연결하면 루트의 `render.yaml` 을 읽어 서비스가 자동으로 만들어집니다.
4. 배포가 끝나면 `https://<서비스이름>.onrender.com` 으로 접속합니다.

### 방법 B: 직접 Web Service 만들기

1. **New +** → **Web Service** → 이 저장소 선택
2. 설정값:
   - **Runtime**: Node
   - **Root Directory**: (비워둠 — 저장소 루트)
   - **Build Command**: `npm ci --include=dev && npm run build`
   - **Start Command**: `npm start`
   - **Health Check Path**: `/health`
   - **Environment Variables**: `NODE_VERSION` = `22`
3. **Create Web Service** 를 누르면 빌드 후 배포됩니다.

### 배포 관련 참고

- 포트는 Render 가 주는 `PORT` 환경변수를 자동으로 사용합니다. 따로 설정할 필요 없습니다.
- 빌드에 TypeScript/Vite(devDependencies)가 필요해서 빌드 명령에 `--include=dev` 를 넣었습니다.
- 클라이언트는 같은 주소(`wss://<서비스>.onrender.com`)로 게임 서버에 접속하므로 추가 설정이 없습니다.
- **무료 플랜**은 15분 동안 접속이 없으면 서버가 잠들고, 다음 접속 때 깨어나는 데 30초~1분 정도 걸립니다. 잠들면 진행 중인 방도 사라집니다.
- 방 정보는 서버 메모리에 있으므로 **인스턴스는 1개**로 유지해야 합니다. (여러 대로 늘리려면 Redis presence/driver 가 필요)
- Railway, Fly.io 등 다른 곳도 같은 방식(빌드: `npm run build`, 시작: `npm start`)으로 배포할 수 있습니다.
