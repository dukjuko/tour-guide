// 지도 화면: 날짜별 단계 핀, 이동 순서 선, 지도 아래 장소 카드, "지도에서 보기" 맞춤.
// 각 화면 함수는 ctx를 받아 화면 요소를 돌려준다. ctx: { trip, saved, rejected, inspect, tz, local, pos, actions } (js/app.js)
// 2026-12-30 덕주 결정: 여행 중인 날은 "지금 → 다음"을 가까이 열고, 지금·다음·고른 곳에만 이름표를 달고, 자세한 것은 지도 아래 카드로 본다.
// 하루 전체로 열면 멀리 다녀오는 날은 핀이 뭉쳐 어디인지 알 수 없었다.
import { el } from './dom.js';
import { distanceMeters } from './geo.js';
import { isPicked, mapElement, mapMode, markPicked, showAll, showNear } from './map.js';
import { stepTime, directionsTo, arrowText, kindKey, modeKey } from './screen-parts.js';
import { homeScreen } from './screen-home.js';
import { walkMapTrack } from './walk-app.js';

const NEAR_ME_MAX_M = 5000; // "가까이"에 내 위치를 함께 넣는 거리. 더 멀면 지도가 너무 넓어진다
const NEAR_STEP_MAX_M = 8000; // "가까이"에 앞·뒤 장소를 함께 넣는 거리

const placeOf = (step) => step.judgeCoord ?? step.coords[0];
const samePlace = (a, b) => a.lat === b.lat && a.lng === b.lng;

// 지도 안에서 다른 단계를 고른다. 이때는 가까이 맞추고, 단계 상세의 "지도에서 보기"로 왔으면 stepFit으로 맞춘다.
function pick(day, step) {
  markPicked(step.id);
  location.replace(`#map/${day.number}/${encodeURIComponent(step.id)}`); // 넘길 때마다 뒤로 가기가 쌓이지 않게
}

/** 이름표에 쓸 짧은 이름: "점심: 가게 (동네)" → "가게", "A역 → B역" → "B역", "공원, 호숫가" → "공원", "전망 공원: 산책" → "전망 공원" */
export function shortPlace(title) {
  const last = title.replace(/\([^)]*\)/g, '').split('→').at(-1).trim();
  const name = last.replace(/^[^:]{1,4}:\s*/, '').split(/[:,]/)[0].trim() || title; // 네 글자까지는 "점심:" 같은 갈래로 본다
  return name.length > 13 ? `${name.slice(0, 12)}…` : name;
}

const farText = (m) => `여기서 직선 ${m < 1000 ? `${Math.round(m / 10) * 10}m` : `${(m / 1000).toFixed(1)}km`}`;

export function mapScreen(ctx, dayNumber, stepId = null) {
  if (!ctx.trip) return homeScreen(ctx);
  const { trip, pos, location: loc, inspect, actions } = ctx;
  const day = trip.days.find((d) => d.number === dayNumber) ?? pos.day ?? trip.days[0];
  const selected = stepId ? day.steps.find((s) => s.id === stepId && s.coords.length) ?? null : null;
  const order = (s) => day.steps.indexOf(s) + 1; // 번호는 그날 단계 순서 (일정 목록과 같은 순서)
  const placed = day.steps.filter((s) => s.judgeCoord || s === selected);
  // 안내를 멈춘 날에는 지금·다음을 표시하지 않는다
  const today = pos.phase === 'trip' && pos.day === day && !ctx.time.paused;
  const current = today ? pos.current : null;
  const now = current?.judgeCoord ? current : null;
  // 다음: 지금 단계 뒤에서 좌표가 있고 지금과 다른 곳인 첫 단계
  const next = today ? day.steps.slice(day.steps.indexOf(current) + 1).find((s) => s.judgeCoord && !(now && samePlace(s.judgeCoord, now.judgeCoord))) ?? null : null;
  const shown = selected ?? now ?? next ?? placed[0] ?? null; // 카드에 보이는 단계
  const me = loc && !loc.error ? loc : null;

  const points = [];
  const numbered = new Map(); // 같은 곳의 단계는 한 핀에 모은다
  for (const s of placed.length ? day.steps : []) {
    for (const c of s.coords) {
      if (c === s.judgeCoord || (s === selected && c === placeOf(s))) {
        const key = `${c.lat},${c.lng}`;
        if (!numbered.has(key)) numbered.set(key, { lat: c.lat, lng: c.lng, steps: [] });
        numbered.get(key).steps.push(s);
      } else {
        points.push({ lat: c.lat, lng: c.lng, popup: () => coordPopup(s, c) });
      }
    }
  }
  for (const g of numbered.values()) {
    const lead = [shown, now, next].find((s) => s && g.steps.includes(s)) ?? null;
    points.push({
      lat: g.lat, lng: g.lng, nums: g.steps.map(order),
      passed: Boolean(current) && g.steps.every((s) => order(s) < order(current)),
      flag: lead ? { name: shortPlace(lead.title), word: lead === now ? '지금' : lead === next ? '다음' : `${order(lead)}번`, shown: lead === shown, kind: kindKey(lead.kind), mode: modeKey(lead) } : null,
      // 같은 곳에 여러 단계가 있으면 누를 때마다 다음 단계로 넘긴다
      pick: () => pick(day, g.steps[(g.steps.indexOf(shown) + 1) % g.steps.length]),
    });
  }

  const at = placed.indexOf(shown);
  const near = shown ? nearFit(placed, shown, { me, withPrev: Boolean(selected) }) : [];
  const route = routeSegments(day, current, selected ?? (now ? next : null));
  const track = walkMapTrack(trip, day); // 걷기 여행의 그날 GPX (일반 여행이면 null)
  const picking = inspect.enabled && inspect.location.mode === 'pick';
  const fitKey = selected ? `step-${selected.id}` : `day-${day.number}`;
  const openNear = Boolean(shown) && (Boolean(selected) || today);
  const mode = mapMode(fitKey, openNear ? 'near' : 'all');
  const unplaced = day.steps.filter((s) => !s.coords.length).map(order); // 번호가 왜 빠졌는지 알린다 (2026-12-30 덕주 결정)
  const seg = (name, text, show) => el('button', { type: 'button', 'data-test': `map-${name}`, 'aria-pressed': String(mode === name), onclick: (ev) => {
    for (const b of ev.currentTarget.parentElement.querySelectorAll('[aria-pressed]')) b.setAttribute('aria-pressed', String(b === ev.currentTarget));
    show();
  } }, text);

  return [
    el('nav', { class: 'day-tabs' }, trip.days.map((d) =>
      el('a', { href: `#map/${d.number}`, class: d === day ? 'active' : null }, `${d.number}일차`))),
    picking ? el('div', { class: 'banner-inline' }, '점검 모드: 지도를 누르면 그곳이 흉내 위치가 돼요.') : null,
    el('div', { class: 'map-box' },
      el('div', { class: 'map-stage' },
        mapElement({
          points, me, near, route,
          ...(track ? { track } : {}),
          fit: !openNear ? null : selected && !isPicked(selected.id) ? stepFit(day, selected) : near,
          fitKey,
          onPick: picking ? (c) => actions.updateInspect((i) => { i.location.lat = c.lat; i.location.lng = c.lng; }) : null,
        }),
        points.length ? el('div', { class: 'map-seg' },
          selected && today && (now ?? next) && selected !== (now ?? next) ? el('a', { href: `#map/${day.number}`, 'data-test': 'map-now' }, '지금으로') : null,
          seg('near', '가까이', showNear),
          seg('all', '하루 전체', showAll)) : null),
      shown ? placeCard({ day, step: shown, number: order(shown), role: shown === current ? '지금' : shown === next ? '다음' : null, prev: placed[at - 1], after: placed[at + 1], far: me && !ctx.locationStale ? distanceMeters(me, placeOf(shown)) : null }) : null),
    placed.length ? el('ol', { class: 'map-list', 'data-test': 'map-list' }, placed.map((s) =>
      el('li', { class: [s === current ? 'current' : null, s === shown ? 'selected' : null].filter(Boolean).join(' ') || null },
        el('a', { href: `#map/${day.number}/${encodeURIComponent(s.id)}`, onclick: (ev) => { ev.preventDefault(); pick(day, s); scrollTo(0, 0); } },
          el('span', { class: 'num' }, String(order(s))), el('span', { class: 'step-time' }, s.time ?? '미정'), el('span', {}, arrowText(s.title)))))) : null,
    placed.length && unplaced.length ? el('p', { class: 'muted small', 'data-test': 'map-unplaced' }, `${unplaced.join(', ')}번은 위치가 없어 지도에 없어요.`) : null,
    points.length ? el('details', { class: 'muted small map-help' },
      el('summary', {}, '지도 보는 법'),
      el('ul', {},
        el('li', {}, '숫자 핀은 그날 단계 순서예요. "9·10"이나 "4 외 3개"는 가까이 있는 핀을 모은 것이라, 누르면 나뉘어 보여요.'),
        el('li', {}, '회색 핀은 지나온 곳, 작은 회색 점은 함께 보는 곳, 초록 점은 내 위치예요.'),
        el('li', {}, '보라 점선은 순서만 보여 주는 직선이라 실제 길이 아니에요. 가는 길은 "여기로 길찾기"로 보세요.'),
        track ? el('li', { 'data-test': 'map-track' }, '파란 선은 이날 GPX 트랙이에요. 폰에 저장되어 있어 인터넷이 없어도 보여요.') : null))
      : el('p', { class: 'muted small' }, '이날 단계에는 좌표가 없어요.'),
    me ? null : el('p', { class: 'muted small', 'data-test': 'map-no-location' }, noLocationText(ctx)),
  ];
}

// 지도 아래 장소 카드: 앞뒤 장소로 넘기고, 직선거리를 보고, 길찾기와 단계 상세를 연다.
function placeCard({ day, step, number, role, prev, after, far }) {
  const move = (to, side, label) => el('button', { type: 'button', class: `mc-move ${side}`, 'aria-label': label, disabled: !to, onclick: () => pick(day, to) }, el('i'));
  return el('section', { class: 'map-card', 'data-test': 'map-card', 'data-kind': kindKey(step.kind), 'data-mode': modeKey(step) },
    move(prev, 'prev', '앞 장소'),
    el('div', { class: 'mc-body' },
      el('div', { class: 'mc-top' },
        el('span', { class: 'num' }, String(number)), role ? el('b', {}, role) : null, el('span', {}, stepTime(step)),
        far === null ? null : el('span', { class: 'mc-far', 'data-test': 'map-far' }, farText(far))),
      el('div', { class: 'mc-title' }, arrowText(step.title)),
      el('div', { class: 'mc-buttons' },
        el('a', { class: 'button', href: directionsTo(placeOf(step)), target: '_blank', rel: 'noopener', 'data-test': 'map-go' }, '여기로 길찾기'),
        el('a', { class: 'button secondary', href: `#step/${step.id}`, 'data-test': 'map-detail' }, '자세히'))),
    move(after, 'next', '다음 장소'));
}

// "가까이": 보고 있는 곳과 그다음 갈 곳, 가까이 있는 내 위치. 다른 단계를 골라 볼 때는 앞 장소도 (어디서 와서 어디로 가는지).
export function nearFit(placed, step, { me = null, withPrev = false } = {}) {
  const here = placeOf(step);
  const i = placed.indexOf(step);
  const other = (s) => !samePlace(placeOf(s), here);
  const after = placed.slice(i + 1).find(other);
  const prev = withPrev ? placed.slice(0, i).reverse().find(other) : null;
  const close = (c, max) => c && distanceMeters(here, c) <= max;
  return [here, ...[after, prev].filter(Boolean).map(placeOf).filter((c) => close(c, NEAR_STEP_MAX_M)), close(me, NEAR_ME_MAX_M) ? me : null]
    .filter(Boolean).map((c) => ({ lat: c.lat, lng: c.lng }));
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
// 확대 16으로만 열면 그 단계만 보였다). 이 점들에 맞춰 연다 (2026-12-16 덕주 요청: 처음에는 고른 장소를 가운데에
// 두려고 반대쪽 점을 함께 넣었는데, 앞·뒤가 한쪽에 몰리면 지도 범위가 두 배쯤 넓어지고 반대쪽이 빈 땅이 되었다).
// 그래서 고른 장소는 가장자리 쪽에 올 수 있고, 이름표와 지도 아래 카드로 찾는다.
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

// 작은 회색 점(함께 보는 곳)을 누르면 뜨는 팝업
function coordPopup(step, coord) {
  return el('div', { class: 'popup' },
    el('strong', {}, coord.name || step.title), el('br'),
    el('a', { href: `#step/${step.id}` }, '상세 보기'), ' · ',
    el('a', { href: directionsTo(coord), target: '_blank', rel: 'noopener' }, '여기로 길찾기'));
}
