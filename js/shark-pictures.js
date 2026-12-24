// 상어의 한마디에 나오는 상어 그림 (2026-12-24 덕주 요청: 10대가 봐도 귀여운 이모티콘 스티커 느낌). 이름은 진행용 파일의 `한마디` 줄에 적는 표정이다 (docs/format.md).
// 카드 모서리를 두 지느러미로 짚고 고개를 내민 모습이다. 앱 안에서 그려 인터넷이 없어도 보이고, 움직임과 흐림 효과(filter)는 쓰지 않는다.
// 어두운 바탕에서도 먹선이 보이게, 겉모양을 흰 선으로 한 번 더 두른다.

const INK = '#1f2a44';
const SKIN = '#7f9fc4';
const SHADE = '#6685ad';
const BELLY = '#f6f4ef';
const PINK = '#ef8f9c';
const GOLD = '#f2c14e';

const shape = (d, fill, w = 2.8) => `<path d="${d}" fill="${fill}" stroke="${INK}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>`;
const flat = (d, fill) => `<path d="${d}" fill="${fill}"/>`;
const line = (d, w = 2.8, color = INK) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const oval = (x, y, rx, ry, fill) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}"/>`;
const star = (x, y, r, fill) => flat(`M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}Z`, fill);

const FIN = 'M55 34C55 22 61 12 74 8C71 16 72 25 78 34Z';
const BODY = 'M15 106C12 66 27 32 64 32S116 66 113 106Z';
const LEFT = 'M14 106C8 100 9 90 18 87C28 85 37 93 38 106Z';
const RIGHT = 'M114 106C120 100 119 90 110 87C100 85 91 93 90 106Z';

const EYES = {
  dot: oval(41, 66, 4.6, 5.6, INK) + oval(87, 66, 4.6, 5.6, INK) + oval(42.6, 63.8, 1.7, 1.9, '#fff') + oval(88.6, 63.8, 1.7, 1.9, '#fff'),
  joy: line('M36 60.500L45 66L36 71.500M92 60.500L83 66L92 71.500', 3.2),
  shut: line('M35 67Q41 71 47 67M81 67Q87 71 93 67', 3.2),
  sparkle: oval(41, 66, 6.6, 7.4, INK) + oval(87, 66, 6.6, 7.4, INK) + star(41, 65, 5, '#fff') + star(87, 65, 5, '#fff') + oval(44, 70.5, 1.2, 1.2, '#fff') + oval(90, 70.5, 1.2, 1.2, '#fff'),
  arc: line('M35 68Q41 60 47 68M81 68Q87 60 93 68', 3.2),
};
// 송곳니 하나가 살짝 보이는 입
const MOUTHS = {
  smirk: line('M55 76Q59.500 81 64 76.500Q68.500 81 73 76') + flat('M66.500 78.800L71 78L69.200 83Z', '#fff') + line('M66.500 78.800L69.200 83L71 78', 1.6),
  open: shape('M53 75Q64 79 75 75Q74 91 64 91T53 75Z', '#a63d4b') + flat('M58 87Q64 82 70 87Q67.500 90 64 90T58 87Z', PINK) + flat('M56 76.400L60 77.400L58.600 81.500ZM68 77.400L72 76.400L69.400 81.500Z', '#fff'),
  small: shape('M61 76Q64 74 67 76Q68 82 64 82T61 76Z', '#a63d4b', 2.4),
  yum: line('M53 75Q64 86 75 75') + shape('M64 80Q72 79 71.500 85Q70 90 66 88.500Q63 87 64 80Z', PINK, 2.2),
  calm: line('M58 77Q64 81.500 70 77'),
};
const blush = line('M29 77l3-5M34 78l3-5M91 78l3-5M96 77l3-5', 2, PINK);
const gills = line('M22 78q3.500 4 1.500 9M106 78q-3.500 4-1.500 9', 2.2, SHADE);
const wear = {
  none: '',
  // 이마에 올린 안대와 코 고는 글자
  sleep: shape('M37 45Q38 37 50 38Q60 41 64 41Q68 41 78 38Q90 37 91 45Q91 54 80 54Q70 54 64 48Q58 54 48 54Q37 54 37 45Z', '#8e7cc3', 2.4) + line('M43 46q4 3.500 8 0M77 46q4 3.500 8 0', 2, '#fff') + line('M100 34h8l-8 9h8M112 20h6l-6 7h6', 2.8, GOLD),
  spark: star(104, 34, 9, GOLD) + star(24, 36, 6.5, GOLD) + star(115, 50, 4.5, '#fff'),
  // 해적 선장: 삼각 모자와 안대
  pirate: shape('M20 42Q34 34 40 18Q52 8 64 13Q76 8 88 18Q94 34 108 42Q86 34 64 35Q42 34 20 42Z', '#2c3350') + line('M27 37.500Q38 31 43 20M101 37.500Q90 31 85 20', 2, GOLD) + oval(64, 21.5, 5.6, 5, '#fff') + flat('M60.500 24.500H67.500V29H60.500Z', '#fff') + oval(61.8, 21.6, 1.5, 1.7, '#2c3350') + oval(66.2, 21.6, 1.5, 1.7, '#2c3350') + line('M52 47L108 62', 2.4) + shape('M79 57.500Q88 56 96 60Q96 74 87 74Q78 73 79 57.500Z', '#2c3350', 2),
  // 전철 기관사: 남색 제모, 흰 장갑
  driver: shape('M31 32Q28 16 46 12Q64 7 82 12Q100 16 97 32Q80 26 64 26T31 32Z', '#33508c') + shape('M31 31Q46 25 64 25T97 31L95 41Q80 35.500 64 35.500T33 41Z', '#23376a') + line('M34 36.500Q48 30.500 64 30.500T94 36.500', 2.2, GOLD) + shape('M33 40.500Q48 35 64 35T95 40.500Q98 48 90 48Q78 43 64 43T38 48Q30 48 33 40.500Z', '#151d33', 2.2) + oval(64, 18.5, 6, 6, GOLD) + flat('M60.500 15.500h7v5.500h-7zM60.500 22.300h2v1.500h-2zM65.500 22.300h2v1.500h-2z', '#23376a') + flat('M62 17h4v2h-4z', GOLD),
  // 비행기 파일럿: 흰 제모와 날개 배지, 선글라스
  pilot: shape('M27 30Q26 14 46 12Q64 7 82 12Q102 14 101 30Q82 24 64 24T27 30Z', '#f8f7f3') + shape('M33 29.500Q48 24 64 24T95 29.500L94 40Q80 35 64 35T34 40Z', '#1d2540') + shape('M33 39.500Q48 34.500 64 34.500T95 39.500Q98 47 90 47Q78 42 64 42T38 47Q30 47 33 39.500Z', '#0f1526', 2.2) + line('M39 44Q51 38.800 64 38.800T89 44', 1.6, GOLD) + flat('M64 14l2 4 4.500 .6-3.200 3 .8 4.400-4.100-2.200-4.100 2.200 .8-4.400-3.200-3 4.500-.6Z', GOLD) + line('M55 20.500Q49 20 44 17M56 23.500Q50 23.500 46 21.500M73 20.500Q79 20 84 17M72 23.500Q78 23.500 82 21.500', 2.2, GOLD),
  shades: line('M57 61Q64 57.500 71 61', 2.6, GOLD) + `<path d="M28 58.500Q42 56 57 59.500Q57 73 43.500 74Q29 73 28 58.500ZM71 59.500Q86 56 100 58.500Q99 73 84.500 74Q71 73 71 59.500Z" fill="#20283f" stroke="${GOLD}" stroke-width="2.200"/>` + line('M35 63l5 8M41 62.500l3 5M78 63.500l5 8M84 62.500l3 5', 2, '#8fb0d8'),
};
// 기모노: 앞섶을 여민 옷깃과 꽃무늬 소매, 머리의 꽃 장식
const flower = (x, y, r, petal, core) => [0, 72, 144, 216, 288].map((a) => `<circle cx="${(x + Math.sin(a * Math.PI / 180) * r).toFixed(1)}" cy="${(y - Math.cos(a * Math.PI / 180) * r).toFixed(1)}" r="${(r * 0.72).toFixed(1)}" fill="${petal}"/>`).join('') + `<circle cx="${x}" cy="${y}" r="${(r * 0.55).toFixed(1)}" fill="${core}"/>`;
const ROBE = '#c2455d';
const kimono = {
  body: shape('M15 107C14 100 14.500 95 16 90Q28 92 42 91Q64 96 86 91Q100 92 112 90Q114 98 113 107Z', ROBE, 2.4) + shape('M38 90Q50 97 60 107H50Q40 100 32 91Z', '#fdf6e8', 2) + shape('M90 90Q74 97 58 107H72Q86 100 96 91Z', '#fdf6e8', 2),
  left: ROBE,
  sleeves: flower(23, 97, 3.4, '#ffd7dd', GOLD) + flower(105, 97, 3.4, '#ffd7dd', GOLD),
  hair: flower(91, 38, 6.6, '#f7a8b5', GOLD) + flower(102, 47, 4.4, '#fff1f3', PINK) + line('M96 53v9M101 54v11M106 53v8', 1.8, GOLD) + `<g fill="${PINK}"><circle cx="96" cy="63" r="2"/><circle cx="101" cy="66" r="2"/><circle cx="106" cy="62" r="2"/></g>`,
};

// 표정 이름 → [눈, 입, 머리에 쓴 것과 소품, 옷]
const FACES = {
  '웃음': ['dot', 'smirk', 'none'], '신남': ['joy', 'open', 'spark'], '졸림': ['shut', 'small', 'sleep'], '냠냠': ['sparkle', 'yum', 'none'],
  '선장': ['dot', 'smirk', 'pirate'], '기관사': ['dot', 'open', 'driver', 'gloves'], '파일럿': ['none', 'smirk', 'pilot'], '기모노': ['arc', 'calm', 'none', 'kimono'],
};
export const drawnFaces = Object.keys(FACES);

const made = new Map();

export function sharkPicture(face) {
  const key = Object.hasOwn(FACES, face) ? face : '웃음';
  if (!made.has(key)) {
    const [eyes, mouth, head, outfit] = FACES[key];
    const robe = outfit === 'kimono';
    const hand = outfit === 'gloves' ? '#fdfdfb' : robe ? kimono.left : SKIN;
    const hat = ['pirate', 'driver', 'pilot'].includes(head);
    const edge = `<g fill="#fff" stroke="#fff" stroke-width="7.500" stroke-linejoin="round">${hat ? '' : `<path d="${FIN}"/>`}<path d="${BODY}"/><path d="${LEFT}"/><path d="${RIGHT}"/>${head === 'pirate' ? '<path d="M20 42Q34 34 40 18Q52 8 64 13Q76 8 88 18Q94 34 108 42Z"/>' : head === 'driver' ? '<path d="M31 32Q28 16 46 12Q64 7 82 12Q100 16 97 32Z"/>' : hat ? '<path d="M27 30Q26 14 46 12Q64 7 82 12Q102 14 101 30Z"/>' : ''}</g>`;
    const svg = edge + (hat ? '' : shape(FIN, SKIN) + flat('M64 32C64 24 66 17 71 12C69 19 70 26 74.500 32Z', SHADE)) + shape(BODY, SKIN)
      + flat('M29 106C25 80 40 71 64 71S103 80 99 106Z', BELLY) + gills + blush + (eyes === 'none' ? '' : EYES[eyes]) + MOUTHS[mouth]
      + (robe ? kimono.body + kimono.hair : '') + wear[head] + (head === 'pilot' ? wear.shades : '')
      + shape(LEFT, hand) + shape(RIGHT, hand) + (robe ? kimono.sleeves : line('M21 98v7M28 98v7M100 98v7M107 98v7', 2, outfit === 'gloves' ? '#b9bfcc' : SHADE));
    made.set(key, `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="2 0 124 106">${svg}</svg>`)}`);
  }
  return made.get(key);
}
