// 설정 화면: 첫 화면(지금 여행과 목록)과 #settings/<이름>으로 여는 화면들 (여행 바꾸기, 드라이브 연결, 걷기 여행, 점검 모드, 일정 파일, 화면 색, 앱 정보).
// 각 화면 함수는 ctx를 받아 화면 요소를 돌려준다. ctx: { trip, saved, rejected, inspect, tz, local, pos, actions } (js/app.js)
import { el } from './dom.js';
import { zonedEpoch, localParts } from './progress.js';
import { LOCATION_MODES, simulatedLocation } from './inspect.js';
import { THEMES, chooseTheme, setDaily } from './theme.js';
import { allSteps, dateTimeLabel, shortDate, shortName } from './screen-parts.js';
import { walkSettings, walkAlerts, walkInspectControls } from './screen-walk.js';
import { tripStatus, connectCard, tripList, linkSection } from './screen-remote.js';

// 걷기 여행 파일에서만 점검 모드 위치 흉내에 "걷기 트랙 위 지점"을 더한다
const WALK_LOCATION_MODE = { track: '걷기 트랙 위 지점' };

// 알려야 할 일 (저장 공간 부족, 형식 오류, 건너뛴 줄). 접지 않고 설정 첫 화면과 여행·일정 파일 화면의 맨 위에 둔다
function alerts(ctx) {
  const { saved, rejected } = ctx;
  return [
    rejected?.full ? el('section', { class: 'card', 'data-test': 'storage-full' },
      el('h2', { class: 'error' }, '폰 저장 공간이 모자라요'),
      el('p', { class: 'muted' }, `"${rejected.name}"을 저장하지 못했어요. ${saved ? '앞서 불러온 파일을 그대로 써요. ' : ''}폰의 저장 공간을 비운 뒤 다시 불러오세요.`)) : null,
    rejected && !rejected.full ? el('section', { class: 'card', 'data-test': 'errors' },
      el('h2', { class: 'error' }, `형식 오류 ${rejected.trip.errors.length}개`),
      el('p', { class: 'muted' }, rejected.stored
        ? `폰에 저장된 "${rejected.name}"을 이 앱 버전에서 읽을 수 없어요. 진행용 파일의 새 일정 버전을 불러오세요.`
        : `"${rejected.name}"을 불러오지 않았어요. ${saved ? '앞서 불러온 파일을 그대로 써요.' : ''}`),
      el('ol', { class: 'errors' }, rejected.trip.errors.map((e) => el('li', {}, el('span', { class: 'line' }, `${e.line}번째 줄`), e.message)))) : null,
    // 불러온 파일에서 건너뛴 줄 (모르는 키, 2026-12-16). 다시 열어도 보이도록 저장된 파일의 해석 결과로 그린다.
    saved?.trip.warnings?.length ? el('section', { class: 'card', 'data-test': 'warnings' },
      el('h2', { class: 'warn' }, `건너뛴 줄 ${saved.trip.warnings.length}개`),
      el('p', { class: 'muted' }, `"${saved.name}"을 불러왔지만 아래 줄은 화면에 보이지 않아요. 앱을 새 버전으로 바꾸거나 진행용 파일을 고치면 보여요.`),
      el('ol', { class: 'errors warnings' }, saved.trip.warnings.map((e) => el('li', {}, el('span', { class: 'line' }, `${e.line}번째 줄`), e.message)))) : null,
  ];
}

// "일정 파일" 화면: 불러온 파일의 자세한 내용과 직접 불러오기
function fileSection(ctx) {
  const { saved, actions, tz } = ctx;
  const loaded = saved ? localParts(Date.parse(saved.loadedAt), tz) : null;
  const input = el('input', { type: 'file', accept: '.md,.txt,text/markdown,text/plain', onchange: (ev) => {
    const file = ev.target.files[0];
    if (file) actions.loadFile(file);
  } });
  return [
    saved ? el('section', { class: 'card', 'data-test': 'saved' },
      el('h2', {}, '일정 파일'),
      el('dl', {},
        el('dt', {}, '여행'), el('dd', {}, saved.trip.meta['여행']),
        el('dt', {}, '가공'), processedLine(saved.trip.meta['가공']),
        el('dt', {}, '일정'), el('dd', {}, el('span', { class: 'nowrap' }, `${dateSpan(saved.trip.days)},`), ` ${saved.trip.days.length}일, 단계\u00a0${allSteps(saved.trip).length}개`),
        el('dt', {}, '파일'), el('dd', {}, saved.name),
        el('dt', {}, '불러옴'), el('dd', { 'data-test': 'loaded-at' }, dateTimeLabel(loaded.date, loaded.time))),
      // 파일 형식 버전과 원본 문서는 평소에 볼 일이 적어 접어 둔다 (2026-12-16 다듬기)
      el('details', { class: 'file-more' }, el('summary', { class: 'muted small' }, '파일 자세히 (형식, 원본)'),
        el('dl', {},
          el('dt', {}, '형식'), el('dd', { 'data-test': 'format' }, saved.trip.meta['형식']),
          el('dt', {}, '원본'), el('dd', {}, saved.trip.meta['원본'] ?? '없음'))))
      : el('section', { class: 'card' }, el('h2', {}, '일정 파일'), el('p', { class: 'muted' }, '아직 불러온 파일이 없어요.')),
    el('section', { class: 'card' },
      el('h2', {}, '파일로 불러오기'),
      el('p', { class: 'muted' }, ctx.remote?.link
        ? '폰에 내려받은 진행용 파일(.md)을 직접 골라요. 직접 고른 파일을 쓰는 동안에는 새 일정 버전을 알려 주지 않아요.'
        : '폰에 내려받은 진행용 파일(.md)을 직접 골라요.'),
      el('label', { class: 'button secondary' }, '진행용 파일 불러오기', input)),
  ];
}

function inspectSection(ctx) {
  const { inspect, actions, trip, tz, local } = ctx;
  const toggle = el('label', { class: 'switch' },
    el('input', { type: 'checkbox', checked: inspect.enabled, 'data-test': 'inspect-toggle', onchange: (ev) => actions.updateInspect((i) => { i.enabled = ev.target.checked; }) }),
    ' 점검 모드 켜기');
  if (!inspect.enabled) {
    return el('section', { class: 'card' }, el('h2', {}, '점검 모드'),
      el('p', { class: 'muted' }, '여행 전에 날짜·시각과 위치를 흉내 내 화면을 미리 보는 기능이에요.'), toggle);
  }

  const date = el('input', { type: 'date', value: local.date, 'data-test': 'inspect-date' });
  const time = el('input', { type: 'time', value: local.time, 'data-test': 'inspect-time' });
  const applyTime = () => date.value && time.value && actions.updateInspect((i, set) => set.clock(zonedEpoch(date.value, time.value, tz)));
  const ff = (label, ms) => el('button', { type: 'button', class: 'small', onclick: () => actions.updateInspect((i, set) => set.forward(ms)) }, label);

  const loc = inspect.location;
  const steps = trip ? allSteps(trip).filter((s) => s.judgeCoord) : [];
  const mode = el('select', { 'data-test': 'inspect-location-mode', onchange: (ev) => actions.updateInspect((i) => {
    i.location.mode = ev.target.value;
    if (i.location.mode === 'step' && !i.location.stepId) i.location.stepId = steps[0]?.id ?? null;
  }) }, Object.entries(ctx.walk ? { ...LOCATION_MODES, ...WALK_LOCATION_MODE } : LOCATION_MODES).map(([k, v]) => el('option', { value: k, selected: k === loc.mode }, v)));
  const stepPick = el('select', { 'data-test': 'inspect-location-step', onchange: (ev) => actions.updateInspect((i) => { i.location.stepId = ev.target.value; }) },
    steps.map((s) => el('option', { value: s.id, selected: s.id === loc.stepId }, `${s.day}일차 ${s.time ?? ''} ${s.title}`)));
  const num = (key, label) => el('label', { class: 'field' }, label,
    el('input', { type: 'number', inputmode: 'numeric', value: loc[key], 'data-test': `inspect-${key}`,
      onchange: (ev) => actions.updateInspect((i) => { i.location[key] = Number(ev.target.value) || 0; }) }));
  const sim = loc.mode === 'track' ? ctx.walk?.trackSim ?? null : simulatedLocation(inspect, trip);

  return el('section', { class: 'card', 'data-test': 'inspect' },
    el('h2', {}, '점검 모드'), toggle,
    el('h3', {}, '날짜·시각 미리보기'),
    el('div', { class: 'inline' }, date, time, el('button', { type: 'button', class: 'small', 'data-test': 'inspect-apply', onclick: applyTime }, '적용')),
    el('div', { class: 'inline' }, ff('+10분', 600000), ff('+1시간', 3600000), ff('+1일', 86400000), ff('−1시간', -3600000)),
    el('button', { type: 'button', class: 'small', onclick: () => actions.updateInspect((i) => { i.clock = null; }) }, '실제 시각으로'),
    el('h3', {}, '위치 흉내'),
    mode,
    loc.mode === 'step' ? [stepPick, el('div', { class: 'inline' }, num('north', '북쪽으로 (m)'), num('accuracy', '위치 정확도 (m)'))] : null,
    loc.mode === 'pick' ? [el('p', { class: 'muted' }, '지도 탭에서 지도를 누르면 그곳이 흉내 위치가 돼요.'), num('accuracy', '위치 정확도 (m)')] : null,
    walkInspectControls(ctx),
    sim && !sim.error ? el('p', { class: 'muted' }, `흉내 위치: ${sim.lat.toFixed(6)}, ${sim.lng.toFixed(6)}`) : null,
    el('p', { class: 'muted' }, '흉내 위치를 쓰는 동안에는 실제 위치를 받지 않아요.'),
  );
}

// 화면 색: 네 가지를 작은 화면 그림으로 보고 고른다 (js/theme.js)
function colorSection(ctx) {
  const { theme: { saved, now }, actions } = ctx;
  return el('section', { class: 'card', 'data-test': 'color' },
    el('h2', {}, '화면 색'),
    el('div', { class: 'theme-list' }, THEMES.map((t) =>
      el('button', { type: 'button', class: 'theme-pick', 'data-test': `theme-${t.id}`, 'aria-pressed': String(t === now), onclick: () => actions.setTheme((s, date) => chooseTheme(s, t.id, date)) },
        el('span', { class: 'swatch', 'data-theme': t.id, 'aria-hidden': 'true' }, el('i', { class: 'swatch-head' }), el('i', { class: 'swatch-card' })),
        el('b', {}, t.name), el('small', {}, t.say)))),
    el('label', { class: 'switch' },
      el('input', { type: 'checkbox', checked: saved.daily, 'data-test': 'theme-daily', onchange: (ev) => actions.setTheme((s, date) => setDaily(s, ev.target.checked, date)) }),
      ' 날마다 바꾸기'),
    el('p', { class: 'muted small' }, saved.daily ? '날짜가 바뀌면 다음 색으로 바뀌어요. 직접 고른 색은 오늘만 써요. 한 가지 색을 계속 쓰려면 이걸 끄세요.' : '맨 위의 "상어투어"를 눌러도 다음 색으로 바뀌어요.'),
    el('p', { class: 'muted small' }, '승차권, 지도 그림과 걷는 중의 홈은 어느 색에서나 같아요.'));
}

function aboutSection(ctx) {
  return el('section', { class: 'card' },
    el('h2', {}, '앱 정보'),
    el('dl', {},
      el('dt', {}, '버전'), el('dd', { 'data-test': 'app-version' }, ctx.appVersion)),
    el('p', { class: 'muted small' }, '가족 폰끼리 앱 버전과 일정 버전이 같은지 확인하세요. 지도 © OpenStreetMap contributors, 바탕 지도 OpenFreeMap·OpenMapTiles, Leaflet(BSD-2), MapLibre GL JS(BSD-3).'));
}

// 기간: 같은 해면 끝 날짜의 연도를, 하루짜리면 끝 날짜를 뺀다. "2030-05-01 ~ 05-04"
function dateSpan(days) {
  const [a, b] = [days[0].date, days.at(-1).date];
  return a === b ? a : `${a} ~ ${a.slice(0, 4) === b.slice(0, 4) ? b.slice(5) : b}`;
}

/**
 * "가공" 줄을 짧게 (2026-12-16 덕주 요청: 판마다 바뀐 내용까지 다 보여 너무 길었다).
 * "2026-12-16 (Claude, 17판: 16판에서 … 16판: …)" → "2026-12-16 (Claude, 17판)" 한 줄, 판마다 바뀐 내용은 접어 둔다.
 * 짧은 줄("2026-12-11 16:30 (Claude)")은 그대로. 진행용 파일 자체는 그대로다.
 */
function shortProcessed(text) {
  const full = String(text ?? '');
  const m = full.match(/^([^(]*?)\s*\(([^,:()]+),\s*(\d+)판\s*:/);
  if (m) return `${m[1]} (${m[2].trim()}, 버전\u00a0${m[3]})`;
  return full.length > 40 ? `${full.slice(0, 40)}…` : full;
}

function processedLine(text) {
  const short = shortProcessed(text);
  if (short === String(text ?? '')) return el('dd', { 'data-test': 'processed' }, short);
  return el('dd', { 'data-test': 'processed' }, short,
    el('details', { class: 'processed-history' }, el('summary', { class: 'muted small' }, '버전마다 바뀐 내용'), el('p', { class: 'muted small' }, text)));
}

const dayRange = (days) => {
  const [a, b] = [days[0], days.at(-1)].map((d) => `${shortDate(d.date)} (${d.weekday})`);
  return a === b ? `${a}, 하루` : `${a} ~ ${b}, ${days.length}일`;
};

const row = (part, icon, title, value, tone = null) => el('li', {},
  el('a', { class: 'set-row', href: `#settings/${part}`, 'data-test': `set-${part}` },
    el('span', { class: `set-icon icon-${icon}`, 'aria-hidden': 'true' }),
    el('span', { class: 'set-text' }, el('b', {}, title), el('span', { class: tone ? `set-value ${tone}` : 'set-value' }, value))));

function rows(ctx) {
  const { saved, inspect } = ctx;
  const linked = Boolean(ctx.remote.link);
  const w = ctx.walk;
  const missing = w ? w.days.filter((d) => d.length === null).length : 0;
  return el('ul', { class: 'card set-list' },
    w ? row('walk', 'walk', '걷기 여행',
      !w.enabled ? '일반 화면으로 보는 중' : missing ? `GPX ${w.days.length}일 중 ${missing}일 없음` : `GPX ${w.days.length}일 모두 받음`,
      w.enabled && missing ? 'warn' : null) : null,
    linked ? row('link', 'phone', '드라이브 연결', ...(ctx.remote.remote.error === 'key' ? ['다시 연결해야 해요', 'warn'] : ['가족 폰에 QR 보이기']))
      : row('link', 'phone', '연결 주소 붙여넣기', 'QR을 찍을 수 없을 때'),
    // 켜진 점검 모드는 여행이 없어도 끌 수 있어야 한다
    saved || inspect.enabled ? row('inspect', 'eye', '점검 모드', inspect.enabled ? '켜짐' : '꺼짐', inspect.enabled ? 'warn' : null) : null,
    saved ? row('file', 'file', '일정 파일', '바뀐 내용, 파일로 불러오기') : row('file', 'file', '파일로 불러오기', '드라이브 연결 없이 쓸 때'),
    row('color', 'color', '화면 색', ctx.theme.saved.daily ? `날마다 바꾸기 (오늘 ${ctx.theme.now.name})` : ctx.theme.now.name),
    row('about', 'info', '앱 정보', ['버전 ', el('span', { 'data-test': 'app-version' }, ctx.appVersion)]));
}

/** 설정 첫 화면 (2026-12-30 덕주 결정): 지금 여행 카드와 목록만 두고 나머지는 #settings/<이름>으로 따로 연다. */
function mainScreen(ctx) {
  const { saved } = ctx;
  const linked = Boolean(ctx.remote.link);
  return [
    alerts(ctx), walkAlerts(ctx),
    saved ? el('section', { class: 'card set-now', 'data-test': 'set-now' },
      el('div', { class: 'card-label' }, '지금 여행'),
      el('h2', {}, shortName(saved.trip.meta['여행'])),
      el('p', { class: 'muted' }, dayRange(saved.trip.days)),
      tripStatus(ctx)) : null,
    !linked && !saved ? connectCard(ctx) : null,
    // 따라가는 여행이 없으면 (막 연결함, 직접 고른 파일, 목록에서 빠짐, 저장된 파일이 깨짐) 여기서 바로 고른다
    linked && (!saved || !ctx.remote.remote.follow) ? tripList(ctx) : null,
    rows(ctx),
  ];
}

const back = () => el('a', { class: 'back', href: '#settings' }, '설정');

/** part: js/app.js parseRoute가 고른 화면 이름. null이면 첫 화면 */
export function settingsScreen(ctx, part = null) {
  if (part === 'trips') return [back(), alerts(ctx), tripList(ctx)];
  if (part === 'link') return [back(), linkSection(ctx)];
  if (part === 'walk') return [back(), walkSettings(ctx)];
  if (part === 'inspect') return [back(), inspectSection(ctx)];
  if (part === 'file') return [back(), alerts(ctx), fileSection(ctx)];
  if (part === 'color') return [back(), colorSection(ctx)];
  if (part === 'about') return [back(), aboutSection(ctx)];
  return mainScreen(ctx);
}
