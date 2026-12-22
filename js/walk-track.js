// 걷기 모드 (2026-12-16 덕주 결정): GPX 읽기, 트랙 줄이기, 내 위치를 트랙 위 거리로 바꾸기, 해 지는 시각.
// 화면과 상관없는 계산만 둔다. 브라우저와 Node(시험) 양쪽에서 그대로 쓰는 ES 모듈이다.
// 일반 여행(머리말에 "모드: 걷기"가 없는 진행용 파일)에서는 이 파일의 함수를 부르지 않는다.
import { distanceMeters } from './geo.js';

const M_PER_DEG = (6371000 * Math.PI) / 180; // geo.js와 같은 지구 반지름
export const MIN_SPACING_M = 5; // 폰에 저장할 때 점 간격을 이보다 좁게 두지 않는다

function readAttr(attrs, name) {
  const m = attrs.match(new RegExp(`\\b${name}\\s*=\\s*["']([^"']+)["']`));
  return m ? Number(m[1]) : NaN;
}

function decodeXml(s) {
  return s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&').trim();
}

/**
 * GPX 글을 읽는다. 트랙 점(trkpt)이 있으면 트랙을, 없으면 경로 점(rtept)을 쓴다. 여러 구간은 순서대로 잇는다.
 * ele: 점마다 고도(m). 고도가 없는 점이 하나라도 있으면 null (고도 그림을 그리지 않는다).
 * @returns {{points: [number, number][], ele: number[]|null, waypoints: {name: string, lat: number, lng: number}[], error: string|null}}
 */
export function parseGpx(text) {
  const src = String(text);
  if (!/<gpx\b/.test(src)) return { points: [], ele: null, waypoints: [], error: 'GPX 파일이 아닙니다 (<gpx> 없음).' };
  const pick = (tag) => [...src.matchAll(new RegExp(`<${tag}\\b([^>]*?)\\/?>`, 'g'))]
    .map((m) => {
      const body = m[0].endsWith('/>') ? '' : src.slice(m.index + m[0].length, src.indexOf(`</${tag}>`, m.index));
      const e = body.match(/<ele>\s*([-+.\deE]+)\s*<\/ele>/);
      return [readAttr(m[1], 'lat'), readAttr(m[1], 'lon'), e ? Number(e[1]) : NaN];
    })
    .filter(([a, b]) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a) <= 90 && Math.abs(b) <= 180);
  let found = pick('trkpt');
  if (!found.length) found = pick('rtept');
  const points = found.map(([a, b]) => [a, b]);
  const ele = found.length && found.every((p) => Number.isFinite(p[2])) ? found.map((p) => p[2]) : null;
  const waypoints = [...src.matchAll(/<wpt\b([^>]*)>([\s\S]*?)<\/wpt>/g)].map((m) => {
    const name = m[2].match(/<name>([\s\S]*?)<\/name>/);
    return { name: name ? decodeXml(name[1]) : '', lat: readAttr(m[1], 'lat'), lng: readAttr(m[1], 'lon') };
  }).filter((w) => Number.isFinite(w.lat) && Number.isFinite(w.lng));
  if (points.length < 2) return { points: [], ele: null, waypoints, error: '트랙 점이 2개보다 적습니다.' };
  return { points, ele, waypoints, error: null };
}

// 점 간격을 MIN_SPACING_M 이상으로 줄이고 좌표를 소수 6자리(약 0.1m)로 자른다. 마지막 점은 늘 남긴다.
export function thinPoints(points, spacing = MIN_SPACING_M) {
  return thinTrack(points, null, spacing).points;
}

// 점과 고도를 함께 줄인다. 고도는 1m 단위로 저장한다 (없으면 null).
export function thinTrack(points, ele = null, spacing = MIN_SPACING_M) {
  const round = (v) => Math.round(v * 1e6) / 1e6;
  const out = [[round(points[0][0]), round(points[0][1])]];
  const kept = [0];
  for (let i = 1; i < points.length; i++) {
    const last = out[out.length - 1];
    const p = points[i];
    if (i === points.length - 1 || distanceMeters({ lat: last[0], lng: last[1] }, { lat: p[0], lng: p[1] }) >= spacing) {
      out.push([round(p[0]), round(p[1])]);
      kept.push(i);
    }
  }
  return { points: out, ele: ele ? kept.map((i) => Math.round(ele[i])) : null };
}

/** 저장된 점 목록으로 계산용 트랙을 만든다: 점마다 출발점부터의 누적 거리(m). ele: 점마다 고도(m) 또는 null. */
export function makeTrack(points, ele = null) {
  const cum = [0];
  for (let i = 1; i < points.length; i++) {
    cum.push(cum[i - 1] + distanceMeters({ lat: points[i - 1][0], lng: points[i - 1][1] }, { lat: points[i][0], lng: points[i][1] }));
  }
  return { points, cum, length: cum[cum.length - 1], ele: ele?.length === points.length ? ele : null };
}

/**
 * 위치를 트랙에 수직으로 내려 가장 가까운 곳을 찾는다.
 * @param range {from, to} 누적 거리(m) 범위. 이 범위에 걸친 선분만 본다. 없으면 트랙 전체.
 * @returns {{d: number, off: number}|null} d: 트랙 위 누적 거리(m), off: 트랙에서 떨어진 거리(m)
 */
export function projectOnTrack(track, loc, range = null) {
  const from = range ? range.from : -Infinity;
  const to = range ? range.to : Infinity;
  let best = null;
  for (let i = 1; i < track.points.length; i++) {
    if (track.cum[i] < from || track.cum[i - 1] > to) continue;
    const [aLat, aLng] = track.points[i - 1];
    const [bLat, bLng] = track.points[i];
    const k = Math.cos((aLat * Math.PI) / 180) * M_PER_DEG;
    const bx = (bLng - aLng) * k;
    const by = (bLat - aLat) * M_PER_DEG;
    const px = (loc.lng - aLng) * k;
    const py = (loc.lat - aLat) * M_PER_DEG;
    const len2 = bx * bx + by * by;
    let t = len2 ? (px * bx + py * by) / len2 : 0;
    t = Math.max(0, Math.min(1, t));
    const off = Math.hypot(px - t * bx, py - t * by);
    const d = track.cum[i - 1] + t * (track.cum[i] - track.cum[i - 1]);
    if (d < from - 1 || d > to + 1) continue;
    if (!best || off < best.off) best = { d, off };
  }
  return best;
}

// 누적 거리 d가 들어 있는 선분의 뒤쪽 점 번호 (1 이상)
function segmentAt(track, d) {
  let lo = 1;
  let hi = track.cum.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (track.cum[mid] < d) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** 트랙 위 누적 거리 d(m)의 고도(m). 고도가 없는 GPX면 null. */
export function eleAt(track, d) {
  if (!track.ele) return null;
  const x = Math.max(0, Math.min(track.length, d));
  const i = segmentAt(track, x);
  const seg = track.cum[i] - track.cum[i - 1];
  return track.ele[i - 1] + (track.ele[i] - track.ele[i - 1]) * (seg ? (x - track.cum[i - 1]) / seg : 0);
}

export const CLIMB_STEP_M = 5; // 이보다 작은 오르내림은 고도 자료의 잔떨림으로 보고 더하지 않는다

/** a~b(m) 사이에 오르고 내리는 높이의 합 {up, down} (m). 걷지 않는 구간(gaps)은 뺀다. 고도가 없으면 null. */
export function climbBetween(track, a, b, gaps = []) {
  if (!track.ele) return null;
  let up = 0;
  let down = 0;
  let from = a;
  const parts = [];
  for (const g of [...gaps].sort((x, y) => x.from - y.from)) {
    if (g.to <= from || g.from >= b) continue;
    if (g.from > from) parts.push([from, g.from]);
    from = g.to;
  }
  if (from < b) parts.push([from, b]);
  for (const [s, e] of parts) {
    let last = eleAt(track, s);
    const visit = (h) => {
      if (Math.abs(h - last) < CLIMB_STEP_M) return;
      if (h > last) up += h - last;
      else down += last - h;
      last = h;
    };
    for (let i = segmentAt(track, s); i < track.cum.length && track.cum[i] < e; i++) if (track.cum[i] > s) visit(track.ele[i]);
    visit(eleAt(track, e));
  }
  return { up, down };
}

/** 트랙 위 누적 거리 d(m)의 좌표. 점검 모드의 "트랙 위 지점 흉내"가 쓴다. */
export function pointAt(track, d) {
  const x = Math.max(0, Math.min(track.length, d));
  let i = 1;
  while (i < track.cum.length - 1 && track.cum[i] < x) i++;
  const seg = track.cum[i] - track.cum[i - 1];
  const t = seg ? (x - track.cum[i - 1]) / seg : 0;
  const [aLat, aLng] = track.points[i - 1];
  const [bLat, bLng] = track.points[i];
  return { lat: aLat + (bLat - aLat) * t, lng: aLng + (bLng - aLng) * t };
}

// 해 뜨고 지는 시각: 미국 해양대기청(NOAA) 태양 위치 근사식. 산 그늘과 높이는 반영하지 않는다.
const rad = (d) => (d * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;

function solar(jd) {
  const T = (jd - 2451545) / 36525;
  const L0 = (280.46646 + T * (36000.76983 + T * 0.0003032)) % 360;
  const M = 357.52911 + T * (35999.05029 - 0.0001537 * T);
  const e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);
  const C = Math.sin(rad(M)) * (1.914602 - T * (0.004817 + 0.000014 * T)) + Math.sin(rad(2 * M)) * (0.019993 - 0.000101 * T) + Math.sin(rad(3 * M)) * 0.000289;
  const omega = 125.04 - 1934.136 * T;
  const lambda = L0 + C - 0.00569 - 0.00478 * Math.sin(rad(omega));
  const eps = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60 + 0.00256 * Math.cos(rad(omega));
  const decl = deg(Math.asin(Math.sin(rad(eps)) * Math.sin(rad(lambda))));
  const y = Math.tan(rad(eps / 2)) ** 2;
  const eqTime = 4 * deg(y * Math.sin(2 * rad(L0)) - 2 * e * Math.sin(rad(M)) + 4 * e * y * Math.sin(rad(M)) * Math.cos(2 * rad(L0))
    - 0.5 * y * y * Math.sin(4 * rad(L0)) - 1.25 * e * e * Math.sin(2 * rad(M)));
  return { decl, eqTime };
}

/**
 * 그 날짜(YYYY-MM-DD, 그 장소의 날짜)의 해 뜨는·지는 시각과 시민박명(해가 6° 아래) 시각을 밀리초로 돌려준다.
 * 해가 지지 않거나 뜨지 않는 날은 그 값이 null이다.
 */
export function sunTimes(date, lat, lng) {
  const [y, m, d] = date.split('-').map(Number);
  const midnightUtc = Date.UTC(y, m - 1, d);
  const jd = (midnightUtc + (12 - lng / 15) * 3600000) / 86400000 + 2440587.5; // 그 장소의 정오 무렵
  const { decl, eqTime } = solar(jd);
  const noonMin = 720 - 4 * lng - eqTime; // UTC 자정부터 분
  const hourAngle = (altitude) => {
    const c = Math.cos(rad(90 - altitude)) / (Math.cos(rad(lat)) * Math.cos(rad(decl))) - Math.tan(rad(lat)) * Math.tan(rad(decl));
    return c < -1 || c > 1 ? null : deg(Math.acos(c));
  };
  const at = (min) => Math.round(midnightUtc + min * 60000);
  const rise = hourAngle(-0.833);
  const civil = hourAngle(-6);
  return {
    sunrise: rise === null ? null : at(noonMin - 4 * rise),
    sunset: rise === null ? null : at(noonMin + 4 * rise),
    civilDawn: civil === null ? null : at(noonMin - 4 * civil),
    civilDusk: civil === null ? null : at(noonMin + 4 * civil),
  };
}
