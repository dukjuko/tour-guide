// 걷기 모드 판정 (2026-12-16 덕주 결정). 길 안내와 경로 기록은 가민 시계가 하고, 앱은 열 때 받은 위치 한 점으로
// "지금 속도로 다음 도착 한계에 맞추나"와 해 지는 시각만 계산한다. 연속 추적을 하지 않는다 (docs/plan.md 배터리 원칙).
// 일반 여행 파일(머리말에 "모드: 걷기"가 없음)에서는 isWalkTrip이 false라 여기 함수가 화면에 아무것도 더하지 않는다.
import { projectOnTrack, pointAt, sunTimes } from './walk-track.js';
import { zonedEpoch } from './progress.js';

export const MAX_ACCURACY_M = 50; // 이보다 정확도가 나쁜 위치는 거리 계산에 쓰지 않는다
export const MAX_OFF_TRACK_M = 150; // 트랙에서 이보다 떨어진 위치는 쓰지 않는다
export const BACK_WINDOW_M = 300; // 앞 위치에서 뒤로 찾는 거리
export const MAX_SPEED_KMH = 6; // 앞으로 찾는 거리 = 지난 시간 × 이 속도 + 100m
export const MIN_SPEED_BASIS = { meters: 2000, minutes: 45 }; // 이만큼 걸어야 실제 속도를 쓴다
export const STEP_OFF_TRACK_M = 300; // 단계 좌표가 트랙에서 이보다 멀면 그 단계는 트랙 위 위치가 없다

/** 머리말에 "모드: 걷기"가 있는 진행용 파일인지. */
export const isWalkTrip = (trip) => trip?.meta?.['모드'] === '걷기';

/** 이 폰에서 걷기 화면을 쓰는지. override: 설정에서 이 폰만 바꾼 모드 ('일반' | '걷기' | null). */
export const walkEnabled = (trip, override) => isWalkTrip(trip) && override !== '일반';

// 걷지 않는 구간(버스 등)을 뺀 a~b 사이 걷는 거리(m)
export function walkedBetween(a, b, gaps = []) {
  if (b <= a) return 0;
  let d = b - a;
  for (const g of gaps) d -= Math.max(0, Math.min(b, g.to) - Math.max(a, g.from));
  return Math.max(0, d);
}

/**
 * 새 위치를 트랙 위 거리로 바꾼다. 받아들일 수 없으면 reason을 돌려준다.
 * @param fixes 오늘 받아들인 위치 [{t, d}] (시각 순)
 * @returns {{ok: true, d, off}|{ok: false, reason: 'accuracy'|'offTrack', off?}}
 */
export function placeFix(track, fixes, loc, now) {
  if (!(loc.accuracy <= MAX_ACCURACY_M)) return { ok: false, reason: 'accuracy' };
  const last = fixes[fixes.length - 1];
  let p = null;
  if (last) {
    const hours = Math.max(0, now - last.t) / 3600000;
    p = projectOnTrack(track, loc, { from: last.d - BACK_WINDOW_M, to: last.d + hours * MAX_SPEED_KMH * 1000 + 100 });
  }
  // 앞 위치가 없거나, 찾는 범위 밖으로 옮겨 갔으면(버스·택시) 트랙 전체에서 찾는다
  if (!p || p.off > MAX_OFF_TRACK_M) p = projectOnTrack(track, loc);
  if (!p || p.off > MAX_OFF_TRACK_M) return { ok: false, reason: 'offTrack', off: p ? p.off : null };
  return { ok: true, d: p.d, off: p.off };
}

/** 오늘 단계들의 트랙 위 거리(m). "트랙 거리" 키가 있으면 그 값, 없으면 판정 좌표를 앞 단계 뒤쪽에서 트랙에 내린다. */
export function stepPositions(day, track) {
  const out = new Map();
  let from = 0;
  for (const s of day.steps) {
    let d = null;
    if (s.walk?.trackKm !== undefined && s.walk?.trackKm !== null) d = s.walk.trackKm * 1000;
    else if (s.judgeCoord) {
      const p = projectOnTrack(track, s.judgeCoord, { from, to: Infinity });
      if (p && p.off <= STEP_OFF_TRACK_M) d = p.d;
    }
    if (d !== null) { out.set(s.id, d); from = Math.max(from, d - 50); }
  }
  return out;
}

/**
 * 실제 평균 속도(km/h). 오늘 처음 받아들인 위치부터 마지막 위치까지. 쉬는 시간은 빼지 않는다
 * (계획 속도도 휴식을 포함한 평균이다). 걷지 않는 구간을 건너간 동안(그 앞 마지막 위치 ~ 뒤 첫 위치)은 거리와 시간을 모두 뺀다.
 * @returns {{kmh, meters, minutes}|null} 걸은 거리·시간이 MIN_SPEED_BASIS보다 적으면 null
 */
export function actualSpeed(fixes, gaps = []) {
  if (fixes.length < 2) return null;
  const a = fixes[0];
  const b = fixes[fixes.length - 1];
  let meters = walkedBetween(a.d, b.d, gaps);
  let ms = b.t - a.t;
  for (const g of gaps) {
    if (!(a.d < g.to && b.d > g.from)) continue;
    const before = fixes.filter((f) => f.d <= g.from + 50).at(-1);
    const after = fixes.find((f) => f.d >= g.to - 50);
    if (before && after && after.t > before.t) {
      meters -= walkedBetween(before.d, after.d, gaps);
      ms -= after.t - before.t;
    }
  }
  const minutes = ms / 60000;
  if (meters < MIN_SPEED_BASIS.meters || minutes < MIN_SPEED_BASIS.minutes) return null;
  return { kmh: meters / 1000 / (minutes / 60), meters, minutes };
}

const after = (now, meters, kmh) => now + (meters / 1000 / kmh) * 3600000;

/**
 * 홈 화면 걷기 카드에 쓸 값. day.walk가 없는 날은 null.
 * @param track makeTrack 결과 (GPX를 아직 불러오지 않았으면 null)
 * @param fixes 오늘 받아들인 위치 [{t, d}]
 * @param last 지금 위치를 트랙에 맞춘 결과 (placeFix) 또는 null
 */
export function walkInfo({ day, track, fixes, last, now, tz }) {
  const walk = day?.walk;
  if (!walk?.gpx) return null;
  if (!track) return { day, missing: walk.gpx };
  const gaps = walk.gaps;
  const total = walkedBetween(0, track.length, gaps);
  const pos = fixes.length ? fixes[fixes.length - 1] : null;
  const at = pos ? pos.d : 0; // 위치를 모르면 출발점 기준으로 계산한다
  const actual = actualSpeed(fixes, gaps);
  const fast = actual ? actual.kmh : walk.speed.fast;
  const slow = actual ? Math.min(actual.kmh, walk.speed.slow) : walk.speed.slow;

  const positions = stepPositions(day, track);
  const limits = day.steps.filter((s) => s.walk?.limit && positions.has(s.id))
    .map((s) => ({ step: s, d: positions.get(s.id), time: s.walk.limit.time, label: s.walk.limit.label, epoch: zonedEpoch(day.date, s.walk.limit.time, tz), fallback: s.walk.fallback }));
  const nextLimit = limits.find((l) => l.d > at + 30) ?? null;
  let limit = null;
  if (nextLimit) {
    const remaining = walkedBetween(at, nextLimit.d, gaps);
    const etaFast = after(now, remaining, fast);
    const etaSlow = after(now, remaining, slow);
    const status = now > nextLimit.epoch ? 'passed' : etaSlow <= nextLimit.epoch ? 'ok' : etaFast <= nextLimit.epoch ? 'tight' : 'miss';
    limit = { ...nextLimit, remaining, etaFast, etaSlow, status, slackMin: Math.floor((nextLimit.epoch - etaSlow) / 60000), leaveBy: nextLimit.epoch - (remaining / 1000 / slow) * 3600000 };
  }

  const end = { lat: track.points.at(-1)[0], lng: track.points.at(-1)[1] };
  const sun = sunTimes(day.date, end.lat, end.lng);
  const toEnd = walkedBetween(at, track.length, gaps);
  const endSlow = after(now, toEnd, slow);
  return {
    day, total, pos, at, walked: walkedBetween(0, at, gaps), toEnd,
    speed: { actual, plan: walk.speed, slow, fast },
    limit,
    sun: {
      ...sun, endSlow,
      darkAtEnd: sun.civilDusk !== null && toEnd > 30 && endSlow > sun.civilDusk,
      leftAtSunset: sun.sunset !== null && now < sun.sunset ? Math.max(0, toEnd - ((sun.sunset - now) / 3600000) * slow * 1000) : null,
    },
    last,
  };
}

/** 점검 모드 "트랙 위 지점 흉내"의 좌표. */
export function trackPoint(track, km) {
  return pointAt(track, km * 1000);
}
