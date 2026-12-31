// 걷기 모드 판정 (2026-12-16 덕주 결정). 길 안내와 경로 기록은 가민 시계가 하고, 앱은 열 때 받은 위치 한 점으로
// "지금 속도로 다음 도착 한계에 맞추나"와 해 지는 시각만 계산한다. 연속 추적을 하지 않는다 (docs/plan.md 배터리 원칙).
// 일반 여행 파일(머리말에 "모드: 걷기"가 없음)에서는 isWalkTrip이 false라 여기 함수가 화면에 아무것도 더하지 않는다.
import { projectOnTrack, pointAt, sunTimes } from './walk-track.js';
import { zonedEpoch, judgeRange } from './progress.js';

export const MAX_ACCURACY_M = 50; // 이보다 정확도가 나쁜 위치는 거리 계산에 쓰지 않는다
export const MAX_OFF_TRACK_M = 150; // 트랙에서 이보다 떨어진 위치는 쓰지 않는다
export const BACK_WINDOW_M = 300; // 앞 위치에서 뒤로 찾는 거리
export const MAX_SPEED_KMH = 6; // 앞으로 찾는 거리 = 지난 시간 × 이 속도 + 100m
// 오늘 첫 위치에서 이만큼 안에 머문 동안은 아직 출발하지 않은 것으로 본다 (2026-12-23: 들머리에서 앱을 열고 기다린
// 시간까지 걸은 시간으로 세어 "늦어요"가 잘못 나오던 것)
export const START_STAY_M = 100;
export const MIN_SPEED_BASIS = { meters: 2000, minutes: 45 }; // 이만큼 걸어야 실제 속도를 쓴다
export const STEP_OFF_TRACK_M = 300; // 단계 좌표가 트랙에서 이보다 멀면 그 단계는 트랙 위 위치가 없다
export const STEP_REACH_M = 50; // 트랙 위 위치로 지금 단계를 고를 때, 판정 범위가 없는 단계의 도착 범위
export const FIX_FRESH_MS = 30 * 60 * 1000; // 지금 단계를 위치로 고를 때 쓰는 마지막 위치의 유효 시간. 넘으면 시각으로 고른다 (2026-12-16 덕주 결정)

/**
 * 지금 구간을 걷기 시작했는지: 오늘 받은 위치가 구간이 시작하는 곳(트랙 위 위치가 있는 앞 단계, 없으면 트랙 처음)을
 * START_STAY_M 넘게 지났으면 참. 걷는 중의 홈은 이때부터 `마감`(출발할 시각)을 보이지 않는다 (2026-12-31 덕주 결정).
 */
export function hasSetOff(day, current, positions, info) {
  if (!info.pos) return false;
  const before = day.steps.slice(0, day.steps.indexOf(current)).map((s) => positions.get(s.id)).filter(Number.isFinite);
  return info.at - Math.max(0, ...before) > START_STAY_M;
}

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
 * 트랙 위 위치로 "지금" 단계를 고른다 (2026-12-16 덕주 결정: 걷기 모드에서만 시각 대신 실제 위치로).
 * 트랙 위 거리가 있는 단계 중, 도착 지점(그 단계의 트랙 거리)을 아직 지나지 않은 첫 단계다.
 * 도착 지점에서 판정 범위(없으면 STEP_REACH_M) 안이면 그 단계에 머문다 (홈에서 "도착함"으로 보인다).
 * 시각으로 고른 지금 단계가 트랙 위 마지막 단계보다 뒤면(예: 복귀 버스 시각이 지남) 시각을 따른다.
 * @param positions stepPositions 결과
 * @param at 오늘 마지막으로 받아들인 위치의 트랙 위 거리(m)
 * @param timeCurrent 시각으로 고른 지금 단계(findPosition의 current) 또는 null
 * @returns 고른 단계, 또는 시각을 따라야 하면 null
 */
export function stepAtTrack(day, positions, at, timeCurrent) {
  const steps = day.steps;
  const onTrack = steps.filter((s) => positions.has(s.id));
  if (!onTrack.length) return null;
  if (timeCurrent && steps.indexOf(timeCurrent) > steps.indexOf(onTrack[onTrack.length - 1])) return null;
  const reach = (s) => judgeRange(s) ?? STEP_REACH_M;
  return onTrack.find((s) => positions.get(s.id) + reach(s) > at) ?? onTrack[onTrack.length - 1];
}

/**
 * 실제 평균 속도(km/h). 출발점에서 받은 마지막 위치부터 오늘 마지막 위치까지. 출발점은 오늘 첫 위치에서 START_STAY_M 안이다.
 * 출발 직전에 위치를 받지 않았으면 기다린 시간이 섞여 실제보다 느리게 나온다 (늦는 쪽으로 틀린다). 쉬는 시간은 빼지 않는다
 * (계획 속도도 휴식을 포함한 평균이다). 걷지 않는 구간을 건너간 동안(그 앞 마지막 위치 ~ 뒤 첫 위치)은 거리와 시간을 모두 뺀다.
 * @returns {{kmh, meters, minutes}|null} 걸은 거리·시간이 MIN_SPEED_BASIS보다 적으면 null
 */
export function actualSpeed(fixes, gaps = []) {
  if (fixes.length < 2) return null;
  const left = fixes.findIndex((f) => Math.abs(f.d - fixes[0].d) > START_STAY_M); // 출발점을 처음 벗어난 위치
  if (left < 0) return null;
  const a = fixes[left - 1];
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

// 트랙 끝에서 이만큼 안에 위치가 기록되면 도착으로 본다 (홈 걷기 카드를 "도착했어요"로 줄임, 2026-12-16 다듬기 점검)
export const ARRIVED_M = 100;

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
  const fresh = Boolean(pos) && now - pos.t <= FIX_FRESH_MS;
  const at = pos ? pos.d : 0; // 위치를 모르면 출발점 기준으로 계산한다
  const actual = actualSpeed(fixes, gaps);
  const fast = actual ? actual.kmh : walk.speed.fast;
  const slow = actual ? Math.min(actual.kmh, walk.speed.slow) : walk.speed.slow;

  const positions = stepPositions(day, track);
  const limits = day.steps.filter((s) => s.walk?.limit && positions.has(s.id))
    .map((s) => ({ step: s, d: positions.get(s.id), time: s.walk.limit.time, label: s.walk.limit.label, epoch: zonedEpoch(day.date, s.walk.limit.time, tz), fallback: s.walk.fallback }));
  const nextLimit = limits.find((l) => l.d > at + 30) ?? null;
  // 위치를 모르면(기록이 없거나 30분 넘음) 맞출 수 있는지 말하지 않고 다음 한계의 시각과 장소만 알린다 (2026-12-29:
  // 저녁에 숙소에서 열면 출발점에서 계산한 "전체 거리 남음, 한계 시각이 지났어요"가 나왔다)
  const limitByTime = limits.find((l) => l.d > at + 30 && l.epoch >= now) ?? null;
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
    day, total, pos, fresh, limitByTime, hasLimits: limits.length > 0, at, walked: walkedBetween(0, at, gaps), toEnd,
    arrived: Boolean(pos) && toEnd <= ARRIVED_M,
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

// GPX 파일 이름 맞추기 (2026-12-16 덕주 요청: "이름이 일부 맞지 않더라도 주요 내용이 맞다면 그대로 사용").
// 폰에 내려받으면 이름 끝에 " (1)"이 붙거나 기호가 바뀌고, 드라이브의 이름도 조금씩 바뀔 수 있다.
// 주요 내용 = 이름의 글자와 숫자. 그 차이만 있으면 같은 이름으로 본다(same). 한쪽 이름이 다른 쪽을 통째로 품으면
// 비슷한 이름으로 보되(similar), 트랙이 그날 단계 장소의 절반 넘게 지나야 쓴다. "기본"과 "선택"처럼 글자가 바뀐 이름은 맞추지 않는다.
export const GPX_SIMILAR_MIN_CHARS = 6; // 품는 쪽 비교에 쓰는 짧은 이름의 최소 글자 수 (day1 ⊂ day10 같은 우연을 막음)

/** 이름 비교용 열쇠: 유니코드 조합 방식(NFC), 대소문자, 확장자 .gpx, 끝의 " (1)", 기호·띄어쓰기를 없애고 글자·숫자만 남긴다. */
export function gpxNameKey(name) {
  return String(name).normalize('NFC').toLowerCase()
    .replace(/\.gpx$/, '')
    .replace(/\s*[(（]\d+[)）]\s*$/, '')
    .replace(/[^\p{L}\p{N}]/gu, '');
}

/**
 * 파일 이름을 진행용 파일의 GPX 이름(names)에 맞춘다. 같은 이름이 있으면 그것, 없으면 글자·숫자가 같은 이름, 없으면 비슷한 이름.
 * 한 단계에서 둘 이상 맞으면 정하지 못한다.
 * @returns {{name: string, how: 'exact'|'same'|'similar'}|{name: null, how: 'none'}|{name: null, how: 'ambiguous', names: string[]}}
 */
export function matchGpxName(fileName, names) {
  const list = [...new Set(names)];
  if (list.includes(fileName)) return { name: fileName, how: 'exact' };
  const key = gpxNameKey(fileName);
  const tiers = [
    ['same', (k) => k === key],
    ['similar', (k) => Math.min(k.length, key.length) >= GPX_SIMILAR_MIN_CHARS && (k.includes(key) || key.includes(k))],
  ];
  for (const [how, ok] of tiers) {
    const hit = list.filter((n) => ok(gpxNameKey(n)));
    if (hit.length === 1) return { name: hit[0], how };
    if (hit.length > 1) return { name: null, how: 'ambiguous', names: hit };
  }
  return { name: null, how: 'none' };
}

/** 비슷한 이름으로 맞춘 GPX가 그날 트랙이 맞는지: 판정 좌표가 있는 단계의 절반 넘게가 트랙에서 300m 안. 좌표 있는 단계가 없으면 true. */
export function trackFitsDay(day, track) {
  const coords = day.steps.filter((s) => s.judgeCoord).map((s) => s.judgeCoord);
  if (!coords.length) return true;
  const near = coords.filter((c) => {
    const p = projectOnTrack(track, c);
    return p && p.off <= STEP_OFF_TRACK_M;
  }).length;
  return near * 2 > coords.length;
}

/** 점검 모드 "트랙 위 지점 흉내"의 좌표. */
export function trackPoint(track, km) {
  return pointAt(track, km * 1000);
}
