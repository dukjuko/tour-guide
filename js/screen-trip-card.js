// 일반 여행의 홈 단계 카드 (2026-12-22 덕주가 시안 C "승차권"을 고름). 걷기 여행은 js/screen-home.js의 앞 카드를 그대로 쓴다.
// - 전철 이동(역이 "탐 → 갈아탐 → 내림"으로 온전히 있는 이동 단계)은 승차권 모양으로 그린다.
// - 나머지 단계는 앞 카드 내용 그대로에, 단계 상세로 들어가지 않아도 되게 길찾기 버튼을 붙인다.
// 카드 전체가 링크면 그 안에 길찾기 링크를 넣을 수 없어서, 내용은 .card-link(단계 상세), 버튼은 그 아래에 둔다.
import { el } from './dom.js';
import { stepTime, kindKey, modeKey, directionsTo, stationBadge, signRow, todoBox } from './screen-parts.js';

const isMove = (step) => Boolean(step.kind?.includes('이동'));

/** 승차권으로 그릴 수 있는 단계인지: 이동이고 역이 탐으로 시작해 내림으로 끝나며 사이는 모두 갈아탐 */
export function isTicket(step) {
  const roles = step.stations.map((s) => s.role);
  return isMove(step) && roles.length >= 2 && roles[0] === '탐' && roles.at(-1) === '내림' && roles.slice(1, -1).every((r) => r === '갈아탐');
}

// "닛포리 (日暮里)" → 한국어 이름과 괄호 속 일본어·설명을 두 줄로
function stationName(name) {
  const m = name.match(/^(.*?)\s*(\(.*\))$/);
  const ko = m ? m[1] : name;
  return el('span', { class: 'ticket-name' }, el('span', { class: `ticket-ko${ko.length >= 6 ? ' long' : ''}` }, ko), m ? ' ' : null, m ? el('span', { class: 'ticket-ja' }, m[2]) : null);
}

const end = (st) => el('div', { class: 'ticket-end' },
  el('span', { class: 'station-role' }, st.role), stationBadge(st.stops.at(-1)), stationName(st.stops.at(-1).name));

const transfer = (st) => el('div', { class: 'ticket-transfer' },
  el('span', { class: 'station-role' }, st.role),
  el('span', { class: 'station-badges' }, st.stops.map((s, i) => [i ? el('span', { class: 'station-arrow small', 'aria-hidden': 'true' }) : null, stationBadge(s)])),
  stationName(st.stops.at(-1).name));

function ticketBody(step, label, { badge, deadlines }) {
  const [from, ...rest] = step.stations;
  const to = rest.pop();
  return [
    el('div', { class: 'ticket-top' },
      el('span', { class: 'card-label' }, [label, step.modes.join(' → ')].filter(Boolean).join(' · ')),
      el('span', { class: 'step-time' }, stepTime(step))),
    badge,
    el('div', { class: 'step-title' }, step.title),
    el('div', { class: 'ticket-route', 'data-test': 'stations' },
      end(from),
      el('div', { class: 'ticket-mid' }, el('span', { class: 'ticket-line', 'aria-hidden': 'true' }), rest.map(transfer)),
      end(to)),
    el('div', { class: 'ticket-cut', 'aria-hidden': 'true' }),
    signRow(step), // 역에서 바로 찾아야 하는 안내판을 긴 설명보다 먼저
    step.means ? el('div', { class: 'muted means' }, step.means) : null,
    todoBox(step.todo),
    deadlines,
  ];
}

// 단계 상세의 길찾기 버튼과 같은 링크. 진행용 파일에 길찾기가 없으면 판정 좌표로 현재 위치에서 찾는다.
function goButtons(step, primary) {
  const button = (href, text) => el('a', { class: `button${primary ? '' : ' secondary'}`, href, target: '_blank', rel: 'noopener', 'data-test': 'go' }, text);
  if (step.directions.length) return step.directions.map((d) => button(d.url, d.label ? `길찾기 (${d.label})` : '길찾기'));
  return step.judgeCoord ? [button(directionsTo(step.judgeCoord), '여기로 길찾기 (현재 위치에서)')] : [];
}

/**
 * @param body 승차권이 아닐 때 보일 내용 (홈의 앞 카드 내용)
 * @param opts {current, badge, deadlines: 화면 요소들, go: 길찾기 버튼을 보일지, primary: 버튼을 강조색으로 채울지}
 */
export function tripCard(step, label, body, { current = false, badge = null, deadlines = [], go = true, primary = true } = {}) {
  const ticket = isTicket(step);
  return el('section', { class: `card step-card trip-card${ticket ? ' ticket' : ''}${current ? ' current' : ''}`, 'data-kind': kindKey(step.kind), 'data-mode': modeKey(step), 'data-test': current ? 'current' : 'next' },
    el('a', { class: 'card-link', href: `#step/${step.id}` }, ticket ? ticketBody(step, label, { badge, deadlines }) : body),
    go ? goButtons(step, primary) : null);
}

/** 오늘 몇 번째 단계인지 (첫 단계 전이면 0) */
export function dayProgress(day, current) {
  const total = day.steps.length;
  const at = current ? day.steps.indexOf(current) + 1 : 0;
  return el('div', { class: 'day-progress', 'data-test': 'progress' },
    el('span', {}, `오늘 ${at} / ${total}`),
    el('span', { class: 'day-progress-bar', 'aria-hidden': 'true' }, el('span', { style: `width: ${Math.round((at / total) * 100)}%` })));
}
