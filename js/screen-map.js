// 지도 화면: 날짜별 단계 점, 이동 순서 선, "지도에서 보기" 맞춤.
// 각 화면 함수는 ctx를 받아 화면 요소를 돌려준다. ctx: { trip, saved, rejected, inspect, tz, local, pos, actions } (js/app.js)
import { el } from './dom.js';
import { distanceMeters } from './geo.js';
import { mapElement, showAll, showFocus } from './map.js';
import { stepTime, directionsTo, arrowText } from './screen-parts.js';
import { homeScreen } from './screen-home.js';
import { walkMapTrack } from './walk-app.js';

const FOCUS_ME_MAX_M = 30000;

export function mapScreen(ctx, dayNumber, stepId = null) {
  if (!ctx.trip) return homeScreen(ctx);
  const { trip, pos, location, inspect, actions } = ctx;
  const day = trip.days.find((d) => d.number === dayNumber) ?? pos.day ?? trip.days[0];
  // 단계 상세에서 "지도에서 보기"로 왔으면 그 단계 장소에 맞춰 연다 (2026-12-14 덕주 요청: 전에 보던 위치로 열렸다)
  const selected = stepId ? day.steps.find((s) => s.id === stepId && s.coords.length) ?? null : null;
  const current = ctx.time.paused ? null : pos.current; // 안내를 멈춘 날에는 지금 단계를 표시하지 않는다
  const order = (s) => day.steps.indexOf(s) + 1; // 번호는 그날 단계 순서 (일정 목록과 같은 순서)
  const points = [];
  const numbered = new Map(); // 같은 곳의 단계는 한 점에 "3·4"로 모은다
  for (const s of day.steps) {
    for (const c of s.coords) {
      if (c === s.judgeCoord) {
        const key = `${c.lat},${c.lng}`;
        if (!numbered.has(key)) numbered.set(key, { lat: c.lat, lng: c.lng, coord: c, steps: [] });
        numbered.get(key).steps.push(s);
      } else {
        points.push({ lat: c.lat, lng: c.lng, popup: () => stepPopup([s], c, c.name) });
      }
    }
  }
  const listed = [];
  for (const g of numbered.values()) {
    points.push({ lat: g.lat, lng: g.lng, label: g.steps.map(order).join('·'), current: g.steps.includes(current), popup: () => stepPopup(g.steps, g.coord) });
    listed.push(...g.steps);
  }
  listed.sort((a, b) => order(a) - order(b));
  const unplaced = day.steps.filter((s) => !s.coords.length).map(order); // 번호가 왜 빠졌는지 알린다 (2026-12-30 덕주 결정)
  const me = location && !location.error ? location : null;
  const today = pos.day === day && current;
  // 이동 순서 선과 고른 단계로 들어오는 선 강조 (routeSegments)
  const route = routeSegments(day, today ? current : null, selected);
  const next = today ? day.steps.slice(day.steps.indexOf(current) + 1).find((s) => s.judgeCoord) : null;
  // "지금 단계로": 지금 단계와 내 위치가 보이게. 지금 단계에 좌표가 없으면 다음 단계로 (다음 단계까지 넣으면 이동하는 날 너무 넓어진다).
  // 내 위치가 그 단계에서 30km보다 멀면 넣지 않는다 (지도가 너무 넓어져서).
  const target = today ? current.judgeCoord ?? next?.judgeCoord : null;
  const meNear = me && target && distanceMeters(me, target) <= FOCUS_ME_MAX_M ? me : null;
  const focus = target ? [target, meNear].filter(Boolean) : [];
  const picking = inspect.enabled && inspect.location.mode === 'pick';
  // 걷기 모드에서만 그날 GPX 트랙을 함께 그린다 (일반 여행이면 null이라 지도에 넘기지 않는다)
  const track = walkMapTrack(trip, day);
  return [
    el('nav', { class: 'day-tabs' }, trip.days.map((d) =>
      el('a', { href: `#map/${d.number}`, class: d === day ? 'active' : null }, `${d.number}일차`))),
    picking ? el('div', { class: 'banner-inline' }, '점검 모드: 지도를 누르면 그곳이 흉내 위치가 돼요.') : null,
    today ? el('p', { class: 'small map-current', 'data-test': 'map-current' }, `지금: ${order(current)}. ${stepTime(current)} ${current.title}`) : null,
    selected ? el('p', { class: 'small map-current', 'data-test': 'map-selected' }, `고른 단계: ${order(selected)}. ${stepTime(selected)} ${selected.title}`) : null,
    mapElement({
      points, me, focus, route,
      ...(track ? { track } : {}),
      fit: selected ? stepFit(day, selected) : null,
      fitKey: selected ? `step-${selected.id}` : `day-${day.number}`,
      onPick: picking ? (c) => actions.updateInspect((i) => { i.location.lat = c.lat; i.location.lng = c.lng; }) : null,
    }),
    points.length ? el('div', { class: 'inline map-buttons' },
      focus.length ? el('button', { type: 'button', class: 'small', 'data-test': 'map-focus', onclick: showFocus }, '지금 단계로') : null,
      el('button', { type: 'button', class: 'small', 'data-test': 'map-all', onclick: showAll }, '하루 전체 보기')) : null,
    listed.length ? el('ol', { class: 'map-list', 'data-test': 'map-list' }, listed.map((s) =>
      el('li', { class: [s === current ? 'current' : null, s === selected ? 'selected' : null].filter(Boolean).join(' ') || null },
        el('a', { href: `#step/${s.id}` }, el('span', { class: 'num' }, String(order(s))), el('span', { class: 'step-time' }, s.time ?? '미정'), el('span', {}, arrowText(s.title)))))) : null,
    listed.length && unplaced.length ? el('p', { class: 'muted small', 'data-test': 'map-unplaced' }, `${unplaced.join(', ')}번은 위치가 없어 지도에 없어요.`) : null,
    el('p', { class: 'muted small' }, points.length
      ? '번호 점: 그날 단계 순서(흰 테두리: 지금 단계), 회색 점: 함께 보는 곳, 초록 점: 내 위치. 점을 누르면 이름, 상세, 길찾기. 화살표 점선은 순서만 보여주는 직선이라 실제 길이 아니에요 (지나온 길은 흐리게).'
      : '이날 단계에는 좌표가 없어요.'),
    track ? el('p', { class: 'muted small', 'data-test': 'map-track' }, '파란 실선: 이날 GPX 트랙. 폰에 저장된 선이라 인터넷이 없어 바탕 지도가 안 보여도 보여요. "하루 전체 보기"는 트랙 전체가 들어오게 맞춰요.') : null,
    me ? null : el('p', { class: 'muted small', 'data-test': 'map-no-location' }, noLocationText(ctx)),
  ];
}

// 내 위치가 없을 때 그 까닭에 맞는 말 (2026-12-16 다듬기). 위치 요청은 늘리지 않는다.
function noLocationText(ctx) {
  const error = ctx.location?.error;
  if (error === 'denied') return '위치 권한이 꺼져 있어 내 위치를 보여줄 수 없어요. 폰 설정에서 이 앱(브라우저)의 위치 사용을 허용하면 보여요.';
  if (error === 'unavailable') return '내 위치를 받지 못했어요. 홈에서 "위치 새로 고침"을 눌러 다시 받아 보세요.';
  if (ctx.time?.paused) return '오늘 안내를 멈춰 두어 위치를 받지 않았어요.';
  if (!ctx.locationNeeded) return '지금은 위치로 판정할 단계가 없어 위치를 받지 않았어요. 필요하면 홈에서 "위치 새로 고침"을 눌러 보세요.';
  return '내 위치는 아직 없어요. 홈에서 "위치 새로 고침"을 눌러 보세요.';
}

// "지도에서 보기"로 맞출 점들: 고른 단계 장소와 그 단계의 다른 좌표, 바로 앞·뒤 단계 장소 (2026-12-14 덕주 요청:
// 확대 16으로만 열면 그 단계만 보였다). 이 점들에 딱 맞춰 연다 (2026-12-16 덕주 요청: 처음에는 고른 장소를 가운데에
// 두려고 반대쪽 점을 함께 넣었는데, 앞·뒤가 한쪽에 몰리면 지도 범위가 두 배쯤 넓어지고 반대쪽이 빈 땅이 되었다).
// 그래서 고른 장소는 가장자리 쪽에 올 수 있고, 지도 위 "고른 단계" 줄과 목록 테두리로 찾는다.
// 앞·뒤는 좌표 있는 단계 중 다른 곳에 있는 가장 가까운 단계. 첫 점은 고른 단계(판정 좌표, 없으면 첫 좌표)다.
// 다음 단계가 5km보다 멀면(하코네·공항 쪽으로 멀리 이동) 다음 단계는 빼고 "앞 단계 → 이 단계"만 보인다 (2026-12-14 덕주 요청).
const STEP_FIT_NEXT_MAX_M = 5000;

export function stepFit(day, step) {
  const center = step.judgeCoord ?? step.coords[0];
  const same = (c) => c.lat === center.lat && c.lng === center.lng;
  const i = day.steps.indexOf(step);
  const prev = day.steps.slice(0, i).reverse().find((s) => s.judgeCoord && !same(s.judgeCoord));
  const nextStep = day.steps.slice(i + 1).find((s) => s.judgeCoord && !same(s.judgeCoord));
  const next = nextStep && distanceMeters(center, nextStep.judgeCoord) <= STEP_FIT_NEXT_MAX_M ? nextStep : null;
  const around = [...step.coords, prev?.judgeCoord, next?.judgeCoord].filter((c) => c && !same(c));
  return [center, ...around].map((c) => ({ lat: c.lat, lng: c.lng }));
}

// 이동 순서 선 (2026-12-14 덕주 요청): 판정 좌표가 있는 단계를 순서대로 잇는다. 같은 곳이 이어지면 선을 긋지 않고,
// 좌표 없는 단계는 건너뛴다. 지금 단계(current)까지 지나온 선은 흐리게 (passed).
// "지도에서 보기"로 고른 단계(selected)가 있으면 그 단계 장소로 들어오는 선 하나를 강조하고(focus) 나머지는 흐리게 (dim)
// (2026-12-16 덕주 요청: 어디서 와서 어디로 가는지 보이게). 들어오는 선은 고른 단계까지 중 마지막 선이다.
// 앞 단계와 같은 곳에 머무는 단계는 그 장소로 처음 들어온 선이 강조된다. 판정 좌표가 없거나 그날 첫 장소면 강조하지 않는다.
export function routeSegments(day, current = null, selected = null) {
  const order = (s) => day.steps.indexOf(s);
  const route = [];
  let prev = null;
  for (const s of day.steps) {
    const c = s.judgeCoord;
    if (!c) continue;
    if (prev && (prev.lat !== c.lat || prev.lng !== c.lng)) {
      route.push({ from: { lat: prev.lat, lng: prev.lng }, to: { lat: c.lat, lng: c.lng }, passed: Boolean(current) && order(s) <= order(current), arrive: order(s) });
    }
    prev = c;
  }
  const focus = selected?.judgeCoord ? route.findLastIndex((seg) => seg.arrive <= order(selected)) : -1;
  return route.map(({ arrive, ...seg }, i) => (focus < 0 ? seg : { ...seg, focus: i === focus, dim: i !== focus }));
}

// 지도 점을 누르면 뜨는 팝업. 같은 곳의 단계가 여럿이면 모두 보여준다.
function stepPopup(steps, coord, placeName = null) {
  return el('div', { class: 'popup' },
    steps.map((s) => [el('strong', {}, s.title), el('br'), `${stepTime(s)}${placeName ? ` · ${placeName}` : ''} · `, el('a', { href: `#step/${s.id}` }, '상세 보기'), el('br')]),
    el('a', { href: directionsTo(coord), target: '_blank', rel: 'noopener' }, '여기로 길찾기'));
}
