// 단계 상세 화면.
// 각 화면 함수는 ctx를 받아 화면 요소를 돌려준다. ctx: { trip, saved, rejected, inspect, tz, local, pos, actions } (js/app.js)
import { el } from './dom.js';
import { dayLabel, stepTime, allSteps, directionsTo, mapSearchUrl, kindKey, todoBox, stationRow, signRow } from './screen-parts.js';
import { stepWalkBox } from './screen-walk.js';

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
    el('a', { class: 'back', href: `#timeline/${day.number}` }, dayLabel(day)),
    el('section', { class: 'step-head', 'data-test': 'step', 'data-kind': kindKey(step.kind) },
      el('div', { class: 'step-time' }, `${stepTime(step)} · ${step.kind ?? ''}`),
      el('h2', {}, step.title),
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
