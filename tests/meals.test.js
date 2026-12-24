// 식단표 시험 (2026-12-24): 끼니 모으기, 지난·지금·다음, 별점 저장.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MEAL_PICTURES } from '../js/trip-format.js';
import { drawnNames, mealPicture, EMPTY_PLATE } from '../js/meal-pictures.js';
import { mealDays, mealStates, ratingOf, setRating } from '../js/meals.js';

const s = (title, kind = '식사', more = {}) => ({ title, kind, time: null, meal: null, snacks: [], ...more });
const meal = (name, slot = null, place = null) => ({ slot, name, picture: null, place });
const trip = { days: [
  { number: 1, date: '2030-01-01', steps: [
    s('출발', '이동', { meal: meal('빵', '아침') }), s('점심: 가게 (店)'), s('저녁: 밥집', '식사', { meal: meal('국수', null, '밥집') })] },
  { number: 2, date: '2030-01-02', steps: [s('점심 (정하지 않음)'), s('공원', '체류', { snacks: [{ name: '과자', picture: null }] })] },
  { number: 3, date: '2030-01-03', steps: [s('집으로', '이동')] },
] };
const days = mealDays(trip);

test('형식이 아는 그림 이름과 그려 둔 그림이 같다', () => assert.deepEqual(drawnNames, MEAL_PICTURES));

test('음식 그림: 이름마다 다르고 빈 값이 섞이지 않으며, 모르는 이름은 기본 그림이다 (2026-12-24)', () => {
  const all = drawnNames.map((n) => decodeURIComponent(mealPicture(n)));
  assert.equal(new Set(all).size, drawnNames.length);
  for (const svg of all) assert.doesNotMatch(svg, /NaN|undefined|<filter|<animate|href=/); // 번짐 효과·움직임·바깥 그림은 쓰지 않는다
  assert.equal(mealPicture('없는 그림', '과자'), mealPicture('과자'));
  assert.equal(mealPicture('constructor'), mealPicture(EMPTY_PLATE));
  assert.equal(mealPicture(null), mealPicture(EMPTY_PLATE)); // 음식을 모르면 백반이라고 하지 않는다
  assert.ok(!all.includes(decodeURIComponent(mealPicture(EMPTY_PLATE))));
});

test('끼니를 모은다: 식단 줄이 없으면 제목에서, 끼니도 간식도 없는 날은 뺀다', () => {
  assert.deepEqual(days.map((d) => d.meals.map((m) => [m.slot, m.name, m.place, m.key])), [
    [['아침', '빵', '출발', '2030-01-01 아침'], ['점심', '가게', null, '2030-01-01 점심'], ['저녁', '국수', '밥집', '2030-01-01 저녁']],
    [['점심', '정하지 않음', null, '2030-01-02 점심']],
  ]);
  assert.deepEqual(days[1].snacks.map((x) => x.name), ['과자']);
});

test('지난·지금·다음 끼니: 여행 중에 하나만 다음, 이동 중에 먹는 끼니는 시작하면 지남', () => {
  const at = (day, i, date, paused = false) => {
    const st = mealStates(days, { pos: { day: day === null ? null : trip.days[day], current: i === null ? null : trip.days[day].steps[i] }, local: { date }, paused });
    return days.flatMap((d) => d.meals.map((m) => st.get(m)));
  };
  assert.deepEqual(at(null, null, '2029-12-31'), [null, null, null, null]);
  assert.deepEqual(at(0, null, '2030-01-01'), ['next', null, null, null]);
  assert.deepEqual(at(0, 0, '2030-01-01'), ['past', 'next', null, null]);
  assert.deepEqual(at(0, 1, '2030-01-01'), ['past', 'now', 'next', null]);
  assert.deepEqual(at(0, 2, '2030-01-01'), ['past', 'past', 'now', 'next']);
  assert.deepEqual(at(null, null, '2030-01-04'), ['past', 'past', 'past', 'past']);
});

test('별점: 폰에 남고, 지울 수 있고, 저장 공간이 없거나 값이 깨져도 멈추지 않는다. 점검 모드 별점은 저장하지 않는다', () => {
  const box = new Map();
  let full = false;
  globalThis.localStorage = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => { if (full) throw new Error('full'); box.set(k, v); } };
  assert.equal(setRating('여행', 'a', 4, false), true);
  assert.equal(ratingOf('여행', 'a', false), 4);
  assert.equal(ratingOf('다른 여행', 'a', false), null);
  setRating('여행', 'a', 1, true);
  assert.equal(ratingOf('여행', 'a', true), 1);
  assert.equal(ratingOf('여행', 'a', false), 4);
  full = true;
  assert.equal(setRating('여행', 'b', 5, false), false);
  assert.equal(ratingOf('여행', 'b', false), 5);
  full = false;
  assert.equal(setRating('여행', 'a', null, false), true);
  assert.equal(ratingOf('여행', 'a', false), null);
  assert.equal(JSON.parse(box.get('tour-guide.meals'))['여행'].b, 5); // 모자랄 때 남긴 것도 다음 저장에 함께
  box.set('tour-guide.meals', '깨진 값');
  assert.equal(ratingOf('여행', 'b', false), null);
  delete globalThis.localStorage;
});
