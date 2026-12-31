// 정보 화면: 여행 공통 정보 카드, 숙소로 돌아가기, 전화번호 링크.
// 각 화면 함수는 ctx를 받아 화면 요소를 돌려준다. ctx: { trip, saved, rejected, inspect, tz, local, pos, actions } (js/app.js)
import { el } from './dom.js';
import { directionsTo, withUrlLinks, bookingItem, shortName } from './screen-parts.js';
import { homeScreen } from './screen-home.js';
import { infoIconStyle } from './info-icons.js';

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

// 첫 화면에서 여는 칸: #info/<제목>. 홈의 "나머지는 정보 탭에서"는 #info/bookings로 온다
const BOOKINGS = '예약 일정';
const linkTo = (title) => `#info/${title === BOOKINGS ? 'bookings' : encodeURIComponent(title)}`;

function goLodging(lodging) {
  return el('a', { class: 'button', href: `${directionsTo(lodging)}&travelmode=transit`, target: '_blank', rel: 'noopener', 'data-test': 'go-lodging' }, '숙소로 돌아가기 (현재 위치에서)');
}

// 하위 목록이 모두 "칸 | 칸 | 칸"이면 표로 그린다. 첫 줄이 머리, 첫 칸이 줄 이름 (2026-12-30).
// 마크다운 표로 적지 않는 까닭: 표를 모르는 앞 버전의 앱도 파일을 오류 없이 읽어야 한다
export function subTable(sub) {
  const rows = sub.map((t) => t.split(' | ').map((c) => c.trim()));
  return rows.length > 1 && rows[0].length > 1 && rows.every((r) => r.length === rows[0].length) ? rows : null;
}

function subList(sub) {
  const rows = subTable(sub);
  const text = (t) => withUrlLinks(withTelLinks(t, GUIDE_PHONE));
  // ①②③으로 시작하는 줄은 번호가 있으니 점을 찍지 않는다
  if (!rows) return el('ul', { class: sub.every((t) => /^[①-⑳]/.test(t)) ? 'numbered' : null }, sub.map((t) => el('li', {}, text(t))));
  return el('div', { class: 'info-table-box' }, el('table', { class: 'info-table', 'data-test': 'info-table' },
    el('thead', {}, el('tr', {}, rows[0].map((c) => el('th', { scope: 'col' }, c)))),
    el('tbody', {}, rows.slice(1).map(([name, ...cells]) => el('tr', {}, el('th', { scope: 'row' }, name), cells.map((c) => el('td', {}, text(c))))))));
}

function partCard(ctx, part, lodging) {
  // 예약 일정은 홈의 "다가오는 예약"과 같은 표기로, 지난 것과 날짜 미정까지 모두 (2026-12-16)
  if (part.title === BOOKINGS && ctx.trip.bookings.length) {
    return el('section', { class: 'card', 'data-test': 'all-bookings' },
      el('h2', {}, part.title),
      el('ul', { class: 'booking-list' }, ctx.trip.bookings.map((b) => bookingItem(b, ctx.local))));
  }
  const lodgingPart = part.title === '숙소';
  const contacts = part.title === '비상 연락처';
  const items = part.items.filter((it) => !(lodgingPart && it.text.startsWith('좌표')));
  return el('section', { class: 'card', 'data-test': lodgingPart ? 'lodging' : null },
    el('h2', {}, part.title),
    lodgingPart && lodging ? goLodging(lodging) : null,
    items.length ? el('ul', { class: contacts ? 'contacts' : null }, items.map((it) => el('li', {}, (contacts ? telItem(it.text) : null) ?? withUrlLinks(withTelLinks(it.text, GUIDE_PHONE)),
      it.sub.length ? subList(it.sub) : null))) : null);
}

// 끝의 괄호 설명은 옅게: "길 상황 (12/9 확인)"
function rowTitle(title) {
  const name = shortName(title);
  return el('span', { class: 'set-text' }, name, name === title ? null : el('span', { class: 'muted' }, ` ${title.slice(name.length).trim()}`));
}

// 칸이 여섯 개 이상이면 앞의 네 칸을 큰 칸으로 (2026-12-31 덕주 결정: 같은 모양의 줄이 이어져 찾기 어려웠다). 순서는 진행용 파일 그대로다
const TILES = 4;
const MIN_FOR_TILES = 6;
function infoList(titles) {
  const row = (t, cls) => el('li', {}, el('a', { class: cls, href: linkTo(t) }, el('span', { class: 'set-icon', 'aria-hidden': 'true', style: infoIconStyle(t) }), rowTitle(t)));
  const tiles = titles.length >= MIN_FOR_TILES ? titles.slice(0, TILES) : [];
  return el('div', { 'data-test': 'info-list' },
    tiles.length ? el('ul', { class: 'info-tiles' }, tiles.map((t) => row(t, 'info-tile'))) : null,
    el('ul', { class: 'card set-list info-list' }, titles.slice(tiles.length).map((t) => row(t, 'set-row'))));
}

// 첫 화면은 "숙소로 돌아가기"와 칸 목록만, 내용은 눌러서 연다 (2026-12-30 덕주 결정: 다 펼쳐 두니 화면 열네 개 길이였다).
// 칸이 둘뿐이면 목록 없이 바로 펼친다. open은 주소의 칸 이름이고, 없는 이름이면(다른 여행으로 바꾼 경우) 목록을 보인다
export function infoScreen(ctx, open = null) {
  if (!ctx.trip) return homeScreen(ctx);
  const { trip, pos } = ctx;
  const lodging = lodgingFor(trip, pos.day?.number ?? null);
  if (!trip.common.length) { // 빈 화면 대신 까닭을 보여준다 (2026-12-16 다듬기)
    return el('section', { class: 'card', 'data-test': 'info-empty' },
      el('p', { class: 'muted' }, '이 진행용 파일에는 공통 정보(숙소, 비상 연락처 같은)가 없어요.'));
  }
  if (trip.common.length <= 2) return trip.common.map((part) => partCard(ctx, part, lodging));
  const title = open === 'bookings' ? BOOKINGS : open;
  const opened = trip.common.filter((part) => part.title === title); // 제목이 같은 칸이 둘이면 함께 보인다
  if (opened.length) return [el('a', { class: 'back', href: '#info' }, '정보'), ...opened.map((part) => partCard(ctx, part, lodging))];
  const titles = [...new Set(trip.common.map((part) => part.title))];
  return [
    lodging ? goLodging(lodging) : null,
    infoList(titles),
  ];
}
