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
  const { upcomingBookings } = await import('../js/screens.js');
  const list = upcomingBookings(trip.bookings, { date: '2029-12-30', time: '21:00' });
  assert.deepEqual(list.map((b) => `${b.date} ${b.time}`), ['2029-12-31 null', '2029-12-31 18:00']);
});
