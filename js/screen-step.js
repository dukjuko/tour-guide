// 단계 상세 화면.
// 각 화면 함수는 ctx를 받아 화면 요소를 돌려준다. ctx: { trip, saved, rejected, inspect, tz, local, pos, actions } (js/app.js)
import { el } from './dom.js';
import { dayLabel, stepTimes, allSteps, directionsTo, mapSearchUrl, mapPlaceUrl, streetViewUrl, kindKey, modeKey, kindText, todoBox, stationRow, signRow, arrowText, lineClass } from './screen-parts.js';
import { stepWalkBox } from './screen-walk.js';
import { homeScreen } from './screen-home.js';
import { withTelLinks, GUIDE_PHONE } from './screen-info.js';

function section(title, ...children) {
  const body = children.flat().filter(Boolean);
  if (!body.length) return null;
  return el('section', { class: 'card' }, el('h3', {}, title), body);
}

const list = (items) => (items.length ? el('ul', {}, items.map((t) => el('li', { class: lineClass(Array.isArray(t) ? String(t[0] ?? '') : String(t)) }, t))) : null);

// 사진이 없는 장소 (2026-12-16 덕주 요청, 일반·걷기 여행 모두): 사진 자리에 구글맵 링크를 둬 구글맵에서 사진을 보게 한다.
// 구글맵 사진은 앱에 가져오지 않는다 (2026-12-11 사진 출처 결정). 덕주가 고른 순서 (2026-12-16 "1번과 2번 섞기"):
// 구글맵 장소 번호가 있으면 장소 화면(사진이 맨 위), 없고 구글맵 검색어가 있으면 그 검색어, 둘 다 없으면 판정 좌표(없으면 첫 좌표)의 거리뷰.
// 사진 칸에 구글맵 장소·검색 링크가 들어가면 위쪽 "구글맵에서 보기" 버튼은 그리지 않는다 (2026-12-16 다듬기 점검:
// 같은 곳의 구글맵 버튼이 위와 사진 칸에 두 번씩 나왔다). 장소 번호가 없는 검색어는 사진 칸에 검색 링크로 더한다.
// 돌려줌: {node, hasMapLinks} (hasMapLinks: 사진 칸이 장소·검색 링크를 품었는지. 거리뷰만이면 false)
function photoMapLinks(step) {
  const coord = step.judgeCoord ?? step.coords[0] ?? null;
  const link = (href, label) => el('a', { class: 'button secondary', href, target: '_blank', rel: 'noopener', 'data-test': 'photo-map-link' }, label);
  const named = (label) => (label ? `구글맵에서 사진 보기: ${label}` : '구글맵에서 사진 보기');
  let links = [];
  let note = '';
  let hasMapLinks = false;
  if (step.mapPlaces.length) {
    const placeLabels = new Set(step.mapPlaces.map((p) => p.label ?? null));
    links = [
      ...step.mapPlaces.map((p) => link(mapPlaceUrl(p.cid), named(p.label))),
      ...step.mapSearches.filter((q) => !placeLabels.has(q.label ?? null)).map((q) => link(mapSearchUrl(q.query), named(q.label))),
    ];
    note = '앱에 넣은 사진이 없어요. 구글맵 장소 화면에서 사진을 보세요.';
    hasMapLinks = true;
  } else if (step.mapSearches.length) {
    links = step.mapSearches.map((q) => link(mapSearchUrl(q.query), named(q.label)));
    note = '앱에 넣은 사진이 없어요. 구글맵에서 이 장소의 사진을 찾아보세요.';
    hasMapLinks = true;
  } else if (coord) {
    links = [link(streetViewUrl(coord), '거리뷰로 보기')];
    note = '앱에 넣은 사진이 없어요. 구글 거리뷰로 이 위치를 보세요. 실내나 산길처럼 거리뷰가 없는 곳은 원하는 모습이 안 나올 수 있어요.';
  }
  if (!links.length) return { node: null, hasMapLinks: false };
  return { node: section('사진', el('p', { class: 'muted' }, note), links), hasMapLinks };
}

const row = (label, value) => (value ? el('div', { class: 'row' }, el('span', { class: 'muted' }, label), el('span', {}, value)) : null);

// 지도 버튼 둘은 한 줄에 나란히 둔다 (구글맵 검색이 여럿이면 이름이 길어 줄마다 하나씩)
function placeButtons(step, mapPhoto) {
  const pair = step.coords.length && step.mapSearches.length === 1 && !step.mapSearches[0].label && !mapPhoto?.hasMapLinks;
  const nodes = [
    step.coords.length ? el('a', { class: 'button secondary', href: `#map/${step.day}/${encodeURIComponent(step.id)}`, 'data-test': 'step-map' }, '지도에서 보기') : null,
    ...(mapPhoto?.hasMapLinks ? [] : step.mapSearches.map((q) => el('a', { class: 'button secondary', href: mapSearchUrl(q.query), target: '_blank', rel: 'noopener', 'data-test': 'map-search' },
      q.label ? `구글맵에서 보기: ${q.label}` : pair ? '구글맵 사진·리뷰' : '구글맵에서 이 장소 보기 (사진·리뷰)'))),
  ].filter(Boolean);
  return pair ? el('div', { class: 'button-pair' }, nodes) : nodes;
}

export function stepScreen(ctx, stepId) {
  if (!ctx.trip) return homeScreen(ctx); // 진행용 파일이 없으면 다른 탭처럼 홈의 안내를 보여준다
  const step = allSteps(ctx.trip).find((s) => s.id === stepId);
  if (!step) return el('section', { class: 'card' }, el('p', {}, '단계를 찾을 수 없어요.'), el('a', { class: 'button', href: '#timeline' }, '일정으로'));
  const day = ctx.trip.days.find((d) => d.number === step.day);
  const mapPhoto = step.photos.length ? null : photoMapLinks(step);
  return [
    ctx.from === 'meals' ? el('a', { class: 'back', href: '#meals' }, '식단표') : ctx.from === 'stamps' ? el('a', { class: 'back', href: '#stamps' }, '스탬프 모으기') : ctx.from === 'preview' ? el('a', { class: 'back', href: `#preview/${step.id}` }, '미리 보기') : el('a', { class: 'back', href: `#timeline/${day.number}` }, dayLabel(day)),
    el('section', { class: 'step-head', 'data-test': 'step', 'data-kind': kindKey(step.kind), 'data-mode': modeKey(step) },
      el('div', { class: 'step-time' }, `${stepTimes(step)} · ${kindText(step)}`),
      el('h2', {}, arrowText(step.title)),
      step.timing && !step.timing.exact ? el('div', { class: 'muted' }, `시각: ${step.timing.text}`) : null,
      step.fixed ? el('div', { class: 'tag' }, `고정: ${step.fixed.reason || '시간을 맞춰야 해요'}`) : null,
      step.deadlines.map((d) => el('div', { class: 'tag' }, `마감 ${d.time} (${d.label})`)),
      stepWalkBox(step), // 걷기 여행 파일에서만 (일반 여행이면 null)
      todoBox(step.todo)),
    stationRow(step),
    signRow(step),
    step.directions.map((d) => el('a', { class: 'button', href: d.url, target: '_blank', rel: 'noopener' }, d.label ? `길찾기 (${d.label})` : '길찾기')),
    !step.directions.length && step.judgeCoord
      ? el('a', { class: 'button', href: directionsTo(step.judgeCoord), target: '_blank', rel: 'noopener', 'data-test': 'directions-here' }, '여기로 길찾기 (현재 위치에서)') : null,
    placeButtons(step, mapPhoto),
    section('정보',
      row('장소', step.place !== step.title ? step.place : null),
      row('출발', step.from), row('경유', step.via), row('도착', step.to), row('수단', step.means)),
    step.placeCandidates.length ? section('장소 후보', list(step.placeCandidates.map((c) => withTelLinks(c, GUIDE_PHONE)))) : null,
    step.guide.length ? section('가이드', list(step.guide.map((g) => withTelLinks(g, GUIDE_PHONE)))) : null,
    step.checks.length ? el('section', { class: 'card checks' }, el('h3', {}, `확인 필요 ${step.checks.length}개`), list(step.checks)) : null,
    step.photos.length ? section('사진', step.photos.map((p) =>
      el('figure', {},
        el('img', { src: p.url, alt: p.caption, loading: 'lazy' }),
        el('figcaption', {}, p.caption, ' · ', el('a', { href: p.page, target: '_blank', rel: 'noopener' }, p.credit))))) : mapPhoto.node,
  ];
}
