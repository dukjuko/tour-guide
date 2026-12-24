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
  wink: oval(41, 66, 4.6, 5.6, INK) + oval(42.6, 63.8, 1.7, 1.9, '#fff') + line('M93 61L82 66L93 71', 3.2),
  wide: `<g stroke="${INK}" stroke-width="2.600">${oval(41, 64, 8.5, 9.5, '#fff')}${oval(87, 64, 8.5, 9.5, '#fff')}</g>` + oval(41, 65, 2.8, 3.2, INK) + oval(87, 65, 2.8, 3.2, INK),
  worry: oval(43, 67, 4.2, 5, INK) + oval(89, 67, 4.2, 5, INK) + oval(44.5, 65, 1.5, 1.7, '#fff') + oval(90.5, 65, 1.5, 1.7, '#fff') + line('M34 58L45 54M94 58L83 54', 3),
  tears: oval(41, 65, 8, 9, INK) + oval(87, 65, 8, 9, INK) + oval(44, 61, 3, 3.3, '#fff') + oval(90, 61, 3, 3.3, '#fff') + oval(38, 69, 1.8, 1.8, '#fff') + oval(84, 69, 1.8, 1.8, '#fff') + shape('M31 73Q35 68 41 73Q44 79 36.500 80Q29 80 31 73ZM97 73Q93 68 87 73Q84 79 91.500 80Q99 80 97 73Z', '#8fd3f5', 1.8),
  tired: line('M34 65H48M80 65H94', 3.4) + line('M36 71Q41 74 46 71M82 71Q87 74 92 71', 2, SHADE),
  sharp: oval(43, 67, 4.4, 4.8, INK) + oval(85, 67, 4.4, 4.8, INK) + oval(44.5, 65.3, 1.5, 1.6, '#fff') + oval(86.5, 65.3, 1.5, 1.6, '#fff') + line('M34 58L48 62.500M94 58L80 62.500', 3.2),
};
// 송곳니 하나가 살짝 보이는 입
const MOUTHS = {
  smirk: line('M55 76Q59.500 81 64 76.500Q68.500 81 73 76') + flat('M66.500 78.800L71 78L69.200 83Z', '#fff') + line('M66.500 78.800L69.200 83L71 78', 1.6),
  open: shape('M53 75Q64 79 75 75Q74 91 64 91T53 75Z', '#a63d4b') + flat('M58 87Q64 82 70 87Q67.500 90 64 90T58 87Z', PINK) + flat('M56 76.400L60 77.400L58.600 81.500ZM68 77.400L72 76.400L69.400 81.500Z', '#fff'),
  small: shape('M61 76Q64 74 67 76Q68 82 64 82T61 76Z', '#a63d4b', 2.4),
  yum: line('M53 75Q64 86 75 75') + shape('M64 80Q72 79 71.500 85Q70 90 66 88.500Q63 87 64 80Z', PINK, 2.2),
  calm: line('M58 77Q64 81.500 70 77'),
  gasp: shape('M64 76Q72 76 72 85T64 94T56 85T64 76Z', '#a63d4b') + flat('M59 90Q64 86 69 90Q67 92.500 64 92.500T59 90Z', PINK),
  wobble: line('M52 81Q55 76 58.500 80T65 80T71.500 80T76 78', 3),
  weary: shape('M55 78Q64 74 73 78Q72 86 64 86T55 78Z', '#a63d4b', 2.4) + shape('M62 83Q67 81 71 84V92Q67 96 63 92Z', PINK, 2),
};
const drop = (x, y) => shape(`M${x} ${y}q6 8 0 11.500q-7-3 0-11.500Z`, '#8fd3f5', 2);
const blush = line('M29 77l3-5M34 78l3-5M91 78l3-5M96 77l3-5', 2, PINK);
const gills = line('M22 78q3.500 4 1.500 9M106 78q-3.500 4-1.500 9', 2.2, SHADE);
const wear = {
  none: '',
  // 이마에 올린 안대와 코 고는 글자
  sleep: shape('M37 45Q38 37 50 38Q60 41 64 41Q68 41 78 38Q90 37 91 45Q91 54 80 54Q70 54 64 48Q58 54 48 54Q37 54 37 45Z', '#8e7cc3', 2.4) + line('M43 46q4 3.500 8 0M77 46q4 3.500 8 0', 2, '#fff') + line('M100 34h8l-8 9h8M112 20h6l-6 7h6', 2.8, GOLD),
  twinkle: star(107, 44, 9, GOLD),
  shock: line('M96 26L102 14M106 35L117 26M32 26L26 14M22 35L11 26', 3.4, GOLD),
  sweat: `<g transform="translate(-86 -46) scale(1.900)">${drop(98, 45)}</g><g transform="translate(-8 -10) scale(1.300)">${drop(25, 41)}</g>`,
  // 요리사: 높은 모자
  chef: shape('M39 36C24 33 24 14 40 14C44 2 58 1 64 6C70 1 84 2 88 14C104 14 104 33 89 36L90 46Q77 40 64 40T38 46Z', '#fdfdfb') + line('M39 36Q64 29 89 36', 2.2, '#c3c9d6') + line('M50 17v11M64 14v13M78 17v11', 2.2, '#c3c9d6'),
  // 라멘집 사장님: 질끈 묶은 머리띠
  band: shape('M99 47L112 37L113 46L123 48L114 55L101 56Z', '#fdfdfb', 2.2) + shape('M29 45Q64 32 99 45L102 55Q64 42 26 55Z', '#fdfdfb', 2.4) + line('M38 43l-3 8M50 40l-2 8M64 39v8M78 40l2 8M90 43l3 8', 3, '#3f63b5'),
  // 록스타: 세운 머리와 검은 선글라스
  punk: shape('M41 38L36 20L49 25L50 7L62 19L72 3L76 20L91 12L87 38Q64 28 41 38Z', '#e0457b') + line('M50 32l-1-7M63 29v-8M76 32l1-8', 2.2, '#ff9dbd'),
  dark: shape('M28 59L57 60Q57 74 43 74Q29 73 28 59ZM71 60L100 59Q99 73 85 74Q71 74 71 60Z', '#1b1f30', 2.4) + line('M57 61H71', 3.4) + line('M35 63l4 6M78 63l4 6', 2.4, '#e0457b'),
  // 도사: 흰 눈썹과 긴 수염
  sage: shape('M30 60Q36 50 50 55Q53 58 49 60Q40 57 30 60ZM98 60Q92 50 78 55Q75 58 79 60Q88 57 98 60Z', '#fdfdfb', 2.2) + shape('M36 80Q46 69 64 77Q82 69 92 80Q94 92 80 97Q78 106 64 114Q50 106 48 97Q34 92 36 80Z', '#fdfdfb', 2.4) + line('M57 83Q64 88 71 83', 2.6) + line('M50 90Q52 98 57 103M64 94v11M78 90Q76 98 71 103', 2, '#c3c9d6'),
  // 닌자: 얼굴을 가린 두건과 이마 띠
  ninja: shape(`${BODY}M27 60Q21 68 29 77Q64 84 99 77Q107 68 101 60Q64 54 27 60Z`, '#333a5c').replace('<path ', '<path fill-rule="evenodd" ') + shape('M28 47Q64 34 100 47L103 58Q64 48 25 58Z', '#c2455d', 2.4) + shape('M50 41.500Q64 39 78 41.500V52Q64 49.500 50 52Z', '#d5dae6', 2) + flat('M56 48Q58 43 64 43Q62.500 46 66 48Z', '#6f7a94'),
  // 여행 가이드: 챙 모자
  visor: shape('M29 45Q64 31 99 45L101 53Q64 40 27 53Z', '#2f9e7e', 2.4) + shape('M31 52Q64 38 97 52Q101 59 92 58Q64 49 36 58Q27 59 31 52Z', '#237a61', 2.2),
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

// 모자를 쓰면 머리 지느러미는 모자 속에 있다. 값은 흰 겉선을 두를 모양
const HATS = {
  pirate: 'M20 42Q34 34 40 18Q52 8 64 13Q76 8 88 18Q94 34 108 42Z', driver: 'M31 32Q28 16 46 12Q64 7 82 12Q100 16 97 32Z', pilot: 'M27 30Q26 14 46 12Q64 7 82 12Q102 14 101 30Z',
  chef: 'M39 36C24 33 24 14 40 14C44 2 58 1 64 6C70 1 84 2 88 14C104 14 104 33 89 36Z', punk: 'M41 38L36 20L49 25L50 7L62 19L72 3L76 20L91 12L87 38Z',
};
const under = (d, w = 7.5) => `<path d="${d}" stroke-width="${w}"${w > 7.5 ? ' fill="none" stroke-linecap="round"' : ''}/>`;
// 지느러미에 든 것: [흰 겉선, 그림]. 지느러미보다 먼저 그려 쥔 것처럼 보인다. 그림 밖으로 잘리지 않게 겉선까지 x 2~126 안에 둔다
const TAG = '#f08a3c';
const HELD = {
  // 집게로 든 고기
  tongs: [under('M98 42Q99 32 111 33T124 43Q124 54 112 54T98 42Z') + under('M107 96L104 52M113 96L118 52', 13), line('M107 96L104 52M113 96L118 52', 5.4) + line('M107 96L104 52M113 96L118 52', 2.2, '#c9d0dd') + shape('M98 42Q99 32 111 33T124 43Q124 54 112 54T98 42Z', '#d2495a', 2.4) + line('M104 41q5-4 9 0M110 48q5-4 9-1', 2.4, '#ffd9d6')],
  // 라멘 그릇
  bowl: ['', line('M50 93q3-6 7-1q4-6 8-1q4-6 8-1q3-4 6 1', 4, INK) + line('M50 93q3-6 7-1q4-6 8-1q4-6 8-1q3-4 6 1', 2, '#f5d67a') + shape('M39 92H89Q88 104 78 112H50Q40 104 39 92Z', '#c9413c') + line('M44 98.500H84', 2.4, '#ffe9c2')],
  // 기타 (특정 상표 모양이 아니다)
  guitar: [under('M96 108L108 51L106 35Q113 38 121 30Q124 41 118 53L106 108Z'), shape('M96 108L109 50L117 52L106 108Z', '#d9a05b', 2.4) + line('M108 60l7 1.700M106 69l7 1.700M104 78l7 1.700', 2, '#8c5a2b') + shape('M108 51L106 35Q113 38 121 30Q124 41 118 53Z', '#8c3f2b', 2.4) + `<g fill="#f7f3e6"><circle cx="111" cy="42" r="1.700"/><circle cx="117" cy="39" r="1.700"/><circle cx="116" cy="46" r="1.700"/></g>`],
  // 사진기
  camera: [under('M69 54H80L84 48H98L102 55H117V84H69Z'), shape('M80 55L84 48H98L102 55Z', '#3a4056', 2.4) + shape('M73 54H113Q117 54 117 58V80Q117 84 113 84H73Q69 84 69 80V58Q69 54 73 54Z', '#4a5270') + shape('M91 57.500a11.500 11.500 0 1 0 .1 0Z', '#dfe5ef', 2.4) + shape('M91 62a7 7 0 1 0 .1 0Z', '#26304f', 2) + oval(88.500, 66, 2, 2.3, '#fff') + oval(110, 60.500, 2.600, 2.300, '#ff6b5e') + star(108, 38, 11, GOLD) + star(108, 38, 5.500, '#fff')],
  // 지팡이
  staff: [under('M110 108L112 50Q113 44 118 42T118 32T106 36', 15.5), line('M110 108L112 50Q113 44 118 42T118 32T106 36', 8) + line('M110 108L112 50Q113 44 118 42T118 32T106 36', 4, '#b57a45')],
  // 쇼핑백 둘
  bags: [under('M93 66H119L120.500 94H91.500ZM9 68H33L34.500 94H7.500Z') + under('M99.500 67Q99.500 55 106 55T112.500 67M15 69Q15 58 21 58T27 69', 10), line('M99.500 67Q99.500 55 106 55T112.500 67M15 69Q15 58 21 58T27 69', 2.8) + shape('M93 66H119L120.500 94H91.500Z', '#ef6f8f') + shape('M9 68H33L34.500 94H7.500Z', '#36a89a') + flat('M106 86L99 78.500Q97.500 73 102 73T106 76.500Q107.500 73 110 73T113 78.500Z', '#fff') + star(21, 79, 7, '#fff')],
  // 손목에 던질 별
  shuriken: [under('M110 48L114 60L125 64L114 68L110 80L106 68L95 64L106 60Z'), shape('M110 48L114 60L125 64L114 68L110 80L106 68L95 64L106 60Z', '#c3cad9', 2.4) + oval(110, 64, 2.400, 2.400, INK)],
  // 여행 깃발
  flag: [under('M117 7.500Q102 5 86 10Q93 18 87 28Q102 24 117 28Z') + under('M117.500 94V8', 13.5), line('M117.500 94V8', 6) + line('M117.500 94V8', 2.600, '#e8dcc3') + shape('M117 7.500Q102 5 86 10Q93 18 87 28Q102 24 117 28Z', TAG, 2.4) + flat('M94 22Q96 12 107 11Q103 15 107 22Z', '#fff')],
};
const RAISED = 'M116 106C122.300 96 121 84 112 79C103 77 96 83 98 91C99 97 100 101 99 106Z';

// 표정 이름 → [눈, 입, 머리에 쓴 것과 소품, 옷, 든 것]
const FACES = {
  '웃음': ['dot', 'smirk', 'none'], '신남': ['joy', 'open', 'spark'], '졸림': ['shut', 'small', 'sleep'], '냠냠': ['sparkle', 'yum', 'none'],
  '선장': ['dot', 'smirk', 'pirate'], '기관사': ['dot', 'open', 'driver', 'gloves'], '파일럿': ['none', 'smirk', 'pilot'], '기모노': ['arc', 'calm', 'none', 'kimono'],
  '윙크': ['wink', 'smirk', 'twinkle'], '놀람': ['wide', 'gasp', 'shock'], '식은땀': ['worry', 'wobble', 'sweat'], '감동': ['tears', 'calm', 'none'], '지침': ['tired', 'weary', 'sweat'], '모른 척': ['shut', 'yum', 'sweat'],
  '요리사': ['joy', 'open', 'chef', null, 'tongs'], '라멘집': ['arc', 'smirk', 'band', null, 'bowl'], '록스타': ['none', 'open', 'punk', null, 'guitar'], '사진사': ['dot', 'smirk', 'none', null, 'camera'],
  '도사': ['arc', 'none', 'sage', null, 'staff'], '쇼핑': ['wink', 'open', 'none', null, 'bags'], '닌자': ['sharp', 'none', 'ninja', 'ninja', 'shuriken'], '가이드': ['dot', 'open', 'visor', null, 'flag'],
};
export const drawnFaces = Object.keys(FACES);

const made = new Map();

export function sharkPicture(face) {
  const key = Object.hasOwn(FACES, face) ? face : '웃음';
  if (!made.has(key)) {
    const [eyes, mouth, head, outfit, item] = FACES[key];
    const robe = outfit === 'kimono';
    const hand = outfit === 'gloves' ? '#fdfdfb' : outfit === 'ninja' ? '#333a5c' : robe ? kimono.left : SKIN;
    const nail = outfit === 'gloves' ? '#b9bfcc' : outfit === 'ninja' ? '#565f8a' : SHADE;
    const hat = HATS[head];
    const [heldEdge, held] = (HELD[item] ?? ['', '']).map((x) => (x && !['bowl', 'bags', 'camera'].includes(item) ? `<g transform="translate(-5 0)">${x}</g>` : x));
    const right = item && !['bowl', 'bags'].includes(item) ? RAISED : RIGHT;
    const edge = `<g fill="#fff" stroke="#fff" stroke-width="7.500" stroke-linejoin="round"><path d="${hat ?? FIN}"/><path d="${BODY}"/><path d="${LEFT}"/><path d="${right}"/>${heldEdge}</g>`;
    const face = (eyes === 'none' ? '' : EYES[eyes]) + (mouth === 'none' ? '' : MOUTHS[mouth]);
    const svg = edge + (hat ? '' : shape(FIN, SKIN) + flat('M64 32C64 24 66 17 71 12C69 19 70 26 74.500 32Z', SHADE)) + shape(BODY, SKIN)
      + flat('M29 106C25 80 40 71 64 71S103 80 99 106Z', BELLY) + gills + blush + (head === 'ninja' ? wear.ninja + face : face)
      + (robe ? kimono.body + kimono.hair : '') + (head === 'ninja' ? '' : wear[head]) + (head === 'pilot' ? wear.shades : head === 'punk' ? wear.dark : '') + held
      + shape(LEFT, hand) + shape(right, hand) + (robe ? kimono.sleeves : line(`M21 98v7M28 98v7${right === RIGHT ? 'M100 98v7M107 98v7' : ''}`, 2, nail));
    made.set(key, `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="2 0 124 106">${svg}</svg>`)}`);
  }
  return made.get(key);
}
