// docs/test-scenarios.md 시나리오 시험의 틀.
// 표를 읽을 수 있는지, 표의 기호·위치 점·거리가 예시 파일과 맞는지 확인하고,
// 만들어진 판정부터 시나리오별로 시험한다. 지금 단계(시각)는 2단계, 위치 판정은 3단계, 마감·여유 시간·내일 카드·안내 멈춤은 5단계.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseTrip } from '../js/trip-format.js';
import { distanceMeters } from '../js/geo.js';
import { findPosition } from '../js/progress.js';
import { readTables, readPoints, readStepSymbols, readScenarios, readPauseSteps } from './scenario-table.js';

const trip = parseTrip(readFileSync(new URL('../examples/sample-trip.md', import.meta.url), 'utf8'));
const tables = readTables();
const points = readPoints(tables);
const symbols = readStepSymbols(tables);
const scenarios = readScenarios(tables);

// 기호(S1 등) → 예시 파일의 단계. 시각이 있으면 일차·시각으로, 없으면 제목으로 찾는다.
function stepOf(symbol) {
  const s = symbols[symbol];
  const day = trip.days.find((d) => d.number === s.day);
  return day.steps.find((st) => (s.time ? st.time === s.time : st.title.startsWith(s.title)));
}

test('표를 모두 읽는다: 시나리오 42개 + 안내 멈춤 4개', () => {
  assert.equal(scenarios.length, 42);
  assert.equal(readPauseSteps(tables).length, 4);
  assert.equal(new Set(scenarios.map((s) => s.id)).size, 42);
});

test('단계 기호 S1~S9가 예시 파일의 단계와 하나씩 맞는다', () => {
  const ids = Object.keys(symbols).map((k) => stepOf(k)?.id);
  assert.deepEqual(ids, ['1-1', '1-2', '1-3', '1-4', '1-5', '1-6', '2-1', '2-2', '2-3']);
});

test('단계 표의 판정 범위가 예시 파일과 같다', () => {
  for (const r of tables['예시 파일의 단계'].rows) {
    const st = stepOf(r['기호']);
    const range = r['판정 범위'];
    if (range === '위치 비교 안 함') { assert.equal(st.judgeCoord, null, r['기호']); continue; }
    const stay = range.match(/체류 범위 (\d+)m/);
    const radius = range.match(/도착 반경 (\d+)m/);
    assert.equal(st.stayRange, stay ? Number(stay[1]) : null, r['기호']);
    assert.equal(st.arrivalRadius, Number(radius[1]), r['기호']);
  }
});

test('위치 점 설명의 거리가 하버사인 거리와 1m 안에서 맞는다', () => {
  const centers = { U: points.U0, K: points.K0, T: points.T0, TS: points.TS0 };
  for (const [name, p] of Object.entries(points)) {
    const m = name.match(/^(TS|U|K|T)(\d+)$/);
    if (!m || m[2] === '0') continue;
    const d = distanceMeters(centers[m[1]], p);
    assert.ok(Math.abs(d - Number(m[2])) <= 1, `${name}: 표 ${m[2]}m, 계산 ${d.toFixed(1)}m`);
  }
});

test('시나리오의 위치와 지금 단계가 표에 있는 이름이다', () => {
  for (const s of scenarios) {
    if (s.position !== 'unavailable' && s.position !== 'denied') assert.ok(points[s.position], `${s.id}: 위치 ${s.position}`);
    if (s.current) assert.ok(symbols[s.current], `${s.id}: 단계 ${s.current}`);
    assert.match(s.at, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, s.id);
  }
});

// "그 밖에" 칸 중 지금 만들어진 판정으로 확인할 수 있는 것: 다음 단계, 여행 전·끝
const EXTRA = {
  A1: (p) => assert.equal(p.next?.id, stepOf('S1').id),
  A7: (p) => assert.equal(p.next?.id, stepOf('S6').id),
  A8: (p) => assert.equal(p.next?.id, stepOf('S6').id),
  F1: (p) => assert.equal(p.phase, 'before'),
  F2: (p) => assert.equal(p.phase, 'before'),
  F5: (p) => assert.equal(p.phase, 'after'),
  H1: (p) => assert.equal(p.next?.id, stepOf('S7').id),
};

for (const s of scenarios) {
  test(`${s.id} ${s.at} 지금 단계 → ${s.current ?? '없음'}`, () => {
    const [date, time] = s.at.split('T');
    const p = findPosition(trip, { date, time });
    assert.equal(p.current?.id ?? null, s.current ? stepOf(s.current).id : null);
    EXTRA[s.id]?.(p);
  });
  // 위치 판정과 나머지 "그 밖에" 칸은 판정 코드가 생기면 실제 시험으로 바꾼다.
  test.todo(`${s.id} ${s.position} ${s.accuracy ?? '-'}m → ${s.judgement}${s.extra ? ` / ${s.extra}` : ''}`);
}

test('G4: 날짜가 넘어가면 지금 단계 없이 다음 단계로 S7', () => {
  const p = findPosition(trip, { date: '2030-01-02', time: '00:00' });
  assert.equal(p.current, null);
  assert.equal(p.next.id, stepOf('S7').id);
});
