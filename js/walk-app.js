// 걷기 여행을 앱 상태에 잇는 곳 (2026-12-16). app.js는 아래 함수만 부르고, 모두 걷기 여행 파일이 아니면 아무것도 하지 않는다.
// 그래서 일반 여행 파일에서는 걷기용 저장 키를 읽거나 쓰지 않고 화면도 지금과 같다.
import { localParts, findPosition, zonedEpoch } from './progress.js';
import { isWalkTrip, walkEnabled, placeFix, walkInfo, trackPoint, matchGpxName, trackFitsDay, stepPositions, stepAtTrack, FIX_FRESH_MS, ARRIVED_M } from './walk.js';
import { parseGpx, thinTrack, makeTrack } from './walk-track.js';
import * as store from './walk-store.js';

// 점검 모드에서 시각이나 위치를 흉내 내는 동안은 위치 기록을 실제 기록과 따로 둔다
const usesInspectLog = (inspect) => inspect.enabled && (inspect.clock !== null || inspect.location.mode !== 'real');

const walkDays = (trip) => trip.days.filter((d) => d.walk?.gpx);

function trackDayOf(trip, inspect) {
  const days = walkDays(trip);
  return days.find((d) => d.number === inspect.location.trackDay) ?? days[0] ?? null;
}

/** 점검 모드 "걷기 트랙 위 지점"의 흉내 위치. 걷기 여행 파일이 아니거나 그 날짜 GPX가 없으면 null. */
export function walkTrackLocation(inspect, trip) {
  if (!isWalkTrip(trip) || !inspect.enabled || inspect.location.mode !== 'track') return null;
  const day = trackDayOf(trip, inspect);
  const track = day && store.loadTrack(day.walk.gpx);
  if (!track) return null;
  return { ...trackPoint(track, Number(inspect.location.trackKm) || 0), accuracy: Number(inspect.location.accuracy) };
}

/**
 * 걷기 모드의 "지금" 단계 (2026-12-16 덕주 결정). 오늘 받아들인 마지막 위치의 트랙 위 거리로 지금·다음 단계를 다시 고른다.
 * 일반 여행 파일, 이 폰에서 일반 모드로 바꾼 경우, 오늘 GPX·위치 기록이 없는 경우,
 * 마지막 위치가 FIX_FRESH_MS(30분)보다 오래된 경우에는 받은 pos(시각 기준)를 그대로 돌려준다
 * (일반 여행 파일에서는 걷기용 저장 키를 읽지 않는다).
 */
export function walkPosition({ trip, pos, inspect, now }) {
  if (!isWalkTrip(trip) || pos?.phase !== 'trip' || !pos.day.walk?.gpx) return pos;
  if (!walkEnabled(trip, store.loadModeOverride())) return pos;
  const track = store.loadTrack(pos.day.walk.gpx);
  if (!track) return pos;
  const fixes = store.loadFixes(pos.day.date, pos.day.walk.gpx, usesInspectLog(inspect));
  const last = fixes[fixes.length - 1];
  if (!last || !(now - last.t <= FIX_FRESH_MS)) return pos;
  const positions = stepPositions(pos.day, track);
  // 아직 트랙 위에 있고 마지막 도착 한계 전이면, 계획보다 늦어 다음 일정(저녁 식사 등) 시각이 지났어도 위치를 따른다.
  // 전에는 산속인데 "지금"이 하산 뒤 단계로 넘어갔다 (2026-12-22 걷기 홈을 만들며 찾음)
  const limit = pos.day.steps.filter((s) => s.walk?.limit && positions.has(s.id)).at(-1)?.walk.limit;
  const late = limit && last.d < track.length - ARRIVED_M && now <= zonedEpoch(pos.day.date, limit.time, trip.meta['시간대'] ?? 'Asia/Tokyo');
  const step = stepAtTrack(pos.day, positions, last.d, late ? null : pos.current);
  if (!step || step === pos.current) return pos;
  const i = pos.day.steps.indexOf(step);
  return { ...pos, current: step, next: pos.day.steps[i + 1] ?? null, byTrack: true };
}

/**
 * 지도 탭에 그릴 그날 GPX 트랙 점 ([[위도, 경도]...], 저장할 때 5m 간격으로 간추린 점). 걷기 여행 파일이고 이 폰이 걷기 모드이며
 * 그날 GPX를 불러왔을 때만 돌려주고, 아니면 null (일반 여행 파일에서는 걷기용 저장 키를 읽지 않는다).
 * 같은 GPX면 같은 배열을 돌려준다 (walk-store.js loadTrack 캐시) — 지도는 배열이 바뀔 때만 트랙을 다시 그린다.
 */
export function walkMapTrack(trip, day) {
  if (!isWalkTrip(trip) || !day?.walk?.gpx || !walkEnabled(trip, store.loadModeOverride())) return null;
  return store.loadTrack(day.walk.gpx)?.points ?? null;
}

/** 화면에 넘길 걷기 정보. 일반 여행 파일이면 null. */
export function walkContext({ trip, pos, location, locationStale = false, inspect, now, tz, ui }) {
  if (!isWalkTrip(trip)) return null;
  const inspectLog = usesInspectLog(inspect);
  const days = walkDays(trip).map((d) => ({ number: d.number, gpx: d.walk.gpx, length: store.loadTrack(d.walk.gpx)?.length ?? null, ele: Boolean(store.loadTrack(d.walk.gpx)?.ele) }));
  const today = pos?.phase === 'trip' && pos.day.walk?.gpx ? pos.day : null;
  let info = null;
  let fixCount = 0;
  let route = null; // 오늘 트랙과 단계들의 트랙 위 거리 (GPX를 불러온 날만)
  let whereIs = () => null;
  if (today) {
    const track = store.loadTrack(today.walk.gpx);
    const fixes = store.loadFixes(today.date, today.walk.gpx, inspectLog);
    fixCount = fixes.length;
    // 30분 넘은 위치(app.js locationStale)로는 "지금 위치" 줄을 만들지 않는다 (2026-12-16 정합성 검토, plan.md 판정 규칙 8과 맞춤)
    const last = track && location && !location.error && !locationStale ? placeFix(track, fixes, location, now) : null;
    info = walkInfo({ day: today, track, fixes, last, now, tz });
    if (track) {
      route = { track, positions: stepPositions(today, track), beforeEle: store.gpxBeforeEle(today.walk.gpx) };
      // 구조 요청 화면: 오차가 커도 트랙 위 어디쯤인지 알려 준다 (걸은 거리 계산에는 쓰지 않는다)
      whereIs = (loc) => placeFix(track, fixes, { ...loc, accuracy: 0 }, now);
    }
  }
  return {
    enabled: walkEnabled(trip, store.loadModeOverride()),
    days, inspectLog, info, fixCount, route, whereIs, now,
    trackDay: trackDayOf(trip, inspect)?.number ?? null,
    trackSim: walkTrackLocation(inspect, trip),
    justLoaded: ui.justLoaded, gpxResult: ui.gpxResult,
  };
}

// 위치 한 점을 오늘 위치 기록에 넣는다. 트랙에 맞지 않거나 오차가 크면 넣지 않는다.
function record(trip, location, now, tz, inspectLog) {
  const pos = findPosition(trip, localParts(now, tz));
  const day = pos.phase === 'trip' ? pos.day : null;
  const track = day?.walk?.gpx ? store.loadTrack(day.walk.gpx) : null;
  if (!track) return;
  const fixes = store.loadFixes(day.date, day.walk.gpx, inspectLog);
  const p = placeFix(track, fixes, location, now);
  if (p.ok) store.addFix(day.date, day.walk.gpx, { t: now, d: Math.round(p.d) }, inspectLog);
}

/** 앱을 열 때 받은 실제 위치를 오늘 기록에 넣는다 (걷기 여행 파일이고 이 폰이 걷기 화면일 때만). */
export function recordRealLocation({ trip, location, inspect, now, tz }) {
  if (!isWalkTrip(trip) || !walkEnabled(trip, store.loadModeOverride()) || usesInspectLog(inspect)) return;
  record(trip, location, now, tz, false);
}

/** 진행용 파일을 새로 불러온 뒤. 이 폰에서 바꾼 모드를 지우고, 걷기 여행이 아니면 점검 모드의 트랙 위치 흉내를 끈다. */
export function afterTripLoaded(trip, inspect, ui) {
  if (store.loadModeOverride() !== null) store.saveModeOverride(null);
  ui.justLoaded = isWalkTrip(trip);
  ui.gpxResult = null;
  if (!isWalkTrip(trip) && inspect.location.mode === 'track') {
    inspect.location.mode = 'real';
    return true; // 점검 모드 설정이 바뀜
  }
  return false;
}

/** 설정 화면 걷기 칸의 동작. get(): {trip, inspect, now, tz}, done(): 다시 그리기 */
export function walkActions(get, ui, done) {
  return {
    setMode(mode) {
      store.saveModeOverride(mode);
      done();
    },
    clearLog() {
      store.clearFixes(usesInspectLog(get().inspect));
      done();
    },
    recordSimulated() {
      const { trip, inspect, now, tz } = get();
      const loc = walkTrackLocation(inspect, trip);
      if (loc) record(trip, loc, now, tz, true);
      done();
    },
    /**
     * 드라이브에서 받으려는 GPX(files: [{name, id, updated}])를 다시 받을 것(fetch)과 폰에 이미 같은 것이 있는 것(kept)으로 나눈다 (2026-12-16 덕주 결정).
     * 진행용 파일의 GPX 이름 하나에 맞는 파일이 하나뿐이고, 그 이름으로 저장된 GPX가 같은 드라이브 파일·같은 고친 시각에서 받은 것이면 kept.
     * 비슷한 이름은 지금 진행용 파일의 그날 장소도 트랙이 지나야 kept. 그 밖에는 전처럼 모두 받는다.
     */
    splitGpx(files) {
      const { trip } = get();
      const days = walkDays(trip);
      const names = days.map((d) => d.walk.gpx);
      const groups = new Map(); // GPX 이름 → [{file, m}]
      const fetch = [];
      for (const file of files) {
        const m = matchGpxName(file.name, names);
        if (m.how === 'none' || m.how === 'ambiguous') {
          fetch.push(file); // 받아서 loadGpx가 이유를 알린다 (전과 같음)
          continue;
        }
        if (!groups.has(m.name)) groups.set(m.name, []);
        groups.get(m.name).push({ file, m });
      }
      const kept = [];
      for (const [name, list] of groups) {
        const only = list.length === 1 ? list[0] : null;
        const src = only && store.gpxSource(name);
        let same = Boolean(src && src.id === only.file.id && src.updated === only.file.updated) && !store.gpxBeforeEle(name); // 고도 없이 저장한 것은 다시 받는다
        if (same && only.m.how === 'similar') {
          const track = store.loadTrack(name);
          same = Boolean(track) && days.filter((d) => d.walk.gpx === name).every((d) => trackFitsDay(d, track));
        }
        if (same) kept.push(only.file);
        else fetch.push(...list.map((x) => x.file));
      }
      return { fetch, kept };
    },
    async loadGpx(files) {
      const { trip } = get();
      const days = walkDays(trip);
      const names = days.map((d) => d.walk.gpx);
      const dayText = (name) => days.filter((d) => d.walk.gpx === name).map((d) => `${d.number}일차`).join(', ');
      const results = [];
      const picked = new Map(); // GPX 이름 → 그 이름에 가장 잘 맞는 파일 (같음 > 글자 같음 > 비슷함, 같은 단계면 먼저 고른 것)
      const rank = { exact: 0, same: 1, similar: 2 };
      for (const file of files) {
        const m = matchGpxName(file.name, names);
        if (m.how === 'none') {
          results.push({ name: file.name, ok: false, message: '진행용 파일의 "GPX"에 맞는 이름이 없어 저장하지 않았어요.' });
          continue;
        }
        if (m.how === 'ambiguous') {
          results.push({ name: file.name, ok: false, message: `여러 날짜(${m.names.map(dayText).join(', ')})의 GPX 이름과 비슷해 어느 날인지 정하지 못했어요. 저장하지 않았어요.` });
          continue;
        }
        const g = parseGpx(await file.text());
        if (g.error) {
          results.push({ name: file.name, ok: false, message: g.error });
          continue;
        }
        const { points, ele } = thinTrack(g.points, g.ele);
        const track = makeTrack(points, ele);
        if (m.how === 'similar' && !days.filter((d) => d.walk.gpx === m.name).every((d) => trackFitsDay(d, track))) {
          results.push({ name: file.name, ok: false, message: `이름은 ${dayText(m.name)} GPX와 비슷하지만 트랙이 그날 장소 대부분을 지나지 않아 저장하지 않았어요.` });
          continue;
        }
        const entry = { file, m, points, ele, track, result: { name: file.name, ok: true, message: '' } };
        results.push(entry.result);
        const prev = picked.get(m.name);
        if (!prev || rank[m.how] < rank[prev.m.how]) {
          if (prev) Object.assign(prev.result, { ok: false, message: `같은 날짜에 더 잘 맞는 "${file.name}"을 썼어요. 이 파일은 저장하지 않았어요.` });
          picked.set(m.name, entry);
        } else {
          Object.assign(entry.result, { ok: false, message: `같은 날짜에 "${prev.file.name}"을 먼저 골라 이 파일은 저장하지 않았어요.` });
        }
      }
      for (const { file, m, points, ele, track, result } of picked.values()) {
        const size = `${(track.length / 1000).toFixed(1)}km, 점 ${points.length}개`;
        try {
          // 진행용 파일의 GPX 이름으로 저장한다 (그날 트랙을 그 이름으로 찾음)
          store.saveGpx(m.name, points, new Date().toISOString(), file.src ?? null, ele);
          result.quiet = Boolean(file.src) && m.how === 'exact'; // 드라이브에서 이름 그대로 받은 GPX는 목록의 "받음"으로 충분하다
          result.message = m.how === 'exact' ? `불러옴 (${size})` : `이름이 조금 달라 ${dayText(m.name)} GPX "${m.name}"로 불러옴 (${size})`;
        } catch {
          Object.assign(result, { ok: false, full: true, message: '폰 저장 공간이 모자라 저장하지 못했어요.' });
        }
      }
      ui.gpxResult = results;
      done();
      return results; // 드라이브에서 받기가 저장한 GPX 수를 결과 한 줄에 쓴다
    },
  };
}
