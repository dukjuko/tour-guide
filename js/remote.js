// 드라이브 받아 오기 (2026-12-16 덕주 결정, docs/drive-fetch.md).
// 덕주가 배포한 구글 Apps Script 주소와 열쇠("연결")를 폰에 저장해 두고, 여행 목록과 진행용 파일·GPX를 받아 온다.
// 연결이 없는 폰에서는 아무것도 받지 않고 아무것도 저장하지 않는다. 진행용 파일을 직접 고르는 방법은 그대로 있다.

const LINK_KEY = 'tour-guide.link'; // {url, key, savedAt}
const REMOTE_KEY = 'tour-guide.remote'; // {trips, checkedAt, error, follow: {tripId, title, fileId, name, updated, gpx: {GPX 파일 번호: 고친 시각} | null} | null}
export const CHECK_EVERY_MS = 30 * 60 * 1000; // 여행 목록을 다시 확인하는 간격 (앱을 열어 둔 동안, 화면이 다시 보일 때)
const TIMEOUT_MS = 30000;
const EXEC_RE = /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/;
const KEY_RE = /^[A-Za-z0-9_-]{32,128}$/;

function b64urlToText(s) {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
  return new TextDecoder().decode(Uint8Array.from(b, (c) => c.charCodeAt(0)));
}
function textToB64url(t) {
  const bytes = new TextEncoder().encode(t);
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** 연결 글(앱 주소#link=…, 또는 #link= 뒤 글만)을 {url, key}로. 형식이 틀리면 null. */
export function parseLink(text) {
  const m = String(text ?? '').trim().match(/(?:#link=)?([A-Za-z0-9_-]{40,})\s*$/);
  if (!m) return null;
  try {
    const o = JSON.parse(b64urlToText(m[1]));
    if (!EXEC_RE.test(o?.u) || !KEY_RE.test(o?.k)) return null;
    return { url: o.u, key: o.k };
  } catch {
    return null;
  }
}

/** 다른 폰에 넘길 연결 주소 (QR에 담는다). appUrl: 이 앱의 주소 (# 앞) */
export function linkUrl(appUrl, link) {
  return `${appUrl.split('#')[0]}#link=${textToB64url(JSON.stringify({ u: link.url, k: link.key }))}`;
}

function read(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}

export const loadLink = () => read(LINK_KEY);
export function saveLink(link) {
  localStorage.setItem(LINK_KEY, JSON.stringify({ url: link.url, key: link.key, savedAt: new Date().toISOString() }));
}
/** 연결을 지운다. 이미 불러온 진행용 파일과 GPX는 그대로 남는다. */
export function forgetLink() {
  localStorage.removeItem(LINK_KEY);
  localStorage.removeItem(REMOTE_KEY);
}

export const loadRemote = () => read(REMOTE_KEY) ?? { trips: null, checkedAt: null, follow: null };
export function saveRemote(r) {
  localStorage.setItem(REMOTE_KEY, JSON.stringify(r));
}

// fetchFn: 시험에서 바꿔 끼운다. 키는 주소의 질의 글로 보낸다 (Apps Script 웹 앱은 머리글을 붙이면 다른 주소에서 못 받음).
async function call(link, params, fetchFn) {
  const q = new URLSearchParams({ key: link.key, ...params });
  const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), TIMEOUT_MS) : null;
  try {
    const res = await fetchFn(`${link.url}?${q}`, { signal: ctrl?.signal, cache: 'no-store' });
    const body = await res.json();
    if (body?.ok) return body;
    return { error: body?.error === 'key' ? 'key' : body?.error === 'file' ? 'file' : 'server', message: body?.message ?? null };
  } catch {
    return { error: 'network' };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** 여행 목록. {trips} 또는 {error: 'key'|'network'|'server'|'file'} */
export async function fetchTrips(link, fetchFn = fetch) {
  const r = await call(link, {}, fetchFn);
  if (r.error) return r;
  if (!Array.isArray(r.trips)) return { error: 'server' };
  return { trips: r.trips };
}

/** 파일 하나의 글. {name, updated, text} 또는 {error} */
export async function fetchFile(link, id, fetchFn = fetch) {
  const r = await call(link, { file: id }, fetchFn);
  if (r.error) return r;
  if (typeof r.text !== 'string') return { error: 'server' };
  return { name: r.name, updated: r.updated, text: r.text };
}

export const ERROR_TEXT = {
  key: '이 연결로는 받을 수 없어요. 새 연결 주소나 QR로 다시 연결하세요.',
  network: '인터넷에 연결되지 않았거나 드라이브가 답하지 않아요. 앞서 받은 파일을 그대로 써요.',
  server: '드라이브에서 받아 오지 못했어요. 앞서 받은 파일을 그대로 써요.',
  file: '그 파일이 드라이브 목록에서 빠졌어요. 여행 목록을 새로 고쳐 주세요.',
};

/** GPX 목록을 바뀜 비교용 {파일 번호: 고친 시각}으로. */
export const gpxStamp = (trip) => Object.fromEntries((trip?.gpx ?? []).map((g) => [g.id, g.updated]));

/**
 * 따라가는 여행에 새 판이 있으면 {trip, why: 'file'}, 걷기 여행의 GPX가 바뀌었으면 {trip, why: 'gpx'}, 없으면 null.
 * follow.gpx는 걷기 여행일 때만 채운다 (일반 여행은 GPX를 쓰지 않음).
 */
export function newerTrip(remote) {
  const f = remote?.follow;
  if (!f || !remote.trips) return null;
  const t = remote.trips.find((x) => x.id === f.tripId);
  if (!t) return null;
  if (t.file.id !== f.fileId || t.file.updated !== f.updated) return { trip: t, why: 'file' };
  if (f.gpx && JSON.stringify(gpxStamp(t)) !== JSON.stringify(f.gpx)) return { trip: t, why: 'gpx' };
  return null;
}

/** 다시 확인할 때가 되었는지 (연결이 있고, 마지막 확인에서 30분이 지났거나 확인한 적이 없음). */
export function checkDue(link, remote, now) {
  if (!link) return false;
  const at = Date.parse(remote?.checkedAt ?? '');
  return !Number.isFinite(at) || now - at >= CHECK_EVERY_MS || now < at;
}
