// 상어의 한마디 줄과 도장판 화면 (2026-12-24 덕주 결정, 일반 여행만). 화면에는 "스탬프 모으기"로 보인다.
// 홈의 상어를 누르면 도장판이 열린다. 도장은 누를 때 찍히고, 시각·위치로 저절로 찍지 않는다.
import { el } from './dom.js';
import { shortDate, dayLabel, stepTime, arrowText } from './screen-parts.js';
import { sharkSays } from './shark.js';
import { sharkPicture } from './shark-pictures.js';
import { stampDays, stampedAt, setStamp, canStamp, stampCount } from './stamps.js';
import { stampPicture } from './stamp-pictures.js';

/** 홈의 카드 위로 고개를 내민 상어. 도장이 있는 여행이면 누를 때 도장판이 열린다 */
export function sharkRow(ctx) {
  const { text, face } = sharkSays({ pos: ctx.pos, local: ctx.local, paused: ctx.time.paused });
  const count = stampCount(ctx.trip, ctx.inspect.enabled);
  const step = ctx.time.paused ? null : ctx.pos.current;
  const ready = Boolean(step?.stamp) && !stampedAt(ctx.trip.meta['여행'], `${step.date} ${step.stamp.name}`, ctx.inspect.enabled);
  return el(count ? 'a' : 'div', { class: 'shark-row', href: count ? '#stamps' : null, 'data-test': 'shark' },
    el('img', { src: sharkPicture(face), alt: '', width: 76, height: 65 }),
    el('span', { class: 'shark-talk' },
      el('span', { class: 'shark-line', 'data-test': 'shark-line' }, `“${text}”`),
      count ? el('span', { class: `shark-stamps${ready ? ' ready' : ''}`, 'data-test': 'stamp-count' },
        ready ? '여기 스탬프 찍기' : `스탬프 모으기 ${count.done} / ${count.total}`) : null));
}

let openKey = null; // 아래에 자세히를 펼친 도장. 화면은 30초마다 다시 그려지므로 기억한다

const tilt = (key) => ([...key].reduce((n, c) => (n * 31 + c.codePointAt(0)) % 997, 7) % 17) - 8;

// 도장에는 그곳에 간 날(일정의 날짜)을 새긴다. 나중에 몰아서 찍어도 여행 날짜가 남는다
function stampCell(ctx, s) {
  const tripName = ctx.trip.meta['여행'];
  const inspecting = ctx.inspect.enabled;
  const when = stampedAt(tripName, s.key, inspecting);
  const can = canStamp(s, ctx.local);
  const now = can && !when && !ctx.time.paused && ctx.pos.current === s.step;
  const press = () => {
    if (!when && can) {
      setStamp(tripName, s.key, `${ctx.local.date} ${ctx.local.time}`, inspecting);
      openKey = null;
    } else openKey = openKey === s.key ? null : s.key;
    ctx.actions.redraw();
  };
  return el('button', { type: 'button', class: ['stamp', when ? 'done' : can ? 'can' : 'later', now ? 'now' : null, openKey === s.key ? 'open' : null].filter(Boolean).join(' '),
    'data-test': 'stamp', 'data-step': s.step.id, onclick: press, 'aria-expanded': when || !can ? String(openKey === s.key) : null,
    'aria-label': when ? `${s.name}, 찍은 스탬프` : can ? `${s.name}, 스탬프 찍기` : `${s.name}, 아직 가기 전` },
    el('span', { class: 'stamp-spot' },
      el('img', { alt: '', src: stampPicture(s.picture, when ? { name: s.name, date: `${Number(s.step.date.slice(5, 7))}.${Number(s.step.date.slice(8, 10))}` } : {}), style: when ? `transform: rotate(${tilt(s.key)}deg)` : null }),
      can && !when ? el('span', { class: 'stamp-press' }, '찍기') : null),
    el('span', { class: 'stamp-name' }, s.name));
}

function stampDetail(ctx, s) {
  const tripName = ctx.trip.meta['여행'];
  const when = stampedAt(tripName, s.key, ctx.inspect.enabled);
  return el('div', { class: 'stamp-detail', 'data-test': 'stamp-detail' },
    el('strong', {}, s.name),
    el('div', {}, when ? `${shortDate(when.slice(0, 10))} ${when.slice(11)}에 찍었어요` : `${dayLabel(ctx.trip.days.find((d) => d.date === s.step.date))}이 되면 찍을 수 있어요`),
    el('div', { class: 'stamp-links' },
      el('a', { href: `#step/${s.step.id}` }, `일정 보기 (${stepTime(s.step)} ${arrowText(s.step.title)})`),
      when ? el('button', { type: 'button', 'data-test': 'stamp-clear', onclick: () => { setStamp(tripName, s.key, null, ctx.inspect.enabled); openKey = null; ctx.actions.redraw(); } }, '스탬프 지우기') : null));
}

export function stampsScreen(ctx) {
  const days = stampDays(ctx.trip);
  const { done, total } = stampCount(ctx.trip, ctx.inspect.enabled);
  return [
    el('a', { class: 'back', href: '#home' }, '홈'),
    el('section', { class: 'stamp-card', 'data-test': 'stamp-card' },
      el('div', { class: 'stamp-head' },
        el('h2', {}, '스탬프 모으기'),
        el('span', { class: 'stamp-total', 'data-test': 'stamp-total' }, `${done} / ${total}`)),
      el('p', { class: 'stamp-help' }, done === total ? '스탬프를 모두 모았어요! 정말 멋진 여행이었어요.' : '다녀온 곳을 눌러 스탬프를 찍어요.'),
      ctx.inspect.enabled ? el('p', { class: 'stamp-help' }, '점검 모드에서 찍은 스탬프는 저장하지 않아요.') : null,
      days.map(({ day, stamps }) => el('div', { class: 'stamp-day', 'data-test': 'stamp-day' },
        el('h3', {}, `${day.number}일차 ${shortDate(day.date)} (${day.weekday})`),
        el('div', { class: 'stamp-grid' }, stamps.map((s) => stampCell(ctx, s))),
        stamps.filter((s) => s.key === openKey).map((s) => stampDetail(ctx, s)))),
      done === total ? el('div', { class: 'stamp-all', 'data-test': 'stamp-all' },
        el('img', { alt: '', width: 132, height: 132, src: stampPicture('상어', { name: '모두 모음', date: `${total}개` }) })) : null),
  ];
}
