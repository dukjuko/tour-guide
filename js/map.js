// 지도 (docs/plan.md 기능 5): 그날 단계 위치와 내 위치를 한눈에 본다. 길 안내는 구글맵 길찾기로 넘긴다.
// Leaflet은 지도 화면을 열 때만 불러온다 (배터리 원칙 2). 타일은 그때그때 받고 저장하지 않는다.
// 바탕 지도 (2026-12-14 덕주 요청: 가족이 일본어를 못 읽음): OpenFreeMap 벡터 지도(Liberty 스타일)를 MapLibre로 그린다.
// 이 스타일은 이름을 "로마자 + 일본어"로 함께 쓴다. API 키가 필요 없다. WebGL이 없거나 MapLibre·스타일을 못 불러오면
// 예전 OpenStreetMap 그림 타일(일본어만)로 돌아간다.
// 화면은 통째로 다시 그리지만 지도 요소는 하나를 계속 써서, 다시 그릴 때 지도가 새로 만들어지지 않게 한다.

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

const view = { container: null, map: null, layer: null, fitKey: null, options: null, base: null, baseLayer: null, vectorBusy: false, trackLayer: null, track: null };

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
    const layer = L.maplibreGL({ style: VECTOR_STYLE, attributionControl: { customAttribution: VECTOR_ATTRIBUTION } });
    setBase(L, 'vector', layer);
    const gl = layer.getMaplibreMap();
    let loaded = false;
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
 * @param options.points [{lat, lng, label, current, popup: () => Element}] label: 단계 순서 번호("3", 같은 곳이면 "3·4").
 *   label이 없으면 지도 표시용 작은 회색 점이다. 이름표는 늘 띄우지 않는다 (점이 많은 날 겹치고 내 위치를 가려서).
 *   이름은 점을 누르면 팝업으로, 번호는 지도 아래 목록으로 본다.
 * @param options.me {lat, lng, accuracy} | null
 * @param options.focus [{lat, lng}] "지금 단계로" 버튼이 보이게 맞추는 점들 (지금 단계와 가까이 있는 내 위치).
 * @param options.route [{from:{lat,lng}, to:{lat,lng}, passed, focus, dim}] 이동 순서 선. 직선 점선과 가운데 화살표로 그린다 (누를 수 없음).
 *   focus: 고른 단계로 들어오는 선 (굵게), dim: 고른 단계가 있을 때 나머지 선 (흐리게).
 * @param options.fit [{lat, lng}] | null 처음 열 때 맞출 점들 (단계 상세에서 고른 단계). 없으면 하루 전체에 맞춘다.
 * @param options.track [[위도, 경도]...] | 없음. 걷기 모드에서 그날 GPX 트랙 (screen-map.js). 파란 실선으로 그리고 "하루 전체 보기" 맞춤에 넣는다.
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
  const { points, me, fitKey, onPick, route = [] } = view.options;
  if (!view.map) {
    // 흐려지는 효과는 끈다 (배터리 원칙 4). 확대는 0.25 단위로 맞춰 점들이 화면을 채우게 한다.
    view.map = L.map(view.container, { zoomControl: true, fadeAnimation: false, zoomSnap: 0.25 });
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
  for (const p of points) {
    // 번호 점: 글은 숫자와 "·"뿐이라 HTML로 넣어도 안전하지만, 그래도 글자만 남긴다.
    const marker = p.label
      ? L.marker([p.lat, p.lng], {
        icon: L.divIcon({ className: `step-marker${p.current ? ' current' : ''}`, html: `<span>${String(p.label).replace(/[^0-9·]/g, '')}</span>`, iconSize: [0, 0] }),
        zIndexOffset: p.current ? 1000 : 0,
      })
      : L.circleMarker([p.lat, p.lng], { radius: 5, color: '#0b1a2a', weight: 1, fillColor: '#9aa4af', fillOpacity: 0.95 });
    marker.addTo(view.layer);
    if (p.popup) marker.bindPopup(() => p.popup());
  }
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
    // 날짜를 고르면 그날 장소들이 한 화면에 들어오게 연다 (2026-12-14 덕주 요청).
    // 단계 상세의 "지도에서 보기"로 왔으면 그 단계 장소와 앞·뒤 단계 장소에 딱 맞춘다 (screen-map.js stepFit).
    if (view.options.fit?.length) fitTo(view.options.fit.map((p) => [p.lat, p.lng]));
    else showAll();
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
}

// 점이 하나면 확대 16 (주변 길이 보이게). 여럿이면 그 점들에 맞추되, 가까운 곳끼리는 확대 17까지 (2026-12-16 덕주 요청,
// 전에는 16에서 멈춰 몇십 m 떨어진 점들이 작게 모여 보였다). 이 맞춤은 "지도에서 보기", "하루 전체 보기", "지금 단계로"가 함께 쓴다.
// 여백 40px: 지도 안에서 점을 가리는 것은 Leaflet 확대 버튼(왼쪽 위, 바깥 10px + 34×64px)과 출처 표시(오른쪽 아래 한 줄)뿐이고,
// 번호 점은 지름 26~32px다. "고른 단계" 줄, 번호 목록, 아래 탭은 지도 밖에 있어 지도를 가리지 않는다 (css/app.css .map).
function fitTo(list) {
  if (!view.map || !list.length) return;
  if (list.length === 1) view.map.setView(list[0], 16);
  else view.map.fitBounds(list, { padding: [40, 40], maxZoom: 17 });
}

// "하루 전체 보기": 그날 장소들(걷기 모드면 트랙까지) 다 보이게. 내 위치는 점으로만 그리고 맞추는 데 넣지 않는다
// (여행 전 한국에서 열면 한국까지 넣느라 일본 전체가 보였다, 2026-12-14).
// 걷기 모드에서 그날 GPX 트랙을 그렸으면 트랙 전체도 화면에 들어오게 맞춘다 (2026-12-16 덕주 요청 "1번 가즈아":
// 단계 점에만 맞추면 트랙 끝이 화면 밖으로 나갔다). 트랙은 점이 수천 개라 남북·동서 끝 두 점(모서리)만 더한다.
// 트랙이 없으면(일반 여행, GPX를 안 불러온 날) 전처럼 단계 점에만 맞춘다. 날짜를 처음 열 때도 이 맞춤을 쓴다.
export function showAll() {
  const list = view.options.points.map((p) => [p.lat, p.lng]);
  const track = view.options.track;
  fitTo(track?.length > 1 ? [...list, ...trackCorners(track)] : list);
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

// "지금 단계로": 지금 단계(좌표가 없으면 다음 단계)와 가까이 있는 내 위치가 보이게 (screen-map.js focus)
export function showFocus() {
  fitTo((view.options.focus ?? []).map((p) => [p.lat, p.lng]));
}
