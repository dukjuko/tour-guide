// 시각 계산과 점검 모드 계산 시험
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { localParts, zonedEpoch, daysBetween, formatMinutes } from '../js/progress.js';
import { nowMs, setClock, fastForward, simulatedLocation } from '../js/inspect.js';
import { distanceMeters } from '../js/geo.js';
import { readFileSync } from 'node:fs';
import { parseTrip } from '../js/trip-format.js';
import { nearFit, shortPlace } from '../js/screen-map.js';

const trip = parseTrip(readFileSync(new URL('../examples/sample-trip.md', import.meta.url), 'utf8'));

test('진행용 파일 시간대 기준 날짜·시각', () => {
  const ms = Date.parse('2030-01-01T00:30:00Z'); // 도쿄 09:30
  assert.deepEqual(localParts(ms, 'Asia/Tokyo'), { date: '2030-01-01', time: '09:30' });
  assert.deepEqual(localParts(ms, 'Europe/London'), { date: '2030-01-01', time: '00:30' });
  assert.equal(zonedEpoch('2030-01-01', '09:30', 'Asia/Tokyo'), ms);
  assert.equal(zonedEpoch('2030-01-02', '00:00', 'Asia/Tokyo'), Date.parse('2030-01-01T15:00:00Z'));
  assert.equal(daysBetween('2029-12-30', '2030-01-01'), 2);
});

test('점검 모드 시각은 정한 뒤에도 실제 시간처럼 흐르고, 빠르게 보낼 수 있다', () => {
  const i = { enabled: true, clock: null, location: { mode: 'real' } };
  assert.equal(nowMs(i, 1000), 1000);
  setClock(i, 5_000_000, 1000);
  assert.equal(nowMs(i, 61000), 5_060_000);
  fastForward(i, 3_600_000, 61000);
  assert.equal(nowMs(i, 61000), 8_660_000);
  i.enabled = false;
  assert.equal(nowMs(i, 61000), 61000);
});

test('위치 흉내: 단계 판정 좌표에서 북쪽으로 옮긴 거리', () => {
  const i = { enabled: true, clock: null, location: { mode: 'step', stepId: '1-3', north: 55, accuracy: 70 } };
  const p = simulatedLocation(i, trip);
  assert.ok(Math.abs(distanceMeters(trip.days[0].steps[2].judgeCoord, p) - 55) < 0.5);
  assert.equal(p.accuracy, 70);
  i.location.mode = 'denied';
  assert.deepEqual(simulatedLocation(i, trip), { error: 'denied' });
  i.enabled = false;
  assert.equal(simulatedLocation(i, trip), null);
});

test('형식 오류: 알 수 없는 시간대', () => {
  const t = parseTrip(readFileSync(new URL('../examples/sample-trip.md', import.meta.url), 'utf8').replace('시간대: Asia/Tokyo', '시간대: Asia/Tokio'));
  assert.ok(t.errors.some((e) => e.message.includes('시간대')));
});

test('다가오는 예약: 지난 것은 빼고 날짜 순서, 같은 날이면 시각 있는 것 먼저', async () => {
  const { upcomingBookings } = await import('../js/screen-home.js');
  const list = upcomingBookings(trip.bookings, { date: '2029-12-30', time: '21:00' });
  assert.deepEqual(list.map((b) => `${b.date} ${b.time}`), ['2029-12-31 18:00', '2029-12-31 null']);
  const mixed = [{ date: '2030-01-02', time: null }, { date: '2030-01-01', time: null }, { date: '2030-01-02', time: '10:00' }, { date: '2030-01-02', time: '09:00' }];
  assert.deepEqual(upcomingBookings(mixed, { date: '2029-12-30', time: '09:00' }).map((b) => `${b.date} ${b.time}`),
    ['2030-01-01 null', '2030-01-02 09:00', '2030-01-02 10:00', '2030-01-02 null']);
});

test('다가오는 예약: 홈에는 제목과 주소만, 메모가 있으면 알려 준다 (2026-12-24)', async () => {
  const { bookingBrief, bookingMemo } = await import('../js/screen-parts.js');
  assert.deepEqual(bookingBrief('전망대 예매 (열리자마자) · 예약: https://www.example.com/ticket/'),
    { title: '전망대 예매 (열리자마자)', urls: ['https://www.example.com/ticket/'], more: false });
  assert.deepEqual(bookingBrief('전망대 (2일차) · 14일 전부터. 실패하면 다른 곳 · 예약: https://www.example.com/ticket/'),
    { title: '전망대 (2일차)', urls: ['https://www.example.com/ticket/'], more: true });
  // `안내:`는 버튼이 되므로 메모로 치지 않는다 (2026-12-30)
  assert.deepEqual(bookingBrief('열차 예매 (2일차) · 안내: 열차 예매 · 예약: https://www.example.com/ticket/'),
    { title: '열차 예매 (2일차)', urls: ['https://www.example.com/ticket/'], more: false });
  // 예약할 곳이 아닌 비교용 주소는 메모에 남기고, 주소에 설명이 붙은 예약 조각은 메모에서도 보인다 (2026-12-30)
  assert.deepEqual(bookingBrief('열차 (1일차) · 여행사에서 삼 · 공식 표 (비교용): https://www.example.com/a/'),
    { title: '열차 (1일차)', urls: [], more: true });
  assert.equal(bookingMemo('열차 (1일차) · 여행사에서 삼 · 공식 표 (비교용): https://www.example.com/a/'), '여행사에서 삼 · 공식 표 (비교용): https://www.example.com/a/');
  assert.equal(bookingMemo('식당 (1일차) · 금연석 · 예약: https://www.example.com/a/ (가), https://www.example.com/b/ (나)'),
    '금연석 · 예약: https://www.example.com/a/ (가), https://www.example.com/b/ (나)');
  assert.equal(bookingMemo('식당 (1일차) · 금연석 · 예약: https://www.example.com/a/'), '금연석');
  assert.deepEqual(bookingBrief('숙소 무료 취소 마감'), { title: '숙소 무료 취소 마감', urls: [], more: false });
});

test('지도 이동 순서 선: "지도에서 보기"로 고른 단계로 들어오는 선 하나만 강조 (2026-12-16)', async () => {
  const { routeSegments } = await import('../js/screen-map.js');
  const day = trip.days[0]; // 우에노 → (이동) 가미나리몬 → (같은 곳 체류) → 점심(좌표 없음) → 스카이트리 → 숙소로(좌표 없음)
  const marks = (sel) => routeSegments(day, null, day.steps.find((s) => s.id === sel)).map((x) => (x.focus ? 'F' : x.dim ? 'd' : '-'));
  assert.deepEqual(marks(null), ['-', '-']); // 고른 단계가 없으면 강조 없음
  assert.deepEqual(marks('1-2'), ['F', 'd']); // 이동 단계: 출발지 → 도착 좌표
  assert.deepEqual(marks('1-3'), ['F', 'd']); // 앞 단계와 같은 곳: 그 장소로 처음 들어온 선
  assert.deepEqual(marks('1-5'), ['d', 'F']);
  assert.deepEqual(marks('1-1'), ['-', '-']); // 그날 첫 장소: 들어오는 선이 없다
  assert.deepEqual(marks('1-4'), ['-', '-']); // 판정 좌표 없음
  // 지나온 선 흐림은 그대로 계산한다
  assert.deepEqual(routeSegments(day, day.steps[2]).map((x) => x.passed), [true, false]);
});

test('"지도에서 보기" 맞출 점: 고른 단계와 앞·뒤 단계에 딱 맞춤, 반대쪽 점 없음 (2026-12-16)', async () => {
  const { stepFit } = await import('../js/screen-map.js');
  const day = trip.days[0];
  const sky = day.steps.find((s) => s.title.includes('스카이트리'));
  const pts = stepFit(day, sky);
  const c = sky.judgeCoord;
  // 첫 점은 고른 단계, 다음은 앞 단계(아사쿠사 가미나리몬). 다음 단계(숙소로)는 좌표가 없어 빠진다.
  assert.deepEqual(pts, [{ lat: c.lat, lng: c.lng }, { lat: 35.711133, lng: 139.796368 }]);
  // 앞·뒤가 모두 없거나 같은 곳이면 고른 단계 한 점 (지도는 확대 16)
  const first = day.steps.find((s) => s.judgeCoord);
  const alone = { steps: [first] };
  assert.equal(stepFit(alone, first).length, 1);
  // 다음 단계가 5km보다 멀면 빼고 앞 단계까지만. 가까우면 넣는다. 맞출 점 밖에 다른 점(반대쪽 점)을 만들지 않는다.
  const at = (lat, lng) => ({ judgeCoord: { lat, lng }, coords: [{ lat, lng }] });
  const a = at(35.70, 139.70); const b = at(35.71, 139.70); const near = at(35.72, 139.70); const far = at(35.80, 139.70);
  assert.deepEqual(stepFit({ steps: [a, b, far] }, b), [{ lat: 35.71, lng: 139.70 }, { lat: 35.70, lng: 139.70 }]);
  assert.deepEqual(stepFit({ steps: [a, b, near] }, b), [{ lat: 35.71, lng: 139.70 }, { lat: 35.70, lng: 139.70 }, { lat: 35.72, lng: 139.70 }]);
});

// 걷기 여행 계산 (2026-12-16, js/walk.js·walk-track.js). 가짜 트랙: 북쪽으로 곧게 10km.
import { parseGpx, thinPoints, thinTrack, makeTrack, projectOnTrack, pointAt, sunTimes, eleAt, climbBetween } from '../js/walk-track.js';
import { placeFix, actualSpeed, walkInfo, walkedBetween, matchGpxName, trackFitsDay, stepPositions, stepAtTrack, hasSetOff } from '../js/walk.js';

const M_PER_DEG = (6371000 * Math.PI) / 180;
const line = Array.from({ length: 101 }, (_, i) => [35 + (i * 100) / M_PER_DEG, 139]);
const track = makeTrack(line);

test('걷기: GPX 읽기와 점 줄이기, 트랙 위 거리', () => {
  const gpx = `<gpx><trk><trkseg>${line.map(([a, b]) => `<trkpt lat="${a}" lon="${b}"><ele>1</ele></trkpt>`).join('')}</trkseg></trk></gpx>`;
  const g = parseGpx(gpx);
  assert.equal(g.error, null);
  assert.equal(g.points.length, 101);
  assert.equal(thinPoints(g.points, 250).length, 35); // 100m 간격 → 300m마다 + 마지막 점
  assert.match(parseGpx('<html></html>').error, /GPX/);
  assert.ok(Math.abs(track.length - 10000) < 1);
  const p = projectOnTrack(track, { lat: pointAt(track, 3200).lat, lng: 139 + 50 / (M_PER_DEG * Math.cos((35 * Math.PI) / 180)) });
  assert.ok(Math.abs(p.d - 3200) < 1 && Math.abs(p.off - 50) < 1);
  assert.equal(walkedBetween(1000, 6000, [{ from: 4000, to: 5500 }]), 3500);
});

test('걷기: 오차 큰 위치·트랙 밖 위치는 쓰지 않고, 실제 속도는 2km·45분부터', () => {
  const at = (d, accuracy = 10) => ({ ...pointAt(track, d), accuracy });
  assert.deepEqual(placeFix(track, [], at(1000, 80), 0), { ok: false, reason: 'accuracy' });
  assert.equal(placeFix(track, [], { lat: 35.2, lng: 139.5, accuracy: 10 }, 0).reason, 'offTrack');
  assert.ok(Math.abs(placeFix(track, [], at(1000), 0).d - 1000) < 1);
  const h = 3600000;
  assert.equal(actualSpeed([{ t: 0, d: 0 }, { t: 0.5 * h, d: 1900 }]), null);
  assert.equal(actualSpeed([{ t: 0, d: 0 }, { t: 2 * h, d: 6000 }]).kmh, 3);
  // 출발점(첫 위치에서 100m 안)에서 기다린 시간은 걸은 시간으로 세지 않는다 (2026-12-23)
  assert.equal(actualSpeed([{ t: 0, d: 20 }, { t: 0.5 * h, d: 0 }, { t: 2.5 * h, d: 6000 }]).kmh, 3);
  assert.equal(actualSpeed([{ t: 0, d: 20 }, { t: 2 * h, d: 90 }]), null);
  // 한 번 벗어난 뒤의 위치(쉬는 시간, 되돌아온 것)는 출발점으로 보지 않는다
  assert.equal(actualSpeed([{ t: 0, d: 0 }, { t: h, d: 3000 }, { t: 1.5 * h, d: 50 }, { t: 2 * h, d: 6000 }]).kmh, 3);
  // 버스 구간(4~5.5km)을 건넌 시간과 거리는 뺀다
  assert.equal(actualSpeed([{ t: 0, d: 0 }, { t: h, d: 3000 }, { t: 1.5 * h, d: 5600 }, { t: 2.5 * h, d: 8600 }], [{ from: 4000, to: 5500 }]).kmh, 3);
});

test('걷기: GPX 이름이 조금 달라도 맞추고, 글자가 바뀐 이름은 맞추지 않음', () => {
  const names = ['코스-D1-기본-가~나.gpx', '코스-D2-기본-나~다.gpx'];
  assert.deepEqual(matchGpxName('코스-D1-기본-가~나.gpx', names), { name: names[0], how: 'exact' });
  for (const n of ['코스-D1-기본-가~나 (1).gpx', '코스-D1-기본-가_나.GPX', '코스-D1-기본-가~나.gpx'.normalize('NFD')]) {
    assert.deepEqual(matchGpxName(n, names), { name: names[0], how: 'same' });
  }
  assert.deepEqual(matchGpxName('코스-D1-기본-가~나-수정.gpx', names), { name: names[0], how: 'similar' });
  assert.equal(matchGpxName('코스-D1-선택-가~나.gpx', names).how, 'none'); // 기본 → 선택
  assert.equal(matchGpxName('day1.gpx', ['day10.gpx']).how, 'none'); // 짧은 이름은 품는지 보지 않음
  assert.equal(matchGpxName('코스-D1-기본.gpx', ['코스-D1-기본-가.gpx', '코스-D1-기본-나.gpx']).how, 'ambiguous');
  // 비슷한 이름은 트랙이 그날 판정 좌표의 절반 넘게를 300m 안으로 지나야 쓴다
  const day = (coords) => ({ steps: coords.map((c) => ({ judgeCoord: c })) });
  const on = (d) => pointAt(track, d);
  const off = { lat: 36, lng: 140 };
  assert.equal(trackFitsDay(day([on(1000), on(5000), off]), track), true);
  assert.equal(trackFitsDay(day([on(1000), off]), track), false);
  assert.equal(trackFitsDay(day([]), track), true);
});

test('걷기: 도착 한계 판정과 해 지는 시각', () => {
  const tz = 'Asia/Tokyo';
  const day = {
    date: '2030-01-01', walk: { gpx: 'a.gpx', speed: { slow: 3, fast: 4 }, gaps: [] },
    steps: [{ id: '1-1', title: '배', walk: { trackKm: 6, limit: { time: '12:00', label: '배' } } }],
  };
  const at = (time) => zonedEpoch('2030-01-01', time, tz);
  const info = (time, fixes) => walkInfo({ day, track, fixes, last: null, now: at(time), tz });
  assert.equal(info('09:00', []).limit.status, 'ok'); // 6km, 느리면 2시간 → 11:00
  assert.equal(info('09:00', []).limit.leaveBy, at('10:00'));
  assert.equal(info('10:15', []).limit.status, 'tight'); // 빠르면 11:45, 느리면 12:15
  assert.equal(info('10:45', []).limit.status, 'miss');
  assert.equal(info('12:01', []).limit.status, 'passed');
  assert.equal(info('11:00', [{ t: at('10:00'), d: 3000 }]).limit.remaining, 3000);
  // 위치 기록이 없거나 30분 넘었으면 판정하지 않고, 아직 지나지 않은 다음 한계의 시각만 준다 (2026-12-29)
  assert.equal(info('09:00', []).fresh, false);
  assert.equal(info('09:00', []).limitByTime.time, '12:00');
  assert.equal(info('12:01', []).limitByTime, null);
  assert.equal(info('10:30', [{ t: at('10:00'), d: 3000 }]).fresh, true);
  assert.equal(info('10:31', [{ t: at('10:00'), d: 3000 }]).fresh, false);
  assert.deepEqual(walkInfo({ day, track: null, fixes: [], last: null, now: at('09:00'), tz }), { day, missing: 'a.gpx' });
  // 해 지는 시각: 도쿄 근처(35°N 139°E) 1월 1일 일몰은 16시 30분대
  const sunset = localParts(sunTimes('2030-01-01', 35, 139).sunset, tz).time;
  assert.ok(sunset >= '16:30' && sunset < '16:45', sunset);
});

// 위치로 지금 단계 고르기 (docs/plan.md "걷기 여행 모드", 2026-12-16 정합성 검토에서 시험이 없어 더함)
test('걷기: 트랙 위 위치로 지금 단계를 고르고, 시각이 트랙 끝 단계를 지나면 시각을 따른다', () => {
  const step = (id, extra) => ({ id, title: id, stayRange: null, arrivalRadius: null, judgeCoord: null, walk: null, ...extra });
  const steps = [
    step('1-1'), // 버스 (트랙 위 위치 없음)
    step('1-2', { judgeCoord: pointAt(track, 2000), arrivalRadius: 100 }),
    step('1-3', { walk: { trackKm: 6 } }), // 트랙 거리 키
    step('1-4', { judgeCoord: { lat: 36, lng: 140 }, arrivalRadius: 50 }), // 트랙에서 300m보다 멂
    step('1-5', { judgeCoord: pointAt(track, 9000), stayRange: 200, arrivalRadius: 50 }),
    step('1-6'), // 복귀 버스
  ];
  const day = { steps };
  const pos = stepPositions(day, track);
  assert.deepEqual([...pos.keys()], ['1-2', '1-3', '1-5']);
  assert.ok(Math.abs(pos.get('1-2') - 2000) < 1 && pos.get('1-3') === 6000 && Math.abs(pos.get('1-5') - 9000) < 1);
  const pick = (at, timeCurrent = null) => stepAtTrack(day, pos, at, timeCurrent)?.id ?? null;
  assert.equal(pick(500), '1-2'); // 첫 도착 지점 전: 그 단계로 가는 중
  assert.equal(pick(2050), '1-2'); // 도착 지점에서 판정 범위(100m) 안이면 머문다
  assert.equal(pick(2150), '1-3'); // 지나면 다음 단계
  assert.equal(pick(8850), '1-5'); // 체류 범위 200m 안
  assert.equal(pick(9500), '1-5'); // 마지막 단계를 지나도 마지막 단계
  assert.equal(pick(5000, steps[0]), '1-3'); // 시각은 버스지만 위치로 고른다
  assert.equal(pick(9500, steps[5]), null); // 시각이 복귀 버스(트랙 위 마지막 단계보다 뒤)면 시각을 따른다
  assert.equal(stepAtTrack({ steps: [step('2-1')] }, new Map(), 100, null), null); // 트랙 위 단계가 없으면 시각
});

test('남은 시간 글: 시간·분, 음수는 절댓값 (2026-12-16 정합성 검토)', () => {
  assert.equal(formatMinutes(375), '6시간 15분');
  assert.equal(formatMinutes(50), '50분');
  assert.equal(formatMinutes(120), '2시간');
  assert.equal(formatMinutes(0), '0분');
  assert.equal(formatMinutes(-65), '1시간 5분');
  assert.equal(formatMinutes(44.6), '45분');
});

test('걷기: GPX 고도를 점과 함께 읽고 줄이며, 하나라도 없으면 쓰지 않음 (2026-12-22)', () => {
  const gpx = (ele) => `<gpx><wpt lat="35" lon="139"><ele>999</ele></wpt><trk><trkseg>${line.map(([a, b], i) => `<trkpt lat="${a}" lon="${b}">${ele(i)}</trkpt>`).join('')}</trkseg></trk></gpx>`;
  const g = parseGpx(gpx((i) => `<ele>${i * 2}.4</ele><time>x</time>`));
  assert.equal(g.ele.length, g.points.length);
  assert.equal(g.ele[100], 200.4);
  const thin = thinTrack(g.points, g.ele, 250);
  assert.equal(thin.ele.length, thin.points.length);
  assert.deepEqual([thin.ele[1], thin.ele.at(-1)], [6, 200]); // 300m 지점과 마지막 점
  assert.equal(parseGpx(gpx((i) => (i === 50 ? '' : '<ele>1</ele>'))).ele, null);
  assert.equal(parseGpx('<gpx><trk><trkseg><trkpt lat="35" lon="139"/><trkpt lat="35.1" lon="139"/></trkseg></trk></gpx>').ele, null);
  assert.equal(makeTrack(line).ele, null);
  assert.equal(climbBetween(makeTrack(line), 0, 100), null);
});

test('걷기: 남은 오르막·내리막은 5m보다 작은 떨림과 걷지 않는 구간을 빼고 더함 (2026-12-22)', () => {
  // 0~5km 0→500m 오르고, 5~10km 500→0m 내려간다. 점마다 2m씩 떨린다
  const ele = line.map((_, i) => (i <= 50 ? i * 10 : (100 - i) * 10) + (i % 2 ? 2 : 0));
  const hill = makeTrack(line, ele);
  assert.ok(Math.abs(eleAt(hill, 2000) - 200) < 1);
  const all = climbBetween(hill, 0, hill.length);
  assert.ok(Math.abs(all.up - 500) <= 5 && Math.abs(all.down - 500) <= 5);
  const part = climbBetween(hill, 3000, hill.length, [{ from: 4000, to: 6000 }]);
  assert.ok(Math.abs(part.up - 100) <= 5 && Math.abs(part.down - 400) <= 5);
  assert.deepEqual(climbBetween(makeTrack(line, line.map((_, i) => (i % 2 ? 3 : 0))), 0, 10000), { up: 0, down: 0 });
});

test('지도 이름표의 짧은 이름과 "가까이" 범위 (2026-12-30)', () => {
  for (const [title, name] of [['점심: 가나 식당 (仮名)', '가나 식당'], ['가역 → 나역 → 다역', '다역'], ['숙소로 (가역 → 나역)', '숙소로'], ['가나 공원, 호숫가', '가나 공원'], ['가나다 전망대: 산책, 사진', '가나다 전망대'], ['가나다라마바사아자차카타파하', '가나다라마바사아자차카타…']]) assert.equal(shortPlace(title), name);
  const at = (id, lat) => ({ id, judgeCoord: { lat, lng: 139 }, coords: [{ lat, lng: 139 }] });
  const [a, b, c, far] = [at('a', 35), at('b', 35.01), at('c', 35.02), at('far', 36)];
  const lats = (list) => list.map((p) => p.lat);
  assert.deepEqual(lats(nearFit([a, b, c], b)), [35.01, 35.02]); // 지금과 다음
  assert.deepEqual(lats(nearFit([a, b, c], b, { withPrev: true })), [35.01, 35.02, 35]); // 골라 볼 때는 앞 장소도
  assert.deepEqual(lats(nearFit([a, far], a, { me: { lat: 35.001, lng: 139 } })), [35, 35.001]); // 먼 다음 장소는 빼고 가까운 내 위치는 넣는다
  assert.deepEqual(lats(nearFit([a, b], a, { me: { lat: 37, lng: 127 } })), [35, 35.01]);
});

test('걷기: 지금 구간의 시작에서 100m 넘게 가야 걷기 시작한 것으로 본다 (2026-12-31)', () => {
  const day = { steps: [{ id: 'a' }, { id: 'lunch' }, { id: 'b' }, { id: 'c' }] };
  const positions = new Map([['a', 0], ['b', 3000], ['c', 8000]]); // lunch는 트랙 위 위치가 없다
  const at = (id, d, pos = { t: 0, d }) => hasSetOff(day, day.steps.find((s) => s.id === id), positions, { pos, at: d });
  assert.equal(at('b', 0, null), false); // 위치 기록이 없으면 모른다
  assert.equal(at('b', 100), false);
  assert.equal(at('b', 101), true);
  assert.equal(at('c', 3050), false); // 앞 구간을 걸었어도 이 구간은 아직이다
  assert.equal(at('c', 3200), true);
});
