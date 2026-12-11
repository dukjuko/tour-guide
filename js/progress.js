// 시각으로 지금 단계와 다음 단계를 고르고(docs/plan.md 판정 규칙 1), 위치를 판정한다(규칙 2~4).
// 상태를 남기지 않고 매번 현재 시각·위치로 계산한다.
import { distanceMeters } from './geo.js';

// 시각(밀리초)을 진행용 파일 시간대의 날짜·시각으로 바꾼다.
export function localParts(epochMs, timeZone) {
  const f = new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  });
  const p = Object.fromEntries(f.formatToParts(new Date(epochMs)).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}

// 진행용 파일 시간대의 날짜·시각을 시각(밀리초)으로 바꾼다.
export function zonedEpoch(date, time, timeZone) {
  const [y, mo, d] = date.split('-').map(Number);
  const [h, mi] = time.split(':').map(Number);
  const asUtc = Date.UTC(y, mo - 1, d, h, mi);
  let guess = asUtc;
  for (let i = 0; i < 2; i++) {
    const l = localParts(guess, timeZone);
    const shown = Date.UTC(...l.date.split('-').map((v, k) => Number(v) - (k === 1 ? 1 : 0)), ...l.time.split(':').map(Number));
    guess += asUtc - shown;
  }
  return guess;
}

// 두 날짜(YYYY-MM-DD) 사이 날 수
export function daysBetween(from, to) {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000);
}

/**
 * 지금이 여행의 어디인지 고른다.
 * @param local {date: 'YYYY-MM-DD', time: 'HH:MM'} 진행용 파일 시간대 기준
 * @returns {{phase: 'before'|'trip'|'gap'|'after', day, current, next}}
 *   before: 여행 전, next는 첫날 첫 단계. after: 여행 끝. gap: 여행 기간 안이지만 그날 일정이 없음.
 *   trip: day는 오늘, current는 시각이 지금 이전인 단계 중 가장 늦은 단계(없으면 null), next는 그다음 단계.
 */
export function findPosition(trip, local) {
  const days = trip.days;
  if (!days.length) return { phase: 'after', day: null, current: null, next: null };
  if (local.date < days[0].date) return { phase: 'before', day: null, current: null, next: days[0].steps[0] ?? null };
  if (local.date > days[days.length - 1].date) return { phase: 'after', day: null, current: null, next: null };
  const day = days.find((d) => d.date === local.date);
  if (!day) {
    const nextDay = days.find((d) => d.date > local.date);
    return { phase: 'gap', day: null, current: null, next: nextDay.steps[0] ?? null };
  }
  let index = -1;
  day.steps.forEach((s, i) => {
    if (s.time && s.time <= local.time) index = i;
  });
  return {
    phase: 'trip',
    day,
    current: index >= 0 ? day.steps[index] : null,
    next: day.steps[index + 1] ?? null,
  };
}

// ── 위치 판정 (docs/plan.md 판정 규칙 2~4) ──

// 위치 판정 값. 화면 문구는 screens.js가 정한다.
export const JUDGEMENT = {
  arrived: 'arrived', // 도착함
  notYet: 'notYet', // 아직
  lowAccuracy: 'lowAccuracy', // 위치 정확도 낮음
  noCompare: 'noCompare', // 위치 비교 안 함 (좌표 없음, 장소 후보)
  unavailable: 'unavailable', // 위치를 받지 못함
  denied: 'denied', // 위치 권한 없음
  pending: 'pending', // 위치 확인 중
};

// 판정 범위: 체류 범위가 있으면 체류 범위, 없으면 도착 반경 (규칙 2)
export function judgeRange(step) {
  return step.stayRange ?? step.arrivalRadius;
}

/**
 * 지금 단계의 위치 판정과 "다음 단계 장소에 도착함"을 고른다.
 * @param pos findPosition 결과
 * @param location null(아직 못 받음) | {error: 'unavailable'|'denied'} | {lat, lng, accuracy}
 * @returns {{judgement: string|null, nextArrived: step|null}} judgement는 지금 단계가 없으면 null
 */
export function judgeLocation(pos, location) {
  const out = { judgement: null, nextArrived: null };
  if (pos.phase !== 'trip') return out;
  const { current, day } = pos;

  if (current) {
    if (!current.judgeCoord) out.judgement = JUDGEMENT.noCompare;
    else if (!location) out.judgement = JUDGEMENT.pending;
    else if (location.error) out.judgement = location.error;
    else {
      const range = judgeRange(current);
      if (location.accuracy > range) out.judgement = JUDGEMENT.lowAccuracy;
      else out.judgement = distanceMeters(current.judgeCoord, location) <= range ? JUDGEMENT.arrived : JUDGEMENT.notYet;
    }
  }

  // 다음 단계: 위치 비교를 하지 않는 단계는 건너뛴다. 도착 반경만 쓴다 (규칙 4)
  if (location && !location.error) {
    const start = current ? day.steps.indexOf(current) + 1 : 0;
    const next = day.steps.slice(start).find((s) => s.judgeCoord);
    if (next && location.accuracy <= next.arrivalRadius && distanceMeters(next.judgeCoord, location) <= next.arrivalRadius) {
      out.nextArrived = next;
    }
  }
  return out;
}
