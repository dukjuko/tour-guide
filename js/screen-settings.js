// 설정 화면: 진행용 파일 불러오기(형식 오류·건너뛴 줄), 드라이브에서 받기, 점검 모드, 앱 버전.
// 각 화면 함수는 ctx를 받아 화면 요소를 돌려준다. ctx: { trip, saved, rejected, inspect, tz, local, pos, actions } (js/app.js)
import { el } from './dom.js';
import { zonedEpoch, localParts } from './progress.js';
import { LOCATION_MODES, simulatedLocation } from './inspect.js';
import { allSteps, dateTimeLabel } from './screen-parts.js';
import { walkSettings, walkInspectControls } from './screen-walk.js';
import { remoteSection } from './screen-remote.js';

// 걷기 여행 파일에서만 점검 모드 위치 흉내에 "걷기 트랙 위 지점"을 더한다
const WALK_LOCATION_MODE = { track: '걷기 트랙 위 지점' };

function fileSection(ctx) {
  const { saved, rejected, actions, tz } = ctx;
  const loaded = saved ? localParts(Date.parse(saved.loadedAt), tz) : null;
  const input = el('input', { type: 'file', accept: '.md,.txt,text/markdown,text/plain', onchange: (ev) => {
    const file = ev.target.files[0];
    if (file) actions.loadFile(file);
  } });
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
    saved ? el('section', { class: 'card', 'data-test': 'saved' },
      el('h2', {}, '진행용 파일'),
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
      : el('section', { class: 'card' }, el('h2', {}, '진행용 파일'), el('p', { class: 'muted' }, '아직 불러온 파일이 없어요.')),
    el('label', { class: 'button' }, '진행용 파일 불러오기', input),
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

function aboutSection(ctx) {
  return el('section', { class: 'card' },
    el('h2', {}, '앱'),
    el('dl', {},
      el('dt', {}, '버전'), el('dd', { 'data-test': 'app-version' }, ctx.appVersion)),
    el('p', { class: 'muted small' }, '가족 폰끼리 버전과 진행용 파일의 가공 시각이 같은지 확인하세요. 지도 © OpenStreetMap contributors, 바탕 지도 OpenFreeMap·OpenMapTiles, Leaflet(BSD-2), MapLibre GL JS(BSD-3).'));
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

export function settingsScreen(ctx) {
  return [fileSection(ctx), remoteSection(ctx), walkSettings(ctx), inspectSection(ctx), aboutSection(ctx)];
}
