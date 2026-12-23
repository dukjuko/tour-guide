// 일정(타임라인) 화면: 날짜별 단계 목록과 오늘 일정 안내 멈춤 버튼.
// 각 화면 함수는 ctx를 받아 화면 요소를 돌려준다. ctx: { trip, saved, rejected, inspect, tz, local, pos, actions } (js/app.js)
import { el } from './dom.js';
import { dayLabel, kindKey, modeKey, kindText, stationRow, arrowText } from './screen-parts.js';
import { homeScreen } from './screen-home.js';
import { isWalkTrip } from './walk.js';

export function timelineScreen(ctx, dayNumber) {
  if (!ctx.trip) return homeScreen(ctx);
  const { trip, pos, local } = ctx;
  const day = trip.days.find((d) => d.number === dayNumber) ?? pos.day ?? trip.days[0];
  // 안내를 멈춘 날에는 지금 단계를 강조하지 않는다 (규칙 6)
  const currentIndex = pos.day === day && pos.current && !ctx.time.paused ? day.steps.indexOf(pos.current) : -1;
  const isPast = (i) => day.date < local.date || (day.date === local.date && i < currentIndex);
  return [
    el('nav', { class: `day-tabs${isWalkTrip(trip) ? '' : ' sticky'}` }, trip.days.map((d) =>
      el('a', { href: `#timeline/${d.number}`, class: d === day ? 'active' : null }, `${d.number}일차`))),
    el('section', { class: 'day-head' },
      el('div', { class: 'muted' }, dayLabel(day)),
      el('h2', {}, arrowText(day.title)),
      day.summary ? el('p', {}, day.summary) : null,
      day.options.length ? el('ul', { class: 'notes' }, day.options.map((o) => el('li', {}, `선택안 (${o.label}): ${o.text}`))) : null,
      day.notes.length ? el('ul', { class: 'notes' }, day.notes.map((n) => el('li', {}, n))) : null),
    day.date === local.date ? pauseButton(ctx) : null,
    el('ol', { class: 'timeline', 'data-test': 'timeline' }, day.steps.map((s, i) =>
      el('li', { 'data-step': s.id, 'data-kind': kindKey(s.kind), 'data-mode': modeKey(s), class: [isPast(i) ? 'past' : '', i === currentIndex ? 'current' : ''].join(' ').trim() || null },
        el('a', { href: `#step/${s.id}` },
          s.time ? el('span', { class: 'step-time' }, s.time) : el('span', { class: 'step-time none' }, '미정'),
          el('span', { class: 'step-title' }, arrowText(s.title)),
          el('span', { class: 'muted kind', 'data-test': 'kind' }, kindText(s)),
          stepMarks(s),
          stationRow(s, { names: false }))))),
  ];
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
