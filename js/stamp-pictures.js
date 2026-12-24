// 상어 도장판의 도장 그림 (2026-12-24). 이름은 진행용 파일의 `도장` 줄에 적는 그림 이름이다 (docs/format.md).
// 역에 있는 기념 도장처럼 한 가지 잉크로 찍은 모양이다. 앱 안에서 그려 인터넷이 없어도 보이고, 움직임과 흐림 효과(filter)는 쓰지 않는다.

const RED = '#b3261e';
const BLUE = '#27408f';
const GREEN = '#1f6b45';
const PURPLE = '#6d2f83';
const PAPER = '#f3e4c4'; // 도장판 종이색 (css/app.css의 .stamp-card와 같다). 그림 안쪽을 비워 보이게 할 때 쓴다

const fill = (d) => `<path d="${d}"/>`;
const cut = (d, w = 2) => `<path d="${d}" fill="none" stroke="${PAPER}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const ink = (d, w = 2.6) => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const dot = (x, y, r, paper = false) => `<circle cx="${x}" cy="${y}" r="${r}"${paper ? ` fill="${PAPER}"` : ''}/>`;

// 60×60 칸 안에 그린다. 채운 곳은 잉크, cut과 paper는 종이가 비치는 곳
const ART = {
  '비행기': [BLUE, () => fill('M6 34L25 29L18 11L24 10L38 26L50 23Q57 22 57 26Q57 29 51 31L40 34L30 53L25 54L28 37L14 41L9 48L6 48L8 40Z') + cut('M47 26l4-1', 2) + ink('M4 55h16M36 52h20', 2.4)],
  '등롱': [RED, () => fill('M20 5H40V10H20ZM22 50H38V55H22Z') + fill('M18 11H42Q54 30 42 49H18Q6 30 18 11Z') + cut('M14 18H46M11 25H18M42 25H49M11 35H18M42 35H49M14 42H46', 1.8) + `<rect x="22" y="22" width="16" height="16" rx="2" fill="${PAPER}"/>` + ink('M26 30q4-6 8 0q-4 6-8 0M34 30l2.500-2.500M34 30l2.500 2.500', 1.8) + ink('M30 55v4', 3)],
  '고양이': [PURPLE, () => fill('M13 7L24 15Q30 13 36 15L47 7L48 26Q50 40 30 41Q10 40 12 26Z') + dot(22, 26, 3.2, true) + dot(38, 26, 3.2, true) + dot(22.6, 26.4, 1.5) + dot(38.6, 26.4, 1.5) + cut('M30 31v2M30 33q-3 4-6 1M30 33q3 4 6 1M7 28l8 2M7 34l8-1M53 28l-8 2M53 34l-8-1', 1.7) + fill('M17 43Q30 47 43 43L46 57H14Z') + cut('M30 48v9', 1.8) + ink('M46 55Q57 53 53 42', 3.6)],
  '강아지': [RED, () => fill('M16 8L25 14H35L44 8L47 25Q46 41 30 42Q14 41 13 25Z') + `<path d="M22 30Q30 24 38 30Q37 39 30 39Q23 39 22 30Z" fill="${PAPER}"/>` + dot(23, 23, 2.4, true) + dot(37, 23, 2.4, true) + fill('M27 30h6l-3 3.500Z') + ink('M30 33v2.500', 1.6) + fill('M18 44H42L46 57H14Z') + cut('M17 47Q30 52 43 47', 2.2) + dot(30, 52, 2.2, true)],
  '도리이': [RED, () => fill('M3 9Q30 15 57 9L56 16Q30 21 4 16Z') + fill('M10 24H50V29H10Z') + fill('M15 18H21L20 49H13ZM39 18H45L47 49H40Z') + fill('M27.500 19H32.500V25H27.500Z') + ink('M3 51q4.500-4 9 0t9 0 9 0 9 0 9 0 9 0M9 57q4-3 8 0t8 0 8 0 8 0 8 0', 2.4)],
  '배': [BLUE, () => fill('M5 38H55L48 51H13Z') + fill('M29 6H31.500V38H29Z') + fill('M33 10Q48 16 46 33H33Z') + fill('M27 13Q14 18 13 33H27Z') + fill('M31 5L41 8L31 11Z') + cut('M13 43H47', 1.8) + dot(20, 25, 2.2, true) + dot(40, 24, 2.2, true) + ink('M3 55q4.500-4 9 0t9 0 9 0 9 0 9 0 9 0', 2.4)],
  '화산': [RED, () => fill('M2 53L22 25L26 29L30 25L34 29L38 25L58 53Z') + cut('M20 34L16 43M30 34V45M40 34L45 43', 2) + ink('M22 20Q17 15 22 11T22 3M30 20Q25 15 30 11T30 3M38 20Q33 15 38 11T38 3', 2.8) + ink('M6 58H54', 2.4)],
  '로프웨이': [GREEN, () => ink('M2 14L58 6', 2.6) + fill('M28.500 9H31.500V22H28.500Z') + fill('M15 21H45Q49 21 49 26V40Q49 46 43 46H17Q11 46 11 40V26Q11 21 15 21Z') + `<path d="M15 26H27V35H15ZM33 26H45V35H33Z" fill="${PAPER}"/>` + cut('M12 40H48', 1.6) + fill('M2 58L14 50L24 56L38 49L58 58Z')],
  '온천': [RED, () => ink('M8 34Q4 54 30 54T52 34Q50 28 43 26M8 34Q10 28 17 26', 5) + ink('M20 41Q14 33 20 26T20 11M30 43Q24 35 30 26T30 7M40 41Q34 33 40 26T40 11', 4)],
  '나무': [GREEN, () => fill('M30 3L43 19H37L49 33H41L54 47H33V57H27V47H6L19 33H11L23 19H17Z') + cut('M30 13V44M30 24l6 5M30 24l-6 5M30 36l8 5M30 36l-8 5', 1.7)],
  '가게': [PURPLE, () => fill('M7 8H53L57 23H3Z') + cut('M16 9L13 22M25 9L24 22M35 9L36 22M44 9L47 22', 1.8) + fill('M3 23H57Q56 30 50 30T43.500 26Q42 30 36.700 30T30 26Q28 30 23 30T16.500 26Q15 30 10 30T3 23Z') + fill('M7 32H53V56H7Z') + `<path d="M12 36H28V47H12ZM34 36H47V56H34Z" fill="${PAPER}"/>` + dot(44, 47, 1.5) + ink('M12 42H28M20 36V47', 1.6)],
  '기타': [BLUE, () => `<g transform="translate(3 7) scale(.86) rotate(38 30 30)">${fill('M27.500 -4H32.500V28H27.500ZM25.500 -12H34.500L33.500 -3H26.500Z')}${fill('M20 25Q16 20 21 19Q26 22 27 26H33Q34 22 38 21Q42 23 39 28Q37 34 41 39Q47 48 40 55Q30 60 20 55Q13 48 19 39Q23 33 20 25Z')}${cut('M30 -8V46M24 46H36', 1.6)}${cut('M24 34H36M24 39H36', 2)}${dot(38, 48, 1.7, true)}${dot(34, 52, 1.7, true)}</g>`],
  '전망대': [PURPLE, () => fill('M22 14H40V57H22Z') + fill('M19 9H43V14H19Z') + fill('M5 32H19V57H5ZM43 27H56V57H43Z') + cut('M26 20H36M26 26H36M26 32H36M26 38H36M26 44H36M9 38H15M9 44H15M9 50H15M47 33H52M47 39H52M47 45H52', 2) + ink('M31 9V2M10 14q3-4 6 0q3-4 6 0', 2.2)],
  '상어': [BLUE, () => fill('M2 36C9 26 17 22 25 22C28 14 33 9 41 7C38 14 38 19 40 23C45 24 49 26 52 28L59 18L58 45L52 35C46 39 39 42 32 42L22 52C23 47 22 44 20 42C13 42 6 40 2 36Z') + dot(13, 31, 2, true) + cut('M24 28q3 4 0 8M29 28q3 4 0 8M6 37q5 2 9 0', 1.8)],
};

export const drawnStamps = Object.keys(ART);

const esc = (t) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// 잉크가 덜 묻은 자리: 도장마다 다르지만 같은 도장은 늘 같은 모양
function worn(seedText) {
  let s = [...seedText].reduce((n, c) => (n * 31 + c.codePointAt(0)) % 2147483646, 7) + 1;
  const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  let out = '';
  for (let i = 0; i < 46; i += 1) out += `<circle cx="${(4 + r() * 92).toFixed(1)}" cy="${(4 + r() * 92).toFixed(1)}" r="${(0.3 + r() * 0.75).toFixed(2)}"/>`;
  return `<g fill="${PAPER}">${out}</g>`;
}

const made = new Map();

/**
 * 도장 하나의 그림 주소. 모르는 그림 이름이면 상어를 쓴다.
 * @param opts {name: 위쪽에 둥글게 적을 이름, date: "2.6"처럼 아래에 적을 날짜. 둘 다 없으면 아직 안 찍은 칸(옅은 그림)}
 */
export function stampPicture(picture, { name = '', date = '' } = {}) {
  const key = Object.hasOwn(ART, picture) ? picture : '상어';
  const id = `${key}|${name}|${date}`;
  if (!made.has(id)) {
    const [color, draw] = ART[key];
    const art = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})" fill="currentColor">${draw()}</g>`;
    const top = name.length > 11 ? `${name.slice(0, 10)}…` : name; // 온전한 이름은 도장 아래 글로 있다
    const size = top.length > 9 ? 8.2 : top.length > 7 ? 9.4 : 10.8;
    const body = date
      ? `<circle cx="50" cy="50" r="47" fill="none" stroke="currentColor" stroke-width="3.4"/><circle cx="50" cy="50" r="43" fill="none" stroke="currentColor" stroke-width="1"/>`
        + `<path id="a" d="M17.500 50A32.500 32.500 0 0 1 82.500 50" fill="none"/><text font-family="'Noto Sans KR','Noto Sans CJK KR',sans-serif" font-weight="800" font-size="${size}" fill="currentColor" text-anchor="middle"><textPath href="#a" startOffset="50%">${esc(top)}</textPath></text>`
        + art(25.5, 28, 0.82) + `<text x="50" y="88.500" font-family="sans-serif" font-weight="800" font-size="11" fill="currentColor" text-anchor="middle">${esc(date)}</text>` + worn(id)
      : art(24.5, 24.5, 0.85);
    made.set(id, `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" color="${color}">${body}</svg>`)}`);
  }
  return made.get(id);
}
