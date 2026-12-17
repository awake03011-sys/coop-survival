# 작업 메모 (Claude 용)

- 게임: 굿나잇 크리터즈 (2D 탑다운 온라인 협동 생존). Colyseus 서버 + Phaser 화면 + 공용 데이터(shared). 사용자에게 보이는 글·README·PR 은 한국어.
- 빌드: `npm run build` · 타입 검사: `npx tsc -p server --noEmit`, `npx tsc -p client --noEmit`
- e2e 테스트: `e2e/` (사용법·기능별 테스트 표는 `e2e/README.md`)
  - **바꾼 기능과 관련된 테스트만** 돌린다: `e2e/run.sh <이름...>`
  - **전체 회귀(`e2e/run.sh --all`)는 큰 변경일 때만**: 서버 구조, 저장/이어하기, 이동·충돌
  - 기능이 바뀌어 옛 테스트 기대값이 틀리면 지금 기준으로 고치거나, 없어진 기능의 검사는 지운다
  - 새 테스트는 `e2e/tNN?.cjs` 로 저장소에 커밋한다
  - 테스트는 한 번에 하나씩, 도는 동안 빌드하지 않는다
- 윈도우 10 에서 깨지는 최신 이모지(Emoji 12+, 예: 🪵🪨🧇)는 쓰지 않는다 (s8a·s11 이 검사)
- 새 기능을 만들면 🛠 운영자 도구(`shared/src/data/admin.ts` · 서버 `handleAdmin` · `client/src/ui/adminPanel.ts`)에 그 기능을 바로 시험하는 버튼도 같이 추가한다 (서버가 다시 확인 · 판에 손대면 운영자 사용)
