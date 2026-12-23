// 드라이브 받아 오기: 언제 여행 목록을 다시 확인하는지 (js/remote.js checkDue)
import test from 'node:test';
import assert from 'node:assert/strict';
import { checkDue, newerTrip, gpxStamp, fetchTrips, relatedGpx, CHECK_EVERY_MS, OPEN_CHECK_MS } from '../js/remote.js';

const link = { url: 'https://script.google.com/macros/s/x/exec', key: 'k' };
const at = Date.parse('2026-12-18T09:00:00Z');
const remote = { checkedAt: new Date(at).toISOString() };
const min = 60 * 1000;

test('checkDue: 연결이 없으면 확인하지 않는다', () => {
  assert.equal(checkDue(null, remote, at + 60 * min), false);
});

test('checkDue: 확인한 적이 없으면 확인한다', () => {
  assert.equal(checkDue(link, null, at), true);
  assert.equal(checkDue(link, {}, at), true);
});

test('checkDue: 열어 둔 동안은 30분, 앱을 열 때는 5분이 지나야 확인한다 (2026-12-17)', () => {
  assert.equal(CHECK_EVERY_MS, 30 * min);
  assert.equal(OPEN_CHECK_MS, 5 * min);
  assert.equal(checkDue(link, remote, at + 29 * min), false);
  assert.equal(checkDue(link, remote, at + 30 * min), true);
  assert.equal(checkDue(link, remote, at + 4 * min, OPEN_CHECK_MS), false);
  assert.equal(checkDue(link, remote, at + 5 * min, OPEN_CHECK_MS), true);
});

test('checkDue: 마지막 확인 시각이 지금보다 뒤면(폰 시계가 바뀜) 확인한다', () => {
  assert.equal(checkDue(link, remote, at - min, OPEN_CHECK_MS), true);
});

test('newerTrip: 받지 못한 GPX가 있으면 다시 받을 수 있다 (2026-12-22)', () => {
  const trip = { id: 'F/산', title: '산', file: { id: 'm', name: 'm.md', updated: 'u1' }, gpx: [{ id: 'a', name: 'day-one.gpx', updated: '1' }, { id: 'b', name: 'day-two.gpx', updated: '1' }] };
  const names = ['day-one.gpx', 'day-two.gpx'];
  const follow = (gpx) => ({ trips: [trip], follow: { tripId: trip.id, title: trip.title, fileId: 'm', name: 'm.md', updated: 'u1', gpx, gpxNames: names } });
  assert.equal(newerTrip(follow(gpxStamp(trip, names))), null); // 모두 받음
  assert.equal(newerTrip(follow({ a: '1' }))?.why, 'gpx'); // b를 받지 못함
  assert.equal(newerTrip(follow({ a: '1', b: '0' }))?.why, 'gpx'); // b가 바뀜
});

test('fetchTrips: "가민"으로 시작하는 GPX는 없는 파일로 본다', async () => {
  const g = (name) => ({ id: name, name, updated: '1' });
  const trips = [
    { id: 'F/산', title: '산', file: { id: 'm' }, gpx: [g('day-one-기본.gpx'), g('day-one-선택.gpx'), g('가민 D1.gpx'), g('가민-D2.gpx'), g('가민 D3 기본.gpx'.normalize('NFD')), g('산길-가민.gpx')] },
    { id: 'F/바다', title: '바다', file: { id: 'n' } }, // GPX 목록이 없어도 그대로
  ];
  const r = await fetchTrips(link, async () => ({ json: async () => ({ ok: true, trips }) }));
  assert.deepEqual(r.trips[0].gpx.map((x) => x.name), ['day-one-기본.gpx', 'day-one-선택.gpx', '산길-가민.gpx']);
  assert.deepEqual(r.trips[1], trips[1]);
  assert.equal(relatedGpx(r.trips[0], ['day-one-기본.gpx']).length, 1); // 받을 GPX는 그대로
});
