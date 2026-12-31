// 일정(타임라인) 화면: 날짜별 단계 목록과 오늘 일정 안내 멈춤 버튼.
// 각 화면 함수는 ctx를 받아 화면 요소를 돌려준다. ctx: { trip, saved, rejected, inspect, tz, local, pos, actions } (js/app.js)
import { el } from './dom.js';
import { dayLabel, kindKey, modeKey, kindText, stationRow, arrowText } from './screen-parts.js';
import { homeScreen } from './screen-home.js';
import { planTabs } from './screen-meals.js';
import { isWalkTrip } from './walk.js';

export function timelineScreen(ctx, dayNumber) {
  if (!ctx.trip) return homeScreen(ctx);
  const { trip, pos, local } = ctx;
  const day = trip.days.find((d) => d.number === dayNumber) ?? pos.day ?? trip.days[0];
  // 안내를 멈춘 날에는 지금 단계를 강조하지 않는다 (규칙 6)
  const currentIndex = pos.day === day && pos.current && !ctx.time.paused ? day.steps.indexOf(pos.current) : -1;
  const isPast = (i) => day.date < local.date || (day.date === local.date && i < currentIndex);
  return [
    el('div', { class: isWalkTrip(trip) ? null : 'plan-head' }, planTabs(trip, day.number)),
    el('section', { class: 'day-head' },
      el('div', { class: 'muted' }, dayLabel(day)),
      el('h2', {}, arrowText(day.title)),
      day.summary ? el('p', { class: foldsSummary(day) ? 'day-sum' : null }, day.summary) : null,
      dayNotes(day)),
    day.date === local.date && ctx.time.paused ? pauseButton(ctx) : null,
    el('ol', { class: 'timeline', 'data-test': 'timeline' }, day.steps.map((s, i) =>
      el('li', { 'data-step': s.id, 'data-kind': kindKey(s.kind), 'data-mode': modeKey(s), class: [isPast(i) ? 'past' : '', i === currentIndex ? 'current' : ''].join(' ').trim() || null },
        el('a', { href: `#step/${s.id}` },
          s.time ? el('span', { class: 'step-time' }, s.time) : el('span', { class: 'step-time none' }, '미정'),
          el('span', { class: 'step-title' }, arrowText(s.title)),
          el('span', { class: 'step-sub' }, // 종류와 표시를 한 줄에 (2026-12-25, 표시마다 줄이 늘어 목록이 길었다)
            el('span', { class: 'muted kind', 'data-test': 'kind' }, kindText(s)),
            stepMarks(s)),
          stationRow(s, { names: false }))))),
    // 드물게 쓰는 버튼이라 목록 아래에 둔다. 멈춘 날의 "다시 시작"은 바로 보이게 위에 (2026-12-31 덕주 결정)
    day.date === local.date && !ctx.time.paused ? pauseButton(ctx) : null,
  ];
}

// 긴 하루 요약은 두 줄만 보이고, 아래 메모를 펼치면 함께 다 보인다 (2026-12-31 덕주 결정: 여덟 줄이면 첫 단계가 화면 맨 아래에서 시작했다).
// 펼칠 메모가 없는 날은 다 보인다.
const LONG_SUMMARY = 45;
const foldsSummary = (day) => (day.summary?.length ?? 0) > LONG_SUMMARY && Boolean(day.options.length || day.notes.length);

// 메모와 선택안은 접어 둔다 (2026-12-23 덕주 결정: 길면 단계 목록이 한 화면 넘게 아래로 밀렸다. 오늘 메모는 홈에 그대로 있다).
// 화면은 30초마다 다시 그려지므로 펼친 날은 앱을 연 동안 기억한다.
const openNotes = new Set();
function dayNotes(day) {
  if (!day.options.length && !day.notes.length) return null;
  const label = [foldsSummary(day) ? '요약 모두' : null, day.notes.length ? `메모 ${day.notes.length}개` : null, day.options.length ? `선택안 ${day.options.length}개` : null].filter(Boolean).join(' · ');
  return el('details', { class: 'day-notes', 'data-test': 'timeline-notes', open: openNotes.has(day.number) ? '' : null, ontoggle: (e) => { if (e.target.open) openNotes.add(day.number); else openNotes.delete(day.number); } }, el('summary', {}, label),
    el('ul', { class: 'notes' }, day.options.map((o) => el('li', {}, `선택안 (${o.label}): ${o.text}`)), day.notes.map((n) => el('li', {}, n))));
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
