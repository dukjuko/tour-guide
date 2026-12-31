// 걷는 중의 홈 화면과 구조 요청 화면 (2026-12-22 덕주 결정). 걷기 여행 파일에서만 쓴다.
// 배터리가 먼저다: 검은 바탕, 움직임 없음. 위치는 앱이 이미 받은 한 점만 쓰고, 구조 요청을 누를 때만 한 번 새로 받는다.
import { el } from './dom.js';
import { localParts, formatMinutes } from './progress.js';
import { eleAt, climbBetween, pointAt } from './walk-track.js';
import { modeKey, todoBox, arrowText } from './screen-parts.js';
import { hasSetOff } from './walk.js';
import { leftText, walkedText, UNKNOWN_LIMIT, noLimitText, detailsBlock, darkWarning, rejectedText, etaRange, hm } from './screen-walk.js';

const NEAR_M = 200; // 봉우리·끝 지점이 이 안에 있는 단계 장소면 그 이름으로 부른다
const FLAT_M = 50; // 남은 오르막이 이보다 작으면 내리막만 남은 것으로 본다
const SVG = 'http://www.w3.org/2000/svg';
const r10 = (m) => (Math.round(m / 10) * 10).toLocaleString('en-US');
const far = (m) => (m < 1000 ? `${Math.round(m / 10) * 10}m` : `${(m / 1000).toFixed(1)}km`);

// 단계의 도착 장소 이름. 괄호 안 설명은 뺀다: "광장 (끝 지점)" → "광장"
const placeName = (step) => (step.place ?? step.title.split('→').at(-1)).replace(/\s*\(.*$/, '').trim();

/** 트랙 위 거리가 있는 이름난 장소 [{name, d}] (거리 순). "2.5km 지점"처럼 앱에서만 쓰는 이름은 뺀다. */
function landmarks(day, positions) {
  const out = [];
  for (const s of day.steps) {
    const d = positions.get(s.id);
    const name = placeName(s);
    if (d === undefined || /지점$/.test(name) || out.some((x) => x.name === name)) continue;
    out.push({ name, d });
  }
  return out.sort((a, b) => a.d - b.d);
}

/** 지금 단계가 트랙 위를 걷는 단계인지. 버스·식사 단계와 출발 전, 도착 뒤에는 전처럼 단계 카드를 보인다. */
export function onFoot(ctx) {
  const w = ctx.walk;
  const step = ctx.pos?.current;
  if (!w?.enabled || !w.route || !w.info || w.info.missing || w.info.arrived || !step) return false;
  if (!step.kind?.includes('이동') || (step.modes?.length && modeKey(step) !== 'walk')) return false;
  return (w.route.positions.get(step.id) ?? 0) > 100;
}

function highestAhead(track, at) {
  let best = { d: at, e: eleAt(track, at) };
  track.cum.forEach((d, i) => { if (d > at && track.ele[i] > best.e) best = { d, e: track.ele[i] }; });
  return best;
}

function endName(track, marks) {
  const near = marks.filter((m) => track.length - m.d <= NEAR_M).at(-1);
  return near?.name ?? '끝 지점';
}

// "봉우리까지 1.1km · 오르막 약 200m" / "끝 지점까지 내리막 · 약 440m 내려가요"
function climbLine(w, marks) {
  const { track } = w.route;
  const { at } = w.info;
  const gaps = w.info.day.walk.gaps;
  const rest = climbBetween(track, at, track.length, gaps);
  const row = (a, b) => el('div', { class: 'wh-climb', 'data-test': 'walk-climb' }, el('b', {}, a), b ? el('span', {}, b) : null);
  if (!w.info.pos) return row(`오늘 오르막 약 ${r10(rest.up)}m`, `내리막 약 ${r10(rest.down)}m`);
  if (rest.up < FLAT_M) return rest.down < FLAT_M ? row('남은 길은 높이 차이가 작아요') : row(`${endName(track, marks)}까지 내리막`, `약 ${r10(rest.down)}m 내려가요`);
  const peak = highestAhead(track, at);
  const summit = marks.filter((m) => m.d > at + 30 && Math.abs(m.d - peak.d) <= NEAR_M)
    .sort((a, b) => Math.abs(a.d - peak.d) - Math.abs(b.d - peak.d))[0];
  const up = summit ? climbBetween(track, at, Math.max(summit.d, peak.d), gaps).up : 0;
  if (summit && up >= FLAT_M) return row(`${summit.name}까지 ${far(summit.d - at)}`, `오르막 약 ${r10(up)}m`);
  return row(`남은 오르막 약 ${r10(rest.up)}m`, `내리막 약 ${r10(rest.down)}m`);
}

const svg = (tag, attrs, text) => {
  const node = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (text) node.append(text);
  return node;
};

// 고도 그림: 지나온 길은 어둡게, 남은 길은 밝게, 걷지 않는 구간은 점선으로.
const W = 372;
const H = 150;
const BASE = H - 24;
const PAD = 8;

function elevationGraph(ctx, marks) {
  const w = ctx.walk;
  const { track } = w.route;
  const { at, pos } = w.info;
  const gaps = w.info.day.walk.gaps;
  const lo = Math.min(...track.ele);
  const hi = Math.max(...track.ele);
  const span = Math.max(hi - lo, 100); // 낮은 길의 작은 오르내림이 산처럼 보이지 않게
  const x = (d) => PAD + (d / track.length) * (W - PAD * 2);
  const y = (e) => BASE - 8 - ((e - lo) / span) * (BASE - 40);
  const line = (a, b) => {
    const n = Math.max(1, Math.ceil((x(b) - x(a)) / 2));
    return Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n)
      .map((d, i) => `${i ? 'L' : 'M'}${x(d).toFixed(1)} ${y(eleAt(track, d)).toFixed(1)}`).join('');
  };
  const root = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'wh-graph', role: 'img', 'aria-label': '고도 그림', 'data-test': 'walk-graph' });
  const add = (tag, attrs, text) => root.append(svg(tag, attrs, text));
  const draw = (a, b, cls) => { if (b > a) add('path', { d: line(a, b), class: cls }); };
  if (at > 0) draw(0, at, 'past');
  let from = at;
  const ahead = (a, b) => {
    if (b <= a) return;
    add('path', { d: `${line(a, b)}L${x(b).toFixed(1)} ${BASE}L${x(a).toFixed(1)} ${BASE}Z`, class: 'fill' });
    draw(a, b, 'ahead');
  };
  for (const g of [...gaps].sort((a, b) => a.from - b.from)) {
    if (g.to <= from) continue;
    ahead(from, Math.max(from, g.from));
    draw(Math.max(from, g.from), Math.min(g.to, track.length), 'gap');
    from = g.to;
  }
  ahead(from, track.length);
  add('line', { x1: PAD, x2: W - PAD, y1: BASE, y2: BASE, class: 'base' });

  // 이름: 끝 지점과 가장 높은 곳을 먼저 놓고, 겹치지 않는 것만 더한다
  const top = highestAhead(track, 0);
  const width = (s) => [...s].reduce((n, c) => n + (/[\x20-\x7e]/.test(c) ? 8 : 15), 0);
  const placed = [];
  const place = (name, d, force = false) => {
    const half = width(name) / 2;
    const cx = Math.max(PAD + half, Math.min(W - PAD - half, x(d)));
    if (!force && (width(name) > 120 || placed.some((p) => Math.abs(p.cx - cx) < p.half + half + 10))) return;
    placed.push({ cx, half });
    add('line', { x1: x(d), x2: x(d), y1: y(eleAt(track, d)), y2: BASE, class: 'mark' });
    add('text', { x: cx.toFixed(1), y: H - 6, 'text-anchor': 'middle' }, name);
  };
  place(endName(track, marks), track.length, true);
  const summit = marks.filter((m) => Math.abs(m.d - top.d) <= NEAR_M).sort((a, b) => Math.abs(a.d - top.d) - Math.abs(b.d - top.d))[0];
  if (summit) place(summit.name, summit.d);
  for (const m of marks) if (m.d > track.length * 0.05 && placed.length < 4) place(m.name, m.d);

  const px = x(at);
  const py = y(eleAt(track, at));
  const label = !pos ? '출발' : !w.info.fresh ? localParts(pos.t, ctx.tz).time : '지금';
  add('line', { x1: px, x2: px, y1: py, y2: BASE, class: 'here' });
  add('circle', { cx: px, cy: py, r: 8, class: 'here-dot' });
  // 글자는 길이 낮은 쪽에 둔다 (오르막이면 왼쪽, 내리막이면 오른쪽). 화면 끝에서는 반대쪽
  const step = track.length / 40;
  const rising = eleAt(track, at + step) >= eleAt(track, at - step);
  const left = px > W - 60 || (rising && px > 60);
  const flat = Math.abs(y(eleAt(track, at + step)) - y(eleAt(track, at - step))) < 6 || (rising && !left); // 평평한 곳과 왼쪽 끝 오르막에서는 점 바로 위에
  if (flat) add('text', { x: Math.max(24, Math.min(W - 24, px)), y: py - 14, 'text-anchor': 'middle', class: 'here-text' }, label);
  else add('text', { x: left ? px - 13 : px + 13, y: py - 6, 'text-anchor': left ? 'end' : 'start', class: 'here-text' }, label);
  // 가장 높은 곳의 고도는 "지금" 글자·점과 겹치지 않을 때만
  const topX = Math.max(30, Math.min(W - 30, x(top.d)));
  const topY = y(top.e) - 9;
  const labelFrom = flat ? px - 26 : left ? px - 13 - 48 : px - 10;
  const labelTo = flat ? px + 26 : left ? px + 10 : px + 13 + 48;
  if (topX + 26 < labelFrom || topX - 26 > labelTo || topY < py - 34) add('text', { x: topX, y: topY, 'text-anchor': 'middle' }, `${r10(top.e)}m`);
  return root;
}

function limitBox(info, tz) {
  const l = info.fresh ? info.limit : info.limitByTime;
  const sunset = info.sun.sunset === null ? null : `해 짐 ${hm(info.sun.sunset, tz)}`;
  if (!l) return sunset ? el('p', { class: 'wh-small', 'data-test': 'walk-limit' }, `${noLimitText(info)} · ${sunset}`) : null;
  if (!info.fresh) {
    return el('div', { class: 'wh-limit unknown', 'data-test': 'walk-limit', 'data-status': 'unknown' },
      el('div', {},
        el('b', {}, `${l.time}까지 ${placeName(l.step)}`),
        el('div', { class: 'wh-small' }, [l.label, sunset].filter(Boolean).join(' · ')),
        el('div', { class: 'wh-small' }, UNKNOWN_LIMIT)));
  }
  const head = {
    ok: ['✓', `${formatMinutes(l.slackMin)} 여유`],
    tight: ['!', '빠듯해요. 빠르게 걸어야 맞춰요'],
    miss: ['!', `${info.speed.actual ? '이 속도면' : '계획 속도면'} ${formatMinutes(Math.max(1, Math.ceil((l.etaFast - l.epoch) / 60000)))} 늦어요`],
    passed: ['!', '한계 시각이 지났어요'],
  }[l.status];
  const toEnd = Math.abs(l.remaining - info.toEnd) < 50;
  return el('div', { class: `wh-limit ${l.status}`, 'data-test': 'walk-limit', 'data-status': l.status },
    el('span', { class: 'wh-mark', 'aria-hidden': 'true' }, head[0]),
    el('div', {},
      el('b', {}, head[1]),
      el('div', { class: 'wh-small' }, [`${l.time}까지 ${placeName(l.step)}`, toEnd ? null : `${far(l.remaining)} 남음`, sunset].filter(Boolean).join(' · ')),
      el('div', { class: 'wh-small' }, l.label),
      l.fallback && l.status !== 'ok' ? el('div', { class: 'wh-fallback' }, `못 맞추면: ${l.fallback}`) : null));
}

// 도착 예상: 다음 도착 한계까지, 없으면 끝 지점까지. 앞에 버스 구간이 있고 한계가 없으면 셈이 맞지 않아 적지 않는다.
function arrival(w, marks, tz) {
  const { info } = w;
  if (!info.fresh) return null;
  if (info.limit) return { name: placeName(info.limit.step), text: etaRange(info.limit.etaFast, info.limit.etaSlow, tz) };
  if (info.day.walk.gaps.some((g) => g.to > info.at)) return null;
  const fast = w.now + (info.toEnd / 1000 / info.speed.fast) * 3600000;
  return { name: endName(w.route.track, marks), text: etaRange(fast, info.sun.endSlow, tz) };
}

const isSimulated = (ctx) => ctx.inspect.enabled && ctx.inspect.location.mode !== 'real';

function fixLines(ctx) {
  const w = ctx.walk;
  const { pos } = w.info;
  const loc = ctx.location;
  const lines = [];
  if (ctx.locating) lines.push(['', '위치 확인 중…']);
  else if (!pos && loc?.error) lines.push(['warn', loc.error === 'denied' ? '위치 권한이 없어요. 폰 설정에서 허용하면 남은 거리를 알려 드려요.' : '위치를 받지 못했어요. 받으면 남은 거리를 알려 드려요.']);
  else if (!pos) lines.push(['warn', '오늘 위치 기록이 없어요. 위치를 받으면 남은 거리를 알려 드려요.']);
  else if (!w.info.fresh) lines.push(['warn', `${localParts(pos.t, ctx.tz).time} 위치로 계산했어요. 위치를 새로 받아 주세요.`]);
  else lines.push(['', `위치 ${localParts(pos.t, ctx.tz).time}에 받음${w.info.last?.ok && loc?.accuracy ? ` · 오차 ${Math.round(loc.accuracy)}m` : ''}`]);
  if (!ctx.locating && pos && loc?.error) lines.push(['warn', loc.error === 'denied' ? '위치 권한이 없어요. 폰 설정에서 허용해 주세요.' : '새 위치를 받지 못했어요.']);
  const rejected = rejectedText(w.info.last);
  if (rejected) lines.push(['warn', rejected]);
  if (isSimulated(ctx)) lines.push(['warn', '점검 모드 흉내 위치예요.']);
  return el('div', { class: 'wh-small wh-fix', 'data-test': 'location-status' }, lines.map(([cls, t]) => el('div', { class: cls || null }, t)));
}

export const rescueButton = (ctx) => (ctx.walk?.enabled
  ? el('button', { type: 'button', class: 'wh-rescue', 'data-test': 'rescue-open', onclick: ctx.actions.openRescue }, '구조 요청')
  : null);

// 다시 그려도 펼친 메모가 접히지 않게 앱을 연 동안 기억한다
let notesOpen = false;

/** 걷는 중의 홈. parts: 홈 화면이 만든 조각 {deadlines, slack, nextArrived, next, tomorrow} */
export function walkHome(ctx, parts) {
  const w = ctx.walk;
  const { info, route } = w;
  const { day, current } = ctx.pos;
  const marks = landmarks(day, route.positions);
  const eta = arrival(w, marks, ctx.tz);
  const left = route.positions.get(current.id) - info.at;
  const progress = ctx.judged.judgement === 'arrived' ? '도착했어요' : !info.fresh ? null : left > 50 ? `${far(left)} 남음` : left > -50 ? '거의 다 왔어요' : null;
  const notes = day.notes;
  const walked = walkedText(info, ctx.tz);
  return el('section', { class: 'walk-home', 'data-test': 'walk-home' },
    el('div', { class: 'wh-top' },
      el('div', {}, el('div', { class: 'wh-small' }, !info.pos ? '오늘 걷는 거리' : info.fresh ? '남은 거리' : `남은 거리 (${localParts(info.pos.t, ctx.tz).time} 위치)`),
        el('div', { class: `wh-dist${info.toEnd >= 9950 ? ' long' : ''}`, 'data-test': 'walk-distance' }, leftText(info).replace('km', ''), el('span', {}, 'km'))),
      eta ? el('div', { class: 'wh-eta', 'data-test': 'walk-eta' }, el('div', { class: 'wh-small' }, `${eta.name} 도착 예상`), el('b', {}, eta.text)) : null),
    limitBox(info, ctx.tz),
    darkWarning(info, ctx.tz),
    route.track.ele
      ? [climbLine(w, marks), elevationGraph(ctx, marks)]
      : route.beforeEle ? el('p', { class: 'wh-small', 'data-test': 'walk-no-ele' }, '설정에서 GPX를 다시 받으면 고도 그림이 나와요.') : null,
    // 구조 요청은 화면을 내리지 않아도 보이게 단계보다 위에 둔다
    fixLines(ctx),
    el('div', { class: 'wh-buttons' },
      isSimulated(ctx) ? null : el('button', { type: 'button', 'data-test': 'refresh-location', onclick: ctx.actions.refreshLocation, disabled: ctx.locating }, '위치 새로 고침'),
      rescueButton(ctx)),
    el('a', { class: 'wh-step', href: `#step/${current.id}`, 'data-test': 'current' },
      el('div', { class: 'wh-small' }, ['지금 구간', progress].filter(Boolean).join(' · ')),
      el('b', {}, `${arrowText(current.title)}\u00a0›`),
      todoBox(current.todo),
      hasSetOff(day, current, route.positions, info) ? null : parts.deadlines),
    parts.slack,
    parts.nextArrived,
    parts.next,
    el('div', { class: 'card wh-more' }, walked ? el('div', { class: 'muted', 'data-test': 'walk-walked' }, walked) : null,
      detailsBlock(ctx, info, ctx.tz, route.track.ele ? '오르막과 내리막은 GPX의 고도로 계산해요. 작은 오르내림은 빠져 실제보다 적을 수 있어요.' : null),
      notes.length ? el('details', { class: 'walk-details', 'data-test': 'walk-notes', open: notesOpen, ontoggle: (ev) => { notesOpen = ev.target.open; } },
        el('summary', { class: 'muted small' }, `오늘 메모 ${notes.length}개`), el('ul', { class: 'notes' }, notes.map((n) => el('li', {}, n)))) : null),
    parts.tomorrow);
}

// 구조 요청 화면에 쓸 위치: 방금 받은 위치, 없으면 앱을 연 동안 마지막으로 받은 위치, 그것도 없으면 오늘 기록의 트랙 위 지점
function rescueLocation(ctx) {
  const w = ctx.walk;
  const now = ctx.location?.lat !== undefined ? ctx.location : ctx.lastLocation;
  if (now) return { ...now, at: now.at ?? null, fresh: now === ctx.location && !ctx.locationStale };
  const pos = w.info?.pos;
  if (pos && w.route) return { ...pointAt(w.route.track, pos.d), accuracy: null, at: pos.t, fresh: false };
  return null;
}

// 119가 구조 번호인 곳(한국·일본)에서만 전화 버튼을 둔다
const RESCUE_119 = ['Asia/Seoul', 'Asia/Tokyo'];

function whereLines(ctx, loc) {
  const { route, info } = ctx.walk;
  const lines = ctx.pos.day ? [['걷는 길', arrowText(ctx.pos.day.title)]] : [];
  if (!route) return lines;
  const p = ctx.walk.whereIs(loc);
  if (!p?.ok) {
    lines.push(['지금', p?.off ? `계획한 길에서 약 ${far(p.off)} 떨어진 곳` : '계획한 길에서 멀리 떨어진 곳']);
    return lines;
  }
  const marks = landmarks(info.day, route.positions);
  const here = marks.find((m) => Math.abs(m.d - p.d) <= 50);
  if (here && p.off <= 50) lines.push(['지금', `${here.name} 근처`]);
  const before = marks.filter((m) => m !== here && m.d <= p.d).at(-1);
  const after = marks.find((m) => m !== here && m.d > p.d);
  if (before) lines.push(['지나온 곳', `${before.name}에서 약 ${far(p.d - before.d)}`]);
  if (after) lines.push(['다음 곳', `${after.name}까지 약 ${far(after.d - p.d)}`]);
  if (p.off > 50) lines.push(['길에서', `약 ${far(p.off)} 떨어져 있어요`]);
  const e = eleAt(route.track, p.d);
  if (e !== null && p.off <= 50) lines.push(['고도', `약 ${r10(e)}m (GPX 값)`]);
  return lines;
}

export function rescueScreen(ctx) {
  const loc = rescueLocation(ctx);
  const coords = loc ? `${loc.lat.toFixed(5)}, ${loc.lng.toFixed(5)}` : null;
  const status = [];
  if (ctx.locating) status.push(['', loc ? '새 위치 확인 중… 아래는 앞서 받은 위치예요.' : '위치 확인 중…']);
  else if (ctx.location?.error) status.push(['warn', ctx.location.error === 'denied' ? '위치 권한이 없어요. 폰 설정에서 허용해 주세요.' : `새 위치를 받지 못했어요.${loc ? ' 아래는 앞서 받은 위치예요.' : ' 하늘이 트인 곳에서 다시 받아 주세요.'}`]);
  if (loc) {
    const at = loc.at ? localParts(loc.at, ctx.tz).time : null;
    status.push([loc.fresh ? 'wh-good' : 'warn', [loc.accuracy !== null ? `오차 ${Math.round(loc.accuracy)}m` : '계획한 길 위의 지점', at ? `${at}에 받음` : null].filter(Boolean).join(' · ')]);
  }
  const lines = loc ? whereLines(ctx, loc) : [];
  return el('section', { class: 'walk-home rescue', 'data-test': 'rescue' },
    el('a', { class: 'back', href: '#home' }, '홈으로'),
    isSimulated(ctx) ? el('p', { class: 'error', 'data-test': 'rescue-simulated' }, '점검 모드의 흉내 위치예요. 실제 신고에 쓰지 마세요. 설정에서 점검 모드를 끄세요.') : null,
    RESCUE_119.includes(ctx.tz)
      ? el('a', { class: 'wh-call', href: 'tel:119', 'data-test': 'rescue-call' }, '119 전화하기')
      : el('p', {}, '이 나라의 긴급 번호로 전화하세요.'),
    el('div', { class: 'wh-loc' },
      el('div', { class: 'wh-small' }, '내 위치 (위도, 경도)'),
      loc ? el('div', { class: 'wh-coords', 'data-test': 'rescue-coords' }, el('div', {}, loc.lat.toFixed(5)), el('div', {}, loc.lng.toFixed(5))) : null,
      el('div', { 'data-test': 'rescue-status' }, status.map(([cls, t]) => el('div', { class: cls || null }, t)))),
    lines.length ? el('div', { class: 'wh-say', 'data-test': 'rescue-say' },
      el('div', { class: 'wh-small' }, '이렇게 말하세요'),
      lines.map(([k, v]) => el('div', { class: 'wh-say-row' }, el('span', {}, k), el('b', {}, v)))) : null,
    el('div', { class: 'wh-buttons' },
      coords ? el('button', { type: 'button', 'data-test': 'rescue-copy', onclick: async (ev) => {
        const button = ev.currentTarget;
        try {
          await navigator.clipboard.writeText(coords);
          button.textContent = '복사했어요';
        } catch {
          button.textContent = '복사하지 못했어요';
        }
      } }, '좌표 복사') : null,
      isSimulated(ctx) ? null : el('button', { type: 'button', 'data-test': 'rescue-refresh', onclick: ctx.actions.refreshLocation, disabled: ctx.locating }, '위치 다시 받기')),
    ctx.tz === 'Asia/Seoul' ? el('p', { class: 'wh-small' }, '가까이에 국가지점번호판이 있으면 그 번호도 알려 주세요.') : null);
}
