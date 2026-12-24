// 상어의 한마디와 도장판 시험 (2026-12-24)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STAMP_PICTURES, SHARK_FACES } from '../js/trip-format.js';
import { drawnStamps, stampPicture } from '../js/stamp-pictures.js';
import { sharkSays } from '../js/shark.js';
import { drawnFaces, sharkPicture } from '../js/shark-pictures.js';
import { stampDays, stampedAt, setStamp, canStamp, stampCount } from '../js/stamps.js';

const s = (id, kind, more = {}) => ({ id, kind, date: '2030-01-01', modes: [], sharkLine: null, stamp: null, ...more });
const steps = [s('1-1', '이동', { modes: ['배'] }), s('1-2', '체류', { stamp: { name: '공원', picture: '나무' } }), s('1-3', '식사', { sharkLine: { text: '냠!', face: '없는 표정' } }), s('1-4', '이동')];
const trip = { meta: { '여행': '시험' }, days: [{ number: 1, date: '2030-01-01', steps }, { number: 2, date: '2030-01-02', steps: [s('2-1', '이동')] }] };

test('도장과 상어 그림: 형식이 아는 이름을 모두 그리고, 빈 값·바깥 그림·움직임이 없다', () => {
  assert.deepEqual(drawnStamps, STAMP_PICTURES);
  assert.deepEqual(drawnFaces, SHARK_FACES);
  const all = [...STAMP_PICTURES.map((n) => stampPicture(n, { name: '이름 <b>', date: '1.1' })), ...STAMP_PICTURES.map((n) => stampPicture(n)), ...SHARK_FACES.map(sharkPicture)].map(decodeURIComponent);
  assert.equal(new Set(all).size, all.length);
  for (const svg of all) assert.doesNotMatch(svg, /NaN|undefined|<filter|<animate|<b>|href="(?!#)/);
  assert.equal(stampPicture('constructor'), stampPicture('상어'));
  assert.equal(sharkPicture(null), sharkPicture('웃음'));
});

test('상어의 한마디: 파일의 말이 먼저, 없으면 때와 단계에 맞는 말, 같은 때에는 늘 같은 말', () => {
  const at = (i, time, more = {}) => sharkSays({ pos: { phase: 'trip', day: trip.days[0], current: i === null ? null : steps[i] }, local: { date: '2030-01-01', time }, ...more });
  assert.deepEqual(at(2, '12:00'), { text: '냠!', face: '웃음' });
  assert.equal(at(0, '10:00').face, '선장');
  assert.deepEqual(at(1, '11:00'), at(1, '11:30'));
  assert.equal(at(1, '05:00').face, '졸림');
  assert.match(at(3, '21:00').text, /푹 쉬자/);
  assert.match(at(null, '05:00').text, /출발/);
  assert.match(at(1, '11:00', { paused: true }).text, /마음 가는 대로/);
  const buses = [1, 2].map((n) => s(`3-${n}`, '이동', { modes: ['버스'] })); // 같은 종류가 이어져도 같은 말이 겹치지 않는다
  const [one, two] = buses.map((current) => sharkSays({ pos: { phase: 'trip', day: { number: 3, steps: buses }, current }, local: { date: '2030-01-03', time: '10:00' } }));
  assert.notEqual(one.text, two.text);
  const next = steps[0];
  assert.match(sharkSays({ pos: { phase: 'before', next }, local: { date: '2029-12-31', time: '10:00' } }).text, /내일/);
  assert.doesNotMatch(sharkSays({ pos: { phase: 'before', next }, local: { date: '2029-12-01', time: '10:00' } }).text, /내일/);
  for (const phase of ['after', 'gap']) assert.ok(sharkSays({ pos: { phase, next }, local: { date: '2030-02-01', time: '10:00' } }).text);
});

test('도장판: 도장이 있는 날만, 그날부터 찍을 수 있고, 점검 모드에서는 저장하지 않는다', () => {
  const saved = new Map();
  globalThis.localStorage = { getItem: (k) => saved.get(k) ?? null, setItem: (k, v) => saved.set(k, v) };
  const [{ stamps: [one] }, ...rest] = stampDays(trip);
  assert.equal(rest.length, 0);
  assert.equal(one.key, '2030-01-01 공원');
  assert.equal(canStamp(one, { date: '2029-12-31' }), false);
  assert.equal(canStamp(one, { date: '2030-01-01' }), true);
  setStamp('시험', one.key, '2030-01-01 11:00', true);
  assert.equal(saved.size, 0);
  assert.deepEqual(stampCount(trip, true), { total: 1, done: 1 });
  assert.deepEqual(stampCount(trip, false), { total: 1, done: 0 });
  setStamp('시험', one.key, '2030-01-01 11:05', false);
  assert.equal(stampedAt('시험', one.key, false), '2030-01-01 11:05');
  setStamp('시험', one.key, null, false);
  assert.equal(stampedAt('시험', one.key, false), null);
  assert.deepEqual(stampDays({ ...trip, meta: { '모드': '걷기' } }), []); // 걷기 여행에는 없다
  assert.equal(stampCount({ ...trip, days: [trip.days[1]] }, false), null);
  delete globalThis.localStorage;
});
