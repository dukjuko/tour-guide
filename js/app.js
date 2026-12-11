// 앱 상태, 주소(#) 이동, 다시 그리기. 화면은 상태가 바뀌면 통째로 다시 그린다.
// "지금"은 타이머 횟수를 세지 않고 그릴 때마다 현재 시각(점검 모드면 흉내 시각)으로 계산한다.
import { parseTrip } from './trip-format.js';
import { findPosition, localParts } from './progress.js';
import { loadInspect, saveInspect, nowMs, setClock, fastForward } from './inspect.js';
import { el } from './dom.js';
import { inspectBanner, tabBar, homeScreen, timelineScreen, stepScreen, settingsScreen } from './screens.js';

const STORAGE_KEY = 'tour-guide.trip';
const DEFAULT_TZ = 'Asia/Tokyo';
const REFRESH_MS = 30000;

const state = { saved: loadSaved(), rejected: null, inspect: loadInspect() };

function loadSaved() {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (!stored) return null;
    const trip = parseTrip(stored.text);
    return trip.errors.length ? null : { ...stored, trip };
  } catch {
    return null;
  }
}

const actions = {
  async loadFile(file) {
    const text = await file.text();
    const trip = parseTrip(text);
    if (trip.errors.length) {
      state.rejected = { name: file.name, trip };
    } else {
      const stored = { text, name: file.name, loadedAt: new Date().toISOString() };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
      state.saved = { ...stored, trip };
      state.rejected = null;
    }
    render();
  },
  // fn(inspect, set): set.clock(ms)는 흉내 시각을 정하고, set.forward(ms)는 그만큼 시간을 보낸다.
  updateInspect(fn) {
    const i = state.inspect;
    fn(i, { clock: (ms) => setClock(i, ms), forward: (ms) => fastForward(i, ms) });
    saveInspect(i);
    render();
  },
};

function parseRoute() {
  const [name, arg] = location.hash.replace(/^#/, '').split('/');
  if (name === 'timeline') return { name, day: arg ? Number(arg) : null };
  if (name === 'step') return { name, id: arg };
  if (name === 'settings') return { name };
  return { name: 'home' };
}

function render() {
  const trip = state.saved?.trip ?? null;
  const tz = trip?.meta['시간대'] ?? DEFAULT_TZ;
  const local = localParts(nowMs(state.inspect), tz);
  const ctx = {
    trip, saved: state.saved, rejected: state.rejected, inspect: state.inspect,
    tz, local, pos: trip ? findPosition(trip, local) : null, actions,
  };
  const route = parseRoute();
  const screen = route.name === 'timeline' ? timelineScreen(ctx, route.day)
    : route.name === 'step' ? stepScreen(ctx, route.id)
      : route.name === 'settings' ? settingsScreen(ctx)
        : homeScreen(ctx);
  document.body.replaceChildren(...[
    inspectBanner(ctx),
    el('header', {}, el('h1', {}, '상어투어'), el('span', { class: 'muted clock', 'data-test': 'clock' }, `${local.date.slice(5).replace('-', '/')} ${local.time}`)),
    el('main', { id: 'app' }, screen),
    tabBar(route),
  ].filter(Boolean));
}

window.addEventListener('hashchange', () => {
  render();
  window.scrollTo(0, 0);
});

// 화면이 보일 때만 주기적으로 다시 그린다. 설정 화면은 입력 중인 값이 지워지지 않게 다시 그리지 않는다.
setInterval(() => {
  if (document.visibilityState === 'visible' && parseRoute().name !== 'settings') render();
}, REFRESH_MS);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') render();
});

render();
