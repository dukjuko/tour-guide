// 걷기 여행을 앱 상태에 잇는 곳 (2026-12-16). app.js는 아래 함수만 부르고, 모두 걷기 여행 파일이 아니면 아무것도 하지 않는다.
// 그래서 일반 여행 파일에서는 걷기용 저장 키를 읽거나 쓰지 않고 화면도 지금과 같다.
import { localParts, findPosition } from './progress.js';
import { isWalkTrip, walkEnabled, placeFix, walkInfo, trackPoint } from './walk.js';
import { parseGpx, thinPoints, makeTrack } from './walk-track.js';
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

/** 화면에 넘길 걷기 정보. 일반 여행 파일이면 null. */
export function walkContext({ trip, pos, location, inspect, now, tz, ui }) {
  if (!isWalkTrip(trip)) return null;
  const inspectLog = usesInspectLog(inspect);
  const days = walkDays(trip).map((d) => ({ number: d.number, gpx: d.walk.gpx, length: store.loadTrack(d.walk.gpx)?.length ?? null }));
  const today = pos?.phase === 'trip' && pos.day.walk?.gpx ? pos.day : null;
  let info = null;
  let fixCount = 0;
  if (today) {
    const track = store.loadTrack(today.walk.gpx);
    const fixes = store.loadFixes(today.date, today.walk.gpx, inspectLog);
    fixCount = fixes.length;
    const last = track && location && !location.error ? placeFix(track, fixes, location, now) : null;
    info = walkInfo({ day: today, track, fixes, last, now, tz });
  }
  return {
    enabled: walkEnabled(trip, store.loadModeOverride()),
    days, inspectLog, info, fixCount,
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
    async loadGpx(files) {
      const { trip } = get();
      const names = new Set(walkDays(trip).map((d) => d.walk.gpx));
      const results = [];
      for (const file of files) {
        if (!names.has(file.name)) {
          results.push({ name: file.name, ok: false, message: '진행용 파일의 "GPX"에 없는 이름이라 저장하지 않았어요.' });
          continue;
        }
        const g = parseGpx(await file.text());
        if (g.error) {
          results.push({ name: file.name, ok: false, message: g.error });
          continue;
        }
        const points = thinPoints(g.points);
        try {
          store.saveGpx(file.name, points, new Date().toISOString());
          results.push({ name: file.name, ok: true, message: `불러옴 (${(makeTrack(points).length / 1000).toFixed(1)}km, 점 ${points.length}개)` });
        } catch {
          results.push({ name: file.name, ok: false, message: '폰 저장 공간이 모자라 저장하지 못했어요.' });
        }
      }
      ui.gpxResult = results;
      done();
    },
  };
}
