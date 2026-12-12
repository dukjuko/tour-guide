// docs/test-scenarios.md 시나리오 시험의 틀.
// 표를 읽을 수 있는지, 표의 기호·위치 점·거리가 예시 파일과 맞는지 확인하고,
// 시나리오별로 지금 단계, 위치 판정, "그 밖에" 칸(다음 단계, 도착 표시, 마감, 여유 시간, 내일 카드)을 시험한다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseTrip } from '../js/trip-format.js';
import { distanceMeters } from '../js/geo.js';
import { findPosition, judgeLocation, timeInfo } from '../js/progress.js';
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

test('표를 모두 읽는다: 시나리오 43개 + 안내 멈춤 4개', () => {
  assert.equal(scenarios.length, 43);
  assert.equal(readPauseSteps(tables).length, 4);
  assert.equal(new Set(scenarios.map((s) => s.id)).size, 43);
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

// 표의 위치 판정 문구 → 판정 값
const JUDGEMENT_LABEL = {
  도착함: 'arrived', 아직: 'notYet', '정확도 낮음': 'lowAccuracy', '비교 안 함': 'noCompare',
  '위치를 받지 못함': 'unavailable', '위치 권한 없음': 'denied', 없음: null,
};

// 표의 위치 칸 → judgeLocation이 받는 위치
function locationOf(s) {
  if (s.position === 'unavailable' || s.position === 'denied') return { error: s.position };
  return { ...points[s.position], accuracy: s.accuracy };
}

// "그 밖에" 칸의 확인. p: findPosition, j: judgeLocation, t: timeInfo 결과
const arrivedAt = (symbol) => (p, j) => assert.equal(j.nextArrived?.id ?? null, symbol ? stepOf(symbol).id : null);
const nextIs = (symbol) => (p) => assert.equal(p.next?.id, stepOf(symbol).id);
const deadline = (minutes) => (p, j, t) => {
  assert.equal(t.deadlines.length, 1, '마감 표시');
  assert.ok(t.deadlines[0].label.startsWith('본당'));
  assert.equal(t.deadlines[0].minutes, minutes);
};
const slack = (symbol, minutes) => (p, j, t) => {
  if (symbol === null) return assert.equal(t.slack, null, '여유 시간 없음');
  assert.equal(t.slack?.step.id, stepOf(symbol).id, '여유 시간 대상');
  assert.equal(t.slack.minutes, minutes);
};
const tomorrow = (dayNumber, notes, firstTime) => (p, j, t) => {
  if (dayNumber === null) return assert.equal(t.tomorrow, null, '내일 카드 없음');
  assert.equal(t.tomorrow?.day.number, dayNumber, '내일 카드');
  assert.ok(t.tomorrow.day.summary, '요약');
  assert.equal(t.tomorrow.day.notes.length, notes, '날짜 메모 수');
  assert.equal(t.tomorrow.firstTime, firstTime, '첫 출발');
};
const all = (...checks) => (...args) => checks.forEach((c) => c(...args));
const phase = (name) => (p) => assert.equal(p.phase, name);

const EXTRA = {
  A1: nextIs('S1'),
  A7: all(nextIs('S6'), tomorrow(2, 2, '08:30')),
  A8: all(nextIs('S6'), tomorrow(2, 2, '08:30')),
  B3: arrivedAt('S3'),
  B4: arrivedAt(null),
  B5: deadline(375),
  B6: deadline(375),
  C2: deadline(375),
  C3: arrivedAt(null),
  C5: deadline(375),
  C6: deadline(375),
  D1: arrivedAt('S2'),
  D2: all(arrivedAt('S5'), slack('S5', 50)),
  D3: all(arrivedAt('S5'), deadline(330)),
  D4: arrivedAt(null),
  E1: slack(null),
  E2: slack('S5', 60),
  E3: slack('S5', 1),
  E4: slack(null),
  F1: all(phase('before'), tomorrow(null)),
  F2: all(phase('before'), tomorrow(1, 1, '09:00')),
  F3: tomorrow(null),
  F4: tomorrow(null),
  F5: phase('after'),
  H1: all(nextIs('S7'), slack(null)),
  H2: slack('S9', 60),
  H3: all(arrivedAt('S8'), slack('S9', 50)),
  H4: all(arrivedAt(null), slack('S9', 50)),
  H5: slack('S9', 30),
  H6: slack('S9', 30),
  H7: slack(null),
};

for (const s of scenarios) {
  test(`${s.id} ${s.at} ${s.position} ${s.accuracy ?? '-'}m → ${s.current ?? '없음'} / ${s.judgement}`, () => {
    const [date, time] = s.at.split('T');
    const p = findPosition(trip, { date, time });
    assert.equal(p.current?.id ?? null, s.current ? stepOf(s.current).id : null, '지금 단계');
    assert.ok(s.judgement in JUDGEMENT_LABEL, `표의 위치 판정 "${s.judgement}"`);
    const j = judgeLocation(p, locationOf(s));
    assert.equal(j.judgement, JUDGEMENT_LABEL[s.judgement], '위치 판정');
    EXTRA[s.id]?.(p, j, timeInfo(trip, p, { date, time }));
  });
}

test('"그 밖에" 칸이 있는 시나리오는 모두 확인 코드가 있다', () => {
  // A4, B1, C1, C7은 판정 이유를 적은 설명만 있다 (위치 판정 칸에서 이미 확인한다).
  const EXPLANATION_ONLY = ['A4', 'B1', 'C1', 'C7'];
  const missing = scenarios.filter((s) => s.extra && !EXTRA[s.id] && !EXPLANATION_ONLY.includes(s.id)).map((s) => s.id);
  assert.deepEqual(missing, []);
});

// G. 오늘 일정 안내 멈춤: 차례로 이어서. 멈춘 날짜만 폰에 저장한다.
test('G1~G4: 안내 멈춤은 그날만, 다음 날 자동으로 풀린다', () => {
  const at = (date, time) => ({ date, time });
  let local = at('2030-01-01', '11:00');
  const pausedDate = local.date; // G1 멈춤 누름
  let p = findPosition(trip, local);
  let t = timeInfo(trip, p, local, pausedDate);
  assert.equal(t.paused, true);
  assert.deepEqual(t.deadlines, []);

  local = at('2030-01-01', '12:40'); // G2: 다시 열어도 멈춤 유지, 여유 시간 없음
  p = findPosition(trip, local);
  t = timeInfo(trip, p, local, pausedDate);
  assert.equal(t.paused, true);
  assert.equal(t.slack, null);

  t = timeInfo(trip, p, local, null); // G3: 다시 시작하면 D2와 같다
  assert.equal(t.paused, false);
  assert.equal(t.slack.minutes, 50);

  local = at('2030-01-02', '00:00'); // G4: 1일차에 멈춘 채로 날짜가 넘어감
  p = findPosition(trip, local);
  t = timeInfo(trip, p, local, '2030-01-01');
  assert.equal(t.paused, false);
  assert.equal(p.current, null);
  assert.equal(p.next.id, stepOf('S7').id);
});

