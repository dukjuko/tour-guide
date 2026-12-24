// 식단표의 음식 그림 (2026-12-24). 이름은 진행용 파일의 `식단`·`간식` 줄에 적는 그림 이름이다 (docs/format.md).
// 앱 안에서 그려 인터넷이 없어도 보인다. 이름이 없거나 모르는 이름이면 빈 접시를 쓴다.
// 같은 날 덕주 요청으로 명암·윤기·건더기 결이 보이는 그림으로 바꿨다. 크기는 96×96, 비스듬히 내려다본 모습이고 빛은 왼쪽 위에서 온다.
// 움직임과 흐림 효과(filter)는 쓰지 않고, 한 번 만든 그림은 다시 쓴다 (배터리 원칙).

const f1 = (n) => Math.round(n * 10) / 10;

// 그릴 때마다 같은 모양이 나오는 난수 (밥알, 튀김옷 같은 결에 쓴다)
function seeded(seed) {
  let s = seed;
  return () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
}

// 색 번짐. 이름을 붙여 fill="url(#이름)"으로 쓴다. dir: v 위→아래, h 왼쪽→오른쪽, r 왼쪽 위에서 둥글게
function shade(id, dir, ...colors) {
  const stops = colors.map((c, i) => `<stop offset="${f1((i / (colors.length - 1)) * 100)}%" stop-color="${c}"/>`).join('');
  if (dir === 'r') return `<radialGradient id="${id}" cx="36%" cy="28%" r="78%">${stops}</radialGradient>`;
  return `<linearGradient id="${id}" x1="0" y1="0" x2="${dir === 'h' ? 1 : 0}" y2="${dir === 'h' ? 0 : 1}">${stops}</linearGradient>`;
}

const oval = (cx, cy, rx, ry, fill, more = '') => `<ellipse cx="${f1(cx)}" cy="${f1(cy)}" rx="${rx}" ry="${ry}" fill="${fill}" ${more}/>`;
const path = (d, fill, more = '') => `<path d="${d}" fill="${fill}" ${more}/>`;
const line = (d, color, width, more = '') => `<path d="${d}" stroke="${color}" stroke-width="${width}" fill="none" stroke-linecap="round" stroke-linejoin="round" ${more}/>`;
const at = (x, y, turn, art, scale = 1) => `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${scale})">${art}</g>`;
const ground = (cx = 48, cy = 86, rx = 34, ry = 5) => oval(cx, cy, rx, ry, '#3a2008', 'opacity=".22"');
const steam = (x, y) => line(`M${x} ${y}q-5-5 0-10t0-10M${x + 13} ${y - 1}q-5-5 0-9t0-9`, '#fff', 3, 'opacity=".5"');

// 타원 안에 흩뿌린 작은 알갱이 (밥알, 깨, 튀김옷)
function grains({ seed, n, cx, cy, rx, ry, w = 2.2, h = 1.2, colors }) {
  const r = seeded(seed);
  let out = '';
  for (let i = 0; i < n; i += 1) {
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r());
    const x = f1(cx + Math.cos(a) * d * rx);
    const y = f1(cy + Math.sin(a) * d * ry);
    out += `<ellipse cx="${x}" cy="${y}" rx="${w}" ry="${h}" fill="${colors[Math.floor(r() * colors.length)]}" transform="rotate(${Math.round(r() * 180)} ${x} ${y})"/>`;
  }
  return out;
}

// 국수 가닥. 어두운 선 위에 밝은 선을 겹쳐 둥글게 보인다
function noodles({ seed, cx, cy, rx, ry, n = 11, dark, light, curl = 3, w = 2.6 }) {
  const r = seeded(seed);
  let out = '';
  for (let i = 0; i < n; i += 1) {
    const t = (i / (n - 1)) * 2 - 1;
    const half = rx * Math.sqrt(1 - t * t * 0.86);
    const y = cy + t * ry;
    const c = curl * (0.6 + r() * 0.8);
    const q = half / 4;
    const d = `M${f1(cx - half)} ${f1(y + r() * 2)}q${f1(q)} ${f1(-c * 2)} ${f1(q * 2)} 0t${f1(q * 2)} 0 ${f1(q * 2)} 0 ${f1(q * 2)} ${f1(r() * 2 - 1)}`;
    out += line(d, dark, w + 1.2) + line(d, light, w);
  }
  return out;
}

const onion = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><ellipse rx="3.6" ry="2.7" fill="#3f8a35"/><ellipse cy="-.5" rx="2.9" ry="2" fill="#a9d977"/><ellipse cy="-.3" rx="1.4" ry=".9" fill="#5c9a41"/></g>`;
const onions = (...xy) => xy.map(([x, y, s]) => onion(x, y, s)).join('');

const halfEgg = (x, y, turn = 0, s = 1, yolk = '#f39a1f') => at(x, y, turn,
  oval(0, 1.6, 10.5, 8, '#b98a4a') + oval(0, 0, 10.5, 7.8, '#fffdf5') + oval(0, .4, 6, 4.6, '#d9780f') + oval(0, 0, 5.6, 4.2, yolk) + oval(-1.8, -1.4, 2, 1.1, '#ffe0a0', 'opacity=".9"'), s);

// 얇게 썬 고기: 비계 띠와 결
const slice = (x, y, turn, s = 1, [edge, lean, fat] = ['#8e5232', '#d79a78', '#f8e3d0']) => at(x, y, turn,
  path('M-13 1C-13-7-5-9 2-8.500S14-5 13 2 5 9-3 8.500-13 7-13 1Z', edge) + path('M-12 0C-12-7-5-8.500 2-8S13-5 12 1 5 7.500-3 7-12 6-12 0Z', lean)
  + line('M-9-1C-7-6 2-7 8-4M-7 4C-2 1 4 3 8 1', fat, 2.2) + line('M-4-1C0-3 4-2 6-1', edge, 1, 'opacity=".5"'), s);

// 라멘에 올리는 것들
const rolledPork = (x, y, s) => at(x, y, -8, oval(0, 2, 13, 9.5, '#5f3018', 'opacity=".5"') + oval(0, 0, 13, 9.5, '#8a4a28') + oval(0, 0, 11.6, 8.200, '#dba283')
  + line('M-9 2C-10-6 7-9 9-1S-3 7-5 1 3-4 4 0', '#fbe9da', 2.4) + line('M-7-3C-3-7 4-7 7-4', '#b06f50', 1, 'opacity=".7"'), s);
const naruto = (x, y, s) => at(x, y, -6, oval(0, 1.8, 9.5, 7, '#b9ab90') + [0, 45, 90, 135, 180, 225, 270, 315].map((d) => oval(8 * Math.cos((d * Math.PI) / 180), 5.8 * Math.sin((d * Math.PI) / 180), 2.6, 2.1, '#fffdf8')).join('')
  + oval(0, 0, 8.6, 6.300, '#fffdf8') + line('M-5 1C-5-5 5-5.500 5 0S-2 4-2 .5 1.500-1.800 1.800 .3', '#e8517f', 1.9), s);
// 가는 생면을 가지런히 접어 올린 모양
const straightNoodles = () => [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) => {
  const d = `M${12 + i} ${f1(37 + i * 2.1)}C${26 + i} ${f1(47 + i * 1.7)} ${52 + i} ${f1(30 + i * 2.4)} ${84 - i} ${f1(41 + i * 1.9)}`;
  return line(d, '#c79a4a', 2.6) + line(d, '#fdeebb', 1.7);
}).join('');
// 그릇 겉의 뇌문(번개무늬) 띠
const meander = (color) => [31, 44, 57, 70, 83, 97, 110, 123, 136, 149].map((deg) => {
  const a = (deg * Math.PI) / 180;
  const turn = (Math.atan2(-26 * Math.cos(a), 43 * Math.sin(a)) * 180) / Math.PI;
  return at(f1(48 + 41.500 * Math.cos(a)), f1(47.5 + 26 * Math.sin(a)), Math.round(turn), line('M-3.400 2.600V-2.600H3.400V2.600H-1.200V0H1.200', color, 1.300), f1(0.6 + 0.4 * Math.sin(a)));
}).join('');

// 그릇: 바깥(color 밝음·중간·어두움), 테두리, 국물 위에 inside를 올린다
function bowl({ color, rim, soup, inside, foot = true, handles = '', band = '' }) {
  return `<defs>${shade('b', 'h', color[1], color[0], color[1], color[2])}${shade('s', 'r', ...soup)}${shade('i', 'v', color[2], color[1])}<clipPath id="c"><ellipse cx="48" cy="40" rx="37.500" ry="21.500"/></clipPath></defs>`
    + ground() + handles
    + (foot ? path('M33 78H63L61 87Q48 90 35 87Z', color[2]) : '')
    + path('M5 40C6 66 25 84 48 84S90 66 91 40Z', 'url(#b)')
    + band + line('M14 58C19 69 27 75 36 78', '#fff', 3, 'opacity=".28"')
    + oval(48, 40, 43, 26, rim) + oval(48, 40.8, 40, 23.600, 'url(#i)') + oval(48, 42, 37.5, 20.5, 'url(#s)')
    + `<g clip-path="url(#c)">${inside}</g>`
    + line('M7.500 45C13 58 29 64.500 48 64.500S83 58 88.500 45', '#fff', 1.6, 'opacity=".45"');
}

const oil = '<g fill="#ffe3a0" opacity=".55"><circle cx="20" cy="47" r="2"/><circle cx="26" cy="53" r="1.4"/><circle cx="72" cy="52" r="1.8"/><circle cx="62" cy="57" r="1.3"/><circle cx="78" cy="45" r="1.3"/></g>';

const chopsticks = line('M60 60L95 17M66 62L95 26', '#5f3416', 3.6) + line('M60 59L94.500 16.500M66 61L94.500 25.500', '#b9763a', 1.8);

const ART = {
  // 일본 라멘: 뇌문 무늬 그릇, 뽀얀 국물, 가는 면, 말이 차슈, 나루토, 멘마, 김. 한국 라면(노란 냄비, 빨간 국물)과 한눈에 구별되게 (2026-12-24 덕주 요청)
  '라멘': () => bowl({
    color: ['#ffffff', '#e9e4da', '#a9a08e'], rim: '#c62f25', soup: ['#fff3d2', '#f0d59a', '#c99b52'], band: meander('#c62f25'),
    inside: at(70, 27, 12, path('M-9-26H9V12H-9Z', '#0f1f19') + path('M-7.500-25H8V12H-7.500Z', '#234236') + line('M-5-20H6M-5-15H6M-5-10H6M-5-5H6', '#4c7663', 1)) + at(82, 32, 24, path('M-8-22H8V12H-8Z', '#0f1f19') + path('M-6.500-21H7V12H-6.500Z', '#1d382d') + line('M-4-16H5M-4-11H5M-4-6H5', '#4c7663', 1))
      + straightNoodles() + '<g fill="#fffdf0" opacity=".8"><circle cx="17" cy="46" r="1.800"/><circle cx="22" cy="52" r="1.300"/><circle cx="76" cy="50" r="1.600"/><circle cx="70" cy="55" r="1.200"/></g>'
      + rolledPork(27, 33, 1.06) + rolledPork(45, 28, 1) + line('M65 41L79 45M64 45L77 49.500M66 37.500L80 41', '#7d4c18', 4.4) + line('M65 40.500L79 44.500M64 44.500L77 49M66 37L80 40.500', '#d9a24e', 2.7)
      + halfEgg(57, 40, 8, .95, '#f08a1c') + naruto(37, 50, 1.05) + onions([51, 52, 1], [56, 50, .9], [54, 56, 1], [60, 54, .9], [48, 56, .8]),
  }),
  '소바': () => bowl({
    color: ['#5b80b5', '#2e4f82', '#16294a'], rim: '#e9eef4', soup: ['#8a5227', '#633414', '#3f1d08'],
    inside: noodles({ seed: 11, cx: 47, cy: 43, rx: 33, ry: 16, n: 13, dark: '#6e5138', light: '#c3a27c', curl: 2.6, w: 2.3 }) + oil
      + at(33, 34, -12, path('M-11 5C-12-6 12-6 11 5Z', '#d9557b') + path('M-9 5C-9.500-3.500 9.500-3.500 9 5Z', '#fffaf5')) + at(43, 31, 6, path('M-11 5C-12-6 12-6 11 5Z', '#d9557b') + path('M-9 5C-9.500-3.500 9.500-3.500 9 5Z', '#fffaf5'))
      + onions([58, 38, 1.1], [64, 42, 1], [56, 44, 1], [62, 47, 1.1], [68, 37, .9], [55, 50, .9]),
  }) + chopsticks,
  '고기': () => `<defs>${shade('b', 'h', '#5b5f66', '#33363b', '#141517')}${shade('g', 'r', '#ffb347', '#e0521a', '#5e1606')}${shade('m', 'r', '#e8756a', '#bf3a35', '#852020')}<clipPath id="c"><ellipse cx="48" cy="43" rx="38" ry="25"/></clipPath></defs>`
    + ground() + path('M5 43C7 68 25 83 48 83S89 68 91 43Z', 'url(#b)') + oval(48, 43, 43, 29, '#6d7279') + oval(48, 43, 38.5, 25.5, 'url(#g)')
    + `<g clip-path="url(#c)">${[14, 22, 30, 38, 46, 54, 62, 70, 78].map((x) => line(`M${x} 14V72`, '#24262a', 1.8)).join('')}${[24, 32, 40, 48, 56, 64].map((y) => line(`M6 ${y}H90`, '#3a3d42', 1.8)).join('')}</g>`
    + [[33, 35, -18, 1.25], [62, 33, 14, 1.2], [47, 54, -4, 1.35]].map(([x, y, t, s]) => at(x, y, t,
      oval(1, 3, 15, 8.500, '#2a0c06', 'opacity=".45"') + path('M-15 1C-16-7-7-10 1-9S16-7 15 1 8 9-1 8.500-14 8-15 1Z', 'url(#m)')
      + line('M-11-3C-7-7-1-4 2-7M-12 3C-7-1-3 3 1 0S8 1 12-2M-5 6C-1 3 5 6 9 3M4-4C7-6 10-5 12-6', '#ffe4d8', 1.7) + line('M-9 0L-6-6M-1 5L3-5M8 4L11-3', '#5c1812', 1.6, 'opacity=".55"') + line('M-12-3C-9-8-3-9 2-8', '#fff', 1.4, 'opacity=".5"'), s)).join('')
    + steam(42, 21),
  '전골': () => bowl({
    color: ['#6b7078', '#363a40', '#141619'], rim: '#4a4f56', soup: ['#b06a2c', '#84451a', '#54270c'], foot: false,
    handles: line('M6 44H1.500V52H8M90 44H94.500V52H88', '#25282c', 5),
    inside: [[20, 34], [27, 28], [24, 40]].map(([x, y]) => at(x, y, -10, path('M-10 4Q-12-5-4-5Q0-12 5-5Q13-5 10 4Z', '#2f7a35') + line('M-6 3Q-5-3-3-4M0 3V-7M6 3Q6-3 4-4', '#8fce6d', 1.3))).join('')
      + slice(45, 26, 6, 1.1, ['#6d2f22', '#b9665a', '#f3d3c6']) + slice(58, 30, 16, 1.05, ['#6d2f22', '#c2766a', '#f6dcd0']) + slice(50, 35, -6, 1, ['#6d2f22', '#ad5a4e', '#f3d3c6'])
      + [[70, 40], [64, 50]].map(([x, y]) => path(`M${x - 8} ${y - 4}L${x + 2} ${y - 7}L${x + 9} ${y - 3}L${x - 1} ${y}Z`, '#fffaf0') + path(`M${x - 8} ${y - 4}L${x - 1} ${y}V${y + 8}L${x - 8} ${y + 4}Z`, '#ecdcc0') + path(`M${x + 9} ${y - 3}L${x - 1} ${y}V${y + 8}L${x + 9} ${y + 4}Z`, '#d6bf98') + line(`M${x - 4} ${y - 4}L${x + 3} ${y - 6}M${x} ${y - 2}L${x + 6} ${y - 4}`, '#c08a4a', 1.5)).join('')
      + oval(37, 49.500, 10, 7.5, '#4a2713') + oval(37, 48, 10, 7, '#7d4a26') + line('M31 48H43M34 44L40 52M40 44L34 52', '#f1dcb8', 1.8)
      + [[50, 54], [22, 49]].map(([x, y]) => oval(x, y + 2.500, 4.5, 3.4, '#c9d3a5') + oval(x, y, 4.5, 3.4, '#f8fbe9') + oval(x, y, 2.4, 1.7, '#cfdcae')).join('') + oil,
  }) + steam(42, 18),
  '주먹밥': () => {
    const one = (seed) => path('M0-34C7-34 34 12 32 22C31 30-31 30-32 22C-34 12-7-34 0-34Z', 'url(#r)')
      + `<g clip-path="url(#c)">${grains({ seed, n: 150, cx: 0, cy: 2, rx: 33, ry: 31, w: 2.9, h: 1.5, colors: ['#fff', '#fff', '#f3eee0', '#e4dcc8', '#fffdf6'] })}</g>`
      + path('M-15 5C-5 3 5 3 15 5L16.500 27.500C6 29-6 29-16.500 27.500Z', 'url(#n)') + line('M-10 8L-11 25M-3 7V26M4 7L5 26M10 8L12 25', '#5a8a72', .9, 'opacity=".55"') + line('M-13.500 7C-5 5 5 5 13.500 7', '#7fa893', 1.2, 'opacity=".7"');
    return `<defs>${shade('r', 'r', '#ffffff', '#f7f2e6', '#cfc4aa')}${shade('n', 'h', '#2c4c3e', '#1a3228', '#0c1a14')}<clipPath id="c"><path d="M0-34C7-34 34 12 32 22C31 30-31 30-32 22C-34 12-7-34 0-34Z"/></clipPath></defs>`
      + ground(48, 84, 40, 6) + at(66, 48, 9, one(3), .78) + at(38, 54, -4, one(5));
  },
  '장어': () => `<defs>${shade('e', 'v', '#d98a3a', '#a4551c', '#6a2c0b')}${shade('f', 'h', '#4a2a22', '#23100c')}${shade('r', 'v', '#fffdf6', '#e9dfc8')}</defs>`
    + ground(48, 85, 42, 6) + path('M4 34L92 34L88 80Q88 84 84 84H12Q8 84 8 80Z', 'url(#f)') + path('M12 14H84L93 36V66H3V36Z', '#2b130e') + path('M15 17H81L89 37V62H7V37Z', '#b3271d') + path('M17 21H79L86 39V60H10V39Z', 'url(#r)')
    + grains({ seed: 9, n: 90, cx: 48, cy: 41, rx: 37, ry: 19, w: 2.5, h: 1.3, colors: ['#fff', '#f1e9d6', '#dfd3b6'] })
    + [22, 41].map((y, k) => path(`M${15 - k * 3} ${y + 2}Q48 ${y - 3} ${81 + k * 3} ${y + 2}L${83 + k * 3} ${y + 15}Q48 ${y + 20} ${13 - k * 3} ${y + 15}Z`, 'url(#e)')
      + line(`M${15 - k * 3} ${y + 9}Q48 ${y + 7} ${81 + k * 3} ${y + 9}`, '#4f1f07', 1.8)
      + [22, 32, 42, 52, 62, 72].map((x) => line(`M${x} ${y + 2}Q${x - 2} ${y + 8} ${x} ${y + 15}`, '#5b2509', 1.7, 'opacity=".6"')).join('')
      + line(`M${19 - k * 3} ${y + 4}Q46 ${y} ${72} ${y + 3}`, '#ffd79a', 2.2, 'opacity=".8"') + line(`M${20 - k * 3} ${y + 12.500}Q40 ${y + 12} 58 ${y + 13}`, '#ffc37a', 1.4, 'opacity=".55"')).join('')
    + at(70, 33, 20, path('M0 7C-7 3-6-6 0-10C6-6 7 3 0 7Z', '#3f8a35') + line('M0 6V-7M0 0L-3-3M0 0L3-3', '#b5e08a', 1)) + line('M9 68H87', '#fff', 1.6, 'opacity=".22"'),
  '꼬치': () => {
    const meat = (x, k) => at(x, 0, k * 14 - 7, path('M-7.500-5C-6-10 5-10 7-6S9 5 5 8-6 9-8 5-9-1-7.500-5Z', 'url(#m)') + line('M-4-6Q1-8 4-5', '#ffd99a', 2.1, 'opacity=".9"') + line('M-5 3Q0 6 4 3', '#4a1c08', 1.9, 'opacity=".65"') + line('M-6-1L-2 0', '#4a1c08', 1.3, 'opacity=".5"'));
    const leek = (x) => `<rect x="${x - 3.5}" y="-8" width="7" height="16" rx="2.500" fill="url(#l)"/>` + line(`M${x - 1.5}-6V6M${x + 1}-6V6`, '#7fae55', .9) + line(`M${x - 3}-3H${x + 3}`, '#8a5a22', 1.6, 'opacity=".6"');
    const stick = line('M-37 0H40', '#8a6234', 3) + line('M-37-.5H40', '#e8c78c', 1.6) + meat(-22, 1) + leek(-11.5) + meat(0, 0) + leek(11.500) + meat(23, 1);
    return `<defs>${shade('m', 'r', '#d98a3f', '#a2521b', '#58230a')}${shade('l', 'h', '#d9efae', '#f8fbe4', '#a3c878')}${shade('p', 'r', '#ffffff', '#dfe7ec', '#a9b8c2')}</defs>`
      + ground(48, 82, 42, 7) + oval(48, 56, 45, 28, '#8fa0ac') + oval(48, 53.5, 45, 28, 'url(#p)') + oval(48, 54, 36, 21, '#c3d0d8', 'opacity=".5"')
      + at(45, 33, -13, oval(0, 7, 34, 5, '#40301c', 'opacity=".25"') + stick, .98) + at(48, 50, -13, oval(0, 7, 34, 5, '#40301c', 'opacity=".25"') + stick) + at(52, 67, -13, oval(0, 7, 34, 5, '#40301c', 'opacity=".25"') + stick, .98);
  },
  '양식': () => `<defs>${shade('p', 'r', '#ffffff', '#f3f1ec', '#c4c0b6')}${shade('h', 'r', '#b5703a', '#7c4019', '#43200a')}${shade('u', 'r', '#8a3b16', '#5e210a', '#371004')}${shade('t', 'v', '#ffe9a6', '#eab549')}</defs>`
    + ground(48, 82, 42, 7) + oval(48, 54, 46, 32, '#aaa498') + oval(48, 51, 46, 32, 'url(#p)') + oval(48, 52, 35, 23, '#dedad0') + oval(48, 53, 34, 22, '#fbfaf6')
    + [[26, 37], [34, 33], [31, 41]].map(([x, y]) => path(`M${x - 2} ${y + 3}h4l1 6h-6Z`, '#9cc874') + `<g fill="#2f7a2f"><circle cx="${x - 4}" cy="${y}" r="4.300"/><circle cx="${x + 4}" cy="${y}" r="4.300"/><circle cx="${x}" cy="${y - 4}" r="4.800"/></g><g fill="#69b04e"><circle cx="${x - 5}" cy="${y - 1.5}" r="1.500"/><circle cx="${x - 1}" cy="${y - 5.5}" r="1.700"/><circle cx="${x + 3}" cy="${y - 1.5}" r="1.500"/></g>`).join('')
    + [[52, 32, 12], [61, 34, -18], [57, 38, 40], [69, 39, 14]].map(([x, y, t]) => at(x, y, t, '<rect x="-8" y="-2.600" width="16" height="5.200" rx="1.600" fill="url(#t)"/>' + line('M-6-1.200H6', '#fff6d2', 1.1))).join('')
    + [[23, 50], [27, 56]].map(([x, y]) => oval(x, y + 1.6, 5.5, 4, '#b8480c') + oval(x, y, 5.5, 4, '#f5872e') + oval(x, y, 2.4, 1.7, '#ffb566')).join('')
    + oval(54, 59, 25, 13, 'url(#u)') + oval(54, 54, 21, 12, '#35160a') + oval(54, 52, 21, 12.500, 'url(#h)') + path('M34 50C36 41 46 39 55 39.500S74 43 75 51C72 56 69 50 65 54S58 60 54 54 46 57 42 53 36 55 34 50Z', 'url(#u)')
    + line('M42 45Q50 41 60 43', '#f0b27a', 2.6, 'opacity=".85"') + oval(66, 47, 2.6, 1.3, '#f0b27a', 'opacity=".7"'),
  '백반': () => {
    const cup = (x, y, id, rim, inside) => ground(x, y + 24, 16, 3) + path(`M${x - 21} ${y}C${x - 20} ${y + 14} ${x - 10} ${y + 24} ${x} ${y + 24}S${x + 20} ${y + 14} ${x + 21} ${y}Z`, `url(#${id})`) + oval(x, y, 21, 9.500, rim) + inside + line(`M${x - 15} ${y + 11}Q${x - 11} ${y + 18} ${x - 6} ${y + 20}`, '#fff', 2, 'opacity=".35"');
    return `<defs>${shade('w', 'h', '#40649b', '#6d92c6', '#1f3a66')}${shade('k', 'h', '#8c241c', '#c2453a', '#4a0d09')}${shade('r', 'r', '#ffffff', '#f8f4ea', '#cfc5ae')}${shade('f', 'v', '#5d7f92', '#c9d8dc', '#e6b25e')}${shade('d', 'v', '#f4f1ea', '#c9c2b2')}</defs>`
      + ground(48, 44, 44, 5) + path('M10 12H88L94 40Q94 43 91 43H5Q2 43 2 40Z', 'url(#d)') + path('M14 15H84L89 37H7Z', '#fffdf8')
      + path('M14 27C24 13 48 12 68 22L84 14Q81 26 85 37L68 31C48 41 24 39 14 27Z', 'url(#f)') + line('M31 18L37 35M42 16L48 36M53 17L58 34', '#6b3d12', 2.4, 'opacity=".75"') + line('M22 20Q42 13 64 22', '#fff', 1.6, 'opacity=".6"') + '<circle cx="21.500" cy="25" r="2.600" fill="#fff"/><circle cx="21.500" cy="25" r="1.300" fill="#1c2226"/>' + line('M27 19Q30 26 27 33', '#48626f', 1.4)
      + path('M72 34C74 28 84 28 87 34Z', '#ffe27a') + line('M76 33L79 30M82 33L80 30', '#fff8d5', 1)
      + cup(25, 60, 'w', '#e9eff6', path('M7 60C8 42 42 42 43 60C38 67 12 67 7 60Z', 'url(#r)') + grains({ seed: 4, n: 60, cx: 25, cy: 56, rx: 15, ry: 8, w: 2.2, h: 1.2, colors: ['#fff', '#f1ead9', '#e2d8c0'] }))
      + cup(71, 62, 'k', '#e0695c', oval(71, 62.500, 18, 7.5, '#a4682c') + oval(68, 61.500, 11, 4, '#c99250', 'opacity=".8"') + '<rect x="62" y="59" width="6" height="4" rx=".8" fill="#fffaf0"/><rect x="73" y="62" width="6" height="4" rx=".8" fill="#fffaf0"/>' + path('M70 59Q75 56 80 60Q75 61 70 59Z', '#234a35') + onions([68, 66, .7], [80, 62, .7]));
  },
  '국밥': () => bowl({
    color: ['#5c5148', '#35302c', '#15110f'], rim: '#3f3833', soup: ['#fffaf0', '#f0e5cf', '#cdbb9a'], foot: false,
    inside: grains({ seed: 21, n: 40, cx: 50, cy: 52, rx: 26, ry: 8, w: 2.3, h: 1.2, colors: ['#fff', '#fffdf6', '#e6dac0'] })
      + slice(29, 36, -16, 1.12, ['#8b5a44', '#c9917a', '#f7e4d6']) + slice(45, 31, 4, 1.12, ['#8b5a44', '#d2a08a', '#fbeadf']) + slice(61, 34, 16, 1.1, ['#8b5a44', '#c9917a', '#f7e4d6'])
      + onions([38, 46, 1.2], [45, 43, 1.1], [51, 47, 1.2], [44, 50, 1.1], [58, 45, 1], [34, 51, .9], [55, 52, .9])
      + path('M63 48C66 42 76 42 78 48C78 53 64 54 63 48Z', '#b3261a') + oval(69, 46, 3, 1.4, '#f0836a', 'opacity=".8"') + '<g fill="#7a1a10"><circle cx="66" cy="49" r=".9"/><circle cx="72" cy="50" r=".9"/><circle cx="75" cy="47.500" r=".8"/></g>',
  }) + steam(41, 18),
  '밀면': () => bowl({
    color: ['#f6f9fb', '#b6c2cc', '#6d7c88'], rim: '#eef3f6', soup: ['#f0d9a0', '#d9b76c', '#a67d38'],
    inside: noodles({ seed: 17, cx: 47, cy: 41, rx: 31, ry: 14, n: 13, dark: '#b9954a', light: '#fbeec2', curl: 2.4, w: 2 })
      + [[19, 49], [74, 51], [66, 56]].map(([x, y]) => `<rect x="${x - 4}" y="${y - 3}" width="8" height="6" rx="1.500" fill="#fff" opacity=".7"/>`).join('')
      + slice(31, 32, -14, 1, ['#80503a', '#bd8468', '#f3dccb']) + [0, 1, 2, 3, 4].map((i) => line(`M${57 + i * 3} ${27 + i}L${66 + i * 3} ${38 + i}`, '#3c7f34', 2.6) + line(`M${57.5 + i * 3} ${27 + i}L${66 + i * 3} ${37.5 + i}`, '#c4e59a', 1.4)).join('')
      + path('M35 42C36 33 52 31 58 39C61 46 52 51 45 50S34 48 35 42Z', '#c02c1a') + path('M38 40C41 35 50 35 54 39C50 41 43 40 38 40Z', '#ee6a45', 'opacity=".8"') + grains({ seed: 5, n: 10, cx: 47, cy: 43, rx: 9, ry: 5, w: 1.3, h: .8, colors: ['#ffeec4'] }) + halfEgg(62, 48, 6, .92, '#f7b733'),
  }),
  '라면': () => bowl({
    color: ['#ffe48a', '#e2ab2b', '#94640c'], rim: '#ffefb0', soup: ['#ee6a30', '#cc3d18', '#8a1f0a'], foot: false,
    handles: line('M9 42Q2 40 3 47T10 51M87 42Q94 40 93 47T86 51', '#8f620f', 4.6) + line('M8 41.500Q3 40.500 3.500 46M88 41.500Q93 40.500 92.500 46', '#ffe08a', 1.8),
    inside: noodles({ seed: 29, cx: 47, cy: 42, rx: 33, ry: 16, n: 12, dark: '#c47a1c', light: '#ffdc7c', curl: 5, w: 2.8 }) + '<g fill="#ffb27a" opacity=".6"><circle cx="17" cy="48" r="1.900"/><circle cx="77" cy="49" r="1.900"/><circle cx="70" cy="54" r="1.400"/></g>'
      + path('M36 34C40 26 58 26 62 34C68 40 60 48 49 47S30 42 36 34Z', '#fffdf4') + oval(50, 38, 8, 6, '#e98a12') + oval(49.5, 37, 7.5, 5.4, '#ffb52e') + oval(47, 35, 2.6, 1.4, '#fff0c0') + onions([30, 46, 1.1], [36, 51, 1], [66, 45, 1.1], [58, 51, 1], [29, 35, .9], [70, 36, .9]),
  }) + steam(41, 17),
  '치킨': () => {
    const crust = (seed, cx, cy, rx, ry) => grains({ seed, n: 46, cx, cy, rx, ry, w: 3.4, h: 2.2, colors: ['#f0b050', '#d98a2c', '#b9661a', '#e59d3e', '#9a4e10'] }) + grains({ seed: seed + 1, n: 16, cx: cx - rx * .25, cy: cy - ry * .35, rx: rx * .6, ry: ry * .5, w: 1.8, h: 1, colors: ['#ffdf98', '#ffd07a'] });
    const bone = (x, y) => line(`M${x - 13} ${y - 13}L${x} ${y}`, '#cbb99a', 8) + line(`M${x - 13} ${y - 13}L${x} ${y}`, '#fffaf0', 5.6) + `<g fill="#cbb99a"><circle cx="${x + 4}" cy="${y - 2}" r="5.200"/><circle cx="${x - 1}" cy="${y + 4}" r="5.200"/></g><g fill="#fffaf0"><circle cx="${x + 3.5}" cy="${y - 2.5}" r="4.200"/><circle cx="${x - 1.5}" cy="${y + 3.5}" r="4.200"/></g>`;
    const leg = (seed) => bone(74, 74) + path('M12 22C20 6 46 6 56 22C64 34 66 48 70 58C70 66 64 71 58 69C46 64 28 64 17 54C7 45 6 33 12 22Z', 'url(#m)') + `<g clip-path="url(#c)">${crust(seed, 36, 38, 30, 31)}</g>` + line('M18 24C24 14 38 12 46 18', '#ffe9b4', 2.6, 'opacity=".7"');
    return `<defs>${shade('m', 'r', '#eaa443', '#c27220', '#7a3a0a')}<clipPath id="c"><path d="M12 22C20 6 46 6 56 22C64 34 66 48 70 58C70 66 64 71 58 69C46 64 28 64 17 54C7 45 6 33 12 22Z"/></clipPath></defs>`
      + ground(48, 86, 40, 5) + at(90, 6, 0, `<g transform="scale(-.78 .78)">${leg(41)}</g>`) + at(2, 13, 0, leg(33), .97);
  },
  '김밥': () => {
    const roll = (x, y, s, seed) => at(x, y, 0, path('M-21 0V11C-21 21-10 26 0 26S21 21 21 11V0Z', 'url(#n)') + oval(0, 0, 21, 17, '#12241b') + oval(0, 0, 19, 15.2, '#fbf7ea')
      + grains({ seed, n: 70, cx: 0, cy: 0, rx: 17, ry: 13.4, w: 2, h: 1.1, colors: ['#fff', '#fff', '#eae2cd', '#dccfb2'] })
      + '<rect x="-10" y="-8" width="9" height="7.500" rx="1.200" fill="#f7c52f"/><rect x="0" y="-9" width="6.500" height="8" rx="1.200" fill="#e4662c"/><rect x="-9" y="0" width="8" height="7" rx="1.200" fill="#e98a92"/><path d="M0 1Q6-3 10 1Q12 7 6 8.500Q0 9 0 1Z" fill="#2f7d33"/><circle cx="9.500" cy="-3.500" r="3.200" fill="#f3dc4e"/>'
      + line('M-9-6.500H-3M1.500-7.500H5M-8 1.500H-3M2.500 3Q6 1 8 3', '#fff', 1.1, 'opacity=".55"') + line('M-17 10Q-13 19-5 22', '#5f8b76', 1.8, 'opacity=".7"'), s);
    return `<defs>${shade('n', 'h', '#33564a', '#1b342a', '#0a1711')}</defs>` + ground(48, 84, 42, 6) + roll(65, 26, .92, 3) + roll(27, 33, .98, 8) + roll(59, 57, 1.08, 14);
  },
  '달걀': () => `<defs>${shade('e', 'r', '#7d767a', '#3b3639', '#131113')}${shade('w', 'r', '#ffffff', '#f7f1e4', '#cfc4ae')}${shade('y', 'r', '#ffd976', '#f0a42a', '#c4740d')}</defs>`
    + ground(48, 82, 42, 7) + path('M36 6C53 6 65 32 65 49S53 77 36 77 7 66 7 49 19 6 36 6Z', 'url(#e)')
    + grains({ seed: 13, n: 60, cx: 36, cy: 47, rx: 24, ry: 26, w: 1.1, h: .8, colors: ['#8b8388', '#1b181a', '#5b5458'] }) + line('M20 34C23 22 29 16 35 14', '#fff', 5, 'opacity=".45"') + oval(19, 43, 2, 3.6, '#fff', 'opacity=".35"')
    + at(68, 62, 14, oval(0, 4, 24, 19, '#1c191b') + oval(0, 0, 23.5, 18.5, 'url(#w)') + oval(1, 1.500, 12.5, 10, '#a8bf6a', 'opacity=".55"') + oval(1, 1, 11.8, 9.300, 'url(#y)') + grains({ seed: 6, n: 16, cx: 1, cy: 1, rx: 9, ry: 7, w: 1, h: .7, colors: ['#ffe9a8', '#d68a1a'] }) + line('M-16-7Q-9-14 1-14.500', '#fff', 2.4)),
  '크레페': () => {
    const berry = (x, y, t, s = 1) => at(x, y, t, path('M0 10C-10 5-10-7 0-7S10 5 0 10Z', 'url(#b)') + '<g fill="#ffe08a"><circle cx="-4" cy="-2" r=".9"/><circle cx="1" cy="-3" r=".9"/><circle cx="4" cy="1" r=".9"/><circle cx="-2" cy="3" r=".9"/><circle cx="1.500" cy="6" r=".8"/></g>' + line('M-5-3Q-3-6 0-6', '#fff', 1.5, 'opacity=".7"') + path('M-6-6L-2-8L0-12L2-8L6-6L2-5L0-3L-2-5Z', '#3f8a35'), s);
    return `<defs>${shade('k', 'h', '#fbdc9a', '#eab762', '#b87a2c')}${shade('w', 'r', '#ffffff', '#fdf3e4', '#dcc5a2')}${shade('b', 'r', '#ff7a6c', '#e0302f', '#96110f')}${shade('p', 'h', '#fff3ee', '#f4a7a0', '#c96a63')}</defs>`
      + ground(48, 91, 14, 3) + path('M12 30Q8 14 22 15Q26 3 40 8Q50-2 60 8Q76 4 78 17Q90 20 84 32L70 42H24Z', 'url(#w)') + line('M20 22Q26 14 34 18M38 14Q46 6 54 12M60 16Q68 10 74 18', '#e4cfae', 2.4) + line('M30 26Q40 16 52 24T74 24', '#5a2a10', 2.6)
      + berry(32, 21, -20, 1.1) + berry(63, 20, 18, 1.1) + berry(48, 14, 0, 1.15)
      + path('M9 30C22 22 34 40 48 33S76 24 88 30L53 91Q48 94 43 91Z', 'url(#k)') + grains({ seed: 19, n: 26, cx: 48, cy: 46, rx: 23, ry: 10, w: 3, h: 1.700, colors: ['#c98838', '#d99a48', '#f9dfa4'] }) + line('M10 30.500C22 23 34 40.500 48 33.500S76 25 87 30.500', '#fff0c8', 2)
      + path('M22 54L75 52L53 91Q48 94 43 91Z', 'url(#p)') + line('M31 57L45 88M42 56L48 89M54 56L51 88M65 55L54 86', '#fff', 2, 'opacity=".6"') + line('M58 36C54 52 50 70 48 88', '#9a5f1c', 1.6, 'opacity=".45"');
  },
  '초밥': () => {
    const one = (id, stripes, seed) => oval(1, 17, 27, 6, '#2d3940', 'opacity=".28"') + path('M-23 2C-25 16-18 18 0 18S25 16 23 2Z', 'url(#r)') + grains({ seed, n: 46, cx: 0, cy: 10, rx: 21, ry: 7, w: 2.3, h: 1.2, colors: ['#fff', '#f2ecdd', '#ddd2ba'] })
      + path('M-28 5C-27-9-14-14 2-13S28-7 28 5C27 10 20 4 10 6S-12 6-18 9-28 11-28 5Z', `url(#${id})`) + stripes + line('M-20-3C-14-9-5-10 4-9.500', '#fff', 2.2, 'opacity=".65"');
    return `<defs>${shade('r', 'v', '#fffef9', '#e6dcc6')}${shade('s', 'r', '#ffb487', '#fa7f48', '#cf4c1a')}${shade('t', 'r', '#ea6a66', '#c22a35', '#7e0f1c')}${shade('p', 'r', '#ffffff', '#e8eef1', '#aebcc4')}</defs>`
      + ground(48, 84, 42, 6) + oval(48, 58, 46, 27, '#23558f') + oval(48, 55, 46, 27, '#3f7cc0') + oval(48, 55, 41, 23, 'url(#p)')
      + at(58, 34, -8, one('t', line('M-12-8Q-9 0-13 6M0-10Q3-2 0 5M13-8Q16-2 13 4', '#f2a3a0', 1.300, 'opacity=".7"'), 2), .95)
      + at(38, 55, -8, one('s', line('M-17-7Q-11 0-16 7M-7-10Q0-2-5 6M5-10Q12-3 7 5M16-8Q22-2 18 4', '#ffe2cf', 2.300), 7), 1.08);
  },
  '과자': () => {
    const cookie = (x, y, s, seed, chips) => at(x, y, 0, oval(0, 5, 29, 24, '#8a4d17') + oval(0, 0, 29, 24, 'url(#k)') + grains({ seed, n: 46, cx: 0, cy: 0, rx: 25, ry: 20, w: 2, h: 1.2, colors: ['#f6cf8c', '#c98a3e', '#e2aa5c'] })
      + line('M-20-4Q-12-2-10 5M8-17Q9-10 17-7M-2 14Q5 11 10 16', '#a8672a', 1.3, 'opacity=".7"')
      + chips.map(([a, b, r]) => oval(a, b + 1.200, r, r * .82, '#2a1206') + oval(a, b, r, r * .82, '#5a2e14') + oval(a - r * .3, b - r * .3, r * .35, r * .2, '#c08a62')).join('') + line('M-22-9Q-15-19-3-21', '#fff', 2, 'opacity=".45"'), s);
    return `<defs>${shade('k', 'r', '#f7d08a', '#dd9f4c', '#a9651f')}</defs>` + ground(50, 85, 42, 6) + cookie(62, 32, .95, 12, [[-12, -8, 4.5], [4, -13, 4], [13, 0, 4.6], [-1, 2, 4], [6, 12, 3.8]]) + cookie(37, 57, 1.12, 23, [[-14, -6, 4.8], [-1, -12, 4.4], [12, -6, 5], [2, 1, 4.4], [-10, 8, 4.4], [11, 9, 4.8], [0, 15, 3.6]]);
  },
  // 비행기 쟁반: 은박 그릇의 밥과 고기, 빵, 샐러드, 물컵, 디저트, 수저
  '기내식': () => {
    const box = (x, y, w, h, fill, r = 4) => `<rect x="${x}" y="${y + 2}" width="${w}" height="${h}" rx="${r}" fill="#3d4a57" opacity=".3"/><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>`;
    return `<defs>${shade('t', 'v', '#8fa3b5', '#5f7487')}${shade('f', 'r', '#ffffff', '#cfd6db', '#8d989f')}${shade('m', 'r', '#c9773a', '#8a431a', '#521f08')}${shade('b', 'r', '#ffdc94', '#dd9440', '#9c5717')}${shade('c', 'r', '#ffffff', '#eef3f6', '#c2ced6')}${shade('w', 'r', '#e4f6ff', '#a9d8f0', '#6faed0')}</defs>`
      + ground(48, 86, 44, 5) + '<rect x="2" y="17" width="92" height="67" rx="9" fill="#465869"/><rect x="2" y="13" width="92" height="67" rx="9" fill="url(#t)"/><rect x="6" y="17" width="84" height="59" rx="6" fill="#aebecb"/>' + line('M10 15.500H70', '#fff', 1.8, 'opacity=".6"')
      + box(9, 42, 50, 31, 'url(#f)', 5) + '<rect x="12.500" y="45.500" width="43" height="24" rx="3" fill="#6d4a2a"/><rect x="12.500" y="45.500" width="20" height="24" rx="3" fill="#fbf7ea"/>'
      + grains({ seed: 31, n: 60, cx: 22.5, cy: 57.5, rx: 9, ry: 11, w: 2.4, h: 1.3, colors: ['#fff', '#fff', '#ebe3cf', '#dccfb2'] }) + '<g fill="#23170f"><circle cx="20" cy="54" r=".8"/><circle cx="24" cy="57" r=".8"/><circle cx="21" cy="60" r=".8"/></g>'
      + oval(40, 53, 7, 5, 'url(#m)') + oval(48, 59, 7, 5.5, 'url(#m)') + oval(39, 63, 7, 5, 'url(#m)') + line('M36 51Q39 49.500 42 50.500M44 57Q47 55 50 56M35 61Q38 59.500 41 60.500', '#f0b27a', 1.4, 'opacity=".8"') + oval(50, 50, 3.4, 3, '#4d9a3a') + oval(52, 52, 2.600, 2.200, '#6cba50') + '<rect x="44" y="65" width="8" height="3" rx="1.400" fill="#f08a2c"/>'
      + box(9, 20, 25, 18, 'url(#c)') + oval(16, 29, 5, 5, '#5fa843') + oval(23, 27, 5.500, 4.500, '#8ccb5c') + oval(27, 31, 4.500, 4, '#4d9235') + oval(20, 33, 4, 2.600, '#a5d873') + '<circle cx="18" cy="26" r="2.700" fill="#e2412f"/><circle cx="26" cy="33" r="2.400" fill="#e2412f"/><circle cx="17.200" cy="25.200" r=".8" fill="#ffc2b4"/>'
      + oval(48, 32, 10.500, 7, '#7a4513', 'opacity=".35"') + oval(48, 29, 10.500, 8, 'url(#b)') + line('M42 25Q46 22.500 51 23.500', '#fff3d4', 1.8, 'opacity=".8"') + line('M43 31Q48 27 54 30', '#b36a24', 1.200, 'opacity=".6"')
      + oval(75, 32, 11, 9.500, '#3d4a57', 'opacity=".3"') + oval(75, 29, 11, 10, 'url(#c)') + oval(75, 29, 8.500, 7.500, 'url(#w)') + line('M69.500 26.500Q71 23.500 75 23', '#fff', 1.8)
      + box(64, 44, 23, 14, 'url(#c)') + '<path d="M68 54V48L80 46.500L83 49V54Z" fill="#fbe3a4"/><path d="M68 48L80 46.500L83 49L71 50.500Z" fill="#fff8e6"/><path d="M68 51.500H83" stroke="#d65a4a" stroke-width="1.500"/><circle cx="76" cy="47" r="2.200" fill="#e2412f"/>'
      + line('M65 65H86M65 71H86', '#eef2f5', 2.6) + oval(66.5, 65, 3.4, 2.200, '#eef2f5') + line('M64 69.500H69M64 72.500H69', '#eef2f5', 1.200);
  },
};

// 음식을 모르는 끼니 (2026-12-24 덕주 지적: 식단 줄이 없는 일정 버전에서 모든 끼니가 백반으로 보였다)
export const EMPTY_PLATE = '빈 접시';
ART[EMPTY_PLATE] = () => `<defs>${shade('d', 'r', '#ffffff', '#f4efe6', '#cfc3ae')}${shade('m', 'h', '#f4f6f7', '#b9c1c6', '#7f8a91')}</defs>`
  + ground(48, 82, 34, 6) + oval(48, 53, 31, 28, '#b9ab93') + oval(48, 50, 31, 28, 'url(#d)') + oval(48, 50, 21, 18.5, '#d8cdb9') + oval(48, 51, 20.5, 17.5, '#fbf8f2') + line('M24 39Q30 27 42 25', '#fff', 3)
  + line('M9 47V80', 'url(#m)', 4.5) + '<rect x="6.750" y="45" width="4.500" height="36" rx="2.200" fill="url(#m)"/>' + oval(9, 34, 6.5, 11, 'url(#m)') + line('M6 30Q6.500 26 9 25', '#fff', 1.6, 'opacity=".8"')
  + line('M85 20L84 80M91 20L89 80', '#8a5a2c', 3) + line('M85 20L84.600 40M91 20L90.200 40', '#c23b2e', 3);

const drawn = new Map(); // 화면은 30초마다 다시 그려지므로 한 번 만든 그림을 다시 쓴다

export function mealPicture(name, fallback = EMPTY_PLATE) {
  const key = Object.hasOwn(ART, name) ? name : fallback;
  if (!drawn.has(key)) drawn.set(key, `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" fill="none">${ART[key]()}</svg>`)}`);
  return drawn.get(key);
}

// 형식이 아는 이름과 그림이 빠짐없이 맞는지 시험에서 본다
export const drawnNames = Object.keys(ART).filter((n) => n !== EMPTY_PLATE);
