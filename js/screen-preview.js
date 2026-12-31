// 미리 보기 (2026-12-30 덕주 결정, 시안 B, 일반 여행만): 비행기나 열차 안에서 다음에 갈 곳의 이야기를 한 장에 한 곳씩 읽는다.
// 진행용 파일의 `이야기` 줄이 있는 단계만 나온다. 길찾기·영업시간 같은 실용 정보는 단계 상세에 그대로 두고, 버튼 하나로 오간다.
// 새 위치 요청이 없고, 사진 말고는 인터넷을 쓰지 않는다. 사진을 받지 못하면 그 자리를 비우지 않고 없앤다.
import { el } from './dom.js';
import { allSteps, arrowText, dayLabel } from './screen-parts.js';
import { stampPicture } from './stamp-pictures.js';
import { mealPicture } from './meal-pictures.js';
import { sharkPicture } from './shark-pictures.js';
import { STAMP_PICTURES } from './trip-format.js';
import { isWalkTrip } from './walk.js';

const RIDES = ['비행기', '전철']; // 앉아서 읽을 수 있는 탈것
const SWIPE = 60; // 옆으로 이만큼(px) 밀면 넘긴다

/** 이야기가 있는 단계를 여행 순서대로 */
export const storySteps = (trip) => (!trip || isWalkTrip(trip) ? [] : allSteps(trip).filter((s) => s.story.length));

/** 비행기·열차로 이동하는 단계면 그 뒤에 처음 나오는 이야기 단계, 아니면 null */
export function previewFrom(trip, current) {
  if (!current.kind?.includes('이동') || !current.modes.some((m) => RIDES.includes(m))) return null;
  const all = allSteps(trip);
  const stories = storySteps(trip);
  return all.slice(all.indexOf(current) + 1).find((s) => stories.includes(s)) ?? null;
}

export const previewButton = (step, secondary) =>
  el('a', { class: `button${secondary ? ' secondary' : ''}`, href: `#preview/${step.id}`, 'data-test': 'preview-open' }, '도착하면 뭐 하지? 미리 보기');

// 그림은 앱 안에 있는 것만 쓴다: 도장, 음식, 탈것 순서. 없으면 상어
function picture(step) {
  if (step.stamp) return { kind: 'stamp', src: stampPicture(step.stamp.picture) };
  if (step.meal?.picture) return { kind: 'meal', src: mealPicture(step.meal.picture) };
  return { kind: 'stamp', src: stampPicture(step.modes.find((m) => STAMP_PICTURES.includes(m)) ?? '상어') };
}

// 받지 못한 사진 주소. 화면은 30초마다 다시 그려지므로 기억해 두고, 인터넷이 다시 되면 잊는다
const failed = new Set();
globalThis.addEventListener?.('online', () => failed.clear());

function photo(step) {
  const p = step.photos.find((x) => !failed.has(x.url));
  if (!p) return null;
  const figure = el('figure', { 'data-test': 'preview-photo' },
    el('img', { src: p.url, alt: p.caption, onerror: () => { failed.add(p.url); figure.remove(); } }),
    el('figcaption', {}, p.caption, ' · ', el('a', { href: p.page, target: '_blank', rel: 'noopener' }, p.credit)));
  return figure;
}

// 옆으로 밀어 넘기기. 위아래로 읽는 움직임이나 두 손가락 확대는 넘기지 않는다
function swipe(prev, next) {
  let start = null;
  return {
    ontouchstart: (ev) => { start = ev.touches.length === 1 ? { x: ev.touches[0].clientX, y: ev.touches[0].clientY } : null; },
    ontouchend: (ev) => {
      if (!start) return;
      const dx = ev.changedTouches[0].clientX - start.x;
      const dy = ev.changedTouches[0].clientY - start.y;
      start = null;
      const to = dx < 0 ? next : prev;
      if (to && Math.abs(dx) >= SWIPE && Math.abs(dx) > 2 * Math.abs(dy)) location.hash = `#preview/${to.id}`;
    },
  };
}

export function previewScreen(ctx, stepId) {
  const all = storySteps(ctx.trip);
  const at = all.findIndex((s) => s.id === stepId);
  const step = all[at];
  const prev = all[at - 1] ?? null;
  const next = all[at + 1] ?? null;
  const day = ctx.trip.days.find((d) => d.number === step.day);
  const today = all.filter((s) => s.day === step.day);
  const n = today.indexOf(step) + 1;
  const pic = picture(step);
  const when = [step.date === ctx.local.date ? '오늘' : dayLabel(day), step.time].filter(Boolean).join(' ');
  return el('article', { class: 'preview', 'data-test': 'preview', ...swipe(prev, next) },
    el('div', { class: 'preview-top' },
      el('a', { class: 'back', href: '#home' }, '닫기'),
      el('span', { class: 'muted', 'data-test': 'preview-count' }, `${day.number}일차 · ${n} / ${today.length}`)),
    el('div', { class: 'preview-bar', 'aria-hidden': 'true' }, today.map((_, i) => el('i', { class: i < n ? 'on' : null }))),
    el('img', { class: `preview-picture ${pic.kind}`, src: pic.src, alt: '', width: 148, height: 148 }),
    el('h2', {}, arrowText(step.title)),
    el('div', { class: 'preview-when' }, when),
    step.story.map((p) => el('p', { class: 'preview-text' }, p)),
    photo(step),
    step.sharkLine ? el('div', { class: 'preview-shark' },
      el('img', { src: sharkPicture(step.sharkLine.face), alt: '', width: 84, height: 72 }), el('div', {}, step.sharkLine.text)) : null,
    el('a', { class: 'preview-step', href: `#step/${step.id}`, 'data-test': 'preview-step' }, '지도·길찾기 보기'),
    el('nav', { class: 'preview-nav', 'aria-label': '미리 보기 넘기기' },
      prev ? el('a', { class: 'button secondary', href: `#preview/${prev.id}`, 'data-test': 'preview-prev' }, '이전') : null,
      next
        ? el('a', { class: 'button', href: `#preview/${next.id}`, 'data-test': 'preview-next' },
          el('span', {}, next.day === step.day ? '다음 장소' : `${next.day}일차 보기`), el('small', {}, arrowText(next.title)))
        : el('a', { class: 'button', href: '#home', 'data-test': 'preview-end' }, '다 봤어요')));
}
