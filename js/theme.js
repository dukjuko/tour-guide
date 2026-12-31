// 화면 색 (2026-12-31 덕주 결정): 테마 네 가지. 맨 위 "상어투어"를 누르면 다음 색으로, 설정의 "화면 색"에서 고르거나 날마다 바꾼다.
// 색과 디테일은 css/themes.css, 그림은 css/theme-art.css에 있고 <html data-theme>으로 고른다. 배치와 글자 크기는 어느 테마에서나 같다.
// 고른 색은 이 폰에만 남긴다. 저장하는 값: { id, daily, once: { date, id } }. once는 "날마다 바꾸기"를 켠 채 직접 고른 그날의 색
import { daysBetween } from './progress.js';

const KEY = 'tour-guide.theme';

/** bar: 폰의 상태 표시줄 색 */
export const THEMES = [
  { id: 'sunset', name: '노을', say: '지는 해', bar: '#16120f' },
  { id: 'sea', name: '밤바다', say: '바닷속', bar: '#0b131c' },
  { id: 'blossom', name: '벚꽃', say: '분홍 꽃잎', bar: '#181116' },
  { id: 'midnight', name: '한밤', say: '가장 어둡게', bar: '#000000' },
];
const known = (id) => THEMES.some((t) => t.id === id);

/** 저장된 값이 틀려도(모르는 색 이름 등) 기본값으로 읽는다. 색을 고른 적 없는 폰은 날마다 바꾸기가 켜져 있다 (2026-12-31 덕주 결정). */
export function cleanTheme(raw) {
  const s = raw && typeof raw === 'object' ? raw : {};
  return {
    id: known(s.id) ? s.id : THEMES[0].id,
    daily: typeof s.daily === 'boolean' ? s.daily : !known(s.id),
    once: s.once && typeof s.once.date === 'string' && known(s.once.id) ? { date: s.once.date, id: s.once.id } : null,
  };
}

/** 그 날짜에 보일 테마. 날마다 바꾸기는 날짜만 보고 정해서 가족 폰이 서로 같은 색이 된다. */
export function themeOn(saved, date) {
  const id = !saved.daily ? saved.id
    : saved.once?.date === date ? saved.once.id
      : THEMES[Math.abs(daysBetween('2020-01-01', date)) % THEMES.length].id;
  return THEMES.find((t) => t.id === id);
}

/** 직접 고름. 날마다 바꾸기를 켰으면 그날만 쓴다. */
export const chooseTheme = (saved, id, date) => (saved.daily ? { ...saved, once: { date, id } } : { ...saved, id });

/** 날마다 바꾸기를 켜고 끔. 끄면 지금 보이는 색을 계속 쓴다. */
export const setDaily = (saved, on, date) => ({ id: on ? saved.id : themeOn(saved, date).id, daily: on, once: null });

/** "상어투어"를 눌러 다음 색으로 */
export function nextTheme(saved, date) {
  const now = THEMES.indexOf(themeOn(saved, date));
  return chooseTheme(saved, THEMES[(now + 1) % THEMES.length].id, date);
}

export function loadTheme() {
  try {
    return cleanTheme(JSON.parse(localStorage.getItem(KEY)));
  } catch {
    return cleanTheme(null);
  }
}

// 폰 저장 공간이 모자라 저장하지 못해도 앱을 연 동안은 고른 색으로 보인다 (js/app.js의 state.theme)
export function saveTheme(saved) {
  try {
    localStorage.setItem(KEY, JSON.stringify(saved));
  } catch { /* 저장 공간 부족 */ }
}
