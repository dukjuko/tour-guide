// 앱 버전과 인터넷 없이도 앱이 열리도록 서비스 워커가 저장하는 파일 목록.
// 화면(window)과 서비스 워커(importScripts) 양쪽에서 읽는 일반 스크립트다.
// APP_VERSION의 뒷부분은 아래 파일들의 내용으로 계산한 값이다. 파일을 고치면 `node scripts/update-version.mjs`로 다시 계산한다
// (npm test가 맞는지 확인한다). 이 값이 바뀌어야 폰의 앱이 새 버전을 받는다.
self.APP_VERSION = '2026-12-16.a452089e';
self.APP_FILES = [
  './',
  'index.html',
  'manifest.json',
  'css/app.css',
  'js/app.js',
  'js/dom.js',
  'js/geo.js',
  'js/inspect.js',
  'js/map.js',
  'js/progress.js',
  'js/screen-home.js',
  'js/screen-info.js',
  'js/screen-map.js',
  'js/screen-parts.js',
  'js/screen-settings.js',
  'js/screen-step.js',
  'js/screen-timeline.js',
  'js/trip-format.js',
  'js/version.js',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'lib/leaflet/leaflet.js',
  'lib/leaflet/leaflet.css',
  'lib/leaflet/images/layers.png',
  'lib/leaflet/images/layers-2x.png',
  'lib/leaflet/images/marker-icon.png',
  'lib/leaflet/images/marker-icon-2x.png',
  'lib/leaflet/images/marker-shadow.png',
  'lib/maplibre/maplibre-gl.js',
  'lib/maplibre/maplibre-gl.css',
  'lib/maplibre/leaflet-maplibre-gl.js',
];
