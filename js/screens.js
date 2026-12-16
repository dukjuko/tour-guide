// 화면: 홈, 타임라인(일정), 단계 상세, 설정. 각 함수는 ctx를 받아 화면 요소를 돌려준다.
// ctx: { trip, saved, rejected, inspect, tz, local, pos, actions }
import { el } from './dom.js';
import { daysBetween, zonedEpoch, judgeRange, formatMinutes } from './progress.js';
import { distanceMeters } from './geo.js';
import { LOCATION_MODES, simulatedLocation } from './inspect.js';
import { mapElement, showAll, showFocus } from './map.js';

const shortDate = (date) => `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}`;
const dayLabel = (day) => `${day.number}일차 · ${shortDate(day.date)} (${day.weekday})`;
const stepTime = (step) => step.time ?? '시각 미정';
const allSteps = (trip) => trip.days.flatMap((d) => d.steps);

// 현재 위치에서 그곳까지 구글맵 길찾기 (Google Maps URLs, 키 불필요). 출발지를 비우면 구글맵이 현재 위치를 쓴다.
export const directionsTo = (c) => `https://www.google.com/maps/dir/?api=1&destination=${c.lat}%2C${c.lng}`;
// 구글맵에서 그 장소를 검색해 사진·리뷰를 본다 (Google Maps URLs, 키 불필요). 사진을 앱에 가져오지 않고 구글맵으로 넘긴다.
export const mapSearchUrl = (query) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;

// ── 공통 조각 ──

export function updateBanner(ctx) {
  if (!ctx.updateReady) return null;
  return el('button', { type: 'button', class: 'update-banner', 'data-test': 'update', onclick: ctx.actions.applyUpdate }, '새 버전이 있어요 · 눌러서 적용');
}

export function inspectBanner(ctx) {
  if (!ctx.inspect.enabled) return null;
  const loc = ctx.inspect.location;
  let where = LOCATION_MODES[loc.mode];
  if (loc.mode === 'step') {
    const step = ctx.trip && allSteps(ctx.trip).find((s) => s.id === loc.stepId);
    where = step ? `${step.title}에서 북쪽 ${loc.north}m, 정확도 ${loc.accuracy}m` : '단계를 고르세요';
  }
  if (loc.mode === 'pick') where = loc.lat === null ? '지도 탭에서 위치를 고르세요' : `지도에서 고른 위치, 정확도 ${loc.accuracy}m`;
  return el('div', { class: 'banner', 'data-test': 'inspect-banner' },
    el('strong', {}, '점검 모드'), ` ${ctx.local.date} ${ctx.local.time} · 위치: ${where}`);
}

export function tabBar(route) {
  // 아이콘은 CSS가 탭 이름(icon-*)에 맞춰 그린다. 글자는 그대로 둔다.
  const tab = (hash, icon, label, active) => el('a', { href: hash, class: [`icon-${icon}`, active ? 'active' : ''].join(' ').trim() }, label);
  return el('nav', { class: 'tabs' },
    tab('#home', 'home', '홈', route.name === 'home'),
    tab('#timeline', 'timeline', '일정', route.name === 'timeline' || route.name === 'step'),
    tab('#map', 'map', '지도', route.name === 'map'),
    tab('#info', 'info', '정보', route.name === 'info'),
    tab('#settings', 'settings', '설정', route.name === 'settings'),
  );
}

const JUDGEMENT_TEXT = {
  arrived: '도착함', notYet: '아직', lowAccuracy: '위치 정확도 낮음', noCompare: '위치 비교 안 함',
  unavailable: '위치를 받지 못함', denied: '위치 권한 없음', pending: '위치 확인 중',
};

function judgementBadge(judgement, location, step) {
  if (!judgement) return null;
  let text = JUDGEMENT_TEXT[judgement];
  if (judgement === 'lowAccuracy') text += ` (오차 ${Math.round(location.accuracy)}m, 거리 ${Math.round(distanceMeters(step.judgeCoord, location))}m, 기준 ${judgeRange(step)}m)`;
  return el('div', { class: `badge ${judgement}`, 'data-test': 'judgement', 'data-judgement': judgement }, text);
}

// 도착했을 때 홈 카드에 보여주는 가이드 앞부분. 나머지 가이드와 사진은 단계 상세에서 본다 (2026-12-11 결정: 다음 단계 카드가 밀려나지 않게).
const GUIDE_PREVIEW = 3;
function arrivalDetails(step) {
  const rest = step.guide.length - GUIDE_PREVIEW;
  const more = [rest > 0 ? `가이드 ${rest}줄 더` : null, step.photos.length ? `사진 ${step.photos.length}장` : null].filter(Boolean);
  return [
    step.guide.length ? el('ul', { class: 'guide' }, step.guide.slice(0, GUIDE_PREVIEW).map((g) => el('li', {}, g))) : null,
    more.length ? el('div', { class: 'more', 'data-test': 'more' }, `${more.join(', ')} · 눌러서 보기 ›`) : null,
  ];
}

// 할 일: 그 시점에 바로 해야 하는 일이라 단계 카드에서 눈에 띄게 둔다.
const todoBox = (todo) => (todo ? el('div', { class: 'todo', 'data-test': 'todo' }, el('span', { class: 'todo-label' }, '할 일'), el('span', {}, todo)) : null);

// 마감까지 남은 시간 (기능 8). 예측 경고는 하지 않는다.
function deadlineLines(deadlines) {
  return deadlines.map((d) => el('div', { class: `deadline${d.minutes <= 0 ? ' passed' : ''}`, 'data-test': 'deadline' },
    el('div', {}, d.minutes > 0 ? `마감 ${d.time}까지 ${formatMinutes(d.minutes)}` : `마감 ${d.time} 지남`),
    el('div', { class: 'deadline-label' }, d.label)));
}

function stepCard(step, label, { current = false, judgement = null, location = null, deadlines = [] } = {}) {
  return el('a', { class: `card step-card${current ? ' current' : ''}`, 'data-kind': kindKey(step.kind), href: `#step/${step.id}`, 'data-test': label === '지금' ? 'current' : 'next' },
    judgementBadge(judgement, location, step),
    el('div', { class: 'card-label' }, label),
    el('div', { class: 'step-time' }, step.time ?? `시각 미정 · ${step.timing?.text ?? ''}`),
    el('div', { class: 'step-title' }, step.title),
    step.place && step.place !== step.title ? el('div', { class: 'muted' }, step.place) : null,
    step.placeCandidates.length ? el('div', { class: 'muted' }, `장소 후보 ${step.placeCandidates.length}곳`) : null,
    step.means ? el('div', { class: 'muted' }, step.means) : null,
    stationRow(step),
    signRow(step),
    todoBox(step.todo),
    deadlineLines(deadlines),
    judgement === 'arrived' ? arrivalDetails(step) : null,
  );
}

function nextArrivedCard(step) {
  return el('a', { class: 'card step-card arrived-card', 'data-kind': kindKey(step.kind), href: `#step/${step.id}`, 'data-test': 'next-arrived' },
    el('div', { class: 'card-label' }, '다음 단계 장소에 도착함'),
    el('div', { class: 'step-time' }, stepTime(step)),
    el('div', { class: 'step-title' }, step.title),
    arrivalDetails(step));
}

function locationBar(ctx) {
  const loc = ctx.location;
  const simulated = ctx.inspect.enabled && ctx.inspect.location.mode !== 'real';
  let status = '위치를 아직 받지 못했어요';
  if (simulated) status = '점검 모드 흉내 위치';
  else if (ctx.locating) status = '위치 확인 중…';
  else if (loc?.at) status = `위치 ${new Date(loc.at).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })}에 받음 · 오차 ${Math.round(loc.accuracy)}m`;
  else if (loc?.error) status = JUDGEMENT_TEXT[loc.error];
  return el('div', { class: 'location-bar' },
    el('span', { class: 'muted', 'data-test': 'location-status' }, status),
    simulated ? null : el('button', { type: 'button', class: 'small', 'data-test': 'refresh-location', onclick: ctx.actions.refreshLocation, disabled: ctx.locating }, '위치 새로 고침'));
}

// ── 홈 ──

// 다음 고정 일정까지 여유 시간 (기능 7). 60분 안일 때만 timeInfo가 돌려준다.
function slackCard(slack) {
  if (!slack) return null;
  return el('a', { class: 'card slack', href: `#step/${slack.step.id}`, 'data-test': 'slack' },
    el('div', { class: 'card-label' }, '고정 일정'),
    el('div', { class: 'slack-text' }, `${slack.step.time} ${slack.step.title}까지 ${formatMinutes(slack.minutes)}`),
    slack.step.fixed.reason ? el('div', { class: 'muted' }, slack.step.fixed.reason) : null);
}

// 다가오는 예약 (2026-12-14 덕주 요청): 여행 전에만, 보기만 한다(체크 없음). 지난 항목은 숨기고 가까운 3개만.
const BOOKING_LIMIT = 3;
const WEEKDAY_KO = ['일', '월', '화', '수', '목', '금', '토'];
export function upcomingBookings(bookings, local) {
  return bookings
    .filter((b) => b.date && (b.date > local.date || (b.date === local.date && (!b.time || b.time >= local.time))))
    .sort((a, b) => (a.date + (a.time ?? '')).localeCompare(b.date + (b.time ?? '')));
}
function bookingWhen(b, local) {
  const n = daysBetween(local.date, b.date);
  const wd = WEEKDAY_KO[new Date(`${b.date}T00:00:00Z`).getUTCDay()];
  const time = b.time ? ` ${b.time}` : '';
  const left = n === 0 ? '오늘' : n === 1 ? '내일' : `D-${n}`;
  return { left, date: `${shortDate(b.date)} (${wd})${time}` };
}
function bookingsCard(trip, local) {
  if (!trip.bookings.length) return null;
  const upcoming = upcomingBookings(trip.bookings, local);
  const undated = trip.bookings.filter((b) => !b.date).length;
  const shown = upcoming.slice(0, BOOKING_LIMIT);
  const rest = upcoming.length - shown.length;
  return el('section', { class: 'card bookings', 'data-test': 'bookings' },
    el('div', { class: 'card-label' }, '다가오는 예약'),
    shown.length
      ? el('ul', { class: 'booking-list' }, shown.map((b) => {
        const w = bookingWhen(b, local);
        return el('li', { 'data-test': 'booking' },
          el('span', { class: 'booking-left' }, w.left),
          el('div', {}, el('div', { class: 'booking-date' }, w.date), el('div', {}, withUrlLinks(b.text))));
      }))
      : el('p', { class: 'muted' }, '날짜가 남은 예약이 없어요.'),
    rest || undated
      ? el('a', { class: 'muted small booking-more', href: '#info' },
        [rest ? `나머지 ${rest}개` : null, undated ? `날짜 미정 ${undated}개` : null].filter(Boolean).join(', ') + '는 정보 탭에서 볼 수 있어요.')
      : null);
}

// 전날 밤 브리핑 (기능 9): 저녁 6시 이후 지금 단계 아래에 붙는다.
function tomorrowCard(tomorrow) {
  if (!tomorrow) return null;
  const { day, firstTime } = tomorrow;
  return el('a', { class: 'card tomorrow', href: `#timeline/${day.number}`, 'data-test': 'tomorrow' },
    el('div', { class: 'card-label' }, `내일 · ${dayLabel(day)}`),
    el('div', { class: 'step-title' }, day.title),
    day.summary ? el('p', {}, day.summary) : null,
    firstTime ? el('p', {}, `첫 출발 ${firstTime}`) : null,
    day.notes.length ? el('ul', { class: 'notes' }, day.notes.map((n) => el('li', {}, n))) : null);
}

function pausedCard(ctx) {
  return el('section', { class: 'card paused', 'data-test': 'paused' },
    el('h2', {}, '오늘 일정 안내 멈춤'),
    el('p', { class: 'muted' }, '지금 할 일과 남은 시간을 보여주지 않아요. 내일이 되면 자동으로 다시 안내해요.'),
    el('button', { type: 'button', class: 'button', 'data-test': 'resume', onclick: () => ctx.actions.setPaused(null) }, '다시 시작'));
}

export function homeScreen(ctx) {
  if (!ctx.trip) {
    return el('section', { class: 'card' },
      el('h2', {}, '진행용 파일이 없어요'),
      el('p', { class: 'muted' }, '설정에서 진행용 파일을 불러오세요.'),
      el('a', { class: 'button', href: '#settings' }, '설정으로'));
  }
  const { pos, trip, local } = ctx;
  if (pos.phase === 'before') {
    const first = trip.days[0];
    const n = daysBetween(local.date, first.date);
    return [
      el('section', { class: 'card', 'data-test': 'phase' },
        el('h2', {}, '여행 전'),
        el('p', {}, `${dayLabel(first)} 출발까지 ${n}일 남았어요.`)),
      bookingsCard(trip, local),
      tomorrowCard(ctx.time.tomorrow),
      pos.next && !ctx.time.tomorrow ? stepCard(pos.next, '첫 단계') : null,
    ];
  }
  if (pos.phase === 'after') {
    return el('section', { class: 'card', 'data-test': 'phase' }, el('h2', {}, '여행 끝'), el('p', { class: 'muted' }, '일정은 "일정" 탭에서 다시 볼 수 있어요.'));
  }
  if (pos.phase === 'gap') {
    return [
      el('section', { class: 'card', 'data-test': 'phase' }, el('h2', {}, '오늘은 일정이 없어요')),
      tomorrowCard(ctx.time.tomorrow),
      pos.next && !ctx.time.tomorrow ? stepCard(pos.next, '다음 일정') : null,
    ];
  }
  const { day, current, next } = pos;
  const { judgement, nextArrived } = ctx.judged;
  const head = el('section', { class: 'day-head' },
    el('div', { class: 'muted' }, dayLabel(day)),
    el('h2', {}, day.title),
    day.notes.length ? el('ul', { class: 'notes' }, day.notes.map((n) => el('li', {}, n))) : null);
  if (ctx.time.paused) return [head, pausedCard(ctx), tomorrowCard(ctx.time.tomorrow)];
  return [
    head,
    slackCard(ctx.time.slack),
    current
      ? stepCard(current, '지금', { current: true, judgement, location: ctx.location, deadlines: ctx.time.deadlines })
      : el('section', { class: 'card', 'data-test': 'current' }, el('div', { class: 'card-label' }, '지금'), el('p', {}, '오늘 첫 단계 전이에요.')),
    nextArrived ? nextArrivedCard(nextArrived) : null,
    next && next !== nextArrived ? stepCard(next, '다음') : null,
    !next ? el('section', { class: 'card muted', 'data-test': 'next' }, '오늘 남은 단계가 없어요.') : null,
    tomorrowCard(ctx.time.tomorrow),
    locationBar(ctx),
  ];
}

// 단계 종류를 화면 색·그림용 이름으로 (css/app.css의 data-kind). 모르는 종류는 표시하지 않는다.
const KIND_KEYS = { '이동': 'move', '식사': 'meal', '체류': 'stay', '이동 + 체류': 'movestay' };
const kindKey = (kind) => KIND_KEYS[kind] ?? null;

// ── 타임라인 ──

export function timelineScreen(ctx, dayNumber) {
  if (!ctx.trip) return homeScreen(ctx);
  const { trip, pos, local } = ctx;
  const day = trip.days.find((d) => d.number === dayNumber) ?? pos.day ?? trip.days[0];
  // 안내를 멈춘 날에는 지금 단계를 강조하지 않는다 (규칙 6)
  const currentIndex = pos.day === day && pos.current && !ctx.time.paused ? day.steps.indexOf(pos.current) : -1;
  const isPast = (i) => day.date < local.date || (day.date === local.date && i < currentIndex);
  return [
    el('nav', { class: 'day-tabs' }, trip.days.map((d) =>
      el('a', { href: `#timeline/${d.number}`, class: d === day ? 'active' : null }, `${d.number}일차`))),
    el('section', { class: 'day-head' },
      el('div', { class: 'muted' }, dayLabel(day)),
      el('h2', {}, day.title),
      day.summary ? el('p', {}, day.summary) : null,
      day.options.length ? el('ul', { class: 'notes' }, day.options.map((o) => el('li', {}, `선택안 (${o.label}): ${o.text}`))) : null,
      day.notes.length ? el('ul', { class: 'notes' }, day.notes.map((n) => el('li', {}, n))) : null),
    day.date === local.date ? pauseButton(ctx) : null,
    el('ol', { class: 'timeline', 'data-test': 'timeline' }, day.steps.map((s, i) =>
      el('li', { 'data-kind': kindKey(s.kind), class: [isPast(i) ? 'past' : '', i === currentIndex ? 'current' : ''].join(' ').trim() || null },
        el('a', { href: `#step/${s.id}` },
          el('span', { class: 'step-time' }, s.time ?? '—'),
          el('span', { class: 'step-title' }, s.title),
          el('span', { class: 'muted kind' }, s.kind ?? ''),
          stepMarks(s),
          stationRow(s, { names: false }))))),
  ];
}

// 역 번호 표시 (2026-12-15 덕주 요청): 역 안내판처럼 노선 색 테두리 안에 노선 기호와 번호.
// 일본어를 못 읽어도 안내판의 번호와 색으로 찾을 수 있게. 색은 해석할 때 #6자리만 받았다.
function stationBadge(stop) {
  return el('span', { class: 'station-badge', style: `--line-color: ${stop.color}`, title: `${stop.line}${stop.number} ${stop.name}` },
    el('span', { class: 'station-line' }, stop.line), el('span', { class: 'station-number' }, stop.number));
}

function stationRow(step, { names = true } = {}) {
  if (!step.stations.length) return null;
  const items = [];
  step.stations.forEach((st, i) => {
    if (i) items.push(el('span', { class: 'station-arrow', 'aria-hidden': 'true' }, '→'));
    items.push(el('span', { class: 'station-stop' },
      names ? el('span', { class: 'station-role' }, st.role) : null,
      el('span', { class: 'station-badges' }, st.stops.map((s, j) => [j ? el('span', { class: 'station-arrow small' }, '›') : null, stationBadge(s)])),
      names ? el('span', { class: 'station-name' }, st.stops[st.stops.length - 1].name) : null));
  });
  return el('div', { class: `stations${names ? '' : ' compact'}`, 'data-test': 'stations' }, items);
}

// 개찰구·출구 안내판 (2026-12-16 덕주 요청): 역 안내판 글자를 그대로 큰 글씨로. 일본어를 못 읽어도 글자 모양을 맞춰 찾게.
// 출구는 일본 역의 출구 안내판처럼 노란 바탕, 개찰구는 어두운 바탕. 카드와 단계 상세에만 보이고 일정 목록에는 넣지 않는다.
function signRow(step) {
  if (!step.signs.length) return null;
  return el('div', { class: 'signs', 'data-test': 'signs' }, step.signs.map((g) =>
    el('div', { class: 'sign-row' },
      el('span', { class: 'sign-role' }, g.role),
      el('span', { class: 'sign-body' },
        el('span', { class: `sign-board${g.kind === '출구' ? ' exit' : ''}`, lang: 'ja' }, g.text),
        g.note ? el('span', { class: 'sign-note' }, g.note) : null))));
}

// 일정 목록에서 시간을 맞춰야 하는 곳이 보이게 붙이는 작은 표시
function stepMarks(s) {
  const marks = [
    s.fixed ? el('span', { class: 'mark fixed' }, '고정') : null,
    s.deadlines.map((d) => el('span', { class: 'mark deadline-mark' }, `마감 ${d.time}`)),
    s.todo ? el('span', { class: 'mark todo-mark' }, '할 일') : null,
  ].flat().filter(Boolean);
  return marks.length ? el('span', { class: 'marks', 'data-test': 'marks' }, marks) : null;
}

// 오늘 일정 안내 멈춤 / 다시 시작 (기능 10). 실수로 누르지 않게 멈출 때만 한 번 묻는다.
function pauseButton(ctx) {
  if (ctx.time.paused) {
    return el('button', { type: 'button', class: 'button secondary', 'data-test': 'resume', onclick: () => ctx.actions.setPaused(null) }, '오늘 일정 안내 다시 시작');
  }
  return el('button', { type: 'button', class: 'button secondary', 'data-test': 'pause', onclick: () => {
    if (confirm('오늘 일정 안내를 멈출까요? 지금 할 일과 남은 시간이 오늘은 보이지 않고, 내일 자동으로 다시 안내해요.')) ctx.actions.setPaused(ctx.local.date);
  } }, '오늘 일정 안내 멈춤');
}

// ── 단계 상세 ──

function section(title, ...children) {
  const body = children.flat().filter(Boolean);
  if (!body.length) return null;
  return el('section', { class: 'card' }, el('h3', {}, title), body);
}

const list = (items) => (items.length ? el('ul', {}, items.map((t) => el('li', {}, t))) : null);
const row = (label, value) => (value ? el('div', { class: 'row' }, el('span', { class: 'muted' }, label), el('span', {}, value)) : null);

export function stepScreen(ctx, stepId) {
  const step = ctx.trip && allSteps(ctx.trip).find((s) => s.id === stepId);
  if (!step) return el('section', { class: 'card' }, el('p', {}, '단계를 찾을 수 없어요.'), el('a', { class: 'button', href: '#timeline' }, '일정으로'));
  const day = ctx.trip.days.find((d) => d.number === step.day);
  return [
    el('a', { class: 'back', href: `#timeline/${day.number}` }, `← ${dayLabel(day)}`),
    el('section', { class: 'step-head', 'data-test': 'step', 'data-kind': kindKey(step.kind) },
      el('div', { class: 'step-time' }, `${stepTime(step)} · ${step.kind ?? ''}`),
      el('h2', {}, step.title),
      step.timing && !step.timing.exact ? el('div', { class: 'muted' }, `시각: ${step.timing.text}`) : null,
      step.fixed ? el('div', { class: 'tag' }, `고정: ${step.fixed.reason || '시간을 맞춰야 해요'}`) : null,
      step.deadlines.map((d) => el('div', { class: 'tag' }, `마감 ${d.time} (${d.label})`)),
      todoBox(step.todo)),
    stationRow(step),
    signRow(step),
    step.directions.map((d) => el('a', { class: 'button', href: d.url, target: '_blank', rel: 'noopener' }, d.label ? `길찾기 (${d.label})` : '길찾기')),
    !step.directions.length && step.judgeCoord
      ? el('a', { class: 'button', href: directionsTo(step.judgeCoord), target: '_blank', rel: 'noopener', 'data-test': 'directions-here' }, '여기로 길찾기 (현재 위치에서)') : null,
    step.coords.length ? el('a', { class: 'button secondary', href: `#map/${step.day}/${encodeURIComponent(step.id)}`, 'data-test': 'step-map' }, '지도에서 보기') : null,
    step.mapSearches.map((q) => el('a', { class: 'button secondary', href: mapSearchUrl(q.query), target: '_blank', rel: 'noopener', 'data-test': 'map-search' },
      q.label ? `구글맵에서 보기: ${q.label}` : '구글맵에서 이 장소 보기 (사진·리뷰)')),
    section('정보',
      row('장소', step.place !== step.title ? step.place : null),
      row('출발', step.from), row('경유', step.via), row('도착', step.to), row('수단', step.means)),
    step.placeCandidates.length ? section('장소 후보', list(step.placeCandidates)) : null,
    step.guide.length ? section('가이드', list(step.guide)) : null,
    step.checks.length ? el('section', { class: 'card checks' }, el('h3', {}, `확인 필요 ${step.checks.length}개`), list(step.checks)) : null,
    step.photos.length ? section('사진', step.photos.map((p) =>
      el('figure', {},
        el('img', { src: p.url, alt: p.caption, loading: 'lazy' }),
        el('figcaption', {}, p.caption, ' · ', el('a', { href: p.page, target: '_blank', rel: 'noopener' }, p.credit))))) : null,
  ];
}

// ── 설정 ──

function fileSection(ctx) {
  const { saved, rejected, actions } = ctx;
  const input = el('input', { type: 'file', accept: '.md,.txt,text/markdown,text/plain', onchange: (ev) => {
    const file = ev.target.files[0];
    if (file) actions.loadFile(file);
  } });
  return [
    rejected ? el('section', { class: 'card', 'data-test': 'errors' },
      el('h2', { class: 'error' }, `형식 오류 ${rejected.trip.errors.length}개`),
      el('p', { class: 'muted' }, `"${rejected.name}"을 불러오지 않았어요. ${saved ? '앞서 불러온 파일을 그대로 써요.' : ''}`),
      el('ol', { class: 'errors' }, rejected.trip.errors.map((e) => el('li', {}, el('span', { class: 'line' }, `${e.line}번째 줄`), e.message)))) : null,
    saved ? el('section', { class: 'card', 'data-test': 'saved' },
      el('h2', {}, '진행용 파일'),
      el('dl', {},
        el('dt', {}, '여행'), el('dd', {}, saved.trip.meta['여행']),
        el('dt', {}, '형식'), el('dd', { 'data-test': 'format' }, saved.trip.meta['형식']),
        el('dt', {}, '가공'), el('dd', { 'data-test': 'processed' }, saved.trip.meta['가공']),
        el('dt', {}, '원본'), el('dd', {}, saved.trip.meta['원본'] ?? '없음'),
        el('dt', {}, '일정'), el('dd', {}, `${saved.trip.days[0].date} ~ ${saved.trip.days.at(-1).date}, ${saved.trip.days.length}일, 단계 ${allSteps(saved.trip).length}개`),
        el('dt', {}, '파일'), el('dd', {}, saved.name),
        el('dt', {}, '불러옴'), el('dd', {}, new Date(saved.loadedAt).toLocaleString('ko-KR'))))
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
  const applyTime = () => actions.updateInspect((i, set) => set.clock(zonedEpoch(date.value, time.value, tz)));
  const ff = (label, ms) => el('button', { type: 'button', class: 'small', onclick: () => actions.updateInspect((i, set) => set.forward(ms)) }, label);

  const loc = inspect.location;
  const steps = trip ? allSteps(trip).filter((s) => s.judgeCoord) : [];
  const mode = el('select', { 'data-test': 'inspect-location-mode', onchange: (ev) => actions.updateInspect((i) => {
    i.location.mode = ev.target.value;
    if (i.location.mode === 'step' && !i.location.stepId) i.location.stepId = steps[0]?.id ?? null;
  }) }, Object.entries(LOCATION_MODES).map(([k, v]) => el('option', { value: k, selected: k === loc.mode }, v)));
  const stepPick = el('select', { 'data-test': 'inspect-location-step', onchange: (ev) => actions.updateInspect((i) => { i.location.stepId = ev.target.value; }) },
    steps.map((s) => el('option', { value: s.id, selected: s.id === loc.stepId }, `${s.day}일차 ${s.time ?? ''} ${s.title}`)));
  const num = (key, label) => el('label', { class: 'field' }, label,
    el('input', { type: 'number', inputmode: 'numeric', value: loc[key], 'data-test': `inspect-${key}`,
      onchange: (ev) => actions.updateInspect((i) => { i.location[key] = Number(ev.target.value) || 0; }) }));
  const sim = simulatedLocation(inspect, trip);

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
    sim && !sim.error ? el('p', { class: 'muted' }, `흉내 위치: ${sim.lat.toFixed(6)}, ${sim.lng.toFixed(6)}`) : null,
    el('p', { class: 'muted' }, '흉내 위치를 쓰는 동안에는 실제 위치를 받지 않아요.'),
  );
}

function aboutSection(ctx) {
  return el('section', { class: 'card' },
    el('h2', {}, '앱'),
    el('dl', {},
      el('dt', {}, '버전'), el('dd', { 'data-test': 'app-version' }, ctx.appVersion)),
    el('p', { class: 'muted small' }, '가족 폰끼리 버전과 진행용 파일의 가공 시각이 같은지 확인하세요. 지도 © OpenStreetMap contributors, Leaflet(BSD-2).'));
}

export function settingsScreen(ctx) {
  return [fileSection(ctx), inspectSection(ctx), aboutSection(ctx)];
}

// ── 지도 ──

const FOCUS_ME_MAX_M = 30000;
export function mapScreen(ctx, dayNumber, stepId = null) {
  if (!ctx.trip) return homeScreen(ctx);
  const { trip, pos, location, inspect, actions } = ctx;
  const day = trip.days.find((d) => d.number === dayNumber) ?? pos.day ?? trip.days[0];
  // 단계 상세에서 "지도에서 보기"로 왔으면 그 단계 장소에 맞춰 연다 (2026-12-14 덕주 요청: 전에 보던 위치로 열렸다)
  const selected = stepId ? day.steps.find((s) => s.id === stepId && s.coords.length) ?? null : null;
  const current = ctx.time.paused ? null : pos.current; // 안내를 멈춘 날에는 지금 단계를 표시하지 않는다
  const order = (s) => day.steps.indexOf(s) + 1; // 번호는 그날 단계 순서 (일정 목록과 같은 순서)
  const points = [];
  const numbered = new Map(); // 같은 곳의 단계는 한 점에 "3·4"로 모은다
  for (const s of day.steps) {
    for (const c of s.coords) {
      if (c === s.judgeCoord) {
        const key = `${c.lat},${c.lng}`;
        if (!numbered.has(key)) numbered.set(key, { lat: c.lat, lng: c.lng, coord: c, steps: [] });
        numbered.get(key).steps.push(s);
      } else {
        points.push({ lat: c.lat, lng: c.lng, popup: () => stepPopup([s], c, c.name) });
      }
    }
  }
  const listed = [];
  for (const g of numbered.values()) {
    points.push({ lat: g.lat, lng: g.lng, label: g.steps.map(order).join('·'), current: g.steps.includes(current), popup: () => stepPopup(g.steps, g.coord) });
    listed.push(...g.steps);
  }
  listed.sort((a, b) => order(a) - order(b));
  const me = location && !location.error ? location : null;
  const today = pos.day === day && current;
  // 이동 순서 선 (2026-12-14 덕주 요청): 판정 좌표가 있는 단계를 순서대로 잇는다. 같은 곳이 이어지면 선을 긋지 않고,
  // 좌표 없는 단계는 건너뛴다. 지금 단계까지 지나온 선은 흐리게 (passed).
  const route = [];
  let prev = null;
  for (const s of day.steps) {
    const c = s.judgeCoord;
    if (!c) continue;
    if (prev && (prev.lat !== c.lat || prev.lng !== c.lng)) {
      route.push({ from: { lat: prev.lat, lng: prev.lng }, to: { lat: c.lat, lng: c.lng }, passed: Boolean(today) && order(s) <= order(current) });
    }
    prev = c;
  }
  const next = today ? day.steps.slice(day.steps.indexOf(current) + 1).find((s) => s.judgeCoord) : null;
  // "지금 단계로": 지금 단계와 내 위치가 보이게. 지금 단계에 좌표가 없으면 다음 단계로 (다음 단계까지 넣으면 이동하는 날 너무 넓어진다).
  // 내 위치가 그 단계에서 30km보다 멀면 넣지 않는다 (지도가 너무 넓어져서).
  const target = today ? current.judgeCoord ?? next?.judgeCoord : null;
  const meNear = me && target && distanceMeters(me, target) <= FOCUS_ME_MAX_M ? me : null;
  const focus = target ? [target, meNear].filter(Boolean) : [];
  const picking = inspect.enabled && inspect.location.mode === 'pick';
  return [
    el('nav', { class: 'day-tabs' }, trip.days.map((d) =>
      el('a', { href: `#map/${d.number}`, class: d === day ? 'active' : null }, `${d.number}일차`))),
    picking ? el('div', { class: 'banner-inline' }, '점검 모드: 지도를 누르면 그곳이 흉내 위치가 돼요.') : null,
    today ? el('p', { class: 'small map-current', 'data-test': 'map-current' }, `지금: ${order(current)}. ${stepTime(current)} ${current.title}`) : null,
    selected ? el('p', { class: 'small map-current', 'data-test': 'map-selected' }, `고른 단계: ${order(selected)}. ${stepTime(selected)} ${selected.title}`) : null,
    mapElement({
      points, me, focus, route,
      fit: selected ? stepFit(day, selected) : null,
      fitKey: selected ? `step-${selected.id}` : `day-${day.number}`,
      onPick: picking ? (c) => actions.updateInspect((i) => { i.location.lat = c.lat; i.location.lng = c.lng; }) : null,
    }),
    points.length ? el('div', { class: 'inline map-buttons' },
      focus.length ? el('button', { type: 'button', class: 'small', 'data-test': 'map-focus', onclick: showFocus }, '지금 단계로') : null,
      el('button', { type: 'button', class: 'small', 'data-test': 'map-all', onclick: showAll }, '하루 전체 보기')) : null,
    listed.length ? el('ol', { class: 'map-list', 'data-test': 'map-list' }, listed.map((s) =>
      el('li', { class: [s === current ? 'current' : null, s === selected ? 'selected' : null].filter(Boolean).join(' ') || null },
        el('a', { href: `#step/${s.id}` }, el('span', { class: 'num' }, String(order(s))), el('span', { class: 'step-time' }, stepTime(s)), el('span', {}, s.title))))) : null,
    el('p', { class: 'muted small' }, points.length
      ? '번호 점: 그날 단계 순서(흰 테두리: 지금 단계), 회색 점: 함께 보는 곳, 초록 점: 내 위치. 점을 누르면 이름, 상세, 길찾기. 화살표 점선은 순서만 보여주는 직선이라 실제 길이 아니에요 (지나온 길은 흐리게).'
      : '이날 단계에는 좌표가 없어요.'),
    me ? null : el('p', { class: 'muted small' }, '내 위치는 아직 없어요. 홈에서 "위치 새로 고침"을 눌러 보세요.'),
  ];
}

// "지도에서 보기"로 맞출 점들: 고른 단계 장소를 가운데에 두고, 바로 앞·뒤 단계 장소도 보이게 (2026-12-14 덕주 요청:
// 확대 16으로만 열면 그 단계만 보였다). 가운데(판정 좌표, 없으면 첫 좌표)를 기준으로 각 점의 반대쪽 점을 함께 넣어
// 맞추면 가운데가 그대로 가운데에 온다. 앞·뒤는 좌표 있는 단계 중 다른 곳에 있는 가장 가까운 단계.
// 다음 단계가 5km보다 멀면(하코네·공항 쪽으로 멀리 이동) 다음 단계는 빼고 "앞 단계 → 이 단계"만 보인다 (2026-12-14 덕주 요청).
const STEP_FIT_NEXT_MAX_M = 5000;
export function stepFit(day, step) {
  const center = step.judgeCoord ?? step.coords[0];
  const same = (c) => c.lat === center.lat && c.lng === center.lng;
  const i = day.steps.indexOf(step);
  const prev = day.steps.slice(0, i).reverse().find((s) => s.judgeCoord && !same(s.judgeCoord));
  const nextStep = day.steps.slice(i + 1).find((s) => s.judgeCoord && !same(s.judgeCoord));
  const next = nextStep && distanceMeters(center, nextStep.judgeCoord) <= STEP_FIT_NEXT_MAX_M ? nextStep : null;
  const around = [...step.coords, prev?.judgeCoord, next?.judgeCoord].filter((c) => c && !same(c));
  const pts = [{ lat: center.lat, lng: center.lng }];
  for (const c of around) pts.push({ lat: c.lat, lng: c.lng }, { lat: 2 * center.lat - c.lat, lng: 2 * center.lng - c.lng });
  return pts;
}

// 지도 점을 누르면 뜨는 팝업. 같은 곳의 단계가 여럿이면 모두 보여준다.
function stepPopup(steps, coord, placeName = null) {
  return el('div', { class: 'popup' },
    steps.map((s) => [el('strong', {}, s.title), el('br'), `${stepTime(s)}${placeName ? ` · ${placeName}` : ''} · `, el('a', { href: `#step/${s.id}` }, '상세 보기'), el('br')]),
    el('a', { href: directionsTo(coord), target: '_blank', rel: 'noopener' }, '여기로 길찾기'));
}

// ── 공통 정보 ──

// 숙소가 바뀌는 여행이면 오늘 일차에 맞는 숙소 좌표를 고른다.
function lodgingFor(trip, dayNumber) {
  return trip.lodging.find((l) => !l.days || (dayNumber && l.days.from <= dayNumber && dayNumber <= l.days.to)) ?? trip.lodging[0];
}

// 비상 연락처의 전화번호(+81-3-3455-2601, 050-3816-2787, 110, 119)를 누르면 전화가 걸리게 한다.
const PHONE = /\+?\d{2,4}(?:-\d{1,4}){1,3}|\b11[09]\b/g;
export function withTelLinks(text) {
  const parts = [];
  let last = 0;
  for (const m of text.matchAll(PHONE)) {
    parts.push(text.slice(last, m.index), el('a', { href: `tel:${m[0].replace(/-/g, '')}`, 'data-test': 'tel' }, m[0]));
    last = m.index + m[0].length;
  }
  parts.push(text.slice(last));
  return parts.filter((p) => p !== '');
}

// 예약 일정 등의 https 주소를 누를 수 있게 한다. 긴 주소 대신 사이트 이름(호스트)만 보여준다 (2026-12-15, 원본에 예약 링크가 생김).
const URL_RE = /https:\/\/[^\s<>()（）]+[^\s<>()（）.,。、]/g;
export function withUrlLinks(parts) {
  return [parts].flat().flatMap((p) => {
    if (typeof p !== 'string') return [p];
    const out = [];
    let last = 0;
    for (const m of p.matchAll(URL_RE)) {
      let host;
      try { host = new URL(m[0]).hostname.replace(/^www\./, ''); } catch { continue; }
      out.push(p.slice(last, m.index), el('a', { href: m[0], target: '_blank', rel: 'noopener', 'data-test': 'url' }, `${host} ↗`));
      last = m.index + m[0].length;
    }
    out.push(p.slice(last));
    return out.filter((x) => x !== '');
  });
}

export function infoScreen(ctx) {
  if (!ctx.trip) return homeScreen(ctx);
  const { trip, pos } = ctx;
  const lodging = lodgingFor(trip, pos.day?.number ?? null);
  return trip.common.map((part) => {
    const lodgingPart = part.title === '숙소';
    const items = part.items.filter((it) => !(lodgingPart && it.text.startsWith('좌표')));
    return el('section', { class: 'card', 'data-test': lodgingPart ? 'lodging' : null },
      el('h2', {}, part.title),
      lodgingPart && lodging
        ? el('a', { class: 'button', href: `${directionsTo(lodging)}&travelmode=transit`, target: '_blank', rel: 'noopener', 'data-test': 'go-lodging' }, '숙소로 돌아가기 (현재 위치에서)') : null,
      items.length ? el('ul', {}, items.map((it) => el('li', {}, withUrlLinks(part.title === '비상 연락처' ? withTelLinks(it.text) : it.text),
        it.sub.length ? el('ul', {}, it.sub.map((t) => el('li', {}, withUrlLinks(t)))) : null))) : null);
  });
}
