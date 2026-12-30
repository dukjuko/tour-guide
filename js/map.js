// 지도 (docs/plan.md 기능 5): 그날 단계 위치와 내 위치를 한눈에 본다. 길 안내는 구글맵 길찾기로 넘긴다.
// Leaflet은 지도 화면을 열 때만 불러온다 (배터리 원칙 2). 타일은 그때그때 받고 저장하지 않는다.
// 바탕 지도 (2026-12-14 덕주 요청: 가족이 일본어를 못 읽음): OpenFreeMap 벡터 지도(Liberty 스타일)를 MapLibre로 그린다.
// 이 스타일은 이름을 "로마자 + 일본어"로 함께 쓰고, 한글 이름이 있으면 한글로 바꾼다 (koreanNames, 2026-12-30). 히라가나 읽기만 있으면 한글로 옮긴다 (map-names.js). API 키가 필요 없다. WebGL이 없거나 MapLibre·스타일을 못 불러오면
// 예전 OpenStreetMap 그림 타일(일본어만)로 돌아간다.
// 화면은 통째로 다시 그리지만 지도 요소는 하나를 계속 써서, 다시 그릴 때 지도가 새로 만들어지지 않게 한다.

import { koreanTiles } from './map-names.js';

const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
const VECTOR_STYLE = 'https://tiles.openfreemap.org/styles/liberty';
const VECTOR_ATTRIBUTION = '<a href="https://openfreemap.org">OpenFreeMap</a> &copy; <a href="https://www.openmaptiles.org/">OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

// 이동 순서 선과 화살표 색 (css/app.css .route-arrow와 같은 값)
const ROUTE_COLOR = '#6a1fb0';
// 걷기 모드 GPX 트랙 색 (2026-12-16 덕주 요청 "3번 PR 만들기"): 진한 파랑 실선. 이동 순서 선(보라 점선), 번호 점(살구),
// 내 위치(초록)와 다르게 보이게 하고, 흰 테두리를 깔아 바탕 지도가 없어도(인터넷이 없어도) 선이 보이게 한다.
const TRACK_COLOR = '#0b5ed7';

let loading = null;

export function loadLeaflet() {
  if (window.L) return Promise.resolve(window.L);
  if (!loading) {
    loading = new Promise((resolve, reject) => {
      const css = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: 'lib/leaflet/leaflet.css' });
      const script = Object.assign(document.createElement('script'), { src: 'lib/leaflet/leaflet.js' });
      script.onload = () => resolve(window.L);
      script.onerror = () => {
        loading = null;
        reject(new Error('Leaflet을 불러오지 못했습니다.'));
      };
      document.head.append(css, script);
    });
  }
  return loading;
}

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const script = Object.assign(document.createElement('script'), { src });
    script.onload = resolve;
    script.onerror = () => reject(new Error(`${src}을 불러오지 못했습니다.`));
    document.head.append(script);
  });
}

let vectorLoading = null;
// MapLibre와 Leaflet 연결 플러그인. 플러그인은 전역 maplibregl이 있어야 해서 차례로 불러온다.
function loadVector() {
  if (window.L?.maplibreGL) return Promise.resolve();
  if (!vectorLoading) {
    document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: 'lib/maplibre/maplibre-gl.css' }));
    vectorLoading = loadScript('lib/maplibre/maplibre-gl.js')
      .then(() => loadScript('lib/maplibre/leaflet-maplibre-gl.js'))
      .catch((e) => { vectorLoading = null; throw e; });
  }
  return vectorLoading;
}

function webglSupported() {
  try {
    const c = document.createElement('canvas');
    return Boolean(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

const view = { container: null, map: null, layer: null, fitKey: null, options: null, base: null, baseLayer: null, vectorBusy: false, trackLayer: null, track: null, pins: null, mode: null, picked: null };

function setBase(L, kind, layer) {
  if (view.baseLayer) view.map.removeLayer(view.baseLayer);
  view.base = kind;
  view.baseLayer = layer.addTo(view.map);
  view.container.dataset.base = kind; // 시험용: vector 또는 raster
}

function useRaster(L) {
  if (view.base === 'raster') return;
  setBase(L, 'raster', L.tileLayer(TILE_URL, { maxZoom: 19, attribution: ATTRIBUTION }));
}

async function useVector(L) {
  if (view.vectorBusy) return;
  if (!webglSupported()) return useRaster(L);
  view.vectorBusy = true;
  try {
    await loadVector();
    const layer = L.maplibreGL({ style: VECTOR_STYLE, transformRequest: koreanTiles(window.maplibregl), attributionControl: { customAttribution: VECTOR_ATTRIBUTION } });
    setBase(L, 'vector', layer);
    const gl = layer.getMaplibreMap();
    let loaded = false;
    gl.once('styledata', () => koreanNames(gl));
    gl.once('load', () => { loaded = true; });
    // 스타일을 못 받는 등 처음 그리기 전에 오류가 나면 그림 타일로 돌아간다. 그린 뒤의 타일 오류(인터넷 끊김 등)는 그대로 둔다.
    gl.on('error', () => { if (!loaded && view.baseLayer === layer) useRaster(L); });
  } catch {
    useRaster(L);
  } finally {
    view.vectorBusy = false;
  }
}

/**
 * 지도 요소를 돌려준다. 같은 요소를 계속 쓴다.
 * @param options.points [{lat, lng, nums, passed, flag, pick} | {lat, lng, popup: () => Element}] nums: 단계 순서 번호들 (같은 곳이면 여럿).
 *   flag {name, word, shown, kind, mode} | null: 이름표를 다는 곳 (지금·다음·고른 곳뿐이라 겹치지 않는다). pick: 누르면 부른다.
 *   nums가 없으면 함께 보는 곳을 나타내는 작은 회색 점이고, 누르면 팝업이 뜬다.
 * @param options.me {lat, lng, accuracy} | null
 * @param options.near [{lat, lng}] "가까이" 버튼이 맞추는 점들 (screen-map.js nearFit).
 * @param options.route [{from:{lat,lng}, to:{lat,lng}, passed, focus, dim}] 이동 순서 선. 직선 점선과 가운데 화살표로 그린다 (누를 수 없음).
 *   focus: 고른 단계로 들어오는 선 (굵게), dim: 고른 단계가 있을 때 나머지 선 (흐리게).
 * @param options.fit [{lat, lng}] | null 처음 열 때 맞출 점들 (단계 상세에서 고른 단계). 없으면 하루 전체에 맞춘다.
 * @param options.track [[위도, 경도]...] | 없음. 걷기 모드에서 그날 GPX 트랙 (screen-map.js). 파란 실선으로 그리고 "하루 전체" 맞춤에 넣는다.
 * @param options.fitKey 바뀌면 지도를 다시 맞춘다 (같으면 사용자가 옮긴 지도를 그대로 둔다)
 * @param options.onPick 있으면 지도를 누른 곳의 좌표로 부른다 (점검 모드 위치 고르기)
 */
export function mapElement(options) {
  if (!view.container) {
    view.container = document.createElement('div');
    view.container.className = 'map';
    view.container.dataset.test = 'map';
  }
  view.options = options;
  loadLeaflet().then((L) => update(L)).catch(() => {
    view.container.textContent = '지도를 불러오지 못했어요. 단계 목록과 길찾기는 그대로 쓸 수 있어요.';
  });
  return view.container;
}

function update(L) {
  const { me, fitKey, onPick, route = [] } = view.options;
  if (!view.map) {
    // 움직이는 효과는 끈다 (배터리 원칙 4). 확대는 0.25 단위로 맞춰 점들이 화면을 채우게 한다. 확대 버튼은 두지 않는다 (두 손가락으로, 2026-12-30)
    view.map = L.map(view.container, { zoomControl: false, fadeAnimation: false, zoomAnimation: false, markerZoomAnimation: false, zoomSnap: 0.25 });
    view.map.attributionControl.setPrefix(false); // 저작자 표시가 한 줄에 들어오게
    view.map.on('moveend', () => drawPins(L)); // 확대가 바뀌면 겹치는 핀을 다시 모은다
    useVector(L);
    view.layer = L.layerGroup().addTo(view.map);
    view.map.on('click', (ev) => view.options.onPick?.({ lat: ev.latlng.lat, lng: ev.latlng.lng }));
    view.map.setView([35.68, 139.76], 12);
  }
  // 화면을 다시 그리면서 요소가 옮겨졌으므로 크기를 다시 잰다.
  requestAnimationFrame(() => view.map.invalidateSize());
  view.container.classList.toggle('picking', Boolean(onPick));

  drawTrack(L, view.options.track ?? null);
  view.layer.clearLayers();
  // 이동 순서 선을 먼저 그린다 (점 아래에 깔리고, 누를 수 없어 점을 가리지 않는다).
  // 강조할 선은 마지막에 그려 다른 선 위에 오게 한다 (같은 길로 오가는 날 겹쳐도 보이게).
  for (const seg of [...route].sort((x, y) => Number(Boolean(x.focus)) - Number(Boolean(y.focus)))) {
    const a = [seg.from.lat, seg.from.lng];
    const b = [seg.to.lat, seg.to.lng];
    // 고른 단계로 들어오는 선(focus)은 굵고 진하게, 나머지(dim)와 지나온 선(passed)은 흐리게. 실제 길이 아니라서 강조해도 점선이다.
    const faded = seg.dim || (seg.passed && !seg.focus);
    const kind = seg.focus ? ' focus' : faded ? ' passed' : '';
    // 색 (2026-12-16 덕주 요청: 살구색 선이 주황·노랑 큰길이 많은 바탕 지도에서 잘 안 보였다): 진한 보라 ROUTE_COLOR에
    // 흰 테두리. 바탕 지도(OpenFreeMap Liberty)에 보라 계열이 거의 없고, 번호 점(살구), 내 위치(초록), 회색 점과도 겹치지 않는다.
    // 흰 테두리는 2px 더 굵은 흰 실선을 먼저 깔아 만든다 (어느 바탕 위에서도 선이 떠 보이게).
    const weight = seg.focus ? 5 : 3;
    const opacity = seg.focus ? 1 : faded ? 0.35 : 0.95;
    L.polyline([a, b], { color: '#ffffff', weight: weight + 4, opacity: opacity * 0.85, interactive: false, className: `route-casing${kind}` }).addTo(view.layer);
    L.polyline([a, b], { color: ROUTE_COLOR, weight, opacity, dashArray: seg.focus ? '10 7' : '6 6', interactive: false, className: `route-line${kind}` }).addTo(view.layer);
    // 화살표 방향: 메르카토르 투영은 각도를 지키므로 확대 0에서 잰 각도를 그대로 쓴다.
    const pa = view.map.project(a, 0);
    const pb = view.map.project(b, 0);
    const deg = (Math.atan2(pb.y - pa.y, pb.x - pa.x) * 180) / Math.PI;
    // 가운데보다 조금 앞(60%)에 둔다. 갔다가 같은 길로 돌아오는 날(하코네 왕복) 두 화살표가 한 자리에 겹치지 않게.
    L.marker([a[0] + (b[0] - a[0]) * 0.6, a[1] + (b[1] - a[1]) * 0.6], {
      icon: L.divIcon({ className: `route-arrow${kind}`, html: `<span style="transform: translate(-50%, -50%) rotate(${deg.toFixed(1)}deg)"></span>`, iconSize: [0, 0] }),
      interactive: false, keyboard: false, zIndexOffset: seg.focus ? -500 : -1000,
    }).addTo(view.layer);
  }
  view.pins = L.layerGroup().addTo(view.layer);
  drawPins(L);
  if (me) {
    L.circle([me.lat, me.lng], { radius: me.accuracy, color: '#7ee2a8', weight: 1, fillOpacity: 0.12, interactive: false }).addTo(view.layer);
    L.circleMarker([me.lat, me.lng], { radius: 7, color: '#ffffff', weight: 2, fillColor: '#3fb975', fillOpacity: 1 })
      .bindTooltip('내 위치', { direction: 'top' }).addTo(view.layer);
  }

  if (fitKey !== view.fitKey) {
    view.fitKey = fitKey;
    // 인터넷이 없을 때 처음 열어 그림 타일(일본어만)이 되었으면, 지도를 다시 열거나 날짜를 바꿀 때 한 번 더 해 본다
    // (2026-12-23 정합성 검토: 전에는 앱을 껐다 켤 때까지 일본어 지도로 남았다). 30초마다 다시 그릴 때는 하지 않는다 (배터리).
    if (view.base === 'raster' && navigator.onLine !== false && webglSupported()) useVector(L);
    // 여행 중인 날과 고른 단계는 그 둘레에, 다른 날짜는 그날 장소들이 한 화면에 들어오게 연다 (2026-12-30 덕주 결정).
    if (view.options.fit?.length) {
      view.mode = 'near';
      fitTo(view.options.fit.map((p) => [p.lat, p.lng]));
    } else showAll();
  }
}

// 걷기 모드 GPX 트랙 ([[위도, 경도]...], 폰에 저장된 간추린 점). 일반 여행에서는 넘어오지 않아(null) 아무것도 만들지 않는다.
// 트랙은 점이 수천 개라 30초마다 다시 그리지 않는다: 트랙 배열이 바뀔 때만(다른 날짜, GPX를 새로 불러옴) 따로 둔 층을 다시 만든다.
// 위치·인터넷을 쓰지 않고 저장된 점을 선으로 그리기만 한다. 층은 이동 순서 선보다 먼저 지도에 올려 선과 점 아래에 깔린다
// (이동 순서 선은 다시 그릴 때마다 새로 올라가므로 늘 트랙 위에 온다). 누를 수 없어 점을 가리지 않는다.
function drawTrack(L, track) {
  if (track === view.track) return;
  view.track = track;
  if (!view.trackLayer) {
    if (!track) return;
    view.trackLayer = L.layerGroup().addTo(view.map);
  }
  view.trackLayer.clearLayers();
  if (!(track?.length > 1)) return;
  L.polyline(track, { color: '#ffffff', weight: 7, opacity: 0.85, interactive: false, className: 'gpx-track-casing' }).addTo(view.trackLayer);
  L.polyline(track, { color: TRACK_COLOR, weight: 4, opacity: 0.9, interactive: false, className: 'gpx-track' }).addTo(view.trackLayer);
}

// 지도 탭을 떠나면 부른다. 다시 들어오면 (같은 날, 같은 단계라도) 처음처럼 다시 맞춘다.
export function forgetFit() {
  view.fitKey = null;
  view.mode = null;
  view.picked = null;
}

/** 지도 안에서(핀, 목록, ‹ ›) 고른 단계. 지도를 떠나면 잊어, 단계 상세의 "지도에서 보기"와 가린다 (맞추는 범위가 다르다) */
export const markPicked = (id) => { view.picked = id; };
export const isPicked = (id) => view.picked === id;

/** 지금 맞춤이 'near'인지 'all'인지. 이 맞춤 열쇠로 아직 열지 않았으면 first */
export function mapMode(fitKey, first) {
  return view.fitKey === fitKey && view.mode ? view.mode : first;
}

// 점이 하나면 확대 16 (주변 길이 보이게). 여럿이면 그 점들에 맞추되, 가까운 곳끼리는 확대 17까지 (2026-12-16 덕주 요청,
// 전에는 16에서 멈춰 몇십 m 떨어진 점들이 작게 모여 보였다). 여백은 이름표(높이 약 48px, 핀 위)와 오른쪽 위 전환 버튼이
// 들어갈 만큼이다. 좁은 화면에서는 옆 여백을 줄인다.
function fitTo(list, bottom = 36) {
  if (!view.map || !list.length) return;
  view.map.invalidateSize({ pan: false });
  const size = view.map.getSize();
  const side = Math.min(78, size.x * 0.2);
  const top = Math.min(112, size.y * 0.36);
  if (list.length === 1) view.map.setView(list[0], 16, { animate: false });
  else view.map.fitBounds(list, { paddingTopLeft: [side, top], paddingBottomRight: [side, bottom], maxZoom: 17, animate: false });
}

// "하루 전체": 그날 장소들(걷기 모드면 트랙까지) 다 보이게. 내 위치는 점으로만 그리고 맞추는 데 넣지 않는다
// (여행 전 한국에서 열면 한국까지 넣느라 일본 전체가 보였다, 2026-12-14).
// 걷기 모드에서 그날 GPX 트랙을 그렸으면 트랙 전체도 화면에 들어오게 맞춘다 (2026-12-16 덕주 요청 "1번 가즈아":
// 단계 점에만 맞추면 트랙 끝이 화면 밖으로 나갔다). 트랙은 점이 수천 개라 남북·동서 끝 두 점(모서리)만 더한다.
// 트랙이 없으면(일반 여행, GPX를 안 불러온 날) 전처럼 단계 점에만 맞춘다. 날짜를 처음 열 때도 이 맞춤을 쓴다.
export function showAll() {
  view.mode = 'all';
  const list = view.options.points.map((p) => [p.lat, p.lng]);
  const track = view.options.track;
  fitTo(track?.length > 1 ? [...list, ...trackCorners(track)] : list, 66); // 핀이 몰려 이름표가 아래로 내려갈 자리까지
}

function trackCorners(track) {
  let [s, w] = track[0];
  let [n, e] = track[0];
  for (const [lat, lng] of track) {
    if (lat < s) s = lat;
    if (lat > n) n = lat;
    if (lng < w) w = lng;
    if (lng > e) e = lng;
  }
  return [[s, w], [n, e]];
}

// "가까이": 보고 있는 단계와 그 앞뒤, 가까이 있는 내 위치 (screen-map.js nearFit)
export function showNear() {
  view.mode = 'near';
  fitTo((view.options.near ?? []).map((p) => [p.lat, p.lng]));
}

// 바탕 지도의 이름: 지도 자료에 한글 이름이 있으면 한글 아래에 현지 이름을 적는다 (표지판과 맞춰 볼 수 있게). 없으면 스타일대로 로마자와 현지 이름.
function koreanNames(gl) {
  try {
    for (const layer of gl.getStyle().layers) {
      const field = layer.layout?.['text-field'];
      if (!JSON.stringify(field)?.includes('name:latin')) continue;
      const line = ['line', 'line-center'].includes(layer.layout['symbol-placement']);
      gl.setLayoutProperty(layer.id, 'text-field', ['case', ['!', ['has', 'name:ko']], field,
        ['==', ['get', 'name:ko'], ['get', 'name']], ['get', 'name'],
        ['concat', ['get', 'name:ko'], line ? ' ' : '\n', ['get', 'name']]]);
    }
  } catch { /* 이름을 못 바꿔도 지도는 그대로 쓴다 */ }
}

const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const PIN_GAP = 34; // 이보다 가까운 핀은 하나로 모은다 (px)
const pinText = (nums) => (nums.length <= 3 ? nums.join('·') : nums.at(-1) - nums[0] === nums.length - 1 ? `${nums[0]}~${nums.at(-1)}` : `${nums[0]} 외 ${nums.length - 1}개`);

// 핀과 이름표. 겹치는 핀은 모으고, 이름표 바로 곁의 핀은 이름표 안에 "외 N개"(단계 수)로 적는다. 지도를 움직인 뒤에만 다시 그린다.
function drawPins(L) {
  if (!view.pins || !view.options) return;
  view.pins.clearLayers();
  const { points } = view.options;
  const at = (p) => view.map.latLngToContainerPoint([p.lat, p.lng]);
  const place = (list) => list.map((p) => [p.lat, p.lng]);
  const flags = points.filter((p) => p.flag).sort((a, b) => Number(b.flag.shown) - Number(a.flag.shown)).map((p) => ({ p, xy: at(p), near: [] }));
  const groups = [];
  for (const p of points) {
    if (!p.nums) {
      L.circleMarker([p.lat, p.lng], { radius: 5, color: '#0b1a2a', weight: 1, fillColor: '#9aa4af', fillOpacity: 0.95 }).bindPopup(() => p.popup()).addTo(view.pins);
      continue;
    }
    if (p.flag) continue;
    const xy = at(p);
    const flag = flags.find((f) => f.xy.distanceTo(xy) < PIN_GAP);
    if (flag) { flag.near.push(p); continue; }
    const group = groups.find((g) => { // 숫자가 많아 넓은 핀은 옆으로 더 넉넉히 본다
      const wide = 6 * (g.list.concat(p).flatMap((q) => q.nums).length - 2);
      return Math.hypot(Math.max(0, Math.abs(g.xy.x - xy.x) - Math.max(0, wide)), g.xy.y - xy.y) < PIN_GAP;
    });
    if (group) group.list.push(p);
    else groups.push({ xy, list: [p] });
  }
  for (const { list } of groups) {
    const nums = list.flatMap((p) => p.nums).sort((a, b) => a - b);
    const mid = (k) => list.reduce((sum, p) => sum + p[k], 0) / list.length;
    L.marker([mid('lat'), mid('lng')], { icon: L.divIcon({ className: `step-marker${list.every((p) => p.passed) ? ' passed' : ''}`, html: `<span>${pinText(nums)}</span>`, iconSize: [0, 0] }) })
      .on('click', () => (list.length > 1 ? fitTo(place(list)) : list[0].pick())).addTo(view.pins);
  }
  const size = view.map.getSize();
  const labels = [];
  const seg = view.container.parentElement?.querySelector('.map-seg'); // 오른쪽 위 전환 버튼 자리
  const bar = { x: size.x - (seg?.offsetWidth ?? 0) - 14, y: 0, w: (seg?.offsetWidth ?? 0) + 14, h: (seg?.offsetHeight ?? 0) + 14 };
  for (const { p, xy, near } of flags) {
    const { flag } = p;
    const node = document.createElement('span');
    node.dataset.kind = flag.kind;
    if (flag.mode) node.dataset.mode = flag.mode;
    const text = document.createElement('em');
    const count = near.reduce((n, q) => n + q.nums.length, 0);
    text.append(Object.assign(document.createElement('small'), { textContent: count ? `${flag.word} · 외 ${count}개` : flag.word }), Object.assign(document.createElement('b'), { textContent: flag.name }));
    node.append(document.createElement('i'), text);
    const marker = L.marker([p.lat, p.lng], { icon: L.divIcon({ className: `map-flag${flag.shown ? ' shown' : ''}`, html: node, iconSize: [0, 0] }), zIndexOffset: flag.shown ? 3000 : 2000 })
      .on('click', () => (near.length ? fitTo(place([p, ...near])) : p.pick())).addTo(view.pins);
    // 자리 고르기: 핀 위와 아래, 이름까지와 "다음"만(이름은 카드와 목록에 있다) 가운데 가장 덜 가리는 것.
    // 화면 끝에서는 옆으로 밀고, 화살표는 늘 그 자리를 가리킨다.
    const options = [];
    for (const short of [false, true]) {
      node.classList.toggle('short', short);
      const w = node.offsetWidth;
      const h = node.offsetHeight;
      // 왼쪽 끝 자리: 핀 가운데, 그리고 전환 버튼 왼쪽. 화살표가 이름표를 벗어나지 않는 만큼만 민다
      for (const [i, want] of [Math.min(size.x - w - 6, xy.x - w / 2), Math.min(bar.x - w, xy.x - w / 2)].entries()) for (const below of [false, true]) {
        const shift = Math.max(16 - w / 2, Math.min(w / 2 - 16, Math.max(6, want) + w / 2 - xy.x));
        const box = { x: xy.x + shift - w / 2, y: below ? xy.y + 11 : xy.y - 11 - h, w, h };
        const cost = (overlap(box, bar) ? 4 : 0) + (box.y < 2 || box.y + h > size.y - 2 ? 5 : 0)
          + (box.y + h > size.y - 18 ? 2 : 0) + (short ? (flag.shown ? 1.5 : 1) : 0) + (below ? 0.5 : 0) + i * 0.2;
        options.push({ short, below, shift, box, cost });
      }
    }
    labels.push({ marker, node, options });
  }
  // 이름표는 많아야 셋(고른 곳, 지금, 다음)이라 모든 짝을 견줘 고른다
  let best = { cost: Infinity };
  const choose = (i, picked, cost) => {
    if (cost >= best.cost) return;
    if (i === labels.length) { best = { cost, picked }; return; }
    for (const o of labels[i].options) choose(i + 1, [...picked, o], cost + o.cost + picked.filter((x) => overlap(x.box, o.box)).length * 6);
  };
  choose(0, [], 0);
  labels.forEach(({ marker, node }, i) => {
    const { short, below, shift } = best.picked[i];
    node.classList.toggle('short', short);
    node.style.setProperty('--shift', `${Math.round(shift)}px`);
    marker.getElement().classList.toggle('below', below);
  });
}
