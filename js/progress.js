// 시각으로 지금 단계와 다음 단계를 고른다 (docs/plan.md 판정 규칙 1).
// 상태를 남기지 않고 매번 현재 시각으로 계산한다. 위치 판정은 3단계에서 더한다.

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
