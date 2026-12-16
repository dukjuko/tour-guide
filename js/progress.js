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

// 위치 판정 값. 화면 문구는 screen-home.js가 정한다.
export const JUDGEMENT = {
  arrived: 'arrived', // 도착함
  notYet: 'notYet', // 아직
  lowAccuracy: 'lowAccuracy', // 위치 정확도 낮음
  noCompare: 'noCompare', // 위치 비교 안 함 (좌표 없음, 장소 후보)
  unavailable: 'unavailable', // 위치를 받지 못함
  denied: 'denied', // 위치 권한 없음
  pending: 'pending', // 위치 확인 중
  stale: 'stale', // 받은 지 30분 넘은 위치라 판정에 쓰지 않음
};

// 받은 위치를 도착 판정에 쓰는 시간. 넘으면 판정하지 않는다 (2026-12-16 덕주 결정: 화면을 켜 둔 채 이동하면 오래된 위치로 판정했다).
// 위치를 더 자주 받지는 않는다 (배터리 원칙). 흉내 위치는 받은 시각(at)이 없어서 해당하지 않는다.
export const LOCATION_FRESH_MS = 30 * 60 * 1000;

// now: 실제 시각(ms). 위치의 at도 실제 시각이라 점검 모드의 흉내 시각과 섞지 않는다.
export function isStaleLocation(location, now) {
  return Boolean(location?.at) && now - location.at > LOCATION_FRESH_MS;
}

// 화면이 다시 보일 때, 받은 지 이 시간이 안 된 위치가 있으면 위치를 다시 받지 않는다 (2026-12-16 덕주 결정, 배터리)
export const LOCATION_REUSE_MS = 3 * 60 * 1000;

// 지금 위치를 쓸 곳이 있는지. 없으면 앱을 열 때·화면이 다시 보일 때 위치를 받지 않는다 (2026-12-16 덕주 결정, 배터리).
// 쓰는 곳: 여행 날(안내 멈춤 아님)의 위치 판정(지금 단계부터 그날 남은 단계 중 판정 좌표가 있는 단계),
// 걷기 여행 파일의 GPX가 있는 날(오늘 위치 기록). "위치 새로 고침" 버튼은 이와 상관없이 받는다.
export function usesLocation(pos, paused) {
  if (pos?.phase !== 'trip' || paused) return false;
  if (pos.day.walk?.gpx) return true;
  const start = pos.current ? pos.day.steps.indexOf(pos.current) : 0;
  return pos.day.steps.slice(Math.max(start, 0)).some((s) => s.judgeCoord);
}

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
      const distance = distanceMeters(current.judgeCoord, location);
      if (location.accuracy > range) out.judgement = JUDGEMENT.lowAccuracy;
      else if (distance <= range) out.judgement = JUDGEMENT.arrived;
      // 오차만큼 가까울 수도 있으면 "아직"이라 하지 않는다 (2026-12-12 결정: 실내에서 틀린 "아직"이 나왔다)
      else if (distance - location.accuracy <= range) out.judgement = JUDGEMENT.lowAccuracy;
      else out.judgement = JUDGEMENT.notYet;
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

// ── 마감, 여유 시간, 내일 카드, 안내 멈춤 (docs/plan.md 판정 규칙 5~7, 기능 7~10) ──

export const SLACK_WINDOW_MIN = 60; // 고정 일정이 이 시간 안으로 다가왔을 때만 여유 시간을 보여준다 (7단계 시험에서 조정)
export const BRIEFING_FROM = '18:00'; // 이 시각부터 내일 카드를 붙인다

const toMin = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

function nextDate(date) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/**
 * 홈에 붙는 시간 정보를 고른다. 상태 없이 지금 시각으로만 계산한다 (안내 멈춤 날짜만 폰에 저장).
 * @param pausedDate 안내를 멈춘 날짜(YYYY-MM-DD) | null. 오늘과 같을 때만 멈춤이고, 다음 날에는 자동으로 풀린다.
 * @returns {{paused, deadlines: [{time, label, minutes}], slack: {step, minutes}|null, tomorrow: {day, firstTime}|null}}
 *   minutes: 남은 분 (음수면 지남)
 */
export function timeInfo(trip, pos, local, pausedDate = null) {
  const now = toMin(local.time);
  const paused = pos.phase === 'trip' && pausedDate === local.date;
  const out = { paused, deadlines: [], slack: null, tomorrow: null };

  if (pos.phase === 'trip' && !paused) {
    if (pos.current) out.deadlines = pos.current.deadlines.map((d) => ({ ...d, minutes: toMin(d.time) - now }));
    // 다음 고정 단계: 오늘, 시각이 지금보다 뒤인 첫 고정 단계. 0분 초과 60분 이하일 때만 (규칙 5)
    const fixed = pos.day.steps.find((s) => s.fixed && s.time && toMin(s.time) > now);
    if (fixed && toMin(fixed.time) - now <= SLACK_WINDOW_MIN) out.slack = { step: fixed, minutes: toMin(fixed.time) - now };
  }

  // 내일 카드: 저녁 6시 이후, 다음 날이 여행 날일 때만 (규칙 7). 여행 전날 밤에도 붙는다.
  if (local.time >= BRIEFING_FROM) {
    const day = trip.days.find((d) => d.date === nextDate(local.date));
    if (day) out.tomorrow = { day, firstTime: day.steps.find((s) => s.time)?.time ?? null };
  }
  return out;
}

// "6시간 15분", "50분", "2시간". 길이만 글로 바꾼다: 음수는 절댓값으로 적고 "지남" 같은 말은 부르는 쪽이 붙인다
// (2026-12-16 정합성 검토: 음수를 넣으면 "-1시간 -5분"이 되었다. 지금 부르는 곳은 모두 0보다 큰 값만 넘긴다).
export function formatMinutes(minutes) {
  const total = Math.abs(Math.round(minutes));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (!h) return `${m}분`;
  return m ? `${h}시간 ${m}분` : `${h}시간`;
}
