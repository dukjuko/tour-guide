// 서비스 워커: 앱 화면 파일만 저장해 인터넷 없이도 앱이 열리게 한다 (docs/plan.md 기술 구조).
// 지도 타일(OpenStreetMap 이용 조건)과 사진은 저장하지 않고, 바깥 주소 요청에는 끼어들지 않는다.
// 새 버전은 받아 두기만 하고, 화면의 "새 버전 적용" 버튼을 누르면 바꾼다 (2026-12-11 결정).
importScripts('js/version.js');

const CACHE = `tour-guide-${self.APP_VERSION}`;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(self.APP_FILES.map((f) => new Request(f, { cache: 'reload' })))));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith('tour-guide-') && key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data === 'apply-update') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    // 앱 주소로 여는 요청은 저장한 index.html로 연다 (#home 같은 주소 뒷부분은 서버로 가지 않는다).
    const hit = req.mode === 'navigate' ? await cache.match('index.html') : await cache.match(req, { ignoreSearch: true });
    return hit ?? fetch(req);
  })());
});
