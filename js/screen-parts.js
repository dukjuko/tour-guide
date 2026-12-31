// 화면 공통 조각: 날짜·시각 글, 맨 위 띠, 아래 탭, 단계 종류 색, 할 일 상자, 역 번호·개찰구 안내판, 주소 링크.
// 화면 파일(js/screen-*.js)이 함께 쓴다.
import { el } from './dom.js';
import { LOCATION_MODES } from './inspect.js';
import { daysBetween } from './progress.js';

// 숫자 뒤에 붙는 말: 0·1·3·6·7·8은 받침이 있다
export const josa = (n, withFinal, without) => (n && '013678'.includes(String(n).at(-1)) ? withFinal : without);
export const shortDate = (date) => `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}`;

const WEEKDAY_KO = ['일', '월', '화', '수', '목', '금', '토'];

export const weekdayOf = (date) => WEEKDAY_KO[new Date(`${date}T00:00:00Z`).getUTCDay()];

// 앱 곳곳의 날짜·시각 표기: "12/29 (토) 10:00" (2026-12-16, 표기 맞추기)
export const dateTimeLabel = (date, time = null) => `${shortDate(date)} (${weekdayOf(date)})${time ? ` ${time}` : ''}`;

// 예약 하나의 남은 날 표시와 날짜. 지난 예약은 "지남", 날짜를 모르면 "미정"
export function bookingWhen(b, local) {
  if (!b.date) return { left: '미정', date: '날짜 미정', state: 'undated' };
  const n = daysBetween(local.date, b.date);
  const past = n < 0 || (n === 0 && b.time && b.time < local.time);
  const left = past ? '지남' : n === 0 ? '오늘' : n === 1 ? '내일' : `D-${n}`;
  return { left, date: dateTimeLabel(b.date, b.time), state: past ? 'past' : 'upcoming' };
}

// 예약 줄의 ` · 안내: 제목`은 공통 정보의 그 칸을 여는 버튼이 된다 (2026-12-30: 긴 예매 방법을 칸으로 떼어 표로 보인다)
const BOOKING_GUIDE = / · 안내: ([^·]+?)(?= · |$)/;

const bookingParts = (text) => text.replace(BOOKING_GUIDE, '').split(' · ');

/** 예약 줄의 메모: 제목과, 주소만 적은 `예약:` 조각을 뺀 나머지. 비교용처럼 `예약:`이 아닌 주소는 메모에 남는다 */
export const bookingMemo = (text) => bookingParts(text).slice(1)
  .filter((p) => !p.startsWith('예약:') || p.replace(URL_RE, '').replace(/예약:|[\s,]/g, '')).join(' · ');

/** 예약 줄을 짧게 줄인다: 첫 " · " 앞이 제목, `예약:`에 적은 주소는 남기고, 나머지 메모가 있으면 more가 참 */
export function bookingBrief(text) {
  const [title, ...memo] = bookingParts(text);
  const urls = memo.filter((p) => p.startsWith('예약:')).flatMap((p) => p.match(URL_RE) ?? []);
  return { title, urls, more: bookingMemo(text) !== '' };
}

// 펼쳐 둔 메모. 화면을 다시 그려도 그대로 둔다
const openMemos = new Set();

function memoBlock(text) {
  const memo = bookingMemo(text);
  if (!memo) return null;
  return el('details', { class: 'walk-details', 'data-test': 'booking-memo', open: openMemos.has(text) ? '' : null, ontoggle: (e) => { if (e.target.open) openMemos.add(text); else openMemos.delete(text); } },
    el('summary', {}, '자세히'), el('div', { class: 'muted' }, withUrlLinks(memo)));
}

/** 날짜·제목·예약 주소만 보인다. 홈(brief)에는 메모가 없고 (2026-12-24 덕주 결정), 정보 탭에서는 "자세히"로 펼친다 (2026-12-30 덕주 결정) */
export function bookingItem(b, local, { brief = false } = {}) {
  const w = bookingWhen(b, local);
  const short = bookingBrief(b.text);
  const guide = b.text.match(BOOKING_GUIDE)?.[1];
  return el('li', { 'data-test': 'booking', class: w.state === 'upcoming' ? null : w.state },
    el('span', { class: 'booking-left' }, w.left),
    el('div', {}, el('div', { class: 'booking-date' }, w.date),
      el('div', {}, withUrlLinks(short.title)),
      guide ? el('a', { class: 'button small secondary booking-guide', href: `#info/${encodeURIComponent(guide)}`, 'data-test': 'booking-guide' }, `${guide} 방법 보기`) : null,
      short.urls.length ? el('div', { class: 'booking-link' }, '예약: ', withUrlLinks(short.urls.join(', '))) : null,
      brief ? null : memoBlock(b.text)));
}

// 설정 첫 화면과 여행 전 홈에 쓰는 짧은 여행 이름: 끝의 괄호 설명을 뺀다. 전체 이름은 "일정 파일"에 있다
export const shortName = (name) => String(name ?? '').replace(/\s*\([^()]*\)\s*$/, '') || String(name ?? '');

export const dayLabel = (day) => `${day.number}일차 · ${shortDate(day.date)} (${day.weekday})`;

export const stepTime = (step) => step.time ?? '시각 미정';

/** 출발과 도착 시각: "10:00 → 11:30" (2026-12-29). `도착 시각` 줄이 있는 단계만. 줄이 바뀌면 화살표가 도착 시각과 함께 넘어간다 */
export const stepTimes = (step) => (step.time && step.arrive ? arrowText(`${step.time} → ${step.arrive.time}${step.arrive.about ? '경' : ''}`) : stepTime(step));

/** 제목의 화살표가 줄 끝에 홀로 남지 않고 다음 이름과 함께 넘어가게 한다: "우에노" / "→ 아사쿠사" */
export const arrowText = (text) => text.replaceAll('→ ', '→\u00a0');

// ①②③으로 시작하는 줄은 번호가 있으니 점을 찍지 않는다 (2026-12-30)
export const lineClass = (text) => (/^[①-⑳]/.test(text) ? 'numbered-line' : null);

export const allSteps = (trip) => trip.days.flatMap((d) => d.steps);

// 현재 위치에서 그곳까지 구글맵 길찾기 (Google Maps URLs, 키 불필요). 출발지를 비우면 구글맵이 현재 위치를 쓴다.
export const directionsTo = (c) => `https://www.google.com/maps/dir/?api=1&destination=${c.lat}%2C${c.lng}`;

// 구글맵에서 그 장소를 검색해 사진·리뷰를 본다 (Google Maps URLs, 키 불필요). 사진을 앱에 가져오지 않고 구글맵으로 넘긴다.
export const mapSearchUrl = (query) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;

// 구글맵 장소 번호(CID)로 그 장소 화면을 연다 (구글 Places API가 장소의 url로 주는 형식, 키 불필요). 장소 화면 맨 위에 사진이 나온다.
export const mapPlaceUrl = (cid) => `https://maps.google.com/?cid=${cid}`;

// 그 좌표의 구글 거리뷰를 연다 (Google Maps URLs, 키 불필요). 거리뷰가 없는 곳(실내, 산길 등)에서 무엇이 열리는지는 확인하지 않았다.
export const streetViewUrl = (c) => `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${c.lat},${c.lng}`;

export function updateBanner(ctx) {
  if (!ctx.updateReady) return null;
  return el('button', { type: 'button', class: 'update-banner', 'data-test': 'update', onclick: ctx.actions.applyUpdate }, '앱 업데이트가 있어요 · 눌러서 적용');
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
  // 걷기 여행 파일에서만 있는 위치 흉내 (2026-12-16 정합성 검토: LOCATION_MODES에 없어 "위치: undefined"가 나왔다)
  if (loc.mode === 'track') {
    where = ctx.walk?.trackSim
      ? `${ctx.walk.trackDay}일차 걷기 트랙 위 ${Number(loc.trackKm) || 0}km 지점, 정확도 ${loc.accuracy}m`
      : '걷기 트랙 위 지점 (이 날짜의 GPX를 아직 불러오지 않았어요)';
  }
  return el('div', { class: 'banner', 'data-test': 'inspect-banner' },
    el('strong', {}, '점검 모드'), ` ${ctx.local.date} ${ctx.local.time} · 위치: ${where}`);
}

export function tabBar(route) {
  // 아이콘은 CSS가 탭 이름(icon-*)에 맞춰 그린다. 글자는 그대로 둔다.
  const tab = (hash, icon, label, active) => el('a', { href: hash, class: [`icon-${icon}`, active ? 'active' : ''].join(' ').trim() }, label);
  return el('nav', { class: 'tabs' },
    tab('#home', 'home', '홈', route.name === 'home' || route.name === 'rescue' || route.name === 'stamps' || route.name === 'preview'),
    tab('#timeline', 'timeline', '일정', route.name === 'timeline' || route.name === 'step' || route.name === 'meals'),
    tab('#map', 'map', '지도', route.name === 'map'),
    tab('#info', 'info', '정보', route.name === 'info'),
    tab('#settings', 'settings', '설정', route.name === 'settings'),
  );
}

// 단계 종류를 화면 색·그림용 이름으로 (css/app.css의 data-kind). 모르는 종류는 표시하지 않는다.
const KIND_KEYS = { '이동': 'move', '식사': 'meal', '체류': 'stay', '이동 + 체류': 'movestay' };

export const kindKey = (kind) => KIND_KEYS[kind] ?? null;

// 탈것 (2026-12-16): 첫 탈것을 아이콘 이름(css/app.css의 data-mode)으로. 탈것이 없으면 null (이동 단계는 전철 아이콘 그대로).
const MODE_KEYS = { '걷기': 'walk', '전철': 'train', '버스': 'bus', '배': 'ship', '로프웨이': 'ropeway', '케이블카': 'cablecar', '비행기': 'plane', '자동차': 'car', '택시': 'taxi' };

export const modeKey = (step) => MODE_KEYS[step.modes?.[0]] ?? null;

// 종류 글에 탈것을 붙인다: "이동 · 걷기 → 전철"
export const kindText = (step) => [step.kind ?? '', step.modes?.length ? step.modes.join(' → ') : null].filter(Boolean).join(' · ');

// 할 일: 그 시점에 바로 해야 하는 일이라 단계 카드에서 눈에 띄게 둔다.
export const todoBox = (todo) => (todo ? el('div', { class: 'todo', 'data-test': 'todo' }, el('span', { class: 'todo-label' }, '할 일'), el('span', {}, todo)) : null);

// 역 번호 표시 (2026-12-15 덕주 요청): 역 안내판처럼 노선 색 테두리 안에 노선 기호와 번호.
// 일본어를 못 읽어도 안내판의 번호와 색으로 찾을 수 있게. 색은 해석할 때 #6자리만 받았다.
export function stationBadge(stop) {
  return el('span', { class: 'station-badge', style: `--line-color: ${stop.color}`, title: `${stop.line}${stop.number} ${stop.name}` },
    el('span', { class: 'station-line' }, stop.line), el('span', { class: 'station-number' }, stop.number));
}

export function stationRow(step, { names = true } = {}) {
  if (!step.stations.length) return null;
  const items = [];
  step.stations.forEach((st, i) => {
    if (i) items.push(el('span', { class: 'station-arrow', 'aria-hidden': 'true' }));
    items.push(el('span', { class: 'station-stop' },
      names ? el('span', { class: 'station-role' }, st.role) : null,
      el('span', { class: 'station-badges' }, st.stops.map((s, j) => [j ? el('span', { class: 'station-arrow small', 'aria-hidden': 'true' }) : null, stationBadge(s)])),
      names ? el('span', { class: 'station-name' }, st.stops[st.stops.length - 1].name) : null));
  });
  return el('div', { class: `stations${names ? '' : ' compact'}`, 'data-test': 'stations' }, items);
}

// 개찰구·출구 안내판 (2026-12-16 덕주 요청): 역 안내판 글자를 그대로 큰 글씨로. 일본어를 못 읽어도 글자 모양을 맞춰 찾게.
// 출구는 일본 역의 출구 안내판처럼 노란 바탕, 개찰구는 어두운 바탕. 카드와 단계 상세에만 보이고 일정 목록에는 넣지 않는다.
export function signRow(step) {
  if (!step.signs.length) return null;
  return el('div', { class: 'signs', 'data-test': 'signs' }, step.signs.map((g) =>
    el('div', { class: 'sign-row' },
      el('span', { class: 'sign-role' }, g.role),
      el('span', { class: 'sign-body' },
        el('span', { class: `sign-board${g.kind === '출구' ? ' exit' : ''}`, lang: 'ja' }, g.text),
        g.note ? el('span', { class: 'sign-note' }, g.note) : null))));
}

// 예약 일정 등의 https 주소를 누를 수 있게 한다. 긴 주소 대신 사이트 이름(호스트)만 보여준다 (2026-12-15, 원본에 예약 링크가 생김).
// 바깥 링크 표시는 글자(↗) 대신 CSS 그림(.ext-link)으로 (2026-12-16).
const URL_RE = /https:\/\/[^\s<>()（）]+[^\s<>()（）.,。、]/g;

export function withUrlLinks(parts) {
  return [parts].flat().flatMap((p) => {
    if (typeof p !== 'string') return [p];
    const out = [];
    let last = 0;
    for (const m of p.matchAll(URL_RE)) {
      let host;
      try { host = new URL(m[0]).hostname.replace(/^www\./, ''); } catch { continue; }
      out.push(p.slice(last, m.index), el('a', { class: 'ext-link', href: m[0], target: '_blank', rel: 'noopener', 'data-test': 'url' }, host));
      last = m.index + m[0].length;
    }
    out.push(p.slice(last));
    return out.filter((x) => x !== '');
  });
}
