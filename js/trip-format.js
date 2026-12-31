// 진행용 파일(docs/format.md) 해석. 형식을 읽는 코드는 이 파일 한곳에 모은다.
// 브라우저와 Node(시험) 양쪽에서 그대로 쓰는 ES 모듈이다. 화면 코드는 parseTrip 결과만 쓴다.

export const FORMAT_VERSION = 'tour-guide 진행용 파일 v0';

const STEP_KINDS = ['체류', '이동', '식사', '이동 + 체류'];
const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

// 단계 키. list: 하위 목록을 받는 키, multi: 여러 줄 가능
const STEP_KEYS = {
  '종류': {}, '시각': {}, '마감': { multi: true }, '고정': {},
  '장소': {}, '장소 후보': { list: true }, '수단': {}, '경유': {},
  '출발 장소': {}, '도착 장소': {}, '좌표': { multi: true }, '도착 좌표': {},
  '도착 반경': {}, '체류 범위': {}, '길찾기': { multi: true }, '구글맵 검색': { multi: true }, '구글맵 장소': { multi: true }, '할 일': {}, '도착 시각': {},
  '가이드': { list: true }, '확인 필요': { list: true }, '사진': { multi: true }, '역': { multi: true },
  '개찰구': { multi: true }, '출구': { multi: true }, '탈것': {},
  '식단': {}, '간식': { multi: true }, '식당 예약': {}, '한마디': {}, '도장': {}, '이야기': { list: true },
};

// 걷기 모드 키 (2026-12-16 덕주 결정, docs/format.md "걷기 여행"). 머리말에 "모드: 걷기"가 있을 때만 읽는다.
// 일반 여행 파일에서는 이 키들이 지금처럼 날짜 메모(날짜 목록)나 건너뛴 줄(단계)이 된다.
const MODES = ['일반', '걷기'];
const WALK_DAY_KEYS = ['GPX', '걷는 속도', '걷지 않는 구간'];
const WALK_STEP_KEYS = { '도착 한계': {}, '못 맞추면': {}, '트랙 거리': {} };
const RE_SPEED = /^(\d+(?:\.\d+)?)(?:\s*~\s*(\d+(?:\.\d+)?))?\s*km\/h$/;
const RE_GAP = /^(\d+(?:\.\d+)?)\s*km\s*~\s*(\d+(?:\.\d+)?)\s*km(?:\s*\((.+)\))?$/;
const RE_KM = /^(\d+(?:\.\d+)?)\s*km$/;

// 역 번호 (2026-12-15): "- 역 (탐): JY07 #9acd32 닛포리 (日暮里)". 갈아탐은 "JY05 #9acd32 우에노 → G16 #ff9500 우에노"
// (내리는 노선 → 타는 노선). 두 노선이 같은 번호·색이면 하나만 적어도 된다.
const STATION_ROLES = ['탐', '갈아탐', '내림'];
const RE_STATION = /^([A-Z]{1,3})(\d{2}) (#[0-9a-fA-F]{6}) (.+)$/;

// 개찰구·출구 안내판 (2026-12-16): "- 개찰구 (나감): JR 南改札 | JR 남쪽 개찰구", "- 출구: 東口 | 동쪽 출구".
// | 앞은 역 안내판에 적힌 글자 그대로(필수), 뒤는 한국어 설명(선택). 파일에 적힌 순서대로 보여준다.
const GATE_ROLES = ['들어감', '나감', '갈아탐'];

// 탈것 (2026-12-16 덕주 요청: 일정 탭 아이콘이 모든 이동 단계에서 전철이었다). "- 탈것: 걷기, 전철"처럼 타는 순서대로.
// 앱은 첫 값으로 단계 아이콘을 그리고, 둘 이상이면 "걷기 → 전철"로 적는다. 없으면 이동 단계는 지금처럼 전철 아이콘.
export const MODES_OF_TRAVEL = ['걷기', '전철', '버스', '배', '로프웨이', '케이블카', '비행기', '자동차', '택시'];

// 식단표 (2026-12-24 덕주 결정): "- 식단: 라멘 | 라멘 | 가게 이름", "- 식단 (점심): 김밥 | 김밥", "- 간식: 멜론빵 | 과자",
// "- 식당 예약: 전 (3/1경)" 또는 "- 식당 예약: 완료". 식단 줄이 없는 식사 단계도 제목으로 식단표에 나온다 (js/meals.js).
const MEAL_SLOTS = ['아침', '점심', '저녁', '야식'];
export const MEAL_PICTURES = ['라멘', '소바', '고기', '전골', '주먹밥', '장어', '꼬치', '양식', '백반', '국밥', '밀면', '라면', '치킨', '김밥', '달걀', '크레페', '초밥', '과자', '기내식'];

// 상어의 한마디와 도장판 (2026-12-24 덕주 결정, 일반 여행만 보여준다): "- 한마디: 해적선이다! | 선장", "- 도장: 물 위 도리이 | 도리이"
export const SHARK_FACES = ['웃음', '신남', '졸림', '냠냠', '선장', '기관사', '파일럿', '기모노',
  '윙크', '놀람', '식은땀', '감동', '지침', '모른 척', '요리사', '라멘집', '록스타', '사진사', '도사', '쇼핑', '닌자', '가이드'];
export const STAMP_PICTURES = ['비행기', '등롱', '고양이', '강아지', '도리이', '배', '화산', '로프웨이', '온천', '나무', '가게', '기타', '전망대', '상어'];

const RE_TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;
const RE_DAY = /^# (\d+)일차 · (\d{4}-\d{2}-\d{2}) \((.)\) (.+)$/;
const RE_STEP = /^## (?:(\d{1,2}:\d{2}) )?(.+)$/;
const RE_ITEM = /^- ([^:]+?)(?: \(([^)]*)\))?:(?: (.*))?$/;
const RE_SUB = /^( {2,}|\t+)- (.*)$/;
const RE_ARRIVE = /^(\d{1,2}:\d{2})(경)?(?:\s*\((.+)\))?$/;
const RE_COORD = /^(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)(?:\s*\((.+)\))?$/;
const RE_METERS = /^(?:반경 )?(\d+(?:\.\d+)?)\s*m$/;

/**
 * 진행용 파일 글을 해석한다.
 * @returns {{meta, common, lodging, bookings, days, errors: {line:number, message:string}[], warnings: {line:number, message:string}[]}}
 * errors가 비어 있지 않으면 화면은 결과를 쓰지 말고 오류만 보여준다.
 * warnings는 건너뛰고 읽은 줄이다 (단계의 모르는 키, 2026-12-16). 결과는 쓰고, 불러올 때 경고로 보여준다.
 */
export function parseTrip(text) {
  const lines = String(text).replace(/^﻿/, '').split(/\r?\n/);
  const errors = [];
  const warnings = [];
  const err = (line, message) => errors.push({ line, message });
  const warn = (line, message) => warnings.push({ line, message });
  const trip = { meta: {}, common: [], lodging: [], bookings: [], days: [], errors, warnings };

  let i = parseFrontMatter(lines, trip, err);
  const walking = trip.meta['모드'] === '걷기';
  let section = null; // 'common' | 'day'
  let commonPart = null;
  let day = null;
  let step = null;
  let listTarget = null; // 하위 목록을 받을 배열

  for (; i < lines.length; i++) {
    const n = i + 1;
    const raw = lines[i];
    const line = raw.trimEnd();
    if (line.trim() === '') continue;

    if (line.startsWith('# ')) {
      if (step) finishStep(step, err);
      step = null;
      listTarget = null;
      commonPart = null;
      if (line === '# 여행 공통 정보') {
        if (section === 'common' || trip.days.length) err(n, '"# 여행 공통 정보"는 날짜보다 앞에 한 번만 둡니다.');
        section = 'common';
        continue;
      }
      const m = line.match(RE_DAY);
      if (!m) {
        err(n, '날짜 제목 형식이 아닙니다. 예: "# 1일차 · 2030-01-01 (화) 제목"');
        section = null;
        day = null;
        continue;
      }
      day = makeDay(m, n, trip, err);
      trip.days.push(day);
      section = 'day';
      continue;
    }

    if (line.startsWith('## ')) {
      if (step) finishStep(step, err);
      step = null;
      listTarget = null;
      if (section === 'common') {
        commonPart = { title: line.slice(3).trim(), line: n, items: [] };
        trip.common.push(commonPart);
      } else if (section === 'day') {
        step = makeStep(line, n, day, err);
        day.steps.push(step);
      } else {
        err(n, '소제목(##)이 공통 정보나 날짜 제목 아래에 있지 않습니다.');
      }
      continue;
    }

    const sub = line.match(RE_SUB);
    if (sub) {
      if (listTarget) listTarget.push(sub[2].trim());
      else if (commonPart && commonPart.items.length) commonPart.items[commonPart.items.length - 1].sub.push(sub[2].trim());
      else err(n, '하위 목록이 들어갈 항목(가이드, 확인 필요, 장소 후보 등) 아래에 있지 않습니다.');
      continue;
    }

    if (!line.startsWith('- ')) {
      err(n, '"- 키: 값" 목록 형식이 아닙니다.');
      continue;
    }
    listTarget = null;

    if (section === 'common') {
      if (!commonPart) { err(n, '공통 정보 항목이 "## 소제목" 아래에 있지 않습니다.'); continue; }
      commonPart.items.push({ text: line.slice(2).trim(), line: n, sub: [] });
      if (commonPart.title === '숙소') readLodging(line, n, trip, err);
      if (commonPart.title === '예약 일정') readBooking(line, n, trip, err);
      continue;
    }
    if (section !== 'day') { err(n, '목록이 공통 정보나 날짜 제목 아래에 있지 않습니다.'); continue; }

    if (!step) {
      readDayItem(line, n, day, walking, err);
      continue;
    }
    listTarget = readStepItem(line, n, step, err, warn, walking);
  }
  if (step) finishStep(step, err);

  checkTrip(trip, lines.length, err);
  if (walking) checkWalk(trip, err);
  errors.sort((a, b) => a.line - b.line);
  warnings.sort((a, b) => a.line - b.line);
  return trip;
}

function parseFrontMatter(lines, trip, err) {
  let i = 0;
  while (i < lines.length && lines[i].trim() === '') i++;
  if (lines[i]?.trim() !== '---') {
    err(i + 1, '맨 위에 "---"로 감싼 머리말이 없습니다.');
    return i;
  }
  const start = i;
  for (i++; i < lines.length && lines[i].trim() !== '---'; i++) {
    const m = lines[i].match(/^([^:]+):\s*(.*)$/);
    if (m) trip.meta[m[1].trim()] = m[2].trim();
    else if (lines[i].trim()) err(i + 1, '머리말 줄은 "키: 값" 형식이어야 합니다.');
  }
  if (i >= lines.length) {
    err(start + 1, '머리말을 닫는 "---"가 없습니다.');
    return i;
  }
  if (trip.meta['형식'] !== FORMAT_VERSION) {
    err(start + 2, `형식이 "${FORMAT_VERSION}"이 아닙니다. 지금 값: "${trip.meta['형식'] ?? '없음'}"`);
  }
  if (trip.meta['모드'] !== undefined && !MODES.includes(trip.meta['모드'])) {
    err(start + 1, `모드는 ${MODES.map((m) => `"${m}"`).join(' 또는 ')}입니다. 지금 값: "${trip.meta['모드']}"`);
  }
  for (const key of ['여행', '가공', '시간대']) {
    if (!trip.meta[key]) err(start + 1, `머리말에 "${key}"가 없습니다.`);
  }
  if (trip.meta['시간대']) {
    try {
      new Intl.DateTimeFormat('en', { timeZone: trip.meta['시간대'] });
    } catch {
      err(start + 1, `시간대 "${trip.meta['시간대']}"를 알 수 없습니다. 예: Asia/Tokyo`);
    }
  }
  return i + 1;
}

function makeDay(m, n, trip, err) {
  const [, num, date, weekday, title] = m;
  const day = { number: Number(num), date, weekday, title: title.trim(), line: n, summary: null, options: [], notes: [], steps: [] };
  const d = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== date) {
    err(n, `날짜 "${date}"가 올바른 날짜가 아닙니다.`);
  } else if (WEEKDAYS[d.getUTCDay()] !== weekday) {
    err(n, `${date}은 ${WEEKDAYS[d.getUTCDay()]}요일인데 "(${weekday})"로 적혀 있습니다.`);
  }
  const prev = trip.days[trip.days.length - 1];
  if (prev) {
    if (day.number !== prev.number + 1) err(n, `${prev.number}일차 다음이 ${day.number}일차입니다.`);
    if (date <= prev.date) err(n, `날짜가 앞 날짜(${prev.date})보다 뒤가 아닙니다.`);
  }
  return day;
}

function readDayItem(line, n, day, walking, err) {
  const m = line.match(RE_ITEM);
  if (walking && m && !m[2] && WALK_DAY_KEYS.includes(m[1])) { readWalkDayItem(m[1], (m[3] ?? '').trim(), n, day, err); return; }
  if (m && m[1] === '요약' && !m[2]) { day.summary = (m[3] ?? '').trim(); return; }
  if (m && m[1] === '선택안') { day.options.push({ label: m[2] ?? '', text: (m[3] ?? '').trim(), line: n }); return; }
  day.notes.push(line.slice(2).trim());
}

// 걷기 여행의 날짜 키: GPX(파일 이름), 걷는 속도(계획), 걷지 않는 구간(트랙 위 거리, 여러 줄)
function readWalkDayItem(key, value, n, day, err) {
  day.walk ??= { gpx: null, speed: null, gaps: [], line: n };
  if (key === 'GPX') {
    if (day.walk.gpx) err(n, '"GPX"가 한 날짜에 두 번 있습니다.');
    else if (!/\.gpx$/i.test(value) || /[\\/]/.test(value)) err(n, 'GPX에는 설정에서 불러올 GPX 파일 이름(".gpx"로 끝남)을 적습니다.');
    else day.walk.gpx = value;
  } else if (key === '걷는 속도') {
    const s = value.match(RE_SPEED);
    const slow = s && Number(s[1]);
    const fast = s && Number(s[2] ?? s[1]);
    if (day.walk.speed) err(n, '"걷는 속도"가 한 날짜에 두 번 있습니다.');
    else if (!s || !(slow > 0) || fast < slow) err(n, '걷는 속도는 "3.3~3.6 km/h"처럼 느린 값~빠른 값으로 적습니다.');
    else day.walk.speed = { slow, fast };
  } else {
    const g = value.match(RE_GAP);
    if (!g || Number(g[2]) <= Number(g[1])) err(n, '걷지 않는 구간은 "12.0km~15.5km (버스)"처럼 트랙 위 거리로 적습니다.');
    else day.walk.gaps.push({ from: Number(g[1]) * 1000, to: Number(g[2]) * 1000, label: g[3]?.trim() ?? null });
  }
}

function checkWalk(trip, err) {
  for (const day of trip.days) {
    const w = day.walk;
    if (w && !w.gpx) err(w.line, `${day.number}일차에 "걷는 속도"나 "걷지 않는 구간"이 있는데 "GPX"가 없습니다.`);
    if (w?.gpx && !w.speed) err(w.line, `${day.number}일차에 "GPX"가 있는데 "걷는 속도"가 없습니다.`);
    for (const s of day.steps) {
      if (s.walk && !w?.gpx) err(s.line, `"${s.title}" 단계에 걷기 키가 있는데 ${day.number}일차에 "GPX"가 없습니다.`);
      if (s.walk?.fallback && !s.walk.limit) err(s.line, `"${s.title}" 단계에 "못 맞추면"이 있는데 "도착 한계"가 없습니다.`);
    }
  }
}

function makeStep(line, n, day, err) {
  const m = line.match(RE_STEP);
  let time = m[1] ?? null;
  if (time) {
    if (time.length === 4) time = '0' + time;
    if (!RE_TIME.test(time)) { err(n, `시각 "${m[1]}"이 HH:MM 형식이 아닙니다.`); time = null; }
  }
  return {
    id: `${day.number}-${day.steps.length + 1}`,
    day: day.number, date: day.date, line: n, time, arrive: null, title: m[2].trim(),
    kind: null, timing: null, deadlines: [], fixed: null,
    place: null, placeCandidates: [], means: null, via: null, from: null, to: null,
    coords: [], judgeCoord: null, arrivalRadius: null, stayRange: null,
    directions: [], mapSearches: [], mapPlaces: [], stations: [], signs: [], modes: [], todo: null, meal: null, snacks: [], reservation: null, sharkLine: null, stamp: null, story: [], guide: [], checks: [], photos: [], photoNote: null,
    seen: {},
  };
}

// 단계 항목 한 줄을 읽는다. 하위 목록을 받을 배열을 돌려준다.
function readStepItem(line, n, step, err, warn, walking = false) {
  const m = line.match(RE_ITEM);
  if (!m) { err(n, '"- 키: 값" 형식이 아닙니다.'); return null; }
  const key = m[1].trim();
  const label = m[2] ?? null;
  const value = (m[3] ?? '').trim();
  const spec = STEP_KEYS[key] ?? (walking ? WALK_STEP_KEYS[key] : undefined);
  // 모르는 키는 그 줄(과 밑의 하위 목록)만 건너뛰고 경고한다 (2026-12-16). 새 키를 쓴 진행용 파일도
  // 그 키를 읽는 앱이 배포되기 전에 불러올 수 있게 하려는 것이다. 오타("할일")도 경고로 보이므로 불러온 뒤 확인한다.
  if (!spec) { warn(n, `알 수 없는 키 "${key}"입니다. 이 줄은 건너뛰고 불러왔습니다 (앱이 아직 모르는 키이거나 키 이름이 틀림, format.md의 표).`); return []; }
  if (step.seen[key] && !spec.multi && !spec.list) err(n, `"${key}"가 한 단계에 두 번 있습니다.`);
  step.seen[key] = n;

  switch (key) {
    case '종류':
      if (!STEP_KINDS.includes(value)) err(n, `종류는 ${STEP_KINDS.map((k) => `"${k}"`).join(', ')} 중 하나여야 합니다.`);
      step.kind = value;
      break;
    case '시각':
      if (value.startsWith('정확')) step.timing = { exact: true, text: value };
      else if (value.startsWith('대략')) step.timing = { exact: false, text: value };
      else err(n, '시각은 "정확" 또는 "대략"으로 시작해야 합니다.');
      break;
    // 이동 단계가 끝나는 시각 (2026-12-29 덕주 결정): "- 도착 시각: 11:30", 어림이면 "11:30경". 단계 시각 옆에 "10:00 → 11:30"로 보인다
    case '도착 시각': {
      const a = value.match(RE_ARRIVE);
      const t = a && (a[1].length === 4 ? '0' + a[1] : a[1]);
      if (!a || !RE_TIME.test(t)) err(n, '도착 시각은 "HH:MM" 또는 "HH:MM경"으로 적습니다.');
      else step.arrive = { time: t, about: Boolean(a[2]) };
      break;
    }
    case '마감': {
      const d = value.match(/^(\d{1,2}:\d{2})\s*\((.+)\)$/);
      const t = d && (d[1].length === 4 ? '0' + d[1] : d[1]);
      if (!d || !RE_TIME.test(t)) err(n, '마감은 "HH:MM (무엇이 닫히는지)" 형식이어야 합니다.');
      else step.deadlines.push({ time: t, label: d[2].trim() });
      break;
    }
    case '고정':
      if (!value.startsWith('예')) err(n, '고정은 "예 (이유)"로 적습니다. 고정이 아니면 줄을 빼세요.');
      else step.fixed = { reason: (value.match(/\((.+)\)/) ?? [])[1] ?? '' };
      break;
    case '장소': step.place = value; break;
    case '수단': step.means = value; break;
    case '경유': step.via = value; break;
    case '출발 장소': step.from = value; break;
    case '도착 장소': step.to = value; break;
    case '할 일': step.todo = value; break;
    case '좌표':
    case '도착 좌표': {
      const c = parseCoord(value);
      if (!c) { err(n, '좌표는 "위도, 경도 (출처)" 형식이어야 합니다.'); break; }
      let judge = false;
      let name = label;
      if (key === '도착 좌표' || label === null) judge = true;
      else if (label.startsWith('도착 판정:')) { judge = true; name = label.slice('도착 판정:'.length).trim(); }
      step.coords.push({ ...c, name, judge, line: n });
      break;
    }
    case '도착 반경':
    case '체류 범위': {
      // 체류 범위는 "하라주쿠역에서 본전까지 반경 700m (참도가 길어요)"처럼 설명을 붙일 수 있다. "반경 Nm"이 한 번만 있어야 한다.
      const found = key === '체류 범위' ? [...value.matchAll(/반경 (\d+(?:\.\d+)?)\s*m/g)] : [];
      const r = value.match(RE_METERS) ?? (found.length === 1 ? found[0] : null);
      if (!r) { err(n, key === '도착 반경' ? '도착 반경은 "80m"처럼 미터로 적습니다.' : '체류 범위는 "반경 500m"처럼 미터로 적습니다.'); break; }
      step[key === '도착 반경' ? 'arrivalRadius' : 'stayRange'] = Number(r[1]);
      break;
    }
    case '길찾기':
      if (!/^https:\/\/\S+$/.test(value)) err(n, '길찾기는 https로 시작하는 주소 하나여야 합니다.');
      else step.directions.push({ url: value, label });
      break;
    case '구글맵 검색':
      // 구글맵에서 그 장소의 사진·리뷰를 열어 보는 검색어. 주소(URL)가 아니라 검색어를 적는다.
      if (!value) err(n, '구글맵 검색에는 검색어를 적어야 합니다.');
      else if (/^https?:/.test(value)) err(n, '구글맵 검색에는 주소(URL)가 아니라 검색어를 적습니다. 예: 見本そば 上野');
      else step.mapSearches.push({ query: value, label });
      break;
    case '구글맵 장소':
      // 구글맵 장소 번호(CID, 숫자). 사진이 없는 단계에서 이 번호로 구글맵 장소 화면(맨 위에 사진)을 바로 연다 (2026-12-16).
      // 검색어 링크는 같은 이름 가게가 여럿이면 목록이 열려 사진이 바로 안 보여서 더했다.
      if (!/^\d{1,20}$/.test(value)) err(n, '구글맵 장소에는 장소 번호(숫자만)를 적습니다. 예: 1234567890123456789');
      else step.mapPlaces.push({ cid: value, label });
      break;
    case '사진': readPhoto(value, n, step, err); break;
    case '도착 한계': {
      const d = value.match(/^(\d{1,2}:\d{2})\s*\((.+)\)$/);
      const t = d && (d[1].length === 4 ? '0' + d[1] : d[1]);
      if (!d || !RE_TIME.test(t)) err(n, '도착 한계는 "HH:MM (이 시각에 맞춰야 하는 것)" 형식이어야 합니다.');
      else (step.walk ??= {}).limit = { time: t, label: d[2].trim() };
      break;
    }
    case '못 맞추면':
      if (!value) err(n, '못 맞추면에는 도착 한계를 못 맞출 때 할 일을 적습니다.');
      else (step.walk ??= {}).fallback = value;
      break;
    case '트랙 거리': {
      const k = value.match(RE_KM);
      if (!k) err(n, '트랙 거리는 "12.5km"처럼 GPX 출발점부터의 거리로 적습니다.');
      else (step.walk ??= {}).trackKm = Number(k[1]);
      break;
    }
    case '역': {
      if (!STATION_ROLES.includes(label)) { err(n, '역은 "- 역 (탐):", "- 역 (갈아탐):", "- 역 (내림):" 중 하나로 적습니다.'); break; }
      const parts = value.split('→').map((s) => s.trim());
      const stops = parts.map((p) => p.match(RE_STATION));
      if ((label === '갈아탐' ? parts.length > 2 : parts.length !== 1) || stops.some((s) => !s)) {
        err(n, label === '갈아탐'
          ? '갈아탐은 "JY05 #9acd32 우에노 → G16 #ff9500 우에노"처럼 내리는 노선과 타는 노선을 →로 잇습니다 (→는 한 번).'
          : '역은 "JY07 #9acd32 닛포리 (日暮里)"처럼 "노선 기호와 두 자리 번호, 색(#6자리), 역 이름"으로 적습니다.');
        break;
      }
      step.stations.push({ role: label, stops: stops.map((s) => ({ line: s[1], number: s[2], color: s[3].toLowerCase(), name: s[4].trim() })) });
      break;
    }
    case '개찰구':
    case '출구': {
      if (key === '개찰구' && !GATE_ROLES.includes(label)) { err(n, '개찰구는 "- 개찰구 (들어감):", "- 개찰구 (나감):", "- 개찰구 (갈아탐):" 중 하나로 적습니다.'); break; }
      if (key === '출구' && label !== null) { err(n, '출구는 괄호 없이 "- 출구: 東口 | 동쪽 출구"로 적습니다.'); break; }
      const parts = value.split('|').map((x) => x.trim());
      if (parts.length > 2 || !parts[0] || (parts.length === 2 && !parts[1])) {
        err(n, `${key}는 "${key === '출구' ? '東口 | 동쪽 출구' : 'JR 南改札 | JR 남쪽 개찰구'}"처럼 안내판 글자 그대로 적고, 한국어 설명은 | 뒤에 붙입니다 (|는 한 번).`);
        break;
      }
      step.signs.push({ kind: key, role: key === '출구' ? '출구' : label, text: parts[0], note: parts[1] ?? null });
      break;
    }
    case '탈것': {
      const modes = value.split(',').map((x) => x.trim());
      if (!value || modes.some((x) => !MODES_OF_TRAVEL.includes(x))) {
        err(n, `탈것은 ${MODES_OF_TRAVEL.join(', ')} 중에서 타는 순서대로 쉼표로 적습니다. 예: "걷기, 전철"`);
        break;
      }
      step.modes = modes;
      break;
    }
    case '식단':
    case '간식': {
      const parts = value.split('|').map((x) => x.trim());
      const max = key === '식단' ? 3 : 2;
      if (parts.length > max || parts.some((x) => !x)) {
        err(n, key === '식단' ? '식단은 "라멘 | 라멘 | 가게 이름"처럼 음식, 그림 이름, 가게 순서로 적습니다 (뒤의 둘은 빼도 됩니다).' : '간식은 "멜론빵 | 과자"처럼 음식과 그림 이름으로 적습니다 (그림 이름은 빼도 됩니다).');
        break;
      }
      if (label !== null && (key === '간식' || !MEAL_SLOTS.includes(label))) {
        err(n, key === '간식' ? '간식은 괄호 없이 "- 간식: 멜론빵"으로 적습니다.' : `식단의 괄호에는 ${MEAL_SLOTS.join(', ')} 중 하나를 적습니다.`);
        break;
      }
      const picture = parts[1] ?? null;
      if (picture && !MEAL_PICTURES.includes(picture)) warn(n, `그림 "${picture}"를 앱이 몰라 ${key === '간식' ? '과자' : '빈 접시'} 그림으로 보여줍니다 (format.md의 그림 이름).`);
      if (key === '간식') step.snacks.push({ name: parts[0], picture });
      else step.meal = { slot: label, name: parts[0], picture, place: parts[2] ?? null };
      break;
    }
    case '한마디':
    case '도장': {
      const parts = value.split('|').map((x) => x.trim());
      if (label !== null || parts.length > 2 || parts.some((x) => !x)) {
        err(n, key === '한마디' ? '한마디는 "해적선이다! | 선장"처럼 말과 표정으로 적습니다 (표정은 빼도 됩니다).' : '도장은 "물 위 도리이 | 도리이"처럼 이름과 그림 이름으로 적습니다 (그림 이름은 빼도 됩니다).');
        break;
      }
      const known = key === '한마디' ? SHARK_FACES : STAMP_PICTURES;
      const extra = parts[1] ?? null;
      if (extra && !known.includes(extra)) warn(n, key === '한마디' ? `표정 "${extra}"를 앱이 몰라 웃는 얼굴로 보여줍니다 (format.md의 표정).` : `도장 그림 "${extra}"를 앱이 몰라 상어 도장으로 보여줍니다 (format.md의 도장 그림).`);
      if (key === '한마디') step.sharkLine = { text: parts[0], face: extra };
      else step.stamp = { name: parts[0], picture: extra };
      break;
    }
    case '식당 예약': {
      const r = value.match(/^(전|완료)(?:\s*\((.+)\))?$/);
      if (!r) err(n, '식당 예약은 "전 (3/1경)"이나 "완료"로 적습니다.');
      else step.reservation = { done: r[1] === '완료', note: r[2]?.trim() ?? null };
      break;
    }
    case '장소 후보':
    case '가이드':
    case '이야기': // 미리 보기 화면의 읽을거리. 하위 목록 한 줄이 문단 하나 (js/screen-preview.js)
    case '확인 필요': {
      const target = { '장소 후보': step.placeCandidates, '가이드': step.guide, '이야기': step.story, '확인 필요': step.checks }[key];
      if (value) target.push(value);
      return target;
    }
  }
  return null;
}

function readPhoto(value, n, step, err) {
  if (value === '직접 추가' || value.startsWith('없음')) {
    if (step.photoNote !== null || step.photos.length) err(n, '"직접 추가"나 "없음"은 다른 사진 줄과 함께 쓰지 않습니다.');
    step.photoNote = value.startsWith('없음') ? '없음' : '직접 추가';
    return;
  }
  const parts = value.split('|').map((s) => s.trim());
  if (parts.length !== 4 || !/^https:\/\/\S+$/.test(parts[0]) || !/^https:\/\/\S+$/.test(parts[3])) {
    err(n, '사진은 "주소 | 설명 | 저작자 · 라이선스 | 원본 페이지" 형식이어야 합니다 (주소 두 개는 https).');
    return;
  }
  if (step.photoNote !== null) err(n, '"직접 추가"나 "없음"은 다른 사진 줄과 함께 쓰지 않습니다.');
  step.photos.push({ url: parts[0], caption: parts[1], credit: parts[2], page: parts[3] });
}

function parseCoord(value) {
  const m = value.match(RE_COORD);
  if (!m) return null;
  const lat = Number(m[1]);
  const lng = Number(m[2]);
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return { lat, lng, source: m[3]?.trim() ?? null };
}

// "## 예약 일정"의 한 줄: "- YYYY-MM-DD[ HH:MM]: 내용" 또는 "- 날짜 미정: 내용" (2026-12-14 결정)
function readBooking(line, n, trip, err) {
  const text = line.slice(2).trim();
  const undated = text.match(/^날짜 미정:\s*(.+)$/);
  if (undated) { trip.bookings.push({ date: null, time: null, text: undated[1].trim(), line: n }); return; }
  const m = text.match(/^(\d{4}-\d{2}-\d{2})(?: (\d{2}:\d{2}))?:\s*(.+)$/);
  if (!m) { err(n, '예약 일정은 "- YYYY-MM-DD HH:MM: 내용", "- YYYY-MM-DD: 내용" 또는 "- 날짜 미정: 내용" 형식이어야 합니다.'); return; }
  const d = new Date(`${m[1]}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== m[1]) { err(n, `예약 일정의 날짜 ${m[1]}가 없는 날짜입니다.`); return; }
  if (m[2] && !(m[2] >= '00:00' && m[2] <= '23:59' && Number(m[2].slice(3)) < 60)) { err(n, `예약 일정의 시각 ${m[2]}가 잘못되었습니다.`); return; }
  trip.bookings.push({ date: m[1], time: m[2] ?? null, text: m[3].trim(), line: n });
}

function readLodging(line, n, trip, err) {
  const m = line.match(RE_ITEM);
  if (!m || m[1] !== '좌표') return;
  const c = parseCoord((m[3] ?? '').trim());
  if (!c) { err(n, '숙소 좌표는 "위도, 경도 (출처)" 형식이어야 합니다.'); return; }
  let days = null;
  if (m[2]) {
    const r = m[2].match(/^(\d+)일차~(\d+)일차$/);
    if (!r) { err(n, '숙소 좌표의 괄호는 "(1일차~2일차)" 형식이어야 합니다.'); return; }
    days = { from: Number(r[1]), to: Number(r[2]) };
  }
  trip.lodging.push({ ...c, days, line: n });
}

// 단계 하나를 다 읽은 뒤 필수 항목과 판정 좌표를 정한다.
function finishStep(step, err) {
  const n = step.line;
  if (!step.seen['종류']) err(n, `"${step.title}" 단계에 "종류"가 없습니다.`);
  if (!step.seen['시각']) err(n, `"${step.title}" 단계에 "시각"이 없습니다.`);
  if (!step.time && step.timing?.exact) err(n, `"${step.title}" 단계는 제목에 시각이 없으므로 "시각: 대략 (설명)"으로 적습니다.`);
  // 장소는 선택 항목이다. 체류·식사 단계에 없으면 단계 제목을 장소 이름으로 쓴다 (2026-12-11 결정).
  if ((step.kind === '체류' || step.kind === '식사' || step.kind === '이동 + 체류') && !step.place && !step.placeCandidates.length) {
    step.place = step.title;
  }
  if (step.modes.length && !step.kind?.includes('이동')) err(step.seen['탈것'], `"${step.title}" 단계는 이동 단계가 아니라 "탈것"을 적지 않습니다.`);
  if (step.arrive) {
    if (!step.kind?.includes('이동')) err(step.seen['도착 시각'], `"${step.title}" 단계는 이동 단계가 아니라 "도착 시각"을 적지 않습니다.`);
    else if (!step.time || step.arrive.time <= step.time) err(step.seen['도착 시각'], `"${step.title}" 단계의 도착 시각은 제목의 시각보다 뒤여야 합니다.`);
  }
  if (step.place && step.placeCandidates.length) err(n, `"${step.title}" 단계에 "장소"와 "장소 후보"가 함께 있습니다.`);

  const judges = step.coords.filter((c) => c.judge);
  if (step.placeCandidates.length) {
    if (judges.length) err(step.seen['좌표'] ?? n, '장소 후보 단계의 좌표는 "좌표 (후보 이름)"으로 적습니다. 위치 비교를 하지 않습니다.');
    if (step.arrivalRadius !== null) err(step.seen['도착 반경'], '장소 후보 단계에는 "도착 반경"을 적지 않습니다.');
  } else {
    if (judges.length > 1) err(judges[1].line, '도착 판정 좌표가 두 개 이상입니다. 하나만 "좌표" 또는 "좌표 (도착 판정: 이름)"으로 적습니다.');
    // 좌표가 한 줄뿐이면 이름이 붙어 있어도(예: "좌표 (본전)") 그 줄이 도착 판정 좌표다.
    if (!judges.length && step.coords.length === 1) { step.coords[0].judge = true; judges.push(step.coords[0]); }
    if (!judges.length && step.coords.length > 1) err(step.coords[0].line, '좌표가 여러 줄이면 하나를 "좌표 (도착 판정: 이름)"으로 적습니다.');
    step.judgeCoord = judges[0] ?? null;
    if (step.judgeCoord && step.arrivalRadius === null) err(n, `"${step.title}" 단계에 좌표가 있는데 "도착 반경"이 없습니다.`);
    if (!step.judgeCoord && step.arrivalRadius !== null) err(step.seen['도착 반경'], '판정 좌표 없이 "도착 반경"이 있습니다.');
  }
  if (step.stayRange !== null && step.arrivalRadius !== null && step.stayRange < step.arrivalRadius) {
    err(step.seen['체류 범위'], '체류 범위가 도착 반경보다 작습니다.');
  }
  delete step.seen;
}

function checkTrip(trip, lineCount, err) {
  if (!trip.days.length) err(lineCount, '"# N일차 · 날짜 (요일) 제목" 형식의 날짜가 하나도 없습니다.');
  if (!trip.lodging.length) err(lineCount, '"# 여행 공통 정보"의 "## 숙소"에 "- 좌표: 위도, 경도 (출처)"가 없습니다.');
  for (const day of trip.days) {
    if (!day.steps.length) err(day.line, `${day.number}일차에 단계(## 제목)가 없습니다.`);
    let last = null;
    for (const step of day.steps) {
      if (!step.time) continue;
      if (last && step.time < last.time) err(step.line, `단계 시각 ${step.time}이 앞 단계(${last.time})보다 이릅니다.`);
      last = step;
    }
  }
}
