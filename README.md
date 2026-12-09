# Bong's Game

박자에 맞춰 펀치! 턴제 격투 리듬게임 (웹 · 설치형 앱(PWA) · Android · 데스크톱)

- 플레이: https://ksh53946716-create.github.io/bong123-rhythm-game/
- 로그인·랭킹: Firebase Authentication(구글 / 아이디+비밀번호) + Cloud Firestore
- `firestore.rules`: Firestore 보안 규칙 (Firebase 콘솔 → Firestore → 규칙에 게시)
- 음악: 퍼블릭 도메인 클래식 · 민요 편곡 + 오리지널 EDM + Kevin MacLeod 곡 (CC BY 4.0)

## 출처
- 메뉴 아이콘(laurel-crown, crossed-swords, laurels-trophy): [game-icons.net](https://game-icons.net) 제작자들, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)
- 악보 원본(선율): [Mutopia Project](https://www.mutopiaproject.org), 공개 ABC 악보 모음 ([SBurrell23/Sheets](https://github.com/SBurrell23/Sheets) 등) – 모두 퍼블릭 도메인 작품의 선율만 가져와 직접 편곡했어요
- 「화성」(홀스트) · 「라 캄파넬라」(리스트): [Sao Mai Center for the Blind 악보 도서관](https://saomaicenter.org/en/music-library)의 MusicXML 총보를 그대로 연주해 만들었어요 (퍼블릭 도메인 작품)
- 음악 (원곡 음원, 게임용으로 음량을 맞추고 「Local Forecast – Elevator」 · 「Pixel Peeker Polka」는 앞부분 2분 10초만 잘라 썼어요):
  - "Monkeys Spinning Monkeys" Kevin MacLeod (incompetech.com), Licensed under Creative Commons: By Attribution 4.0 – https://creativecommons.org/licenses/by/4.0/
  - "Sneaky Snitch" Kevin MacLeod (incompetech.com), Licensed under Creative Commons: By Attribution 4.0 – https://creativecommons.org/licenses/by/4.0/
  - "Fluffing a Duck" Kevin MacLeod (incompetech.com), Licensed under Creative Commons: By Attribution 4.0 – https://creativecommons.org/licenses/by/4.0/
  - "Local Forecast - Elevator" Kevin MacLeod (incompetech.com), Licensed under Creative Commons: By Attribution 4.0 – https://creativecommons.org/licenses/by/4.0/
  - "Pixel Peeker Polka - faster" Kevin MacLeod (incompetech.com), Licensed under Creative Commons: By Attribution 4.0 – https://creativecommons.org/licenses/by/4.0/

---

## 별도 게임: 봉토체스

Bong's Game과는 다른 게임이에요. 같은 저장소에만 들어 있고, 글꼴·아이콘·설치 정보·저장 데이터는 따로 써요.

- 플레이: https://ksh53946716-create.github.io/bong123-rhythm-game/bongtochess/
- 소스: `bongtochess/` 폴더 (자세한 설명은 `bongtochess/README.md`)
