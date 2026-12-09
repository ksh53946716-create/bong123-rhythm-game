# 봉토체스

친구 8명, 살아남는 건 한 명 — 8인 오토배틀러 (테스트 버전). Bong's Game과는 별개의 게임이에요.

- 플레이: https://ksh53946716-create.github.io/bong123-rhythm-game/bongtochess/
- 휴대폰: 가로 화면 고정, 게임 시작 시 전체화면. 아이폰은 사파리 공유 → "홈 화면에 추가"로 설치하면 주소창 없이 실행돼요.

## 파일

| 파일 | 내용 |
|---|---|
| `data.js` | 기물(가명)·시너지·확률·기물 풀 개수, 캐릭터 모습(`LOOKS`) |
| `engine.js` | 자동 전투 계산 |
| `game.js` | 상점·레벨·라운드·AI 플레이어 |
| `ui.js` | 화면 HUD, 가로 고정·전체화면 |
| `view3d.js` | 3D 장면, 전투장 스킨(`ARENA_SKINS`), 전략가 스킨(`TACTICIAN_SKINS`) |
| `lib/` | three.js(MIT)와 후처리 모듈 |
| `fonts/` | Black Han Sans (SIL OFL 1.1) |

저장 데이터는 브라우저 `localStorage`의 `bongto_` 로 시작하는 키만 써요 (`bongto_avatar`, `bongto_arena`).
