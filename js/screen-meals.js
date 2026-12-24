// 식단표 화면 (2026-12-24 덕주 결정, 시안 A "식권"): 여행 전체의 끼니와 간식을 식권으로 보여주고, 먹은 끼니에 별점을 남긴다.
// 일정 탭의 날짜 탭 끝에 있는 "식단표"로 연다 (2026-12-24 덕주 결정: 따로 둔 버튼 줄이 화면을 차지해 옮겼다). 일반 여행과 걷기 여행이 같은 화면을 쓴다.
import { el } from './dom.js';
import { shortDate, arrowText } from './screen-parts.js';
import { mealDays, mealStates, ratingOf, setRating } from './meals.js';
import { mealPicture } from './meal-pictures.js';

/** 일정 탭 맨 위의 날짜 탭. 식단이 있는 여행이면 맨 끝에 식권 색 "식단표"가 붙는다. active: 날짜 번호나 'meals' */
export function planTabs(trip, active) {
  const tab = (key, href, label, name = '') => el('a', { href, class: [name, key === active ? 'active' : ''].join(' ').trim() || null, 'aria-current': key === active ? 'page' : null }, label);
  const meals = mealDays(trip).length > 0;
  return el('nav', { class: meals ? 'day-tabs with-meals' : 'day-tabs', 'data-test': 'plan-tabs' },
    trip.days.map((d) => tab(d.number, `#timeline/${d.number}`, `${d.number}일차`)),
    meals ? tab('meals', '#meals', '식단표', 'meal-tab') : null);
}

let openKey = null; // 별점 칸을 펼친 끼니. 화면은 30초마다 다시 그려지므로 기억한다

const picture = (name, size, fallback) => el('img', { src: mealPicture(name, fallback), alt: '', width: size, height: size });

function mealTicket(ctx, m, state) {
  const tripName = ctx.trip.meta['여행'];
  const inspecting = ctx.inspect.enabled;
  const score = ratingOf(tripName, m.key, inspecting);
  const canRate = state === 'past' || state === 'now' || (ctx.time.paused && m.step.date === ctx.local.date);
  const open = canRate && openKey === m.key;
  const when = [m.slot, m.step.kind === '식사' ? m.step.time : null].filter(Boolean).join(' '); // 이동 중에 먹는 끼니는 단계 시각이 먹는 시각이 아니다
  const mark = state === 'now' ? '지금' : state === 'next' ? '다음 끼니' : null;
  const rate = (n) => { setRating(tripName, m.key, n, inspecting); openKey = null; ctx.actions.redraw(); };
  return el('article', { class: ['meal-ticket', state, open ? 'open' : null].filter(Boolean).join(' '), 'data-test': 'meal', 'data-step': m.step.id },
    el('a', { class: 'meal-main', href: `#step/${m.step.id}` },
      picture(m.picture, 58),
      el('div', { class: 'meal-text' },
        el('div', { class: 'meal-when' }, [when, mark].filter(Boolean).join(' · ')),
        el('div', { class: 'meal-name' }, arrowText(m.name)),
        m.place ? el('div', { class: 'meal-place' }, arrowText(m.place)) : null)),
    canRate
      ? el('button', { type: 'button', class: 'meal-stub', 'data-test': 'meal-rate', 'aria-expanded': String(open), 'aria-label': score ? `${m.name} 별점 ${score}점, 고치기` : `${m.name} 별점 주기`,
        onclick: () => { openKey = open ? null : m.key; ctx.actions.redraw(); } },
        score ? [el('span', { class: 'meal-stamp' }, '냠냠'), el('span', { class: 'meal-score' }, `★ ${score}`)] : el('span', { class: 'meal-stamp empty' }, '별점'))
      : el('div', { class: 'meal-stub', 'data-test': 'meal-stub' }, stubText(m.step.reservation)),
    open ? el('div', { class: 'meal-stars', 'data-test': 'meal-stars' },
      [1, 2, 3, 4, 5].map((n) => el('button', { type: 'button', class: n <= (score ?? 0) ? 'on' : null, 'aria-label': `별 ${n}개`, onclick: () => rate(n) }, '★')),
      score ? el('button', { type: 'button', class: 'meal-clear', 'data-test': 'meal-clear', onclick: () => rate(null) }, '지우기') : null) : null);
}

function stubText(r) {
  if (!r) return el('span', { class: 'meal-coupon' }, '식권');
  if (r.done) return el('span', { class: 'meal-booked' }, '예약');
  return [el('span', {}, '예약 전'), r.note ? el('span', { class: 'meal-note' }, r.note) : null];
}

export function mealsScreen(ctx) {
  const days = mealDays(ctx.trip);
  const states = mealStates(days, { pos: ctx.pos, local: ctx.local, paused: ctx.time.paused });
  return [
    el('div', { class: 'plan-head' }, planTabs(ctx.trip, 'meals')),
    ctx.inspect.enabled ? el('p', { class: 'muted small' }, '점검 모드에서 남긴 별점은 저장하지 않아요.') : null,
    // 식단 줄이 생기기 전의 일정 버전을 연 폰: 왜 음식 그림이 없는지 알린다 (2026-12-24)
    days.some((d) => d.meals.some((m) => m.step.meal)) ? null : el('p', { class: 'muted small', 'data-test': 'meals-old' }, '이 일정 버전에는 음식 이름이 적혀 있지 않아 단계 제목과 빈 접시로 보여요. 설정의 "드라이브에서 받기"에서 새 일정 버전이 있는지 확인해 보세요.'),
    days.map(({ day, meals, snacks }) => el('section', { class: 'meal-day', 'data-test': 'meal-day' },
      el('h2', {}, `${day.number}일차 `, el('span', {}, `${shortDate(day.date)} (${day.weekday})`)),
      meals.map((m) => mealTicket(ctx, m, states.get(m))),
      snacks.length ? el('div', { class: 'meal-snacks' }, snacks.map((s) =>
        el('a', { class: 'meal-snack', href: `#step/${s.step.id}`, 'data-test': 'snack' }, picture(s.picture, 42, '과자'),
          el('div', {}, el('div', { class: 'meal-when' }, '간식'), el('div', { class: 'snack-name' }, s.name))))) : null)),
  ];
}
