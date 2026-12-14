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
 * @param options.points [{lat, lng, label, current, popup: () => Element}] label: 단계 순서 번호("3", 같은 곳이면 "3·4").
 *   label이 없으면 지도 표시용 작은 회색 점이다. 이름표는 늘 띄우지 않는다 (점이 많은 날 겹치고 내 위치를 가려서).
 *   이름은 점을 누르면 팝업으로, 번호는 지도 아래 목록으로 본다.
 * @param options.me {lat, lng, accuracy} | null
 * @param options.focus [{lat, lng}] "지금 단계로" 버튼이 보이게 맞추는 점들 (지금 단계와 가까이 있는 내 위치).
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
    // 날짜를 고르면 그날 장소들이 한 화면에 들어오게 연다 (2026-12-14 덕주 요청).
    showAll();
  }
}

function fitTo(list) {
  if (!view.map || !list.length) return;
  if (list.length === 1) view.map.setView(list[0], 16);
  else view.map.fitBounds(list, { padding: [40, 40], maxZoom: 16 });
}

// "하루 전체 보기": 그날 장소들만 다 보이게. 내 위치는 점으로만 그리고 맞추는 데 넣지 않는다
// (여행 전 한국에서 열면 한국까지 넣느라 일본 전체가 보였다, 2026-12-14).
export function showAll() {
  fitTo(view.options.points.map((p) => [p.lat, p.lng]));
}

// "지금 단계로": 지금 단계, 다음 단계, 내 위치가 보이게
export function showFocus() {
  fitTo((view.options.focus ?? []).map((p) => [p.lat, p.lng]));
}
