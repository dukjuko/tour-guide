# 투어 진행 가이드 — 현재 상태

- 마지막 갱신: 2026-12-11
- 상태: `active`

## 현재 위치

개발 1단계(진행용 파일 해석, 형식 오류 표시, 자동 시험 틀)를 마쳤다 (2026-12-11). 설계는 [docs/plan.md](docs/plan.md), 형식은 [docs/format.md](docs/format.md), 개발용 예시 파일은 [examples/sample-trip.md](examples/sample-trip.md).

- `js/trip-format.js`: 진행용 파일 해석. 오류는 줄 번호와 함께 모으고, 오류가 하나라도 있으면 파일을 쓰지 않는다. 알 수 없는 키도 오류로 본다 (오타를 잡으려고).
- `index.html` + `js/app.js`: 1단계용 최소 화면. 파일을 불러와 버전·가공 시각·일정 요약을 보여주고 폰(localStorage)에 저장한다. 틀린 파일은 오류 목록만 보여주고 앞서 불러온 파일을 그대로 쓴다.
- 시험: `npm test`로 해석 시험 39개가 통과하고, 시나리오 42개는 판정 코드가 생길 때까지 todo다. 시나리오 표는 정형 칸을 시험 코드가 직접 읽는다 (2026-12-11 결정, [docs/test-scenarios.md](docs/test-scenarios.md)).

실제 여행의 진행용 파일은 4판까지 만들어 구글 드라이브의 별도 폴더에 두었다 (개인 일정이라 이 저장소에는 없음). 4판에는 `고정` 9곳, `마감` 11곳, 공통 정보의 숙소 좌표가 들어 있다.

## 확인한 내용

- 좌표: 실제 여행 장소 33곳으로 시험. 랜드마크는 OpenStreetMap 이름 검색, 가게·숙소는 주소로 국토지리원 주소 검색이 맞았다 ([docs/review-tokyo-plan.md](docs/review-tokyo-plan.md) 7절).
- 진행용 파일 4판을 해석 코드로 읽음 (2026-12-11, 맥 `.local/`의 사본): 오류 0개. 고정 9, 마감 11, 길찾기 25, 사진 20, 단계 좌표 44 + 숙소 좌표 1이 그대로 읽혔다 (나머지 좌표 3개는 경유·출발 장소 글 안). 읽으면서 체류 범위에 설명을 붙여도 되게, 이름 붙은 좌표 한 줄을 판정 좌표로, `장소`를 선택 항목(없으면 단계 제목)으로 바꿨다.
- 진행용 파일 4판: 좌표 48개가 모두 예상 지역 안, 길찾기 링크 25개, 날짜별 시각 순서 정상, 개인 정보 패턴 없음, `마감` 11줄 형식 정상. 사진 주소 19개가 열리는 것은 3판 때 확인했다.
- 사진과 Leaflet: 사진은 폰에 저장하지 않고, Leaflet은 저장소에 함께 두기로 정했다 ([docs/plan.md](docs/plan.md) 기술 구조). 진행용 파일의 사진 크기는 확인된 10장 기준 한 장 153~302KB였다.
- 판정 규칙과 시험 시나리오: 지금 단계 고르기, 체류 범위, 여유 시간, 내일 카드 규칙을 정했고([docs/plan.md](docs/plan.md) 판정 규칙), 예시 파일(2일 일정) 기준 시나리오 46개를 썼다([docs/test-scenarios.md](docs/test-scenarios.md)).
- 헤드리스 브라우저 시험: 시각·시간대·빨리 감기·위치·위치 정확도·권한 거부 흉내가 동작한다 ([docs/plan.md](docs/plan.md) 시험 방법). 안드로이드 폰에서의 확인은 7단계.
- 지도·길찾기 서비스의 키 필요 여부와 이용 조건(OSM 타일, Nominatim, Google Maps URLs)을 공식 문서로 확인했다.

## 막힌 점 또는 미정 사항

- [ ] GitHub Pages 켜기 (저장소 설정, 첫 화면 파일이 생긴 뒤)
- [ ] 직접 추가할 사진 고르기 (`photos/`)
- [ ] 안드로이드 WebView 앱(APK)으로 확장할지: PWA 개발이 끝난 뒤 남은 일정을 보고 정한다
- [ ] 원본 문서의 결정할 사항(전망대, 열차, 1일차·4일차 선택안)이 정해진 뒤 `확인 필요`가 비도록 진행용 파일 다시 가공

## 다음 행동

1. 개발 2단계: 홈·타임라인·단계 상세 화면과 점검 모드 ([docs/plan.md](docs/plan.md) 개발 단계). 화면이 생기면 헤드리스 브라우저 시험(Playwright, 설치 필요)을 더한다. 1단계 화면은 맥의 헤드리스 Chrome으로 불러오기·오류 표시·다시 열기를 확인했다.
- 공개 저장소 배포는 `git subtree push --prefix=projects/tour-guide tour-guide main`으로 하고, `git subtree split --prefix=projects/tour-guide`와 `git ls-remote tour-guide refs/heads/main`이 같은지 확인한다.

## 다음에 읽을 파일

- [README.md](README.md)
- [docs/plan.md](docs/plan.md), [docs/format.md](docs/format.md), [docs/test-scenarios.md](docs/test-scenarios.md)

이 문서는 현재 상태로 갱신한다. 해결된 할 일과 긴 대화 기록을 계속 쌓지 않는다.
