// 진행용 파일 해석 시험: 예시 파일과, 예시 파일을 일부러 틀리게 고친 글.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseTrip } from '../js/trip-format.js';

const SAMPLE = readFileSync(new URL('../examples/sample-trip.md', import.meta.url), 'utf8');
const sample = parseTrip(SAMPLE);
const step = (id) => sample.days.flatMap((d) => d.steps).find((s) => s.id === id);

// 예시 파일에서 줄 하나를 바꾼 글을 해석한다. find는 정확히 한 번 나와야 한다.
function broken(find, replace) {
  assert.equal(SAMPLE.split(find).length, 2, `예시 파일에 "${find}"가 한 번만 있어야 합니다`);
  return parseTrip(SAMPLE.replace(find, replace));
}
// 글이 시작하는 줄 번호. at이 null이면 find가 있는 줄을 쓴다.
const lineOf = (text) => SAMPLE.slice(0, SAMPLE.indexOf(text)).split('\n').length;

test('예시 파일은 오류 없이 읽힌다', () => {
  assert.deepEqual(sample.errors, []);
  assert.deepEqual(sample.warnings, []);
  assert.equal(sample.meta['형식'], 'tour-guide 진행용 파일 v0');
  assert.equal(sample.meta['가공'], '2026-12-11 16:30 (Claude)');
  assert.deepEqual(sample.days.map((d) => [d.number, d.date, d.steps.length]), [[1, '2030-01-01', 6], [2, '2030-01-02', 3]]);
});

test('공통 정보와 숙소 좌표', () => {
  assert.deepEqual(sample.common.map((c) => c.title), ['숙소', '비상 연락처', '생활', '예약 일정']);
  assert.equal(sample.lodging.length, 1);
  assert.equal(sample.lodging[0].lat, 35.714019);
  assert.equal(sample.lodging[0].days, null);
});

test('날짜의 요약, 선택안, 날짜 메모', () => {
  const [d1, d2] = sample.days;
  assert.equal(d1.summary, '우에노 공원 → 아사쿠사 → 점심 → 스카이트리');
  assert.deepEqual(d1.options.map((o) => o.label), ['결정 전']);
  assert.deepEqual(d1.notes, ['오늘은 많이 걸어요. 편한 신발을 신으세요.']);
  assert.equal(d2.notes.length, 2);
  assert.equal(d2.options.length, 0);
});

test('체류 범위가 있는 체류 단계', () => {
  const s = step('1-1');
  assert.equal(s.time, '09:00');
  assert.equal(s.kind, '체류');
  assert.deepEqual([s.judgeCoord.lat, s.judgeCoord.lng], [35.714019, 139.773929]);
  assert.equal(s.arrivalRadius, 80);
  assert.equal(s.stayRange, 500);
  assert.equal(s.photoNote, '직접 추가');
});

test('이동 단계는 도착 좌표로 판정한다', () => {
  const s = step('1-2');
  assert.equal(s.timing.exact, false);
  assert.equal(s.judgeCoord.lat, 35.711133);
  assert.equal(s.directions.length, 1);
  assert.equal(s.photoNote, '없음');
});

test('좌표가 여러 줄이면 도착 판정 좌표를 고른다, 마감, 확인 필요, 사진', () => {
  const s = step('1-3');
  assert.equal(s.coords.length, 2);
  assert.equal(s.judgeCoord.name, '가미나리몬');
  assert.equal(s.judgeCoord.lat, 35.711133);
  assert.deepEqual(s.deadlines, [{ time: '17:00', label: '본당, 예시' }]);
  assert.equal(s.checks.length, 2);
  assert.equal(s.photos.length, 1);
  assert.equal(s.photos[0].credit, 'Daderot · 퍼블릭 도메인');
});

test('구글맵 검색어: 이름 없는 줄과 후보 이름이 붙은 줄', () => {
  assert.deepEqual(step('1-3').mapSearches, [{ query: '浅草寺', label: null }]);
  assert.deepEqual(step('1-4').mapSearches, [{ query: '東京ソラマチ レストラン', label: '스카이트리 안 식당가' }]);
  assert.deepEqual(step('1-1').mapSearches, []);
});

test('장소 후보 단계는 위치를 비교하지 않는다', () => {
  const s = step('1-4');
  assert.equal(s.placeCandidates.length, 2);
  assert.equal(s.judgeCoord, null);
  assert.equal(s.arrivalRadius, null);
});

test('고정 단계와 시각 없는 단계', () => {
  assert.equal(step('1-5').fixed.reason, '입장 시간 예약, 예시');
  assert.equal(step('1-5').directions[0].label, '센소지 → 스카이트리');
  const s6 = step('1-6');
  assert.equal(s6.time, null);
  assert.equal(s6.timing.exact, false);
  assert.equal(step('2-3').fixed.reason, '예매한 열차, 예시');
  assert.equal(step('2-3').judgeCoord, null);
  assert.equal(step('2-2').kind, '이동 + 체류');
});

test('체류 범위에 설명이 붙어 있어도 "반경 Nm"을 읽는다', () => {
  const t = broken('- 체류 범위: 반경 500m', '- 체류 범위: 공원 입구에서 반경 700m (넓어요)');
  assert.deepEqual(t.errors, []);
  assert.equal(t.days[0].steps[0].stayRange, 700);
});

test('좌표가 한 줄뿐이면 이름이 붙어 있어도 도착 판정 좌표다', () => {
  const t = broken('- 좌표: 35.714019, 139.773929 (OpenStreetMap)\n- 도착 반경: 80m', '- 좌표 (분수대): 35.714019, 139.773929 (OpenStreetMap)\n- 도착 반경: 80m');
  assert.deepEqual(t.errors, []);
  assert.equal(t.days[0].steps[0].judgeCoord.name, '분수대');
});

test('장소가 없는 체류 단계는 단계 제목을 장소 이름으로 쓴다', () => {
  const t = broken('- 장소: 우에노 공원 (上野恩賜公園)\n', '');
  assert.deepEqual(t.errors, []);
  assert.equal(t.days[0].steps[0].place, '우에노 공원 산책');
});

test('줄바꿈이 CRLF이고 BOM이 있어도 같은 결과', () => {
  const t = parseTrip('﻿' + SAMPLE.replace(/\n/g, '\r\n'));
  assert.deepEqual(t.errors, []);
  assert.equal(t.days[0].steps.length, 6);
});

test('모르는 키는 오류가 아니라 경고: 그 줄과 하위 목록만 건너뛰고 나머지는 읽는다 (2026-12-16)', () => {
  const line = lineOf('- 할 일: 산책');
  const typo = broken('- 할 일: 산책', '- 할일: 산책');
  assert.deepEqual(typo.errors, []);
  assert.equal(typo.warnings.length, 1);
  assert.equal(typo.warnings[0].line, line);
  assert.match(typo.warnings[0].message, /알 수 없는 키 "할일"/);
  assert.equal(typo.days[0].steps[0].todo, null);
  assert.equal(typo.days[0].steps[0].stayRange, 500);
  assert.equal(typo.days.flatMap((d) => d.steps).length, 9);

  const future = broken('- 할 일: 산책', '- 할 일: 산책\n- 새 안내 (예시): 값\n  - 하위 줄 1\n  - 하위 줄 2\n- 승강장: 3번');
  assert.deepEqual(future.errors, []);
  assert.deepEqual(future.warnings.map((w) => w.line), [line + 1, line + 4]);
  assert.match(future.warnings[0].message, /"새 안내"/);
  assert.match(future.warnings[1].message, /"승강장"/);
  assert.equal(future.days[0].steps[0].todo, '산책');
  assert.deepEqual(future.days[0].steps[0].guide, sample.days[0].steps[0].guide); // 하위 줄이 다른 목록에 섞이지 않음

  // 아는 키의 형식 오류는 지금처럼 오류다
  const both = broken('- 할 일: 산책', '- 할일: 산책\n- 종류: 구경');
  assert.equal(both.warnings.length, 1);
  assert.ok(both.errors.some((e) => e.line === line + 1 && e.message.includes('종류는')));
});

// 형식 오류: [설명, 찾을 글, 바꿀 글, 오류가 나야 하는 줄의 글(null이면 찾을 글의 줄), 메시지에 들어갈 글]
const ERROR_CASES = [
  ['형식 버전이 다름', '형식: tour-guide 진행용 파일 v0', '형식: tour-guide 진행용 파일 v9', null, 'v0'],
  ['날짜 제목 형식', '# 2일차 · 2030-01-02 (수) 도쿄역에서 출발', '# 2일차 2030-01-02 도쿄역에서 출발', null, '날짜 제목'],
  ['요일이 날짜와 다름', '# 2일차 · 2030-01-02 (수)', '# 2일차 · 2030-01-02 (목)', null, '수요일'],
  ['없는 날짜', '# 2일차 · 2030-01-02 (수)', '# 2일차 · 2030-02-30 (수)', null, '올바른 날짜'],
  ['종류 값', '- 종류: 이동 + 체류', '- 종류: 구경', null, '종류는'],
  ['시각 값', '- 시각: 정확 (입장 시간 예약 기준)', '- 시각: 1시 반', null, '"정확" 또는 "대략"'],
  ['마감 형식', '- 마감: 17:00 (본당, 예시)', '- 마감: 오후 5시', null, '마감은'],
  ['좌표 형식', '- 좌표: 35.710054, 139.810714 (OpenStreetMap)', '- 좌표: 35.710054 139.810714', null, '좌표는'],
  ['위도 범위', '- 좌표: 35.710054, 139.810714 (OpenStreetMap)', '- 좌표: 135.710054, 139.810714 (OpenStreetMap)', null, '좌표는'],
  ['도착 반경 단위', '- 도착 반경: 120m\n- 체류 범위: 반경 250m', '- 도착 반경: 120\n- 체류 범위: 반경 250m', null, '미터'],
  ['사진 형식', '- 사진: https://upload', '- 사진: http://upload', null, '사진은'],
  ['구글맵 검색에 주소', '- 구글맵 검색: 浅草寺', '- 구글맵 검색: https://maps.google.com/?q=浅草寺', null, '검색어를 적습니다'],
  ['구글맵 검색이 비어 있음', '- 구글맵 검색: 浅草寺', '- 구글맵 검색:', null, '검색어를 적어야'],
  ['단계 시각 순서', '## 13:30 스카이트리 전망대', '## 11:30 스카이트리 전망대', null, '앞 단계'],
  ['목록 형식이 아닌 줄', '- 할 일: 산책', '할 일: 산책', null, '목록 형식'],
  ['종류 빠짐', '- 종류: 식사\n', '', '## 12:00 점심', '"종류"가 없습니다'],
  ['좌표가 있는데 도착 반경 빠짐', '- 도착 반경: 80m\n- 체류 범위: 반경 500m', '- 체류 범위: 반경 500m', '## 09:00', '도착 반경'],
  ['시각 없는 단계에 정확', '- 시각: 대략 (전망대 관람 후)', '- 시각: 정확', '## 숙소로 돌아가기', '대략'],
  ['체류 범위에 반경이 두 번', '- 체류 범위: 반경 500m', '- 체류 범위: 반경 500m 또는 반경 700m', null, '체류 범위는'],
  ['도착 판정 좌표 없이 여러 좌표', '- 좌표 (도착 판정: 가미나리몬)', '- 좌표 (가미나리몬)', null, '도착 판정'],
];

for (const [name, find, replace, at, message] of ERROR_CASES) {
  test(`형식 오류: ${name}`, () => {
    const t = broken(find, replace);
    const line = lineOf(at ?? find);
    assert.ok(t.errors.length > 0, '오류가 나야 합니다');
    const hit = t.errors.find((e) => e.line === line);
    assert.ok(hit, `${line}번째 줄 오류가 있어야 합니다. 실제: ${JSON.stringify(t.errors)}`);
    assert.ok(hit.message.includes(message), `메시지에 "${message}"가 있어야 합니다. 실제: ${hit.message}`);
  });
}

test('형식 오류: 머리말이 없음', () => {
  const t = parseTrip(SAMPLE.slice(SAMPLE.indexOf('# 여행 공통 정보')));
  assert.equal(t.errors[0].line, 1);
  assert.match(t.errors[0].message, /머리말/);
});

test('형식 오류: 숙소 좌표가 없음', () => {
  const t = broken('- 좌표: 35.714019, 139.773929 (OpenStreetMap, 예시로 우에노 공원 좌표를 씀)', '- 위치: 우에노');
  assert.ok(t.errors.some((e) => e.message.includes('숙소')));
});

test('형식 오류: 빈 파일', () => {
  const t = parseTrip('');
  assert.ok(t.errors.length >= 1);
});

test('예약 일정: 날짜·시각·날짜 미정을 읽고, 틀린 형식과 없는 날짜는 오류', () => {
  assert.equal(sample.bookings.length, 6);
  assert.deepEqual(sample.bookings[1], { date: '2029-12-29', time: '10:00', text: '점심 식당 예약 (가게 예약 화면)', line: sample.bookings[1].line });
  assert.equal(sample.bookings[0].time, null);
  assert.equal(sample.bookings[5].date, null);
  assert.match(broken('- 2029-12-01: 스카이트리', '- 12/1: 스카이트리').errors[0].message, /예약 일정은/);
  assert.match(broken('- 2029-12-01: 스카이트리', '- 2029-02-30: 스카이트리').errors[0].message, /없는 날짜/);
  assert.match(broken('- 2029-12-29 10:00:', '- 2029-12-29 25:00:').errors[0].message, /시각/);
});

test('역 번호: 탐·갈아탐·내림을 읽고, 틀린 형식은 오류 (2026-12-15)', () => {
  const s = sample.days[0].steps.find((x) => x.title === '우에노 → 아사쿠사');
  assert.deepEqual(s.stations, [
    { role: '탐', stops: [{ line: 'G', number: '16', color: '#ff9500', name: '우에노 (上野)' }] },
    { role: '내림', stops: [{ line: 'G', number: '19', color: '#ff9500', name: '아사쿠사 (浅草)' }] },
  ]);
  const t = broken('- 역 (내림): G19 #ff9500 아사쿠사 (浅草)', '- 역 (갈아탐): JY05 #9acd32 우에노 → G16 #FF9500 우에노 (上野)\n- 역 (내림): G19 #ff9500 아사쿠사 (浅草)');
  assert.deepEqual(t.errors, []);
  const moved = t.days[0].steps.find((x) => x.title === '우에노 → 아사쿠사');
  assert.deepEqual(moved.stations[1].stops.map((x) => `${x.line}${x.number} ${x.color}`), ['JY05 #9acd32', 'G16 #ff9500']);
  const line = '- 역 (내림): G19 #ff9500 아사쿠사 (浅草)';
  assert.match(broken(line, '- 역 (도착): G19 #ff9500 아사쿠사').errors[0].message, /탐.*갈아탐.*내림/);
  assert.match(broken(line, '- 역 (내림): G19 아사쿠사').errors[0].message, /색/);
  assert.match(broken(line, '- 역 (내림): G9 #ff9500 아사쿠사').errors[0].message, /두 자리/);
  assert.match(broken(line, '- 역 (내림): G19 red 아사쿠사').errors[0].message, /#6자리/);
  assert.deepEqual(broken(line, '- 역 (갈아탐): OH57 #f04a00 고라 (強羅)').errors, []); // 같은 번호면 하나만
  assert.match(broken(line, '- 역 (갈아탐): G16 #ff9500 우에노 → G19 #ff9500 아사쿠사 → TS01 #0f6cc3 아사쿠사').errors[0].message, /→/);
  assert.match(broken(line, '- 역: G19 #ff9500 아사쿠사').errors[0].message, /탐/);
});

test('개찰구·출구: 안내판 글자와 한국어 설명을 순서대로 읽고, 틀린 형식은 오류 (2026-12-16)', () => {
  const s = sample.days[0].steps.find((x) => x.title === '우에노 → 아사쿠사');
  assert.deepEqual(s.signs, [
    { kind: '개찰구', role: '나감', text: '雷門方面改札', note: '가미나리몬 쪽 개찰구 (예시)' },
    { kind: '출구', role: '출구', text: '1番出口', note: '1번 출구 (예시)' },
  ]);
  const line = '- 출구: 1番出口 | 1번 출구 (예시)';
  const t = broken(line, '- 개찰구 (갈아탐): 南口JR線連絡口\n- 개찰구 (들어감): 小田急 南口改札口 | 오다큐 남쪽 개찰구\n- 출구: 東口');
  assert.deepEqual(t.errors, []);
  const moved = t.days[0].steps.find((x) => x.title === '우에노 → 아사쿠사');
  assert.deepEqual(moved.signs.map((g) => [g.role, g.text, g.note]),
    [['나감', '雷門方面改札', '가미나리몬 쪽 개찰구 (예시)'], ['갈아탐', '南口JR線連絡口', null], ['들어감', '小田急 南口改札口', '오다큐 남쪽 개찰구'], ['출구', '東口', null]]);
  assert.match(broken(line, '- 개찰구: 南改札').errors[0].message, /들어감.*나감.*갈아탐/);
  assert.match(broken(line, '- 개찰구 (도착): 南改札').errors[0].message, /들어감/);
  assert.match(broken(line, '- 출구 (나감): 東口').errors[0].message, /괄호 없이/);
  assert.match(broken(line, '- 출구: | 동쪽 출구').errors[0].message, /안내판 글자/);
  assert.match(broken(line, '- 출구: 東口 |').errors[0].message, /\|/);
  assert.match(broken(line, '- 출구: 東口 | 동쪽 | 숙소 쪽').errors[0].message, /한 번/);
  assert.match(broken(line, '- 출구:').errors[0].message, /안내판 글자/);
});

// 걷기 여행 (2026-12-16): 머리말 "모드: 걷기"일 때만 걷기 키를 읽는다. 모드가 없으면 같은 줄이 지금처럼 날짜 메모·건너뛴 줄이 된다.
test('걷기 키는 "모드: 걷기"일 때만 읽고, 일반 여행 파일은 지금과 같다', () => {
  const add = (text) => text
    .replace('- 요약: 우에노 공원', '- GPX: day1.gpx\n- 걷는 속도: 3.3~3.6 km/h\n- 걷지 않는 구간: 4km~5.5km (버스)\n- 요약: 우에노 공원')
    .replace('- 도착 반경: 80m\n', '- 도착 반경: 80m\n- 도착 한계: 9:30 (배 시각)\n- 못 맞추면: 다음 배를 타요\n- 트랙 거리: 2.5km\n');
  const walk = parseTrip(add(SAMPLE.replace('시간대: Asia/Tokyo\n', '시간대: Asia/Tokyo\n모드: 걷기\n')));
  assert.deepEqual(walk.errors, []);
  assert.deepEqual(walk.warnings, []);
  assert.deepEqual(walk.days[0].walk, { gpx: 'day1.gpx', speed: { slow: 3.3, fast: 3.6 }, gaps: [{ from: 4000, to: 5500, label: '버스' }], line: walk.days[0].walk.line });
  assert.deepEqual(walk.days[0].steps[0].walk, { limit: { time: '09:30', label: '배 시각' }, fallback: '다음 배를 타요', trackKm: 2.5 });
  assert.deepEqual(walk.days[0].notes, sample.days[0].notes);

  const general = parseTrip(add(SAMPLE));
  assert.deepEqual(general.errors, []);
  assert.equal(general.days[0].walk, undefined);
  assert.equal(general.days[0].steps[0].walk, undefined);
  assert.deepEqual(general.days[0].notes.slice(0, 3), ['GPX: day1.gpx', '걷는 속도: 3.3~3.6 km/h', '걷지 않는 구간: 4km~5.5km (버스)']);
  assert.deepEqual(general.warnings.map((w) => w.message.match(/"(.+?)"/)[1]), ['도착 한계', '못 맞추면', '트랙 거리']);

  assert.match(parseTrip(SAMPLE.replace('시간대: Asia/Tokyo\n', '시간대: Asia/Tokyo\n모드: 산책\n')).errors[0].message, /모드는/);
  const noSpeed = parseTrip(SAMPLE.replace('시간대: Asia/Tokyo\n', '시간대: Asia/Tokyo\n모드: 걷기\n').replace('- 요약: 우에노 공원', '- GPX: day1.gpx\n- 요약: 우에노 공원'));
  assert.match(noSpeed.errors[0].message, /"걷는 속도"가 없습니다/);
});

// 도착 시각 (2026-12-29 덕주 결정: 승차권에 언제 내리는지 없었다). 일반·걷기 여행 모두에서 읽는다.
test('도착 시각: 이동 단계의 출발 시각 뒤만 읽고, 어림이면 "경"을 남긴다', () => {
  const trip = (line, head = '## 13:35 가 → 나', kind = '이동') => parseTrip(SAMPLE.replace(/^## (\d\d:\d\d) .*→.*\n([\s\S]*?)- 종류: 이동\n/m, `${head}\n$2- 종류: ${kind}\n${line}\n`));
  const step = (t) => t.days.flatMap((d) => d.steps).find((s) => s.title === '가 → 나');
  assert.deepEqual(step(trip('- 도착 시각: 14:02')).arrive, { time: '14:02', about: false });
  assert.deepEqual(step(trip('- 도착 시각: 14:02경 (갈아타는 시각 포함)')).arrive, { time: '14:02', about: true });
  assert.match(trip('- 도착 시각: 두 시').errors[0].message, /"HH:MM" 또는 "HH:MM경"/);
  assert.match(trip('- 도착 시각: 13:35').errors[0].message, /시각보다 뒤/);
  assert.equal(step(parseTrip(SAMPLE.replace(/^## (\d\d:\d\d) .*→.*$/m, '## 13:35 가 → 나'))).arrive, null);
});

// 탈것 (2026-12-16 덕주 요청: 일정 탭 아이콘이 모든 이동 단계에서 전철이었다). 일반·걷기 여행 모두에서 읽는다.
test('탈것: 타는 순서대로 읽고, 모르는 값과 이동이 아닌 단계는 오류', () => {
  assert.deepEqual(step('1-2').modes, ['걷기', '전철']);
  assert.deepEqual(step('1-6').modes, ['전철']);
  assert.deepEqual(step('2-1').modes, []); // 없으면 빈 목록 (이동 단계는 전철 아이콘 그대로)
  const line = '- 탈것: 걷기, 전철';
  assert.match(broken(line, '- 탈것: 걷기, 지하철').errors[0].message, /탈것은 걷기, 전철, 버스, 배, 로프웨이, 케이블카, 비행기, 자동차, 택시/);
  assert.deepEqual(parseTrip(SAMPLE.replace(line, '- 탈것: 자동차, 걷기, 택시')).days[0].steps[1].modes, ['자동차', '걷기', '택시']);
  assert.match(broken(line, '- 탈것:').errors[0].message, /탈것은/);
  assert.equal(broken(line, '- 탈것: 걷기, 전철').errors.length, 0);
  const stay = broken('- 종류: 체류\n- 시각: 정확 (입장', '- 종류: 체류\n- 탈것: 걷기\n- 시각: 정확 (입장');
  assert.match(stay.errors[0].message, /이동 단계가 아니라/);
  const walk = parseTrip(SAMPLE.replace('시간대: Asia/Tokyo\n', '시간대: Asia/Tokyo\n모드: 걷기\n'));
  assert.deepEqual(walk.errors, []);
  assert.deepEqual(walk.days[0].steps[1].modes, ['걷기', '전철']);
});

test('식단·간식·식당 예약: 음식, 그림, 가게를 읽고, 틀린 형식은 오류 (2026-12-24)', () => {
  assert.deepEqual(step('1-4').meal, { slot: null, name: '덮밥 (예시)', picture: '백반', place: '아사쿠사 근처' });
  assert.deepEqual(step('1-4').reservation, { done: false, note: '12/29' });
  assert.deepEqual(step('1-3').snacks, [{ name: '인형 과자 (예시)', picture: '과자' }]);
  const LINE = '- 식단: 덮밥 (예시) | 백반 | 아사쿠사 근처';
  const meal = (text) => { const t = broken(LINE, text); return { t, m: t.days[0].steps[3].meal }; };
  assert.deepEqual(meal('- 식단 (저녁): 국수').m, { slot: '저녁', name: '국수', picture: null, place: null });
  for (const bad of ['- 식단: ', '- 식단: 국수 | ', '- 식단: 국수 | 소바 | 가게 | 더', '- 식단 (새벽): 국수']) {
    const { t } = meal(bad);
    assert.equal(t.errors.length, 1, bad);
    assert.equal(t.errors[0].line, lineOf(LINE), bad);
  }
  const unknown = meal('- 식단: 국수 | 없는그림').t; // 모르는 그림은 경고만
  assert.equal(unknown.errors.length, 0);
  assert.match(unknown.warnings[0].message, /없는그림/);
  const BOOK = '- 식당 예약: 전 (12/29)';
  assert.deepEqual(broken(BOOK, '- 식당 예약: 완료').days[0].steps[3].reservation, { done: true, note: null });
  assert.equal(broken(BOOK, '- 식당 예약: 했음').errors.length, 1);
  assert.equal(broken('- 간식: 인형 과자 (예시) | 과자', '- 간식 (점심): 과자').errors.length, 1);
});

test('상어의 한마디와 도장: 말·표정, 이름·그림을 읽고 모르는 이름은 경고, 틀린 모양은 오류 (2026-12-24)', () => {
  const sample = readFileSync(new URL('../examples/sample-trip.md', import.meta.url), 'utf8');
  const LINE = '- 도장: 아사쿠사 (예시) | 등롱';
  const find = (t) => t.days[0].steps.find((x) => x.stamp);
  const ok = parseTrip(sample);
  assert.deepEqual(find(ok).stamp, { name: '아사쿠사 (예시)', picture: '등롱' });
  assert.deepEqual(find(ok).sharkLine, { text: '큰 등 앞에서 한 장! (예시)', face: '신남' });
  assert.deepEqual(find(parseTrip(sample.replace(LINE, '- 도장: 아사쿠사'))).stamp, { name: '아사쿠사', picture: null });
  assert.match(parseTrip(sample.replace(LINE, '- 도장: 아사쿠사 | 공룡')).warnings.at(-1).message, /공룡/);
  for (const bad of ['- 도장: 가 | 나 | 다', '- 도장: | 등롱', '- 도장 (아침): 가', '- 도장:']) assert.equal(parseTrip(sample.replace(LINE, bad)).errors.length, 1, bad);
});
