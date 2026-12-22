import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isTicket, lineColors } from '../js/screen-trip-card.js';

const stop = (color) => ({ line: 'A', number: '01', color, name: '역' });
const step = (kind, ...stations) => ({ kind, stations: stations.map(([role, ...colors]) => ({ role, stops: colors.map(stop) })) });

test('승차권은 탐에서 내림까지 온전히 있는 이동 단계에만 쓴다', () => {
  assert.equal(isTicket(step('이동', ['탐', '#111111'], ['내림', '#111111'])), true);
  assert.equal(isTicket(step('이동 + 체류', ['탐', '#111111'], ['갈아탐', '#111111', '#222222'], ['내림', '#222222'])), true);
  assert.equal(isTicket(step('식사', ['탐', '#111111'], ['내림', '#111111'])), false);
  assert.equal(isTicket(step('이동', ['탐', '#111111'])), false);
  assert.equal(isTicket(step('이동')), false);
  assert.equal(isTicket(step('이동', ['내림', '#111111'], ['탐', '#111111'])), false);
});

test('역 사이 선은 타는 노선의 색을 차례로 잇는다', () => {
  assert.deepEqual(lineColors(step('이동', ['탐', '#111111'], ['내림', '#111111'])), ['#111111']);
  assert.deepEqual(lineColors(step('이동', ['탐', '#111111'], ['갈아탐', '#111111', '#222222'], ['내림', '#222222'])), ['#111111', '#222222']);
  assert.deepEqual(lineColors(step('이동', ['탐', '#111111'], ['내림', '#222222'])), ['#111111', '#222222']); // 한 열차가 다른 노선으로 이어질 때
  assert.deepEqual(lineColors(step('이동', ['탐', '#111111'], ['갈아탐', '#111111', '#222222'], ['갈아탐', '#222222', '#111111'], ['내림', '#111111'])), ['#111111', '#222222', '#111111']);
});
