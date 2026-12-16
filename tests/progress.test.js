// 시각 계산과 점검 모드 계산 시험
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { localParts, zonedEpoch, daysBetween } from '../js/progress.js';
import { nowMs, setClock, fastForward, simulatedLocation } from '../js/inspect.js';
import { distanceMeters } from '../js/geo.js';
import { readFileSync } from 'node:fs';
import { parseTrip } from '../js/trip-format.js';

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

test('다가오는 예약: 지난 것은 빼고 날짜·시각 순서', async () => {
  const { upcomingBookings } = await import('../js/screen-home.js');
  const list = upcomingBookings(trip.bookings, { date: '2029-12-30', time: '21:00' });
  assert.deepEqual(list.map((b) => `${b.date} ${b.time}`), ['2029-12-31 null', '2029-12-31 18:00']);
});

test('"지도에서 보기" 맞출 점: 고른 단계가 가운데, 앞·뒤 단계와 그 반대쪽 점 (2026-12-14)', async () => {
  const { stepFit } = await import('../js/screen-map.js');
  const day = trip.days[0];
  const sky = day.steps.find((s) => s.title.includes('스카이트리'));
  const pts = stepFit(day, sky);
  const c = sky.judgeCoord;
  assert.deepEqual(pts[0], { lat: c.lat, lng: c.lng });
  // 앞 단계(아사쿠사 가미나리몬)와 그 반대쪽. 점들의 가운데가 고른 단계 자리
  assert.ok(pts.some((p) => p.lat === 35.711133 && p.lng === 139.796368));
  const mid = (k) => (Math.min(...pts.map((p) => p[k])) + Math.max(...pts.map((p) => p[k]))) / 2;
  assert.ok(Math.abs(mid('lat') - c.lat) < 1e-9 && Math.abs(mid('lng') - c.lng) < 1e-9);
  // 앞·뒤가 모두 없거나 같은 곳이면 고른 단계 한 점 (지도는 확대 16)
  const first = day.steps.find((s) => s.judgeCoord);
  const alone = { steps: [first] };
  assert.equal(stepFit(alone, first).length, 1);
  // 다음 단계가 5km보다 멀면 빼고 앞 단계까지만. 가까우면 넣는다.
  const at = (lat, lng) => ({ judgeCoord: { lat, lng }, coords: [{ lat, lng }] });
  const a = at(35.70, 139.70); const b = at(35.71, 139.70); const near = at(35.72, 139.70); const far = at(35.80, 139.70);
  assert.equal(stepFit({ steps: [a, b, far] }, b).length, 3); // 가운데 + 앞 + 앞의 반대쪽
  assert.equal(stepFit({ steps: [a, b, near] }, b).length, 5);
});
