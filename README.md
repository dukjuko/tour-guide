# 상어투어 (투어 진행 가이드)

- 프로젝트 이름: `tour-guide`
- 앱 표시 이름: 상어투어
- 시작일: 2026-12-11

## 목적

가족 일본 여행(3박 4일) 동안 가족 각자의 휴대폰에서, 미리 작성한 여행 계획표대로 진행되고 있는지 확인하고 길 안내를 돕는 웹 앱(PWA)이다. 자세한 설계는 [docs/plan.md](docs/plan.md)에 있다.

## 완료 조건

- [x] 진행용 파일([docs/format.md](docs/format.md))을 불러와 지금·다음 단계와 단계 상세를 보여준다 (예시 파일과 실제 파일 모두)
- [x] 위치 판정, 고정 일정까지 여유 시간, 마감까지 남은 시간, 전날 밤 브리핑, 오늘 일정 안내 멈춤이 동작한다
- [ ] GitHub Pages로 배포하고 가족 폰 세 대에 설치해, 인터넷 없이도 앱이 열린다
- [x] 자동 시나리오 시험이 통과한다 (시각·위치 흉내)
- [x] 점검 모드로 실제 진행용 파일의 4일 일정을 처음부터 끝까지 따라가 본다 (책상 위 가상 여행)
- [x] 집 근처 리허설로 위치 판정과 배터리 소모를 실제 폰에서 확인한다
- [ ] 출발 전에 실제 진행용 파일을 최종 검수하고 세 대에 불러온다

## 범위

- 포함: [docs/plan.md](docs/plan.md) "기능 정리"의 기능 14개, 드라이브에서 진행용 파일 받아 오기 ([docs/drive-fetch.md](docs/drive-fetch.md))
- 실행 방식: PWA. 안드로이드 WebView 앱(APK)은 일단 만들지 않는다 (2026-12-14 결정, [docs/plan.md](docs/plan.md) "실행 방식")
- 걷기 여행 모드 (2026-12-16 덕주 결정): 머리말 `모드: 걷기`인 진행용 파일에서만 남은 거리·도착 한계·해 지는 시각 ([docs/plan.md](docs/plan.md) "걷기 여행 모드"). 경로 기록과 길 안내는 가민 시계가 한다
- 제외: 서버·데이터베이스·폰 사이 동기화, 연속 위치 추적, plan.md에서 뺀 기능

## 실행과 확인

앱에는 빌드 과정과 외부 패키지가 없다. Node 24로 시험하고, 화면은 정적 파일 서버로 띄운다.

- 자동 시험: `npm test` (`node --test`, 외부 패키지 없음. 진행용 파일 해석, 형식 오류, 시나리오 표의 지금 단계, 점검 모드 계산)
- 화면 시험: `npm install` 한 번 뒤 `npm run test:browser` (Playwright가 맥에 설치된 Chrome을 헤드리스로 띄움. 시각·위치는 Playwright로 흉내 내고, 지도 타일과 사진 같은 바깥 주소는 막는다)
- 화면: `python3 -m http.server 8000` 뒤 브라우저에서 `http://localhost:8000/` 를 열고, 설정 탭 → "파일로 불러오기"에서 `examples/sample-trip.md`를 불러온다. 점검 모드도 설정 탭에 있다. ES 모듈을 쓰므로 `index.html`을 파일로 직접 열면 동작하지 않는다.
- 배포: 앱 파일(`js/version.js`의 `APP_FILES`)을 고쳤으면 `node scripts/update-version.mjs`로 앱 버전을 다시 계산한다 (`npm test`가 맞는지 확인한다. 버전이 바뀌어야 폰의 앱이 새 버전을 받는다). 그다음은 아래 "공개 저장소 배포" 순서대로 한다.
- 폰: Android Chrome으로 https://dukjuko.github.io/tour-guide/ 를 열고 (삼성 인터넷으로 열리면 Chrome으로 다시 연다) 메뉴의 "홈 화면에 추가"(또는 "앱 설치")로 설치한다. 새 버전이 나오면 앱 맨 위의 "앱 업데이트가 있어요 · 눌러서 적용"을 누른다. 설정 탭 "앱"에서 버전을 본다.
- 아이콘: `icons/icon.svg`를 고친 뒤 `node scripts/make-icons.mjs`로 PNG를 다시 만든다.

코드 위치: 진행용 파일 해석 `js/trip-format.js`, 지금 단계 고르기와 시각 계산 `js/progress.js`, 점검 모드 `js/inspect.js`, 지도 `js/map.js`(Leaflet 1.9.4는 `lib/leaflet/`, BSD-2 라이선스 파일 포함, npm 등록 무결성 값으로 확인해 복사. 바탕 지도용 MapLibre GL JS 5.24.1(BSD-3)과 @maplibre/maplibre-gl-leaflet 0.1.4(ISC)는 `lib/maplibre/`, 라이선스 파일 포함, 같은 방법으로 확인해 복사), 드라이브 받아 오기 `js/remote.js`·`js/remote-app.js`·`js/screen-remote.js`와 Apps Script `apps-script/Code.gs`(설정은 [docs/drive-fetch.md](docs/drive-fetch.md)), QR 그리기 `lib/qrcode/`(Kazuhiko Arase MIT, qrcode-terminal 0.12.0 Apache 2.0에서 옮김), 화면 `js/screen-*.js`(홈 `screen-home.js`, 일정 `screen-timeline.js`, 단계 상세 `screen-step.js`, 지도 `screen-map.js`, 정보 `screen-info.js`, 설정 `screen-settings.js`, 식단표 `screen-meals.js`, 도장판과 홈의 상어 `screen-stamps.js`, 이동 중에 읽는 미리 보기 `screen-preview.js`, 전철 이동의 승차권 카드 `screen-trip-card.js`, 걷기 여행 `screen-walk.js`, 걷는 중의 홈과 구조 요청 `screen-walk-home.js`, 여러 화면이 함께 쓰는 조각 `screen-parts.js`. 걷기 여행 계산은 `js/walk.js`·`js/walk-track.js`·`js/walk-store.js`·`js/walk-app.js`. 새 파일은 `js/version.js`의 `APP_FILES`에도 넣는다), 식단표 자료 `js/meals.js`와 음식 그림 `js/meal-pictures.js`, 도장판 자료 `js/stamps.js`와 도장 그림 `js/stamp-pictures.js`, 상어의 말 `js/shark.js`와 상어 그림 `js/shark-pictures.js`, 별점·도장을 폰에 저장하는 `js/phone-store.js`, 거리 계산 `js/geo.js`, 화면 요소를 만드는 `js/dom.js`, 상태·주소 이동 `js/app.js`, 서비스 워커 `sw.js`와 앱 버전·저장 목록 `js/version.js`, 시험 `tests/`.

큰 데이터나 임시 결과가 필요하면 `.local/`에 둔다. `.local/`은 git-safe 백업에서 제외된다.

## 공개 저장소 배포

배포는 PR을 ai-workspace main에 합친 다음에 하고, 작업용 브랜치에서 먼저 하지 않는다 (2026-12-14 결정). ai-workspace main의 맨 위 폴더에서 한다.

1. 올라갈 커밋의 메시지와 바뀐 내용을 먼저 읽는다. 파일의 지금 내용뿐 아니라 중간 커밋과 메시지도 모두 공개된다.

   ```sh
   git fetch tour-guide main
   git log -p FETCH_HEAD..$(git subtree split --prefix=projects/tour-guide)
   ```

2. [AGENTS.md](AGENTS.md)의 "공개 저장소에 올리지 않는 것"이 하나라도 있으면 배포를 멈춘다. 메시지나 중간 커밋에만 있어도 같다. 덕주에게 알리고 방법을 정한다.
3. `git subtree push --prefix=projects/tour-guide tour-guide main`으로 올린다. 강제로 밀지 않는다.
4. `git subtree split --prefix=projects/tour-guide`와 `git ls-remote tour-guide refs/heads/main`이 같은지 확인한다. GitHub Pages는 1~2분 안에 다시 배포한다.

## 현재 작업 메모

현재 상태와 다음 행동은 [CONTEXT.md](CONTEXT.md)에 있다.

## 운영과 이력

- 저장소: 개발 원본은 비공개 작업 공간 저장소 `ai-workspace`의 `projects/tour-guide/`(git subtree, 2026-12-11에 옮김), 배포용은 공개 저장소 `dukjuko/tour-guide`. GitHub Pages 무료 배포에 공개 저장소가 필요해서 공개 저장소로 내보낸다.
- 배포: GitHub Pages, https://dukjuko.github.io/tour-guide/ (main 브랜치 루트, 2026-12-11 켬)
- 진행용 파일 원본: 구글 드라이브의 별도 폴더. 개인 일정이라 이 저장소에는 두지 않는다.
- 문서: [docs/plan.md](docs/plan.md) 설계, [docs/format.md](docs/format.md) 진행용 파일 형식, [docs/drive-fetch.md](docs/drive-fetch.md) 드라이브에서 받아 오기, [docs/test-scenarios.md](docs/test-scenarios.md) 시험 시나리오, [docs/review-tokyo-plan.md](docs/review-tokyo-plan.md) 실제 계획 문서 검토와 좌표 확보 방법, [docs/review-generality-trekking.md](docs/review-generality-trekking.md) 범용성 검토
