// 앱 상태, 주소(#) 이동, 다시 그리기. 화면은 상태가 바뀌면 통째로 다시 그린다.
// "지금"은 타이머 횟수를 세지 않고 그릴 때마다 현재 시각(점검 모드면 흉내 시각)으로 계산한다.
import { parseTrip } from './trip-format.js';
import { findPosition, localParts, judgeLocation, timeInfo, isStaleLocation, JUDGEMENT, usesLocation, LOCATION_REUSE_MS } from './progress.js';
import { loadInspect, saveInspect, nowMs, setClock, fastForward, simulatedLocation } from './inspect.js';
import { el } from './dom.js';
import { updateBanner, inspectBanner, tabBar } from './screen-parts.js';
import { homeScreen } from './screen-home.js';
import { timelineScreen } from './screen-timeline.js';
import { mealsScreen } from './screen-meals.js';
import { mealDays } from './meals.js';
import { stampsScreen } from './screen-stamps.js';
import { stampDays } from './stamps.js';
import { previewScreen, storySteps } from './screen-preview.js';
import { stepScreen } from './screen-step.js';
import { settingsScreen } from './screen-settings.js';
import { mapScreen } from './screen-map.js';
import { infoScreen } from './screen-info.js';
import { rescueScreen } from './screen-walk-home.js';
import { forgetFit } from './map.js';
import { walkContext, walkTrackLocation, recordRealLocation, afterTripLoaded, walkActions, walkPosition } from './walk-app.js';
import { remoteController, takeLinkFromHash } from './remote-app.js';
import { OPEN_CHECK_MS } from './remote.js';
import { isWalkTrip } from './walk.js';
import { loadTheme, saveTheme, themeOn, nextTheme } from './theme.js';
import { remoteBanner, remoteBannerNote, scannerNode, closeScanner } from './screen-remote.js';

const STORAGE_KEY = 'tour-guide.trip';
const PAUSE_KEY = 'tour-guide.paused'; // 오늘 일정 안내를 멈춘 날짜. 폰마다 따로, 다음 날에는 자동으로 풀림
const DEFAULT_TZ = 'Asia/Tokyo';
const REFRESH_MS = 30000;

// lastLocation: 앱을 연 동안 마지막으로 받은 위치. 새로 받다가 실패해도 남는다 (구조 요청 화면에서만 씀)
// realLocation: null(아직 안 받음) | {error: 'unavailable'|'denied'} | {lat, lng, accuracy, at}
const stored = loadSaved();
const state = { saved: stored.saved, rejected: stored.broken, inspect: loadInspect(), paused: localStorage.getItem(PAUSE_KEY), realLocation: null, lastLocation: null, locating: false, updateReady: false, theme: loadTheme() };
// 걷기 여행 파일에서만 쓰는 화면 상태 (js/walk-app.js): 막 불러왔다는 알림, GPX 불러오기 결과
const walkUi = { justLoaded: false, gpxResult: null };

// 흉내 위치. 점검 모드의 "걷기 트랙 위 지점"(걷기 여행 파일에서만 고를 수 있음)이 아니면 지금과 같다.
function simLocation(trip) {
  if (state.inspect.enabled && state.inspect.location.mode === 'track') return walkTrackLocation(state.inspect, trip);
  return simulatedLocation(state.inspect, trip);
}

// 위치는 앱을 열 때, 화면이 다시 보일 때, 사용자가 새로 고칠 때만 한 번씩 받는다 (연속 추적 안 함, docs/plan.md 배터리 원칙).
// fresh: 사용자가 직접 새로 고칠 때는 브라우저가 앞서 받아 둔 위치를 쓰지 않는다.
// 자동으로 받을 때(fresh 아님)는 위치를 쓸 곳이 없거나, 3분 안에 받은 위치가 있으면 받지 않는다 (2026-12-16 덕주 결정, 배터리).
function requestLocation({ fresh = false } = {}) {
  if (simLocation(state.saved?.trip) || state.locating) return;
  if (!fresh) {
    const { pos, time } = today();
    if (!usesLocation(pos, time?.paused)) return;
    if (state.realLocation?.at && Date.now() - state.realLocation.at < LOCATION_REUSE_MS) return;
  }
  if (!navigator.geolocation) {
    state.realLocation = { error: 'unavailable' };
    render();
    return;
  }
  state.locating = true; // 앞서 받은 위치는 새 위치가 올 때까지 그대로 쓴다
  render();
  navigator.geolocation.getCurrentPosition(
    (p) => {
      state.locating = false;
      state.realLocation = { lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy, at: Date.now() };
      state.lastLocation = state.realLocation;
      const trip = state.saved?.trip;
      if (trip) recordRealLocation({ trip, location: state.realLocation, inspect: state.inspect, now: state.realLocation.at, tz: trip.meta['시간대'] ?? DEFAULT_TZ });
      render();
    },
    (e) => {
      state.locating = false;
      state.realLocation = { error: e.code === e.PERMISSION_DENIED ? 'denied' : 'unavailable' };
      render();
    },
    { enableHighAccuracy: true, timeout: 20000, maximumAge: fresh ? 0 : 30000 },
  );
}

// 폰에 저장된 진행용 파일을 다시 해석한다. 돌려줌: {saved, broken}
// broken: 저장돼 있지만 이 앱 버전에서 형식 오류가 나는 파일 (앱을 바꾼 뒤 규칙이 달라진 경우).
// 예전에는 조용히 "파일 없음"이 되었다. 이제 홈과 설정에 이유를 보여준다 (2026-12-16 정합성 검토). 저장된 글은 지우지 않는다.
function loadSaved() {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (!stored) return { saved: null, broken: null };
    const trip = parseTrip(stored.text);
    if (trip.errors.length) return { saved: null, broken: { name: stored.name, trip, stored: true } };
    return { saved: { ...stored, trip }, broken: null };
  } catch {
    return { saved: null, broken: null };
  }
}

// 폰 저장 공간이 모자랄 때 받아 둔 일정과 GPX를 브라우저가 지우지 않게 부탁한다 (2026-12-23).
// 들어줄지는 브라우저가 정한다. 이미 들어준 폰에서는 다시 부탁하지 않는다. 안 되어도 앱은 그대로 동작한다.
async function askToKeepData() {
  try {
    if (!(await navigator.storage.persisted())) await navigator.storage.persist();
  } catch { /* 이 기능이 없는 브라우저 */ }
}

// 진행용 파일 글을 해석해 저장한다. 직접 고른 파일과 드라이브에서 받은 파일이 같은 길을 지난다.
// 형식 오류가 있으면 저장하지 않고 state.rejected에 남긴다. 돌려줌: 불러온 trip 또는 null
function loadText(text, name) {
  const trip = parseTrip(text);
  if (trip.errors.length) {
    state.rejected = { name, trip };
    return null;
  }
  const stored = { text, name, loadedAt: new Date().toISOString() };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
  } catch {
    // 폰 저장 공간이 모자람. 전에는 여기서 멈춰 "받는 중…"이 풀리지 않고 까닭도 보이지 않았다 (2026-12-22 정합성 검토)
    state.rejected = { name, trip, full: true };
    return null;
  }
  state.saved = { ...stored, trip };
  state.rejected = null;
  askToKeepData();
  if (afterTripLoaded(trip, state.inspect, walkUi)) saveInspect(state.inspect);
  return trip;
}

const actions = {
  async loadFile(file) {
    const text = await file.text();
    if (loadText(text, file.name)) remote.manualLoaded(); // 직접 고른 파일을 쓰면 드라이브의 새 판을 따라가지 않는다
    render();
    requestLocation(); // 앱을 열 때 파일이 없어 받지 않았을 수 있다. 쓸 곳이 없으면 받지 않는다
  },
  // fn(inspect, set): set.clock(ms)는 흉내 시각을 정하고, set.forward(ms)는 그만큼 시간을 보낸다.
  updateInspect(fn) {
    const i = state.inspect;
    fn(i, { clock: (ms) => setClock(i, ms), forward: (ms) => fastForward(i, ms) });
    saveInspect(i);
    render();
    if (!simLocation(state.saved?.trip) && !state.realLocation) requestLocation();
  },
  // 화면 색 (js/theme.js). fn(지금 저장된 값, 오늘 날짜) → 새 값. 색은 CSS가 바꾸므로 고른 색을 글로 보여주는 설정 화면만 다시 그린다
  // (점검 모드의 날짜나 연결 주소를 입력하는 중에 눌러도 입력한 값이 남는다)
  setTheme(fn) {
    const { date } = today().local;
    state.theme = fn(state.theme, date);
    saveTheme(state.theme);
    const { name, part } = parseRoute();
    if (name === 'settings' && (!part || part === 'color')) return render();
    const now = themeOn(state.theme, date);
    showTheme(now, false);
    document.querySelector('.theme-next')?.setAttribute('aria-label', themeLabel(now));
  },
  redraw: () => render(),
  refreshLocation: () => requestLocation({ fresh: true }),
  // 걷기 여행의 구조 요청 화면. 누를 때 위치를 한 번 새로 받는다
  openRescue() {
    location.hash = '#rescue';
    requestLocation({ fresh: true });
  },
  // 받아 둔 새 버전을 적용한다. 서비스 워커가 바뀌면 화면을 다시 읽는다.
  applyUpdate() {
    navigator.serviceWorker?.getRegistration().then((reg) => reg?.waiting?.postMessage('apply-update'));
  },
  // 오늘 일정 안내 멈춤 / 다시 시작 (기능 10). date: 진행용 파일 시간대의 오늘
  setPaused(date) {
    state.paused = date;
    try {
      if (date) localStorage.setItem(PAUSE_KEY, date);
      else localStorage.removeItem(PAUSE_KEY);
    } catch { /* 폰 저장 공간이 모자라면 앱을 연 동안만 멈춘다 */ }
    render();
    // 다시 시작하면 위치 판정이 다시 필요하다. 멈춘 날에는 앱을 열 때 위치를 받지 않으므로 여기서 한 번 받는다
    // (3분 안에 받은 위치가 있으면 그대로 쓴다). 2026-12-16 브라우저 시험 G3에서 찾음.
    if (!date) requestLocation();
  },
  walk: walkActions(() => {
    const trip = state.saved?.trip;
    return { trip, inspect: state.inspect, now: nowMs(state.inspect), tz: trip?.meta['시간대'] ?? DEFAULT_TZ };
  }, walkUi, () => render()),
};

// 드라이브 받아 오기 (docs/drive-fetch.md). 연결하지 않은 폰에서는 아무것도 받지 않는다.
const remote = remoteController({
  loadText(text, name) {
    const trip = loadText(text, name);
    if (trip) requestLocation();
    return trip;
  },
  loadGpx: (files) => actions.walk.loadGpx(files),
  splitGpx: (files) => actions.walk.splitGpx(files),
  storageFull: () => Boolean(state.rejected?.full),
  render: () => render(),
  typing: () => ['link', 'inspect'].includes(parseRoute().part) && parseRoute().name === 'settings',
});
actions.remote = remote;

// 주소에 잘못된 % 글자가 있어도 화면이 비지 않게 한다
function decodeStep(text) {
  try {
    return text ? decodeURIComponent(text) : null;
  } catch {
    return null;
  }
}

// 설정 안의 화면 이름. 지금 열 수 없는 화면(연결 없는 여행 목록, 일반 여행의 걷기)이면 null = 설정 첫 화면
function settingsPart(part) {
  if (part === 'walk') return state.saved && isWalkTrip(state.saved.trip) ? part : null;
  if (part === 'trips') return remote.context().link ? part : null;
  return ['link', 'inspect', 'file', 'color', 'about'].includes(part) ? part : null;
}

function parseRoute() {
  const [name, arg, arg2] = location.hash.replace(/^#/, '').split('/');
  if (name === 'timeline') return { name, day: arg ? Number(arg) : null };
  // #map/2/2-5: 단계 상세의 "지도에서 보기"는 그 단계 장소와 앞·뒤 단계 장소에 맞춰 연다
  if (name === 'map') return { name, day: arg ? Number(arg) : null, step: decodeStep(arg2) };
  // 식단이 없는 여행이면 일정 탭을 보인다 (앞 여행의 식단표를 열어 둔 채 다른 여행을 받은 경우)
  if (name === 'meals') return state.saved?.trip && mealDays(state.saved.trip).length ? { name } : { name: 'timeline', day: null };
  if (name === 'stamps' && stampDays(state.saved?.trip).length) return { name }; // 도장이 없는 여행이면 홈
  // 이야기가 있는 단계만 (일반 여행). 새 판에서 그 단계가 없어졌으면 홈
  if (name === 'preview' && storySteps(state.saved?.trip).some((s) => s.id === arg)) return { name, id: arg };
  if (name === 'info') return { name, part: decodeStep(arg) }; // #info/<칸 제목>, #info/bookings (js/screen-info.js)
  if (name === 'step') return { name, id: arg };
  if (name === 'settings') return { name, part: settingsPart(arg) };
  if (name === 'rescue' && state.saved?.trip && isWalkTrip(state.saved.trip)) return { name };
  return { name: 'home' };
}

// 지금 시각(점검 모드면 흉내 시각)의 여행 위치와 시간 정보. 그리기와 위치를 받을지 정할 때 같이 쓴다.
function today() {
  const trip = state.saved?.trip ?? null;
  const tz = trip?.meta['시간대'] ?? DEFAULT_TZ;
  const local = localParts(nowMs(state.inspect), tz);
  // 걷기 여행 파일이면 오늘 위치 기록(30분 안)으로 지금 단계를 다시 고른다. 일반 여행 파일이면 findPosition 결과 그대로다.
  const pos = trip ? walkPosition({ trip, pos: findPosition(trip, local), inspect: state.inspect, now: nowMs(state.inspect) }) : null;
  const time = pos ? timeInfo(trip, pos, local, state.paused) : null;
  return { trip, tz, local, pos, time };
}

const themeLabel = (theme) => `상어투어. 눌러서 화면 색 바꾸기 (지금 ${theme.name})`;

// <html data-theme>과 폰 상태 표시줄 색
function showTheme(theme, fixedColor) {
  document.documentElement.dataset.theme = fixedColor ? 'sunset' : theme.id;
  document.querySelector('meta[name=theme-color]').content = fixedColor ? '#000000' : theme.bar;
}

function render() {
  const { trip, tz, local, pos, time } = today();
  const ctx = {
    trip, saved: state.saved, rejected: state.rejected, inspect: state.inspect,
    tz, local, pos, actions, from,
    location: simLocation(trip) ?? state.realLocation,
    lastLocation: state.lastLocation,
    locating: state.locating,
    updateReady: state.updateReady,
    remote: remote.context(),
    theme: { saved: state.theme, now: themeOn(state.theme, local.date) },
    appVersion: self.APP_VERSION ?? '알 수 없음',
  };
  ctx.time = time;
  ctx.locationNeeded = usesLocation(pos, time?.paused);
  // 안내를 멈춘 날에는 위치 판정과 도착 표시도 보여주지 않는다 (규칙 6)
  // 30분 넘은 위치는 도착함/아직과 "다음 단계 장소에 도착함" 판정에 쓰지 않는다 (위치를 더 자주 받지는 않는다)
  ctx.locationStale = isStaleLocation(ctx.location, Date.now());
  const judgeWith = ctx.locationStale ? { error: JUDGEMENT.stale } : ctx.location;
  ctx.judged = ctx.pos && !ctx.time.paused ? judgeLocation(ctx.pos, judgeWith) : { judgement: null, nextArrived: null };
  // 걷기 여행 파일일 때만 채운다. 일반 여행 파일이면 null이라 화면에 아무것도 더하지 않는다.
  ctx.walk = trip ? walkContext({ trip, pos: ctx.pos, location: ctx.location, locationStale: ctx.locationStale, inspect: state.inspect, now: nowMs(state.inspect), tz, ui: walkUi }) : null;
  const route = parseRoute();
  if (route.name !== 'map') forgetFit();
  const screen = route.name === 'timeline' ? timelineScreen(ctx, route.day)
    : route.name === 'meals' ? mealsScreen(ctx)
    : route.name === 'stamps' ? stampsScreen(ctx)
    : route.name === 'preview' ? previewScreen(ctx, route.id)
    : route.name === 'map' ? mapScreen(ctx, route.day, route.step)
    : route.name === 'info' ? infoScreen(ctx, route.part)
    : route.name === 'step' ? stepScreen(ctx, route.id)
      : route.name === 'settings' ? settingsScreen(ctx, route.part)
      : route.name === 'rescue' ? rescueScreen(ctx)
        : homeScreen(ctx);
  // 위쪽 띠들은 한 묶음으로 위에 붙인다. 따로 붙이면 서로 겹쳐 하나만 보였다 (2026-12-16 다듬기).
  // 띠를 눌러 받은 결과 한 줄은 지금처럼 붙이지 않아 위로 밀려 올라간다.
  // 설정 첫 화면과 여행 목록에는 새 버전과 받기 결과가 화면 안에 있어 띠로 되풀이하지 않는다 (2026-12-30).
  const tellsTrip = route.name === 'settings' && (!route.part || route.part === 'trips');
  const bars = [updateBanner(ctx), tellsTrip ? null : remoteBanner(ctx), inspectBanner(ctx)].filter(Boolean);
  const main = el('main', { id: 'app' }, screen);
  // 걷는 중의 홈과 구조 요청은 배터리를 아끼는 검은 화면 그대로 두고, 눌러도 바뀌지 않게 버튼도 두지 않는다
  const fixedColor = Boolean(main.querySelector('.walk-home'));
  showTheme(ctx.theme.now, fixedColor);
  document.body.replaceChildren(...[
    bars.length ? el('div', { class: 'top-bars' }, ...bars) : null,
    tellsTrip ? null : remoteBannerNote(ctx),
    el('header', {}, el('h1', {}, fixedColor ? '상어투어'
      : el('button', { type: 'button', class: 'theme-next', 'data-test': 'theme-next', 'aria-label': themeLabel(ctx.theme.now), onclick: () => actions.setTheme((saved, date) => nextTheme(saved, date)) }, '상어투어')), el('span', { class: 'muted clock', 'data-test': 'clock' }, `${local.date.slice(5).replace('-', '/')} ${local.time}`)),
    main,
    tabBar(route),
    scannerNode(), // QR 찍는 중이면 카메라 화면을 그대로 위에 둔다
  ].filter(Boolean));
  // 위에 붙는 날짜 탭(.plan-head)이 위쪽 띠 밑에 가리지 않게
  document.documentElement.style.setProperty('--bars-h', `${document.querySelector('.top-bars')?.offsetHeight ?? 0}px`);
}

// 단계 상세를 어디서 열었는지: 'meals' | 'stamps' | 'preview' | null(일정)
const cameFrom = (name) => (['meals', 'stamps', 'preview'].includes(name) ? name : null);
let from = cameFrom(parseRoute().name);
window.addEventListener('hashchange', () => {
  if (openIncomingLink()) return; // 앱이 이미 열려 있을 때 연결 주소로 들어온 경우 (2026-12-22)
  const { name, part } = parseRoute();
  if (name !== 'settings') closeScanner();
  remote.left({ name, part });
  // 식단표나 도장판에서 연 단계 상세의 돌아가기는 그 화면으로 (2026-12-24). 상세와 지도 사이를 오가는 동안은 그대로 둔다
  if (name !== 'step' && name !== 'map') from = cameFrom(name);
  render();
  scrollToStart();
});

// 화면을 열 때의 위치. 일정 탭은 지금 단계부터 보이게 연다 (2026-12-22 덕주 결정, 시안 C. 걷기 여행도 2026-12-25부터:
// 단계가 많은 날은 지금 단계가 첫 화면에 없었다). 단계 상세에서 돌아오면 보던 단계로 돌아간다. 그 밖의 화면은 맨 위부터.
let lastStep = null; // 바로 앞에 본 단계 상세의 단계
function scrollToStart() {
  const route = parseRoute();
  const back = lastStep;
  lastStep = route.name === 'step' ? route.id : null;
  let target = null;
  if (route.name === 'timeline' && state.saved?.trip) {
    const rows = [...document.querySelectorAll('.timeline li')];
    target = rows.find((li) => back && li.dataset.step === back) ?? rows.find((li) => li.classList.contains('current')) ?? null;
  }
  // 식단표는 걷기 여행에서도 지금 끼니나 다음 끼니부터 (2026-12-24)
  if (route.name === 'meals') {
    const rows = [...document.querySelectorAll('.meal-ticket')];
    target = rows.find((m) => back && m.dataset.step === back) ?? document.querySelector('.meal-ticket.now') ?? document.querySelector('.meal-ticket.next');
  }
  // 앞 단계가 조금 보이도록 화면 위에서 4분의 1쯤에 둔다. 위에 붙는 칸(버튼과 날짜 탭)에 가리면 그 아래로. 목록 앞쪽 단계면 맨 위가 된다
  const head = document.querySelector('.plan-head');
  const covered = head ? head.offsetHeight + (document.querySelector('.top-bars')?.offsetHeight ?? 0) + 12 : 0;
  window.scrollTo(0, target ? Math.max(0, target.getBoundingClientRect().top + window.scrollY - Math.max(window.innerHeight / 4, covered)) : 0);
}

// 화면이 보일 때만 주기적으로 다시 그린다. 설정 화면은 입력 중인 값이 지워지지 않게 다시 그리지 않는다.
// 드라이브에 연결한 폰은 같은 때에 여행 목록도 확인한다 (30분이 지났을 때만, 연결이 없으면 하지 않음).
// 앱을 열거나 화면이 다시 보일 때는 5분이 지났으면 확인한다 (OPEN_CHECK_MS).
setInterval(() => {
  if (document.visibilityState === 'visible' && parseRoute().name !== 'settings') render();
  if (document.visibilityState === 'visible' && remote.due(Date.now())) remote.check({ background: true });
}, REFRESH_MS);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    render();
    requestLocation();
    if (remote.due(Date.now(), OPEN_CHECK_MS)) remote.check({ background: true });
  } else {
    closeScanner(); // 다른 앱으로 가면 카메라를 끈다
  }
});

// 서비스 워커 (기술 구조): 앱 화면 파일을 저장해 인터넷 없이도 열리게 한다. 없어도 앱은 동작한다 (WebView 앱 확장 대비).
// 새 버전은 받아 두기만 하고, 맨 위 "새 버전 적용" 줄을 누르면 바꾼다 (2026-12-11 결정).
function watchForUpdate(reg) {
  const ready = () => {
    if (reg.waiting && navigator.serviceWorker.controller) {
      state.updateReady = true;
      render();
    }
  };
  ready();
  reg.addEventListener('updatefound', () => reg.installing?.addEventListener('statechange', ready));
}

if ('serviceWorker' in navigator) {
  // updateViaCache: 'none' — sw.js가 불러오는 js/version.js도 브라우저 캐시 없이 새로 확인한다.
  // 기본값('imports')이면 GitHub Pages 캐시 시간 동안 예전 version.js를 보고 새 버전을 못 알아챌 수 있다 (2026-12-14).
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((reg) => {
    watchForUpdate(reg);
    // 화면이 다시 보일 때 새 버전이 있는지 확인한다 (브라우저도 앱을 열 때 확인한다).
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') reg.update().catch(() => {});
    });
  }).catch(() => {});
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (state.updateReady && !reloading) {
      reloading = true;
      location.reload();
    }
  });
}

// 연결 주소(#link=…)로 열었으면 연결을 저장하고 설정 화면을 연다. 연결 주소가 아니면 null
function openIncomingLink() {
  const incoming = takeLinkFromHash();
  if (incoming?.link) remote.connect(incoming.link);
  else if (incoming?.invalid) remote.notify('연결 주소가 맞지 않아요. 새 연결 주소나 QR을 다시 받아 주세요.', 'warn');
  return incoming;
}
const incoming = openIncomingLink();

render();
if (parseRoute().name === 'timeline' || parseRoute().part) scrollToStart();
if (state.saved) askToKeepData();
requestLocation();
if (!incoming && remote.due(Date.now(), OPEN_CHECK_MS)) remote.check({ background: true });
