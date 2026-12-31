// 미리 보기 시험 (2026-12-30): 이야기 줄 읽기, 어느 단계에서 어디로 여는지
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseTrip } from '../js/trip-format.js';
import { storySteps, previewFrom } from '../js/screen-preview.js';

const SAMPLE = readFileSync(new URL('../examples/sample-trip.md', import.meta.url), 'utf8');
const trip = parseTrip(SAMPLE);
const step = (t, id) => t.days.flatMap((d) => d.steps).find((s) => s.id === id);

test('이야기: 하위 목록 한 줄이 문단 하나이고, 가이드와 섞이지 않는다', () => {
  assert.deepEqual(trip.errors, []);
  assert.deepEqual(trip.warnings, []);
  assert.equal(step(trip, '1-3').story.length, 2);
  assert.match(step(trip, '1-3').story[1], /3\.9m/);
  assert.equal(step(trip, '1-3').guide.length, 1);
  assert.deepEqual(step(trip, '1-1').story, []);
});

test('미리 보기: 이야기가 있는 단계만 여행 순서대로, 걷기 여행이면 없음', () => {
  assert.deepEqual(storySteps(trip).map((s) => s.id), ['1-3', '1-5', '2-2']);
  assert.deepEqual(storySteps(null), []);
  const walk = parseTrip(SAMPLE.replace('시간대: Asia/Tokyo\n', '시간대: Asia/Tokyo\n모드: 걷기\n'));
  assert.deepEqual(walk.errors, []);
  assert.deepEqual(storySteps(walk), []);
});

test('여는 버튼: 비행기·전철로 이동하는 단계에서 다음 이야기로, 날짜를 넘어서도', () => {
  assert.equal(previewFrom(trip, step(trip, '1-2')).id, '1-3'); // 걷기, 전철
  assert.equal(previewFrom(trip, step(trip, '1-6')).id, '2-2'); // 그날 남은 이야기가 없으면 다음 날
  assert.equal(previewFrom(trip, step(trip, '1-1')), null); // 체류
  assert.equal(previewFrom(trip, step(trip, '2-3')), null); // 뒤에 이야기가 없음
  const at = (modes) => { const t = parseTrip(SAMPLE.replace('- 탈것: 걷기, 전철', `- 탈것: ${modes}`)); return previewFrom(t, step(t, '1-2'))?.id ?? null; };
  assert.equal(at('비행기'), '1-3');
  assert.equal(at('걷기'), null);
  assert.equal(at('버스'), null);
});
