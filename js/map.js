// 지도 (docs/plan.md 기능 5): 그날 단계 위치와 내 위치를 한눈에 본다. 길 안내는 구글맵 길찾기로 넘긴다.
// Leaflet은 지도 화면을 열 때만 불러온다 (배터리 원칙 2). 타일은 OpenStreetMap에서 그때그때 받고 저장하지 않는다.
// 화면은 통째로 다시 그리지만 지도 요소는 하나를 계속 써서, 다시 그릴 때 지도가 새로 만들어지지 않게 한다.

const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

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

const view = { container: null, map: null, layer: null, fitKey: null, options: null };

/**
 * 지도 요소를 돌려준다. 같은 요소를 계속 쓴다.
 * @param options.points [{lat, lng, main, current, popup: () => Element}] main: 도착 판정 좌표(아니면 지도 표시용).
 *   지도 위에는 이름표를 늘 띄우지 않는다 (점이 많은 날 겹치고 내 위치를 가려서). 이름은 점을 누르면 팝업으로 본다.
 * @param options.me {lat, lng, accuracy} | null
 * @param options.fitKey 바뀌면 점들이 다 보이게 지도를 맞춘다 (같으면 사용자가 옮긴 지도를 그대로 둔다)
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
  const { points, me, fitKey, onPick } = view.options;
  if (!view.map) {
    // 흐려지는 효과는 끈다 (배터리 원칙 4). 확대는 0.25 단위로 맞춰 점들이 화면을 채우게 한다.
    view.map = L.map(view.container, { zoomControl: true, fadeAnimation: false, zoomSnap: 0.25 });
    L.tileLayer(TILE_URL, { maxZoom: 19, attribution: ATTRIBUTION }).addTo(view.map);
    view.layer = L.layerGroup().addTo(view.map);
    view.map.on('click', (ev) => view.options.onPick?.({ lat: ev.latlng.lat, lng: ev.latlng.lng }));
    view.map.setView([35.68, 139.76], 12);
  }
  // 화면을 다시 그리면서 요소가 옮겨졌으므로 크기를 다시 잰다.
  requestAnimationFrame(() => view.map.invalidateSize());
  view.container.classList.toggle('picking', Boolean(onPick));

  view.layer.clearLayers();
  for (const p of points) {
    const marker = L.circleMarker([p.lat, p.lng], {
      radius: p.main ? (p.current ? 11 : 8) : 5,
      color: p.current ? '#ffffff' : '#0b1a2a',
      weight: p.current ? 3 : 1,
      fillColor: p.main ? '#6cb6ff' : '#9aa4af',
      fillOpacity: 0.95,
    }).addTo(view.layer);
    if (p.popup) marker.bindPopup(() => p.popup());
  }
  if (me) {
    L.circle([me.lat, me.lng], { radius: me.accuracy, color: '#7ee2a8', weight: 1, fillOpacity: 0.12, interactive: false }).addTo(view.layer);
    L.circleMarker([me.lat, me.lng], { radius: 7, color: '#ffffff', weight: 2, fillColor: '#3fb975', fillOpacity: 1 })
      .bindTooltip('내 위치', { direction: 'top' }).addTo(view.layer);
  }

  if (fitKey !== view.fitKey) {
    view.fitKey = fitKey;
    const all = points.map((p) => [p.lat, p.lng]);
    if (me) all.push([me.lat, me.lng]);
    if (all.length === 1) view.map.setView(all[0], 15);
    else if (all.length) view.map.fitBounds(all, { padding: [30, 30], maxZoom: 16 });
  }
}
