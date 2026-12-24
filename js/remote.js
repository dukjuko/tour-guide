// 드라이브 받아 오기 (2026-12-16 덕주 결정, docs/drive-fetch.md).
// 덕주가 배포한 구글 Apps Script 주소와 열쇠("연결")를 폰에 저장해 두고, 여행 목록과 진행용 파일·GPX를 받아 온다.
// 연결이 없는 폰에서는 아무것도 받지 않고 아무것도 저장하지 않는다. 진행용 파일을 직접 고르는 방법은 그대로 있다.

import { matchGpxName } from './walk.js';

const LINK_KEY = 'tour-guide.link'; // {url, key, savedAt}
const REMOTE_KEY = 'tour-guide.remote'; // {trips, checkedAt, error, errorMessage, lost: {name} | null, follow: {tripId, title, fileId, name, updated, gpx: {GPX 파일 번호: 고친 시각} | null, gpxNames: [진행용 파일의 GPX 이름] | null} | null}
// 드라이브에서 받은 진행용 파일 글. 같은 파일(같은 드라이브 번호·같은 고친 시각)을 다시 고르면 받지 않고 이것을 쓴다 (2026-12-16 덕주 결정).
// 지금 여행 목록에 있는 파일만 남긴다. GPX는 걷기 칸 저장(tour-guide.gpx)에 받은 곳을 함께 적는다 (js/walk-store.js).
const COPIES_KEY = 'tour-guide.remote-files'; // {[드라이브 파일 번호]: {updated, name, text}}
export const CHECK_EVERY_MS = 30 * 60 * 1000; // 앱을 열어 둔 동안 여행 목록을 다시 확인하는 간격
export const OPEN_CHECK_MS = 5 * 60 * 1000; // 앱을 열거나 화면이 다시 보일 때는 마지막 확인에서 5분이 지났으면 확인한다 (2026-12-17 덕주 요청: 새 일정 버전을 30분 기다려야 했다)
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
/** 연결을 저장한다. 저장 공간이 모자라면 받아 둔 글을 지우고 다시 해 본다. 돌려줌: 저장했는지 */
export function saveLink(link) {
  const text = JSON.stringify({ url: link.url, key: link.key, savedAt: new Date().toISOString() });
  try {
    localStorage.setItem(LINK_KEY, text);
    return true;
  } catch {
    try {
      localStorage.removeItem(COPIES_KEY);
      localStorage.setItem(LINK_KEY, text);
      return true;
    } catch {
      return false;
    }
  }
}
/** 연결을 지운다. 이미 불러온 진행용 파일과 GPX는 그대로 남는다 (받아 둔 다른 여행의 진행용 파일 글은 지운다). */
export function forgetLink() {
  localStorage.removeItem(LINK_KEY);
  localStorage.removeItem(REMOTE_KEY);
  localStorage.removeItem(COPIES_KEY);
}

/** 목록의 파일({id, updated})과 같은 것을 받아 둔 적이 있으면 {updated, name, text}, 없으면 null. */
export function loadCopy(file) {
  const c = read(COPIES_KEY)?.[file?.id];
  return c && c.updated === file.updated && typeof c.text === 'string' ? c : null;
}

/** 받아 둔 글 중 여행 목록(trips)의 진행용 파일이 아닌 것을 지우고, copy({id, updated, name, text})가 있으면 더한다. 저장 공간이 모자라면 남기지 않는다. */
export function keepCopies(trips, copy = null) {
  const ids = new Set((trips ?? []).map((t) => t.file?.id));
  const all = Object.fromEntries(Object.entries(read(COPIES_KEY) ?? {}).filter(([id]) => ids.has(id)));
  if (copy && ids.has(copy.id)) all[copy.id] = { updated: copy.updated, name: copy.name, text: copy.text };
  try {
    localStorage.setItem(COPIES_KEY, JSON.stringify(all));
  } catch {
    try {
      localStorage.removeItem(COPIES_KEY); // 다음에 다시 받으면 된다
    } catch { /* 그대로 둔다 */ }
  }
}

export const loadRemote = () => read(REMOTE_KEY) ?? { trips: null, checkedAt: null, follow: null };
/** 여행 목록과 확인 시각을 저장한다. 저장 공간이 모자라면 받아 둔 글(다시 받으면 된다)을 지우고 다시 해 보고, 그래도 안 되면 저장하지 않고 넘어간다. */
export function saveRemote(r) {
  try {
    localStorage.setItem(REMOTE_KEY, JSON.stringify(r));
  } catch {
    try {
      localStorage.removeItem(COPIES_KEY);
      localStorage.setItem(REMOTE_KEY, JSON.stringify(r));
    } catch { /* 다음 확인 때 다시 받는다 */ }
  }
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
    // setup·drive는 Code.gs가 원인 글(message)과 함께 돌려준다 (2026-12-16 정합성 검토: 전에는 모두 'server' 한 문구로 뭉쳤다)
    const known = ['key', 'file', 'setup', 'drive'];
    return { error: known.includes(body?.error) ? body.error : 'server', message: typeof body?.message === 'string' ? body.message.slice(0, 200) : null };
  } catch {
    return { error: 'network' };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

// 가민 시계에만 넣는 GPX ("가민"으로 시작하는 이름). 앱은 없는 파일로 본다: 받지 않고, 개수에도 안내에도 넣지 않는다.
// 맥에서 올린 이름은 한글이 풀려 있을 수 있어 NFC로 맞춘 뒤 본다.
const forWatchOnly = (name) => String(name).normalize('NFC').trim().startsWith('가민');

/** 여행 목록 (가민용 GPX는 뺀다). {trips} 또는 {error: 'key'|'network'|'server'|'file'|'setup'|'drive', message} */
export async function fetchTrips(link, fetchFn = fetch) {
  const r = await call(link, {}, fetchFn);
  if (r.error) return r;
  if (!Array.isArray(r.trips)) return { error: 'server' };
  return { trips: r.trips.map((t) => (Array.isArray(t?.gpx) ? { ...t, gpx: t.gpx.filter((g) => !forWatchOnly(g?.name)) } : t)) };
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
  setup: 'Apps Script 설정이 덜 됐어요 (스크립트 속성). 앞서 받은 파일을 그대로 써요.',
  drive: 'Apps Script가 드라이브를 읽다가 오류가 났어요. 앞서 받은 파일을 그대로 써요.',
};

/** 화면에 보일 오류 글. Code.gs가 원인 글을 주면 괄호 안에 붙인다. */
export const errorText = (r) => (ERROR_TEXT[r.error] ?? ERROR_TEXT.server) + (r.message ? ` (${r.message})` : '');

/**
 * 여행 폴더의 GPX 중 진행용 파일의 GPX 이름(names)에 맞는 것만 (2026-12-16 정합성 검토: 선택 경로 GPX까지 받아 "맞는 이름이 없어" 오류가 보였다).
 * names가 없으면(예전에 받아 둔 follow) 모두.
 */
export const relatedGpx = (trip, names) => (trip?.gpx ?? []).filter((g) => !names || matchGpxName(g.name, names).how !== 'none');

/** GPX 목록을 바뀜 비교용 {파일 번호: 고친 시각}으로. names를 주면 그 이름에 맞는 GPX만 본다. */
export const gpxStamp = (trip, names) => Object.fromEntries(relatedGpx(trip, names).map((g) => [g.id, g.updated]));

/**
 * 따라가는 여행에 새 판이 있으면 {trip, why: 'file'}, 걷기 여행에서 새로 받을 GPX(바뀜, 더해짐, 지난번에 받지 못함)가 있으면 {trip, why: 'gpx'}, 없으면 null.
 * follow.gpx는 걷기 여행일 때만 채운다 (일반 여행은 GPX를 쓰지 않음). 진행용 파일의 GPX 이름에 맞지 않는 GPX가 바뀐 것은 알리지 않는다.
 */
export function newerTrip(remote) {
  const f = remote?.follow;
  if (!f || !remote.trips) return null;
  const t = remote.trips.find((x) => x.id === f.tripId);
  if (!t) return null;
  if (t.file.id !== f.fileId || t.file.updated !== f.updated) return { trip: t, why: 'file' };
  if (f.gpx && JSON.stringify(gpxStamp(t, f.gpxNames)) !== JSON.stringify(f.gpx)) return { trip: t, why: 'gpx' };
  return null;
}

/** 다시 확인할 때가 되었는지 (연결이 있고, 마지막 확인에서 everyMs(기본 30분)가 지났거나 확인한 적이 없음). */
export function checkDue(link, remote, now, everyMs = CHECK_EVERY_MS) {
  if (!link) return false;
  const at = Date.parse(remote?.checkedAt ?? '');
  return !Number.isFinite(at) || now - at >= everyMs || now < at;
}
