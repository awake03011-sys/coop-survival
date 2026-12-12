# 귀여운 오리지널 캐릭터 그림 (게임 전용, 직접 그린 픽셀 아트)

딸과 함께 정한 귀여운 그림체. 외부 에셋 아님.

## 파일
- `players/<class>_{walk,attack,hit}.png` — 직업 5종 (warrior 고슴도치, hunter 여우, builder 비버, gatherer 개구리, unicorn 무지개 유니콘 = 새 직업), 칸 56x56
- `monsters/<kind>_{walk,attack,hit}.png` — 일반 몬스터 11종, 칸 56x56 (slime_small 은 slime 그림을 작게)
- `bosses/<kind>_{walk,attack,hit}.png` — 보스·수호자 7종, 칸 112x112
- 가로 한 줄 시트: walk 4칸 / attack 3칸(준비·타격·회복) / hit 2칸(첫 칸 밝게)
- **모두 왼쪽을 봄** → 오른쪽으로 갈 땐 좌우 뒤집기. 위/아래 방향은 같은 그림 사용
- `manifest.json` — 종류별 한국어 이름·칸 크기·프레임 수
- `preview_*.png` — 확인용, `src/` — 그림 생성 코드 (`python3 src/cbuild.py`)

## 이름
| 종류 | 이름 |
|---|---|
| zombie | 외짝 양말 유령 |
| wolf | 도토리 도둑 다람쥐 |
| skeleton | 새총 너구리 |
| troll | 바위곰 |
| bomb_bat | 풍선 박쥐 |
| mole | 고글 두더지 |
| spider | 털실 거미 |
| shield | 냄비뚜껑 감자기사 |
| shaman | 잠꾸러기 버섯 |
| slime | 심술 젤리 |
| giant_bat | 솜털 박쥐 |
| golem | 바위곰 대왕 |
| lich | 마녀 고양이 |
| fire_guardian | 화난 고추 |
| frost_guardian | 눈사람 대장 |
| venom_guardian | 독버섯 여왕 |
| shadow_guardian | 밤 부엉이 |
| overlord | 천둥 먹구름 왕 |
