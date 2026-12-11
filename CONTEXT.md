# 투어 진행 가이드 — 현재 상태

- 마지막 갱신: 2026-12-11
- 상태: `active`

## 현재 위치

기획을 마쳤고 코드는 아직 없다. 설계([docs/plan.md](docs/plan.md))와 진행용 파일 형식([docs/format.md](docs/format.md)) 초안, 개발용 예시 파일([examples/sample-trip.md](examples/sample-trip.md))이 있다.

실제 여행의 진행용 파일은 4판까지 만들어 구글 드라이브의 별도 폴더에 두었다 (개인 일정이라 이 저장소에는 없음). 4판에는 `고정` 9곳, `마감` 11곳, 공통 정보의 숙소 좌표가 들어 있다.

## 확인한 내용

- 좌표: 실제 여행 장소 33곳으로 시험. 랜드마크는 OpenStreetMap 이름 검색, 가게·숙소는 주소로 국토지리원 주소 검색이 맞았다 ([docs/review-tokyo-plan.md](docs/review-tokyo-plan.md) 7절).
- 진행용 파일 4판: 좌표 48개가 모두 예상 지역 안, 길찾기 링크 25개, 날짜별 시각 순서 정상, 개인 정보 패턴 없음, `마감` 11줄 형식 정상. 사진 주소 19개가 열리는 것은 3판 때 확인했다.
- 사진과 Leaflet: 사진은 폰에 저장하지 않고, Leaflet은 저장소에 함께 두기로 정했다 ([docs/plan.md](docs/plan.md) 기술 구조). 진행용 파일의 사진 크기는 확인된 10장 기준 한 장 153~302KB였다.
- 판정 규칙과 시험 시나리오: 지금 단계 고르기, 체류 범위, 여유 시간, 내일 카드 규칙을 정했고([docs/plan.md](docs/plan.md) 판정 규칙), 예시 파일(2일 일정) 기준 시나리오 46개를 썼다([docs/test-scenarios.md](docs/test-scenarios.md)).
- 헤드리스 브라우저 시험: 시각·시간대·빨리 감기·위치·위치 정확도·권한 거부 흉내가 동작한다 ([docs/plan.md](docs/plan.md) 시험 방법). 안드로이드 폰에서의 확인은 7단계.
- 지도·길찾기 서비스의 키 필요 여부와 이용 조건(OSM 타일, Nominatim, Google Maps URLs)을 공식 문서로 확인했다.

## 막힌 점 또는 미정 사항

- [ ] 맥에서 커밋할 때 쓰는 Git 이메일을 공개 저장소에 드러내도 되는지 (첫 `git subtree push` 전에 정한다. ai-workspace README의 남은 결정 "공개 이메일"과 같은 문제)
- [ ] GitHub Pages 켜기 (저장소 설정, 첫 화면 파일이 생긴 뒤)
- [ ] 직접 추가할 사진 고르기 (`photos/`)
- [ ] 안드로이드 WebView 앱(APK)으로 확장할지: PWA 개발이 끝난 뒤 남은 일정을 보고 정한다
- [ ] 원본 문서의 결정할 사항(전망대, 열차, 1일차·4일차 선택안)이 정해진 뒤 `확인 필요`가 비도록 진행용 파일 다시 가공

## 다음 행동

1. 맥에서 개발 원본을 ai-workspace로 옮기기 (git subtree, 2026-12-11 결정). 맥의 Claude Code나 Codex에서 `~/dev/ai-workspace`를 열고 한다. 커밋과 push는 사용자 허락을 받고 한다.
   1. `git status`로 ai-workspace에 남의 미커밋 변경이 없는지 보고, `git config core.hooksPath`가 `scripts/git_hooks`인지 확인한다.
   2. `git remote add tour-guide https://github.com/dukjuko/tour-guide.git`
   3. `git subtree add --prefix=projects/tour-guide tour-guide main` (이력을 유지하려고 `--squash`는 쓰지 않는다)
   4. `git subtree split --prefix=projects/tour-guide` 결과가 `git ls-remote tour-guide refs/heads/main`의 커밋과 같은지 확인한다. 2026-12-11에 저장소 복사본으로 시험했을 때는 같았고, 이어서 만든 커밋도 공개 저장소에 그대로 이어 붙일 수 있었다.
   5. ai-workspace 규칙에 따라 그쪽 기록(프로젝트 목록 등)을 갱신하고 ai-workspace를 push한다.
   6. 이후 배포는 `git subtree push --prefix=projects/tour-guide tour-guide main`으로 한다.
2. 개발 1단계: 예시 파일로 진행용 파일 해석 코드와 형식 오류 표시를 만든다 ([docs/plan.md](docs/plan.md) 개발 단계). 시험 시나리오 표를 시험 코드로 옮길지, 시험 코드가 표를 직접 읽게 할지 이때 정한다.

## 다음에 읽을 파일

- [README.md](README.md)
- [docs/plan.md](docs/plan.md), [docs/format.md](docs/format.md), [docs/test-scenarios.md](docs/test-scenarios.md)

이 문서는 현재 상태로 갱신한다. 해결된 할 일과 긴 대화 기록을 계속 쌓지 않는다.
