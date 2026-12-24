// 식단표 (2026-12-24 덕주 결정, 일반·걷기 여행 모두): 진행용 파일에서 끼니와 간식을 모으고, 별점을 폰에 남긴다.
// 화면은 js/screen-meals.js, 그림은 js/meal-pictures.js. 위치를 쓰지 않고, 인터넷에서 받는 것도 없다.

const KEY = 'tour-guide.meals'; // { 여행 이름: { "날짜 끼니": 별점 1~5 } }
const RE_SLOT = /아침|점심|저녁|야식/;

// 가게 이름 뒤의 일본어 괄호는 뺀다 (단계 상세에 그대로 있다)
const shortName = (text) => text.replace(/\s*\([^)]*[\u3040-\u30ff\u4e00-\u9fff][^)]*\)/g, '').trim();

// 식단 줄이 없으면 제목에서 읽는다: "점심: 가게" → 점심, 가게. "점심 (정하지 않음)" → 점심, 정하지 않음
function fromTitle(step) {
  const m = step.title.match(/^([^:]*):\s*(.+)$/);
  const split = Boolean(m && RE_SLOT.test(m[1]));
  const slot = (split ? m[1] : step.title).match(RE_SLOT)?.[0] ?? null;
  const rest = shortName(split ? m[2] : step.title.replace(slot ?? '', '')).replace(/^\((.+)\)$/, '$1') || step.title;
  return { slot, rest, split };
}

/** 날짜마다 끼니와 간식. 끼니도 간식도 없는 날은 뺀다. key는 별점을 남기는 이름 (단계 번호는 새 버전에서 바뀔 수 있어 쓰지 않는다) */
export function mealDays(trip) {
  return trip.days.map((day) => {
    const used = new Map();
    const meals = day.steps.filter((s) => s.meal || s.kind === '식사').map((step) => {
      const t = fromTitle(step);
      const slot = step.meal?.slot ?? t.slot ?? '식사';
      const name = step.meal?.name ?? t.rest;
      const auto = step.kind !== '식사' ? step.title : t.split ? t.rest : null; // 이동 중에 먹는 끼니는 어느 단계인지
      const place = step.meal ? (step.meal.place ?? auto) : null;
      const n = (used.get(slot) ?? 0) + 1;
      used.set(slot, n);
      return { step, slot, name, place: place === name ? null : place, picture: step.meal?.picture ?? null, key: `${day.date} ${slot}${n > 1 ? ` ${n}` : ''}` };
    });
    const snacks = day.steps.flatMap((step) => step.snacks.map((s) => ({ ...s, step })));
    return { day, meals, snacks };
  }).filter((d) => d.meals.length || d.snacks.length);
}

/**
 * 끼니마다 'past' | 'now' | 'next' | null. 지금 단계보다 앞이면 지남 (일정 탭과 같은 규칙). next는 여행 중에 하나만.
 * 이동 단계에 적은 끼니는 먹는 시각을 모르므로 "지금"이라고 하지 않고, 그 단계가 시작되면 지난 끼니로 본다.
 */
export function mealStates(days, { pos, local, paused }) {
  const states = new Map();
  const running = Boolean(pos.day) && !paused;
  let nextFound = !running;
  for (const { day, meals } of days) {
    const current = running && pos.day === day && pos.current ? day.steps.indexOf(pos.current) : -1;
    for (const m of meals) {
      const i = day.steps.indexOf(m.step);
      let state = null;
      if (day.date < local.date || (day.date === local.date && (i < current || (i === current && m.step.kind !== '식사')))) state = 'past';
      else if (day.date === local.date && i === current) state = 'now';
      else if (!nextFound) { state = 'next'; nextFound = true; }
      states.set(m, state);
    }
  }
  return states;
}

// ---- 별점 (폰마다 따로). 점검 모드에서 남긴 별점은 앱을 연 동안만 보이고 저장하지 않는다 ----
const trial = new Map(); // 점검 모드의 별점
let unsaved = null; // 폰 저장 공간이 모자라 저장하지 못한 별점 (앱을 연 동안만)

function readAll() {
  if (unsaved) return unsaved;
  try {
    const all = JSON.parse(localStorage.getItem(KEY));
    return all && typeof all === 'object' && !Array.isArray(all) ? all : {};
  } catch {
    return {};
  }
}

const valid = (n) => (Number.isInteger(n) && n >= 1 && n <= 5 ? n : null);

export function ratingOf(tripName, key, inspecting) {
  if (inspecting && trial.has(`${tripName}/${key}`)) return trial.get(`${tripName}/${key}`);
  return valid(readAll()[tripName]?.[key]);
}

/** n이 null이면 지운다. 돌려줌: 폰에 저장했는지 */
export function setRating(tripName, key, n, inspecting) {
  if (inspecting) { trial.set(`${tripName}/${key}`, valid(n)); return false; }
  const all = readAll();
  const mine = { ...all[tripName] };
  if (valid(n)) mine[key] = n;
  else delete mine[key];
  const next = { ...all, [tripName]: mine };
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
    unsaved = null;
    return true;
  } catch {
    unsaved = next;
    return false;
  }
}
