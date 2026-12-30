// 일반 여행의 홈 단계 카드 (2026-12-22 덕주가 시안 C "승차권"을 고름). 걷기 여행은 js/screen-home.js의 앞 카드를 그대로 쓴다.
// - 전철 이동(역이 "탐 → 갈아탐 → 내림"으로 온전히 있는 이동 단계)은 승차권 모양으로 그린다.
// - 나머지 단계는 앞 카드 내용 그대로에, 단계 상세로 들어가지 않아도 되게 길찾기 버튼을 붙인다.
// 카드 전체가 링크면 그 안에 길찾기 링크를 넣을 수 없어서, 내용은 .card-link(단계 상세), 버튼은 그 아래에 둔다.
import { el } from './dom.js';
import { stepTimes, dateTimeLabel, kindKey, modeKey, directionsTo, stationBadge, signRow, todoBox, arrowText } from './screen-parts.js';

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
  return el('span', { class: 'ticket-name' }, el('span', { class: `ticket-ko${ko.length >= 6 ? ' long' : ko.length === 5 ? ' mid' : ''}` }, ko), m ? ' ' : null, m ? el('span', { class: 'ticket-ja' }, m[2]) : null);
}

const end = (st) => el('div', { class: 'ticket-end' },
  el('span', { class: 'station-role' }, st.role), stationBadge(st.stops.at(-1)), stationName(st.stops.at(-1).name));

const transfer = (st) => el('div', { class: 'ticket-transfer' },
  el('span', { class: 'station-role' }, st.role),
  el('span', { class: 'station-badges' }, st.stops.map((s, i) => [i ? el('span', { class: 'station-arrow small', 'aria-hidden': 'true' }) : null, stationBadge(s)])),
  stationName(st.stops.at(-1).name));

// 역 사이 선의 색: 구간마다 타는 노선의 색을 잇는다. 한 열차가 다른 노선으로 이어져 내리는 역의 색이 다르면 끝에 붙인다.
// 색은 진행용 파일을 해석할 때 #6자리만 받았다.
export function lineColors(step) {
  const legs = step.stations.slice(0, -1).map((st) => st.stops.at(-1).color);
  return [...legs, step.stations.at(-1).stops.at(-1).color].filter((c, i, all) => c !== all[i - 1]);
}

function lineStyle(step) {
  const colors = lineColors(step);
  const stops = colors.map((c, i) => `${c} ${Math.round((i / colors.length) * 100)}% ${Math.round(((i + 1) / colors.length) * 100)}%`);
  return `--route: linear-gradient(90deg, ${stops.join(', ')}); --from: ${colors[0]}; --to: ${colors.at(-1)}`;
}

// 날짜 도장: 가운데 상어 (그림은 css/app.css). 같은 날짜가 아래 글로도 있어 읽어 주는 화면에서는 건너뛴다.
const stamp = (date) => el('div', { class: 'ticket-stamp', 'aria-hidden': 'true' },
  el('span', {}, '상어투어'), el('span', { class: 'ticket-shark' }), el('span', { class: 'ticket-stamp-date' }, `${Number(date.slice(5, 7))}.${Number(date.slice(8, 10))}`));

// 옛날 딱지표 모양 (2026-12-22 덕주가 고름): 위쪽 표와 아래쪽 표 사이에 절취선.
function ticketBody(step, label, { badge, deadlines, date }) {
  const [from, ...rest] = step.stations;
  const to = rest.pop();
  return [
    el('div', { class: 'ticket-main' },
      stamp(date),
      el('div', { class: 'ticket-head' }, el('span', { class: 'ticket-brand' }, '상어투어 승차권'), ' ', el('span', { class: 'card-label' }, [label, step.modes.join(' → ')].filter(Boolean).join(' · '))),
      el('div', { class: 'step-title' }, arrowText(step.title)),
      el('div', { class: 'ticket-route', 'data-test': 'stations' },
        end(from),
        el('div', { class: 'ticket-mid' }, el('span', { class: 'ticket-line', 'aria-hidden': 'true', style: lineStyle(step) }), rest.map(transfer)),
        end(to)),
      el('div', { class: 'ticket-when' }, el('span', { class: 'ticket-date' }, dateTimeLabel(date)), ' ', el('span', { class: 'step-time' }, stepTimes(step)), badge)),
    el('div', { class: 'ticket-stub' },
      signRow(step), // 역에서 바로 찾아야 하는 안내판을 긴 설명보다 먼저
      step.means ? el('div', { class: 'muted means' }, step.means) : null,
      todoBox(step.todo),
      deadlines),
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
 * @param opts {date: 그 단계의 날짜, current, badge, deadlines: 화면 요소들, go: 길찾기 버튼을 보일지, primary: 버튼을 강조색으로 채울지}
 */
export function tripCard(step, label, body, { date, current = false, badge = null, deadlines = [], go = true, primary = true, extra = null } = {}) {
  const ticket = isTicket(step);
  const buttons = go ? goButtons(step, primary) : [];
  // extra: 길찾기 아래에 더하는 버튼 (이동 중의 미리 보기). 길찾기가 없으면 이 버튼이 채운 버튼이 된다
  if (extra) buttons.push(extra(buttons.length > 0));
  return el('section', { class: `card step-card trip-card${ticket ? ' ticket' : ''}${current ? ' current' : ''}`, 'data-kind': kindKey(step.kind), 'data-mode': modeKey(step), 'data-test': current ? 'current' : 'next' },
    el('a', { class: 'card-link', href: `#step/${step.id}` }, ticket ? ticketBody(step, label, { badge, deadlines, date }) : body),
    ticket ? el('div', { class: 'ticket-foot' }, buttons) : buttons);
}

/** 오늘 몇 번째 단계인지 (첫 단계 전이면 0) */
export function dayProgress(day, current) {
  const total = day.steps.length;
  const at = current ? day.steps.indexOf(current) + 1 : 0;
  return {
    count: el('span', { class: 'day-count', 'data-test': 'progress' }, `오늘 ${at} / ${total}`),
    bar: el('div', { class: 'day-progress-bar', 'aria-hidden': 'true' }, el('span', { style: `width: ${Math.round((at / total) * 100)}%` })),
  };
}
