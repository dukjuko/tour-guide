// 걷기 모드가 폰(localStorage)에 두는 것: 불러온 GPX 트랙, 오늘 받은 위치 기록, 이 폰에서 바꾼 모드.
// 일반 여행 파일에서는 이 키들을 읽지도 쓰지도 않는다 (app.js가 isWalkTrip일 때만 부른다).
import { makeTrack } from './walk-track.js';

const GPX_KEY = 'tour-guide.gpx'; // { [파일 이름]: { points: [[위도, 경도]...], ele: [고도 m...] | null, loadedAt, src?: { id, updated } } } src는 드라이브에서 받은 GPX만
const LOG_KEY = 'tour-guide.walklog'; // { date, gpx, fixes: [{t, d}] } 오늘 것만. 날짜가 바뀌면 지운다
const INSPECT_LOG_KEY = 'tour-guide.walklog-inspect'; // 점검 모드에서 흉내 낸 위치 기록 (실제 기록과 섞지 않음)
const MODE_KEY = 'tour-guide.mode'; // 이 폰에서 바꾼 모드 ('일반' | '걷기'). 진행용 파일을 새로 불러오면 지운다

function read(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}

// 저장된 GPX 전체. 여러 날 GPX는 커서, 저장된 글이 그대로면 앞서 해석한 것을 다시 쓴다
// (2026-12-23, 배터리: 화면을 한 번 그릴 때마다 전체를 열 번쯤 다시 해석했다). 돌려받은 것을 고치지 않는다.
let gpxCache = { raw: null, all: {} };
function readGpx() {
  const raw = localStorage.getItem(GPX_KEY);
  if (raw !== gpxCache.raw) gpxCache = { raw, all: read(GPX_KEY, {}) };
  return gpxCache.all;
}

export const loadModeOverride = () => localStorage.getItem(MODE_KEY);
export function saveModeOverride(mode) {
  if (mode) localStorage.setItem(MODE_KEY, mode);
  else localStorage.removeItem(MODE_KEY);
}

export function gpxList() {
  const all = readGpx();
  return Object.entries(all).map(([name, g]) => ({ name, count: g.points.length, loadedAt: g.loadedAt }));
}

const trackCache = new Map();
/** 불러온 GPX의 계산용 트랙. 없으면 null. */
export function loadTrack(name) {
  if (!name) return null;
  const all = readGpx();
  const g = all[name];
  if (!g) return null;
  const key = `${name}|${g.loadedAt}`;
  if (!trackCache.has(key)) trackCache.set(key, makeTrack(g.points, g.ele ?? null));
  return trackCache.get(key);
}

/**
 * GPX를 저장한다. 폰 저장 공간이 모자라면 예외를 던진다.
 * src: 드라이브에서 받은 GPX의 {id: 드라이브 파일 번호, updated: 고친 시각}. 같은 파일을 다시 받지 않는 데 쓴다 (2026-12-16 덕주 결정).
 * ele: 점마다 고도 또는 null (고도가 없는 GPX). 이 키가 아예 없는 저장은 고도를 읽지 않던 앱 버전(2026-12-22 전)에서 불러온 것이다.
 * 직접 고른 GPX는 src 없이 저장되므로, 그 이름은 다음에 드라이브에서 받을 때 다시 받는다.
 */
export function saveGpx(name, points, loadedAt, src = null, ele = null) {
  const all = { ...readGpx() };
  all[name] = src ? { points, ele, loadedAt, src: { id: src.id, updated: src.updated } } : { points, ele, loadedAt };
  localStorage.setItem(GPX_KEY, JSON.stringify(all));
}

/** 그 이름으로 저장된 GPX를 드라이브에서 받았으면 {id, updated}, 아니면 null. */
export function gpxSource(name) {
  return readGpx()[name]?.src ?? null;
}

/** 고도를 읽지 않던 앱 버전에서 저장한 GPX인지. 다시 받으면 고도 그림이 나온다. */
export function gpxBeforeEle(name) {
  const g = readGpx()[name];
  return Boolean(g) && g.ele === undefined;
}

/** 그런 GPX의 드라이브 파일 번호 목록 (드라이브에서 받은 것만). */
export function driveIdsBeforeEle() {
  return Object.values(readGpx()).filter((g) => g.ele === undefined && g.src).map((g) => g.src.id);
}

export function removeGpx(name) {
  const all = { ...readGpx() };
  delete all[name];
  localStorage.setItem(GPX_KEY, JSON.stringify(all));
}

const logKey = (inspect) => (inspect ? INSPECT_LOG_KEY : LOG_KEY);

/** 오늘(date) 그 GPX의 위치 기록. 다른 날짜나 다른 GPX의 기록이면 빈 목록. */
export function loadFixes(date, gpx, inspect) {
  const log = read(logKey(inspect), null);
  return log && log.date === date && log.gpx === gpx ? log.fixes : [];
}

export function addFix(date, gpx, fix, inspect) {
  const fixes = [...loadFixes(date, gpx, inspect), fix].sort((a, b) => a.t - b.t);
  try {
    localStorage.setItem(logKey(inspect), JSON.stringify({ date, gpx, fixes }));
  } catch { /* 폰 저장 공간이 모자라면 이 위치는 기록하지 않는다. 여기서 멈추면 위치를 받은 뒤 화면이 바뀌지 않는다 (2026-12-22) */ }
}

export function clearFixes(inspect) {
  localStorage.removeItem(logKey(inspect));
}
