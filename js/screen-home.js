// 홈 화면: 지금·다음 단계 카드, 위치 판정 배지, 여유 시간, 다가오는 예약, 내일 카드, 안내 멈춤.
// 각 화면 함수는 ctx를 받아 화면 요소를 돌려준다. ctx: { trip, saved, rejected, inspect, tz, local, pos, actions } (js/app.js)
import { el } from './dom.js';
import { daysBetween, judgeRange, formatMinutes, localParts } from './progress.js';
import { distanceMeters } from './geo.js';
import { dayLabel, shortDate, shortName, stepTime, stepTimes, kindKey, modeKey, todoBox, stationRow, signRow, bookingItem, bookingBrief, lineClass, arrowText } from './screen-parts.js';
import { walkCard, walkFacts, walkUrgent } from './screen-walk.js';
import { onFoot, walkHome, rescueButton } from './screen-walk-home.js';
import { tripCard, dayProgress } from './screen-trip-card.js';
import { isWalkTrip } from './walk.js';
import { sharkRow } from './screen-stamps.js';
import { previewFrom, previewButton } from './screen-preview.js';
import { firstCard } from './screen-remote.js';

const JUDGEMENT_TEXT = {
  arrived: '도착함', notYet: '아직 도착 전', lowAccuracy: '위치 정확도 낮음', noCompare: '위치 비교 안 함',
  unavailable: '위치를 받지 못함', denied: '위치 권한 없음', pending: '위치 확인 중',
  stale: '받은 지 30분 넘은 위치라 판정 안 함',
};

function judgementBadge(judgement, location, step) {
  // 위치가 꺼져 있다는 말은 아래 위치 줄에서 켜는 방법과 함께 한 번만 한다 (2026-12-30 덕주 결정)
  if (!judgement || judgement === 'denied') return null;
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
    step.guide.length ? el('ul', { class: 'guide' }, step.guide.slice(0, GUIDE_PREVIEW).map((g) => el('li', { class: lineClass(g) }, g))) : null,
    more.length ? el('div', { class: 'more', 'data-test': 'more' }, `${more.join(', ')} · 눌러서 보기`) : null,
  ];
}

// 마감까지 남은 시간 (기능 8). 예측 경고는 하지 않는다. 왼쪽에 시각, 오른쪽에 남은 시간, 아래에 무엇이 닫히는지 (2026-12-31)
function deadlineLines(deadlines) {
  return deadlines.map((d) => el('div', { class: `deadline${d.minutes <= 0 ? ' passed' : ''}`, 'data-test': 'deadline' },
    el('b', { class: 'deadline-time' }, `${d.time} 마감`), ' ',
    el('b', { class: 'deadline-left' }, d.minutes > 0 ? `${formatMinutes(d.minutes)} 남음` : '지남'),
    el('div', { class: 'deadline-label' }, d.label)));
}

// 카드 맨 위 한 줄: 지금·다음, 크게 쓴 시각, 종류 그림, 도착했는지 (2026-12-31 덕주 결정).
// 걷는 중의 홈 안에서는 앞 모양(이름과 시각이 두 줄) 그대로다 (css/app.css)
function cardTop(label, time, badge = null) {
  return el('div', { class: 'step-top' },
    el('div', { class: 'card-label' }, label),
    el('div', { class: `step-time${!/^\d/.test(time) ? ' words' : time.includes('→') ? ' range' : ''}` }, time),
    el('span', { class: 'step-icon', 'aria-hidden': 'true' }),
    badge);
}

function cardBody(step, label, { judgement, location, deadlines }) {
  return [
    cardTop(label, step.time ? stepTimes(step) : `시각 미정 · ${step.timing?.text ?? ''}`, judgementBadge(judgement, location, step)),
    el('div', { class: 'step-title' }, arrowText(step.title)),
    step.place && step.place !== step.title ? el('div', { class: 'muted' }, step.place) : null,
    step.placeCandidates.length ? el('div', { class: 'muted' }, `장소 후보 ${step.placeCandidates.length}곳`) : null,
    step.means ? el('div', { class: 'muted' }, step.means) : null,
    stationRow(step),
    signRow(step),
    todoBox(step.todo),
    deadlineLines(deadlines),
    judgement === 'arrived' ? arrivalDetails(step) : null,
  ];
}

function stepCard(step, label, { current = false, judgement = null, location = null, deadlines = [] } = {}) {
  return el('a', { class: `card step-card${current ? ' current' : ''}`, 'data-kind': kindKey(step.kind), 'data-mode': modeKey(step), href: `#step/${step.id}`, 'data-test': label === '지금' ? 'current' : 'next' },
    cardBody(step, label, { judgement, location, deadlines }));
}

// 일반 여행의 지금·다음 카드 (js/screen-trip-card.js). 도착했으면 길찾기를 보이지 않는다.
// 채운 버튼은 화면에 하나만: 이동 중이면 지금 카드, 아니면 다음 카드.
function tripCards(ctx, current, next, judgement) {
  const moving = Boolean(current?.kind?.includes('이동')) && judgement !== 'arrived';
  const { location } = ctx;
  const { deadlines } = ctx.time;
  const { date } = ctx.pos.day; // 다음 카드도 같은 날 단계다
  const preview = current && previewFrom(ctx.trip, current); // 비행기·열차에서 읽을 다음 이야기
  return {
    now: current ? tripCard(current, '지금', cardBody(current, '지금', { judgement, location, deadlines }),
      { date, current: true, badge: judgementBadge(judgement, location, current), deadlines: deadlineLines(deadlines), go: judgement !== 'arrived', primary: moving, extra: preview && ((secondary) => previewButton(preview, secondary)) }) : null,
    next: next ? tripCard(next, '다음', cardBody(next, '다음', { judgement: null, location, deadlines: [] }), { date, primary: !moving }) : null,
  };
}

function nextArrivedCard(step) {
  return el('a', { class: 'card step-card arrived-card', 'data-kind': kindKey(step.kind), 'data-mode': modeKey(step), href: `#step/${step.id}`, 'data-test': 'next-arrived' },
    cardTop('다음 단계 장소에 도착함', stepTime(step)),
    el('div', { class: 'step-title' }, arrowText(step.title)),
    arrivalDetails(step));
}

let helpOpen = false; // 화면을 새로 그려도 펼친 채로 둔다

function locationBar(ctx) {
  const loc = ctx.location;
  const simulated = ctx.inspect.enabled && ctx.inspect.location.mode !== 'real';
  const refresh = simulated ? null : el('button', { type: 'button', class: 'small', 'data-test': 'refresh-location', onclick: ctx.actions.refreshLocation, disabled: ctx.locating }, '위치 새로 고침');
  if (loc?.error === 'denied' && !ctx.locating) {
    return el('section', { class: 'card location-off', 'data-test': 'location-off' },
      el('div', {}, el('strong', {}, `위치 꺼짐${simulated ? ' (점검 모드 흉내 위치)' : ''}`), el('div', { class: 'muted' }, '지금과 다음은 시각으로 안내해요.')),
      el('details', { class: 'walk-details', open: helpOpen, ontoggle: (ev) => { helpOpen = ev.target.open; } }, el('summary', {}, '위치 켜는 방법'),
        el('ol', {},
          el('li', {}, '폰의 위치(GPS)가 켜져 있는지 봐요.'),
          el('li', {}, `Chrome 앱의 ⋮ → 설정 → 사이트 설정 → 위치에서 ${location.host}를 허용해요.`),
          el('li', {}, '여기로 돌아와 "위치 새로 고침"을 눌러요.')),
        refresh));
  }
  let status = ctx.locationNeeded ? '위치를 아직 받지 못했어요' : '지금은 위치로 판정할 단계가 없어 위치를 받지 않아요';
  if (simulated) status = '점검 모드 흉내 위치';
  else if (ctx.locating) status = '위치 확인 중…';
  // 받은 시각은 진행용 파일 시간대의 24시간 표기 (화면 위 시계와 같은 기준, 2026-12-16 다듬기)
  else if (loc?.at) status = `위치 ${localParts(loc.at, ctx.tz).time}에 받음 · 오차 ${Math.round(loc.accuracy)}m`
    + (ctx.locationStale ? ' · 30분 넘은 위치라 판정에 안 씀' : '');
  else if (loc?.error) status = JUDGEMENT_TEXT[loc.error];
  return el('div', { class: 'location-bar' },
    el('span', { class: 'muted', 'data-test': 'location-status' }, status),
    refresh);
}

// 걷는 중의 홈에 두는 다음 고정 일정까지 여유 시간 (기능 7). 60분 안일 때만 timeInfo가 돌려준다. 보통 홈은 날짜 칸 안에 둔다.
function slackCard(slack) {
  if (!slack) return null;
  return el('a', { class: 'card slack', href: `#step/${slack.step.id}`, 'data-test': 'slack' },
    el('div', { class: 'card-label' }, '고정 일정'),
    el('div', { class: 'slack-text' }, `${slack.step.time} ${arrowText(slack.step.title)}까지 ${formatMinutes(slack.minutes)}`),
    slack.step.fixed.reason ? el('div', { class: 'muted' }, slack.step.fixed.reason) : null);
}

// 날짜 칸 안의 한 줄: 다음 단계나 다가온 고정 일정. 누르면 그 단계의 상세로 간다.
function headRow(step, label, { slack = null } = {}) {
  return el('a', { class: 'head-row', href: `#step/${step.id}`, 'data-test': slack ? 'slack' : 'head-next' },
    el('span', { class: 'head-row-text' },
      // 다음 단계는 시각을 이름 옆에 크게, 고정 일정은 오른쪽의 남은 시간이 더 크다
      el('span', { class: `head-row-label${slack ? '' : ' time'}` }, slack || !step.time ? label : `${label} ${step.time}`), ' ',
      el('b', {}, slack && step.time ? `${step.time} ` : null, arrowText(step.title))),
    slack ? el('span', { class: 'head-row-left' }, formatMinutes(slack.minutes), el('small', {}, '남음')) : null);
}

// 여행 중 홈의 날짜 칸 (2026-12-30 덕주 결정): 날짜·진행·걷기 숫자·다음 일정·고정 일정까지 남은 시간을 한 칸에 모은다.
// 따로 떨어져 있을 때는 "지금" 카드를 화면 밖으로 밀었다. 멈춘 날에는 날짜와 메모만 둔다.
function dayHead(ctx, { next, notes }) {
  const { trip, pos } = ctx;
  const { day, current } = pos;
  const walk = isWalkTrip(trip);
  const { paused, slack } = ctx.time;
  const progress = paused || walk ? null : dayProgress(day, current);
  const fixedLabel = slack?.step.fixed.reason ? `고정 일정 (${slack.step.fixed.reason})` : '고정 일정';
  const same = Boolean(slack) && slack.step === next;
  return el('section', { class: 'day-head board' },
    el('div', { class: 'muted day-line' }, el('span', {}, dayLabel(day)), progress?.count),
    el('h2', {}, arrowText(day.title)),
    progress?.bar,
    paused ? null : walkFacts(ctx),
    !paused && next && !same ? headRow(next, '다음') : null,
    slack ? headRow(slack.step, same ? `다음 · ${fixedLabel}` : fixedLabel, { slack }) : null,
    notes);
}

// 다가오는 예약 (2026-12-14 덕주 요청): 여행 전에만, 보기만 한다(체크 없음). 지난 항목은 숨기고 가까운 3개만.
const BOOKING_LIMIT = 3;

export function upcomingBookings(bookings, local) {
  return bookings
    .filter((b) => b.date && (b.date > local.date || (b.date === local.date && (!b.time || b.time >= local.time))))
    // 같은 날이면 시각이 있는 예약을 먼저 (2026-12-19 덕주 결정: 열리자마자 사야 하는 예매가 시각 없는 예약에 밀려 정보 탭으로 숨었다)
    .sort((a, b) => a.date.localeCompare(b.date) || (a.time ? 0 : 1) - (b.time ? 0 : 1) || (a.time ?? '').localeCompare(b.time ?? ''));
}

function bookingsCard(trip, local) {
  if (!trip.bookings.length) return null;
  const upcoming = upcomingBookings(trip.bookings, local);
  const undated = trip.bookings.filter((b) => !b.date).length;
  const shown = upcoming.slice(0, BOOKING_LIMIT);
  const rest = upcoming.length - shown.length;
  const memo = shown.some((b) => bookingBrief(b.text).more);
  return el('section', { class: 'card bookings', 'data-test': 'bookings' },
    el('div', { class: 'card-label' }, '다가오는 예약'),
    shown.length
      ? el('ul', { class: 'booking-list' }, shown.map((b) => bookingItem(b, local, { brief: true })))
      : el('p', { class: 'muted' }, '날짜가 남은 예약이 없어요.'),
    rest || undated || memo
      ? el('a', { class: 'muted small booking-more', href: '#info/bookings' },
        [memo ? '자세한 메모' : null, rest ? `나머지 ${rest}개` : null, undated ? `날짜 미정 ${undated}개` : null].filter(Boolean).join(', ') + '는 정보 탭에서 볼 수 있어요.')
      : null);
}

// 전날 밤 브리핑 (기능 9): 저녁 6시 이후 지금 단계 아래에 붙는다.
function tomorrowCard(tomorrow) {
  if (!tomorrow) return null;
  const { day, firstTime } = tomorrow;
  return el('a', { class: 'card tomorrow', href: `#timeline/${day.number}`, 'data-test': 'tomorrow' },
    el('div', { class: 'card-label' }, `내일 · ${dayLabel(day)}`),
    el('div', { class: 'step-title' }, arrowText(day.title)),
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
    // 저장된 파일이 이 앱 버전에서 형식 오류가 나면 "없어요" 대신 이유를 보여준다 (2026-12-16)
    if (!ctx.rejected?.stored) return firstCard(ctx);
    return el('section', { class: 'card', 'data-test': 'saved-broken' },
      el('h2', {}, '저장된 진행용 파일을 읽을 수 없어요'),
      el('p', { class: 'muted' }, `"${ctx.rejected.name}"에 이 앱 버전에서 형식 오류 ${ctx.rejected.trip.errors.length}개가 있어요. 설정에서 오류를 보고, 진행용 파일의 새 일정 버전을 불러오세요.`),
      el('a', { class: 'button', href: '#settings' }, '설정으로'));
  }
  const { pos, trip, local } = ctx;
  const shark = isWalkTrip(trip) ? null : sharkRow(ctx); // 상어의 한마디는 일반 여행만
  if (pos.phase === 'before') {
    const first = trip.days[0];
    const n = daysBetween(local.date, first.date);
    return [
      shark,
      el('section', { class: 'card', 'data-test': 'phase' },
        // 남은 날을 크게, 어느 여행인지도 함께 (2026-12-30 덕주 결정)
        el('div', { class: 'dday' },
          el('p', { class: 'dday-left', 'aria-label': `출발까지 ${n}일` }, n === 1 ? '내일' : `D-${n}`),
          el('div', {}, el('h2', {}, shortName(trip.meta['여행'])), el('p', { class: 'muted' }, `${shortDate(first.date)} (${first.weekday}) 출발`)))),
      bookingsCard(trip, local),
      tomorrowCard(ctx.time.tomorrow),
      pos.next && !ctx.time.tomorrow ? stepCard(pos.next, '첫 단계') : null,
    ];
  }
  if (pos.phase === 'after') {
    return [shark, el('section', { class: 'card', 'data-test': 'phase' }, el('h2', {}, '여행 끝'), el('p', { class: 'muted' }, '일정은 "일정" 탭에서 다시 볼 수 있어요.'))];
  }
  if (pos.phase === 'gap') {
    return [
      shark,
      el('section', { class: 'card', 'data-test': 'phase' }, el('h2', {}, '오늘은 일정이 없어요')),
      tomorrowCard(ctx.time.tomorrow),
      pos.next && !ctx.time.tomorrow ? stepCard(pos.next, '다음 일정') : null,
    ];
  }
  const { day, current, next } = pos;
  const { judgement, nextArrived } = ctx.judged;
  const notes = day.notes.length ? el('ul', { class: 'notes' }, day.notes.map((n) => el('li', {}, n))) : null;
  // 긴 날짜 메모가 지금 할 일을 화면 밖으로 밀지 않게 카드 아래로 내린다. 일반 여행은 첫 단계 뒤부터 (2026-12-22), 걷기 여행은 첫 단계부터 (2026-12-30)
  const notesBelow = Boolean(notes) && !ctx.time.paused && Boolean(current) && (isWalkTrip(trip) || current !== day.steps[0]);
  const head = dayHead(ctx, { next: next === nextArrived ? null : next, notes: notesBelow ? null : notes });
  if (ctx.time.paused) return [head, shark, pausedCard(ctx), tomorrowCard(ctx.time.tomorrow)];
  // 걷기 여행에서 트랙 위를 걷는 단계면 걷기 홈 (2026-12-22 덕주 결정). 버스·식사 단계와 출발 전, 도착 뒤는 아래 화면 그대로다
  if (onFoot(ctx)) {
    return walkHome(ctx, {
      deadlines: deadlineLines(ctx.time.deadlines),
      slack: slackCard(ctx.time.slack),
      nextArrived: nextArrived ? nextArrivedCard(nextArrived) : null,
      next: next && next !== nextArrived ? stepCard(next, '다음') : null,
      tomorrow: tomorrowCard(ctx.time.tomorrow),
    });
  }
  const cards = isWalkTrip(trip) ? {
    now: current && stepCard(current, '지금', { current: true, judgement, location: ctx.location, deadlines: ctx.time.deadlines }),
    next: next && stepCard(next, '다음'),
  } : tripCards(ctx, current, next, judgement);
  return [
    head,
    shark,
    current
      ? cards.now
      : el('section', { class: 'card', 'data-test': 'current' }, el('div', { class: 'card-label' }, '지금'), el('p', {}, '오늘 첫 단계 전이에요.')),
    walkUrgent(ctx) ? walkCard(ctx) : null,
    nextArrived ? nextArrivedCard(nextArrived) : null,
    next && next !== nextArrived ? cards.next : null,
    !next ? el('section', { class: 'card muted', 'data-test': 'next' }, '오늘 남은 단계가 없어요.') : null,
    walkUrgent(ctx) ? null : walkCard(ctx), // 걷기 여행 파일에서만 (일반 여행이면 null)
    notesBelow ? el('section', { class: 'card', 'data-test': 'day-notes' }, el('div', { class: 'card-label' }, '오늘 메모'), notes) : null,
    tomorrowCard(ctx.time.tomorrow),
    locationBar(ctx),
    rescueButton(ctx), // 걷기 여행에서만
  ];
}
