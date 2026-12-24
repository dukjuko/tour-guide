// 정보 화면: 여행 공통 정보 카드, 숙소로 돌아가기, 전화번호 링크.
// 각 화면 함수는 ctx를 받아 화면 요소를 돌려준다. ctx: { trip, saved, rejected, inspect, tz, local, pos, actions } (js/app.js)
import { el } from './dom.js';
import { directionsTo, withUrlLinks, bookingItem } from './screen-parts.js';
import { homeScreen } from './screen-home.js';

// 숙소가 바뀌는 여행이면 오늘 일차에 맞는 숙소 좌표를 고른다.
function lodgingFor(trip, dayNumber) {
  return trip.lodging.find((l) => !l.days || (dayNumber && l.days.from <= dayNumber && dayNumber <= l.days.to)) ?? trip.lodging[0];
}

// 비상 연락처의 전화번호(+81-3-3455-2601, 050-3816-2787, 110, 112, 119)를 누르면 전화가 걸리게 한다.
// 112는 한국 경찰 (2026-12-23 정합성 검토: 국내 여행인데 119만 걸렸다)
const PHONE = /\+?\d{2,4}(?:-\d{1,4}){1,3}|\b11[029]\b/g;

// 단계 가이드 글과 정보 탭의 다른 칸(숙소 등, 2026-12-23)의 전화번호 (2026-12-16 다듬기). 주소 번지(5-52-4)나 날짜를 잘못 잡지 않게
// 0이나 +국가번호로 시작하고 끝이 네 자리인 번호만 (050-0000-1234, 052-000-1234, +81-3-3455-2601).
export const GUIDE_PHONE = /(?<![\d-])(?:\+\d{1,3}-\d{1,4}|0\d{1,3})-\d{3,4}-\d{4}(?![\d-])/g;

export function withTelLinks(text, pattern = PHONE) {
  const parts = [];
  let last = 0;
  for (const m of text.matchAll(pattern)) {
    parts.push(text.slice(last, m.index), el('a', { href: `tel:${m[0].replace(/-/g, '')}`, 'data-test': 'tel' }, m[0]));
    last = m.index + m[0].length;
  }
  parts.push(text.slice(last));
  return parts.filter((p) => p !== '');
}

// 비상 연락처 한 줄을 번호마다 크게 누르는 칸으로 나눈다 (2026-12-25: 번호의 누르는 높이가 21px이라 급할 때 누르기 어려웠다).
// "경찰 110, 화재·구급차 119" → "경찰" 110 / "화재·구급차" 119. 번호 바로 뒤의 괄호는 그 번호의 설명으로 붙인다. 번호가 없으면 null
export function telEntries(text) {
  const found = [...text.matchAll(PHONE)];
  if (!found.length) return null;
  const tidy = (t) => t.replace(/^[\s,·]+|[\s,·:]+$/g, '');
  const entries = [];
  let last = 0;
  for (const m of found) {
    const end = m.index + m[0].length;
    const note = text.slice(end).match(/^\s*\([^()]*\)/)?.[0] ?? '';
    const name = tidy(text.slice(last, m.index));
    entries.push({ label: name ? `${name} ${note.trim()}`.trim() : note.trim().slice(1, -1), number: m[0] });
    last = end + note.length;
  }
  return { entries, rest: tidy(text.slice(last)) };
}

function telItem(text) {
  const tel = telEntries(text);
  if (!tel) return null;
  return [
    tel.entries.map((t) => el('a', { class: 'tel-row', href: `tel:${t.number.replace(/-/g, '')}`, 'data-test': 'tel' },
      t.label ? el('span', { class: 'tel-label' }, t.label) : null, ' ', el('span', { class: 'tel-number' }, t.number))),
    tel.rest ? el('span', {}, withUrlLinks(tel.rest)) : null,
  ];
}

export function infoScreen(ctx) {
  if (!ctx.trip) return homeScreen(ctx);
  const { trip, pos } = ctx;
  const lodging = lodgingFor(trip, pos.day?.number ?? null);
  if (!trip.common.length) { // 빈 화면 대신 까닭을 보여준다 (2026-12-16 다듬기)
    return el('section', { class: 'card', 'data-test': 'info-empty' },
      el('p', { class: 'muted' }, '이 진행용 파일에는 공통 정보(숙소, 비상 연락처 같은)가 없어요.'));
  }
  // 맨 위 바로 가기 (2026-12-23 덕주 결정): 정보 탭은 화면 열 개쯤 되는 길이라 비상 연락처까지 오래 밀어야 했다
  const shortName = (t) => t.replace(/\s*\(.*\)\s*$/, '');
  const jump = trip.common.length > 2 ? el('nav', { class: 'info-jump', 'data-test': 'info-jump' }, trip.common.map((part, i) =>
    el('button', { type: 'button', class: 'small', onclick: () => document.querySelectorAll('#app > .card')[i].scrollIntoView() }, shortName(part.title)))) : null;
  return [jump, ...trip.common.map((part) => {
    // 예약 일정은 홈의 "다가오는 예약"과 같은 표기로, 지난 것과 날짜 미정까지 모두 (2026-12-16)
    if (part.title === '예약 일정' && trip.bookings.length) {
      return el('section', { class: 'card', 'data-test': 'all-bookings' },
        el('h2', {}, part.title),
        el('ul', { class: 'booking-list' }, trip.bookings.map((b) => bookingItem(b, ctx.local))));
    }
    const lodgingPart = part.title === '숙소';
    const contacts = part.title === '비상 연락처';
    const items = part.items.filter((it) => !(lodgingPart && it.text.startsWith('좌표')));
    return el('section', { class: 'card', 'data-test': lodgingPart ? 'lodging' : null },
      el('h2', {}, part.title),
      lodgingPart && lodging
        ? el('a', { class: 'button', href: `${directionsTo(lodging)}&travelmode=transit`, target: '_blank', rel: 'noopener', 'data-test': 'go-lodging' }, '숙소로 돌아가기 (현재 위치에서)') : null,
      items.length ? el('ul', { class: contacts ? 'contacts' : null }, items.map((it) => el('li', {}, (contacts ? telItem(it.text) : null) ?? withUrlLinks(withTelLinks(it.text, GUIDE_PHONE)),
        it.sub.length ? el('ul', {}, it.sub.map((t) => el('li', {}, withUrlLinks(withTelLinks(t, GUIDE_PHONE))))) : null))) : null);
  })];
}
