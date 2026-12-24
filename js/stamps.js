// 상어 도장판 (2026-12-24 덕주 결정, 일반 여행만): 진행용 파일의 `도장` 줄에서 칸을 모으고, 찍은 도장을 폰에 남긴다.
// 화면은 js/screen-stamps.js, 도장 그림은 js/stamp-pictures.js. 위치를 새로 받지 않고, 인터넷에서 받는 것도 없다.
import { phoneStore } from './phone-store.js';
import { isWalkTrip } from './walk.js';

const store = phoneStore('tour-guide.stamps', (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(v) ? v : null));

/** 날짜마다 도장 칸. 도장이 없는 날은 뺀다. key는 찍은 도장을 남기는 이름 (단계 번호는 새 버전에서 바뀔 수 있어 쓰지 않는다) */
export function stampDays(trip) {
  if (!trip || isWalkTrip(trip)) return [];
  return trip.days
    .map((day) => ({ day, stamps: day.steps.filter((s) => s.stamp).map((step) => ({ step, ...step.stamp, key: `${day.date} ${step.stamp.name}` })) }))
    .filter((d) => d.stamps.length);
}

/** 찍은 때 "YYYY-MM-DD HH:MM" 또는 null */
export const stampedAt = (tripName, key, inspecting) => store.get(tripName, key, inspecting);
export const setStamp = (tripName, key, when, inspecting) => store.set(tripName, key, when, inspecting);

/** 그날이 되면 찍을 수 있다. 일정보다 일찍 도착할 수 있어 단계 시각은 보지 않는다. 지난 날 것도 나중에 찍을 수 있다 */
export const canStamp = (stamp, local) => stamp.step.date <= local.date;

/** 홈에 보일 도장 개수. 도장이 없는 여행이면 null */
export function stampCount(trip, inspecting) {
  const all = stampDays(trip).flatMap((d) => d.stamps);
  return all.length ? { total: all.length, done: all.filter((s) => stampedAt(trip.meta['여행'], s.key, inspecting)).length } : null;
}
