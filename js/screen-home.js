// 홈 화면: 지금·다음 단계 카드, 위치 판정 배지, 여유 시간, 다가오는 예약, 내일 카드, 안내 멈춤.
// 각 화면 함수는 ctx를 받아 화면 요소를 돌려준다. ctx: { trip, saved, rejected, inspect, tz, local, pos, actions } (js/app.js)
import { el } from './dom.js';
import { daysBetween, judgeRange, formatMinutes } from './progress.js';
import { distanceMeters } from './geo.js';
import { shortDate, dayLabel, stepTime, kindKey, todoBox, stationRow, signRow, withUrlLinks } from './screen-parts.js';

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
