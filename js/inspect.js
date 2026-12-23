// 점검 모드 (docs/plan.md 기능 11): 시각 미리보기, 시간 빠르게 보내기, 위치 흉내.
// 켜져 있으면 앱의 "지금"과 "내 위치"를 이 값으로 바꾼다. 폰(localStorage)에 저장한다.

const STORAGE_KEY = 'tour-guide.inspect';
const METERS_PER_DEGREE_LAT = (6371000 * Math.PI) / 180; // geo.js의 하버사인과 같은 지구 반지름

export const LOCATION_MODES = {
  real: '실제 위치',
  step: '단계 위치로 이동',
  pick: '지도에서 고른 위치',
  unavailable: '위치를 받지 못함',
  denied: '위치 권한 없음',
};

function defaults() {
  return {
    enabled: false,
    clock: null, // { base: 흉내 시각(ms), anchor: 그 값을 정한 실제 시각(ms) }. null이면 실제 시각
    location: { mode: 'real', stepId: null, north: 0, accuracy: 20, lat: null, lng: null },
  };
}

export function loadInspect() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return saved ? { ...defaults(), ...saved, location: { ...defaults().location, ...saved.location } } : defaults();
  } catch {
    return defaults();
  }
}

export function saveInspect(inspect) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(inspect));
  } catch { /* 폰 저장 공간이 모자라면 앱을 연 동안만 쓴다. 여기서 멈추면 화면이 바뀌지 않는다 */ }
}

// 앱이 쓰는 "지금". 흉내 시각도 실제 시간처럼 흘러간다.
export function nowMs(inspect, realNow = Date.now()) {
  if (inspect.enabled && inspect.clock) return inspect.clock.base + (realNow - inspect.clock.anchor);
  return realNow;
}

export function setClock(inspect, epochMs, realNow = Date.now()) {
  inspect.clock = { base: epochMs, anchor: realNow };
}

export function fastForward(inspect, deltaMs, realNow = Date.now()) {
  setClock(inspect, nowMs(inspect, realNow) + deltaMs, realNow);
}

/**
 * 흉내 낸 위치. 3단계 위치 판정이 이 값을 쓴다.
 * @returns null(흉내 안 함, 실제 위치) | {error: 'unavailable'|'denied'} | {lat, lng, accuracy}
 */
export function simulatedLocation(inspect, trip) {
  if (!inspect.enabled || inspect.location.mode === 'real') return null;
  const { mode, stepId, north, accuracy, lat, lng } = inspect.location;
  if (mode === 'unavailable' || mode === 'denied') return { error: mode };
  if (mode === 'pick') return lat === null ? null : { lat, lng, accuracy: Number(accuracy) };
  const step = trip?.days.flatMap((d) => d.steps).find((s) => s.id === stepId);
  if (!step?.judgeCoord) return null;
  return { lat: step.judgeCoord.lat + Number(north) / METERS_PER_DEGREE_LAT, lng: step.judgeCoord.lng, accuracy: Number(accuracy) };
}
