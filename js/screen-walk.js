// 걷기 여행 화면 조각 (2026-12-16 덕주 결정): 홈의 걷기 카드, 단계 상세의 도착 한계, 설정의 걷기 여행 칸.
// app.js가 걷기 여행 파일(머리말 "모드: 걷기")일 때만 ctx.walk를 채운다. 일반 여행 파일에서는 ctx.walk가 null이라 여기 함수는 모두 null을 돌려준다.
import { el } from './dom.js';
import { arrowText } from './screen-parts.js';
import { localParts, formatMinutes } from './progress.js';
import { MAX_ACCURACY_M, MIN_SPEED_BASIS, ARRIVED_M } from './walk.js';

const km = (m) => `${(m / 1000).toFixed(1)}km`;
const kmh = (v) => `${v.toFixed(1)}km/h`;
// 표시 시각은 분 단위로 반올림한다 (localParts는 초를 버린다)
export const hm = (epoch, tz) => localParts(epoch + 30000, tz).time;

// 오늘 실제 속도가 아직 없으면 계획 속도로 계산한 것이라 "지금 속도"라고 하지 않는다 (2026-12-16 다듬기 점검)
const STATUS = {
  ok: { text: (l) => `여유 ${formatMinutes(l.slackMin)}`, cls: 'walk-ok' },
  tight: { text: () => '빠듯해요: 빠른 속도로 걸어야 맞춰요', cls: 'walk-tight' },
  miss: { text: (l, info) => (info.speed.actual ? '지금 속도로는 못 맞춰요' : '계획 속도로는 못 맞춰요'), cls: 'walk-miss' },
  passed: { text: () => '한계 시각이 지났어요', cls: 'walk-miss' },
};

// 걸은 거리와 남은 거리를 따로 0.1km로 반올림하면 더한 값이 전체와 어긋난다 (7.8 + 0.1 / 7.8).
// 전체와 걸은 거리를 반올림하고, 남은 거리는 그 둘의 차로 적는다.
export function distanceLine(info, withLeft = true) {
  const total = Math.round(info.total / 100);
  const walked = Math.min(total, Math.round(info.walked / 100));
  const k = (n) => `${(n / 10).toFixed(1)}km`;
  return `걸은 거리 ${k(walked)}${withLeft ? ` · 남은 ${k(total - walked)}` : ''} / 전체 ${k(total)}`;
}

/** 끝 지점까지 남은 거리. 위 줄과 같은 반올림이라 한 화면에서 0.1km 다르게 보이지 않는다 (2026-12-22). */
export function leftText(info) {
  const total = Math.round(info.total / 100);
  return `${((total - Math.min(total, Math.round(info.walked / 100))) / 10).toFixed(1)}km`;
}

const fixTime = (info, tz) => (info.fresh ? '' : ` (${localParts(info.pos.t, tz).time} 위치)`);

/** 걸은·남은 거리 한 줄. 위치를 모르면 전체만, 오래된 위치면 언제 위치인지 함께 적는다 (2026-12-29). */
export function distanceText(info, tz) {
  return info.pos ? `${distanceLine(info)}${fixTime(info, tz)}` : `오늘 걷는 거리 ${km(info.total)}`;
}

/** 걷는 중의 홈 맨 아래 줄. 남은 거리는 맨 위에 크게 있어 되풀이하지 않는다 (2026-12-31 덕주 결정). 위치 기록이 없으면 null. */
export function walkedText(info, tz) {
  return info.pos ? `${distanceLine(info, false)}${fixTime(info, tz)}` : null;
}

/** 위치를 모를 때 도착 한계 대신 적는 말 */
export const UNKNOWN_LIMIT = '맞출 수 있는지는 위치를 받아야 알 수 있어요';
export const noLimitText = (info) => (!info.fresh && info.hasLimits ? '도착 한계 시각은 모두 지났어요' : '남은 도착 한계가 없어요');

function speedLine(info) {
  const { actual, plan } = info.speed;
  if (actual) return `속도 ${kmh(actual.kmh)} (오늘 ${km(actual.meters)}·${formatMinutes(Math.round(actual.minutes))} 걸은 평균, 쉰 시간 포함)`;
  return `속도 계획값 ${plan.slow}~${plan.fast}km/h (오늘 ${km(MIN_SPEED_BASIS.meters)}·${MIN_SPEED_BASIS.minutes}분 넘게 걸으면 실제 속도로 바꿔요)`;
}

// 빠른·느린 속도의 도착 예상이 같은 분이면 하나만 적는다 (실제 속도가 계획보다 느리면 둘이 같다)
export function etaRange(fast, slow, tz) {
  const a = hm(fast, tz);
  const b = hm(slow, tz);
  return a === b ? a : `${a}~${b}`;
}

function limitBlock(info, tz) {
  const l = info.fresh ? info.limit : info.limitByTime;
  if (!l) return el('div', { class: 'muted', 'data-test': 'walk-limit' }, `${noLimitText(info)}.`);
  if (!info.fresh) {
    return el('div', { class: 'walk-limit', 'data-test': 'walk-limit', 'data-status': 'unknown' },
      el('div', { class: 'walk-limit-head' }, `${l.time}까지 ${arrowText(l.step.title)}`),
      el('div', { class: 'muted' }, l.label),
      el('div', {}, `${UNKNOWN_LIMIT}.`));
  }
  const st = STATUS[l.status];
  return el('div', { class: `walk-limit ${st.cls}`, 'data-test': 'walk-limit', 'data-status': l.status },
    el('div', { class: 'walk-limit-head' }, `${l.time}까지 ${arrowText(l.step.title)}`),
    el('div', { class: 'muted' }, l.label),
    el('div', { class: 'walk-status' }, st.text(l, info)),
    l.status !== 'passed' ? el('div', {}, `남은 ${Math.abs(l.remaining - info.toEnd) < 50 ? leftText(info) : km(l.remaining)} · 도착 예상 ${etaRange(l.etaFast, l.etaSlow, tz)}`) : null,
    l.fallback && l.status !== 'ok' ? el('div', { class: 'walk-fallback' }, `못 맞추면: ${l.fallback}`) : null);
}

function sunBlock(info, tz) {
  const s = info.sun;
  if (s.sunset === null) return null;
  return el('div', { class: 'walk-sun', 'data-test': 'walk-sun' },
    el('div', {}, `해 지는 시각 ${hm(s.sunset, tz)} · 어두워짐 ${s.civilDusk !== null ? hm(s.civilDusk, tz) : '-'} (트랙 끝 지점)`),
    info.fresh && s.leftAtSunset > 30 ? el('div', { class: 'muted' }, `느린 속도면 해 질 때 ${km(s.leftAtSunset)} 남아요`) : null);
}

// 어두워진 뒤 도착하게 되면 접지 않고 카드에 바로 보인다
export function darkWarning(info, tz) {
  const s = info.sun;
  if (s.sunset === null || !s.darkAtEnd || !info.fresh) return null;
  return el('div', { class: 'warn walk-sun', 'data-test': 'walk-dark' }, `느린 속도면 어두워진 뒤(${hm(s.endSlow, tz)}) 끝 지점에 닿아요`);
}

// 홈 걷기 카드의 "자세히" (2026-12-16 다듬기 점검: 카드가 9줄쯤이라 "지금" 카드가 밀렸다).
// 다시 그려도 펼친 상태가 유지되게 앱을 연 동안 기억한다. 앱을 다시 열면 접힌 채로 시작한다.
let detailsOpen = false;

export function detailsBlock(ctx, info, tz, note = null) {
  const l = info.limit;
  return el('details', { class: 'walk-details', 'data-test': 'walk-details', open: detailsOpen, ontoggle: (ev) => { detailsOpen = ev.target.open; } },
    el('summary', { class: 'muted small' }, '자세히 (속도, 해 지는 시각, 위치 기록)'),
    // 기록이 없을 때의 이 시각은 출발점에서 걷기 시작하는 시각이라 맞다. 오래된 위치에서는 맞지 않아 뺀다
    l?.status === 'ok' && (info.fresh || !info.pos) ? el('div', { class: 'muted' }, `느린 속도로도 ${hm(l.leaveBy, tz)}까지 걷기 시작하면 맞춰요`) : null,
    el('div', { class: 'muted small' }, speedLine(info)),
    sunBlock(info, tz),
    positionLine(ctx, info, tz),
    note ? el('div', { class: 'muted small' }, note) : null);
}

/** 방금 받은 위치를 거리 계산에 쓰지 않은 까닭. 썼으면 null. */
export function rejectedText(last) {
  if (!last || last.ok) return null;
  if (last.reason === 'accuracy') return `지금 위치는 오차가 커서 쓰지 않았어요 (${MAX_ACCURACY_M}m 이하만 써요).`;
  return `지금 위치가 트랙에서 ${last.off === null ? '멀리' : `${Math.round(last.off)}m`} 떨어져 있어 쓰지 않았어요.`;
}

function positionLine(ctx, info, tz) {
  const lines = [];
  if (info.pos) lines.push(`트랙 위 위치 ${hm(info.pos.t, tz)}에 기록 (오늘 ${ctx.walk.fixCount}번)`);
  const rejected = rejectedText(info.last);
  if (rejected) lines.push(rejected);
  if (!lines.length) return null;
  return el('div', { class: 'muted small', 'data-test': 'walk-position' }, lines.join(' '));
}

/** 걷기 카드를 "다음" 위로 올려야 하는지: GPX가 없거나, 한계를 맞추기 어렵거나, 어두워진 뒤 닿을 때 (2026-12-30) */
export function walkUrgent(ctx) {
  const info = ctx.walk?.enabled ? ctx.walk.info : null;
  if (!info || info.arrived) return false;
  return Boolean(info.missing) || (info.fresh && ((info.limit && info.limit.status !== 'ok') || info.sun.darkAtEnd));
}

/** 홈 날짜 칸에 나란히 두는 오늘의 걷기 숫자 셋 (2026-12-30 덕주 결정). 걷기 여행이 아니거나 GPX가 없으면 null. */
export function walkFacts(ctx) {
  const info = ctx.walk?.enabled ? ctx.walk.info : null;
  if (!info || info.missing) return null;
  const limit = info.arrived ? null : (info.fresh ? info.limit : info.limitByTime);
  const late = info.fresh && limit && limit.status !== 'ok';
  const fact = (label, value, cls = null) => el('div', { class: cls }, el('span', {}, label), el('b', {}, value));
  return el('div', { class: 'day-facts', 'data-test': 'day-facts' },
    fact('걷는 거리', km(info.total)),
    limit ? fact('도착 한계', limit.time, late ? 'late' : null) : null,
    info.sun.sunset === null ? null : fact('해 지는 시각', hm(info.sun.sunset, ctx.tz)));
}

/** 홈 화면 걷기 카드. 걷기 여행이 아니거나 오늘 GPX가 없는 날이면 null. */
export function walkCard(ctx) {
  const info = ctx.walk?.enabled ? ctx.walk.info : null;
  if (!info) return null;
  if (info.missing) {
    // 파일 이름이 길어 문장 안에 넣지 않고 따로 적는다 (좁은 화면에서는 아무 데서나 줄을 바꿈)
    return el('a', { class: 'card walk-card', href: '#settings/walk', 'data-test': 'walk' },
      el('div', { class: 'card-label' }, '걷기'),
      el('p', {}, '오늘 걸을 GPX를 아직 불러오지 않았어요.'),
      el('p', { class: 'muted small walk-gpx-name' }, `파일 이름: ${info.missing}`),
      el('p', { class: 'muted' }, '설정에서 불러오면 남은 거리와 도착 한계를 계산해요.'));
  }
  const { tz } = ctx;
  // 트랙 끝 가까이에 위치가 기록됐으면 남은 거리와 도착 한계 대신 도착만 알린다 (2026-12-16 다듬기 점검)
  if (info.arrived) {
    return el('section', { class: 'card walk-card', 'data-test': 'walk', 'data-arrived': '' },
      el('div', { class: 'card-label' }, '걷기'),
      el('div', { class: 'walk-distance', 'data-test': 'walk-distance' }, '도착했어요'),
      el('div', { class: 'muted' }, `전체 ${km(info.total)} 트랙의 끝 ${ARRIVED_M}m 안에 위치가 기록됐어요.`),
      positionLine(ctx, info, tz));
  }
  return el('section', { class: 'card walk-card', 'data-test': 'walk' },
    el('div', { class: 'card-label' }, '걷기'),
    el('div', { class: 'walk-distance', 'data-test': 'walk-distance' }, distanceText(info, tz)),
    limitBlock(info, tz),
    info.pos ? null : el('div', { class: 'muted small', 'data-test': 'walk-no-fix' }, '오늘 위치 기록이 없어 남은 거리를 몰라요.'),
    darkWarning(info, tz),
    detailsBlock(ctx, info, tz));
}

/** 단계 상세의 도착 한계 (걷기 여행 파일에서만 step.walk가 있다). */
export function stepWalkBox(step) {
  if (!step.walk?.limit) return null;
  return el('div', { class: 'tag', 'data-test': 'step-walk-limit' }, `도착 한계 ${step.walk.limit.time} (${step.walk.limit.label})`,
    step.walk.fallback ? el('div', { class: 'muted' }, `못 맞추면: ${step.walk.fallback}`) : null);
}

const gpxResults = (results) => (results.length ? el('section', { class: 'card', 'data-test': 'gpx-result' },
  el('h2', {}, 'GPX 불러오기 결과'),
  el('ul', {}, results.map((r) => el('li', { class: r.ok ? '' : 'warn' }, `${r.name}: ${r.message}`)))) : null);

/** 설정 첫 화면의 걷기 여행 알림: 막 불러왔는데 GPX가 빠졌을 때와 저장하지 못한 GPX. 알릴 것이 없으면 null들 */
export function walkAlerts(ctx) {
  const w = ctx.walk;
  if (!w || ctx.remote?.ui.busy === 'pick') return null; // GPX를 받는 동안에는 아직 없다고 말하지 않는다
  return [
    w.justLoaded && w.enabled && w.days.some((d) => d.length === null) ? el('section', { class: 'card walk-notice', 'data-test': 'walk-notice' },
      el('h2', {}, '걷기 여행 파일이에요'),
      el('p', {}, '날짜별 GPX가 있어야 남은 거리와 도착 한계를 계산해요. 아래 "걷기 여행"에서 불러오세요.')) : null,
    gpxResults((w.gpxResult ?? []).filter((r) => !r.ok)),
  ];
}

/** "걷기 여행" 화면. 걷기 여행 파일이 아니면 null. */
export function walkSettings(ctx) {
  const w = ctx.walk;
  if (!w) return null;
  const { actions } = ctx;
  const input = el('input', { type: 'file', accept: '.gpx,application/gpx+xml', multiple: true, 'data-test': 'gpx-input', onchange: (ev) => {
    const files = [...ev.target.files];
    if (files.length) actions.walk.loadGpx(files);
  } });
  return [
    gpxResults((w.gpxResult ?? []).filter((r) => !r.quiet)),
    el('section', { class: 'card', 'data-test': 'walk-settings' },
      el('h2', {}, '날짜별 GPX'),
      // 파일 이름은 길어서 아직 없는 날만 적는다 (직접 고를 때 필요)
      el('ul', { class: 'gpx-list', 'data-test': 'gpx-list' }, w.days.map((d) => el('li', {},
        el('div', { class: 'gpx-day' },
          el('span', {}, `${d.number}일차${d.length === null ? '' : ` · ${km(d.length)}`}`),
          d.length === null ? el('span', { class: 'warn' }, '없음') : el('span', { class: 'gpx-ok' }, `✓ 받음${d.ele ? '' : ' (고도 없음)'}`)),
        d.length === null ? el('div', { class: 'muted small' }, d.gpx) : null))),
      el('p', { class: 'muted small' }, '드라이브에서 이 여행을 받으면 이름이 맞는 GPX도 함께 받아요. 직접 고를 때는 GPX를 폰에 내려받은 뒤 고르세요. 여러 개를 한 번에 골라도 돼요.'),
      el('details', {}, el('summary', { class: 'muted small' }, '파일 이름이 조금 다를 때'),
        el('p', { class: 'muted small' }, '파일 이름이 진행용 파일의 "GPX"와 조금 달라도(기호, 띄어쓰기, 끝에 붙은 (1), 덧붙인 글자) 맞춰 써요. "기본"과 "선택"처럼 글자가 바뀐 이름은 쓰지 않아요.')),
      el('label', { class: 'button secondary' }, 'GPX 직접 불러오기', input)),
    el('section', { class: 'card' },
      el('h2', {}, '이 폰의 화면'),
      el('p', { class: 'muted' }, w.enabled ? '걷기 화면으로 보고 있어요.' : '일반 화면으로 보고 있어요 (진행용 파일은 걷기 여행).'),
      el('button', { type: 'button', class: 'small', 'data-test': 'walk-mode-toggle', onclick: () => actions.walk.setMode(w.enabled ? '일반' : null) },
        w.enabled ? '일반 화면으로 보기' : '걷기 화면으로 보기')),
    el('section', { class: 'card' },
      el('h2', {}, '오늘 위치 기록'),
      el('p', { class: 'muted' }, `${w.inspectLog ? '점검 모드 기록' : '기록'} ${w.fixCount}개. 앱을 열 때 받은 위치만 남아요 (계속 추적하지 않음). 날짜가 바뀌면 새로 시작해요.`),
      // 지우면 되돌릴 수 없어 묻고 지운다 (2026-12-16 다듬기 점검)
      el('button', { type: 'button', class: 'small', 'data-test': 'walk-clear-log',
        onclick: () => {
          const q = w.inspectLog ? '점검 모드 위치 기록을 지울까요?' : '오늘 위치 기록을 지울까요? 걸은 거리와 실제 속도를 처음부터 다시 계산해요.';
          if (confirm(q)) actions.walk.clearLog();
        } }, w.inspectLog ? '점검 기록 지우기' : '오늘 기록 지우기')),
  ];
}

/** 점검 모드 "걷기 트랙 위 지점" 조절 칸. */
export function walkInspectControls(ctx) {
  const w = ctx.walk;
  const loc = ctx.inspect.location;
  if (!w || loc.mode !== 'track') return null;
  const { actions } = ctx;
  const dayPick = el('select', { 'data-test': 'inspect-track-day', onchange: (ev) => actions.updateInspect((i) => { i.location.trackDay = Number(ev.target.value); }) },
    w.days.map((d) => el('option', { value: d.number, selected: d.number === w.trackDay }, `${d.number}일차 ${d.gpx}`)));
  const num = (key, label, value) => el('label', { class: 'field' }, label,
    el('input', { type: 'number', inputmode: 'decimal', step: 'any', value, 'data-test': `inspect-${key}`,
      onchange: (ev) => actions.updateInspect((i) => { i.location[key] = Number(ev.target.value) || 0; }) }));
  return [
    dayPick,
    el('div', { class: 'inline' }, num('trackKm', '트랙 위 거리 (km)', loc.trackKm ?? 0), num('accuracy', '위치 정확도 (m)', loc.accuracy)),
    w.trackSim ? null : el('p', { class: 'warn' }, '이 날짜의 GPX를 아직 불러오지 않았어요.'),
    el('button', { type: 'button', class: 'small', 'data-test': 'walk-record', disabled: !w.trackSim, onclick: () => actions.walk.recordSimulated() }, '이 지점을 위치 기록에 넣기'),
    el('p', { class: 'muted' }, '점검 모드의 위치 기록은 실제 기록과 따로 저장돼요. 시각을 바꿔 가며 여러 번 넣으면 실제 속도 계산도 볼 수 있어요.'),
  ];
}
