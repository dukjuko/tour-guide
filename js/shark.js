// 상어의 한마디 (2026-12-24 덕주 결정, 시안 B "카드 위로 빼꼼", 일반 여행만): 홈의 지금 카드 위로 상어가 고개를 내밀고 한마디 한다.
// 진행용 파일의 `한마디` 줄이 먼저이고, 없으면 단계 종류와 탈것에 맞는 말을 고른다. 특정 여행지 이야기는 여기 넣지 않는다.
import { SHARK_FACES } from './trip-format.js';
import { daysBetween } from './progress.js';

const LINES = {
  before: [['여행 가방은 상어가 지킬게. 조금만 기다려!', '웃음'], ['맛있는 거 생각하면서 자자!', '냠냠'], ['두근두근, 빨리 가고 싶다!', '신남']],
  eve: [['내일이다! 오늘은 일찍 자자.', '졸림']],
  after: [['즐거웠지? 다음엔 어디로 헤엄쳐 갈까?', '신남']],
  gap: [['오늘은 상어도 쉬는 날!', '졸림']],
  paused: [['오늘은 마음 가는 대로 놀자!', '신남']],
  start: [['준비됐어? 이제 곧 출발이야!', '신남']],
  early: [['상어도 졸려요… 그래도 출발!', '졸림']],
  night: [['오늘도 많이 다녔다. 푹 쉬자!', '졸림']],
  meal: [['배고프지? 많이 먹자!', '냠냠'], ['상어 배에서 꼬르륵 소리가 나!', '냠냠'], ['맛있는 건 천천히 먹자!', '냠냠']],
  stay: [['여기서 사진 한 장 찍자! 하나, 둘, 셋!', '신남'], ['천천히 구경하자. 상어도 따라갈게!', '웃음'], ['신기한 거 찾으면 상어한테도 알려 줘!', '신남']],
  move: [['자, 다음 바다로 헤엄쳐 가자!', '웃음'], ['두고 온 물건 없지? 출발!', '웃음']],
  '걷기': [['지느러미 대신 두 발로! 천천히 걷자.', '웃음'], ['다리 아프면 바로 말해 줘!', '웃음']],
  '전철': [['내릴 역은 상어가 잘 보고 있을게!', '웃음'], ['창밖 구경도 여행이지!', '신남']],
  '버스': [['손잡이 꼭 잡고 가자!', '웃음'], ['창밖 구경도 여행이지!', '신남']],
  '배': [['물이다! 상어 고향에 왔다!', '선장'], ['오늘은 상어가 선장이다!', '선장']],
  '로프웨이': [['상어가 하늘을 난다!', '신남']],
  '케이블카': [['영차영차, 올라간다!', '신남']],
  '비행기': [['상어가 하늘을 난다!', '신남']],
};

// 같은 단계에서는 화면을 다시 그려도 같은 말이 나오게 글자에서 번호를 뽑는다
const pick = (list, seed) => list[[...seed].reduce((n, c) => (n * 31 + c.codePointAt(0)) % 9973, 7) % list.length];

/** @returns {{text: string, face: string}} */
export function sharkSays({ pos, local, paused = false }) {
  const say = (name, seed = local.date) => { const [text, face] = pick(LINES[name], seed); return { text, face }; };
  if (pos.phase === 'before') return say(pos.next && daysBetween(local.date, pos.next.date) === 1 ? 'eve' : 'before');
  if (pos.phase !== 'trip') return say(pos.phase);
  if (paused) return say('paused');
  const { current: step, day } = pos;
  if (!step) return say('start');
  if (step.sharkLine) return { text: step.sharkLine.text, face: SHARK_FACES.includes(step.sharkLine.face) ? step.sharkLine.face : '웃음' };
  if (local.time >= '20:00' && step === day.steps.at(-1)) return say('night');
  if (local.time < '06:00') return say('early');
  if (step.kind === '식사') return say('meal', step.id);
  if (step.kind === '체류') return say('stay', step.id);
  return say(LINES[step.modes[0]] ? step.modes[0] : 'move', step.id);
}

// ---- 그림: 물에서 고개를 내민 앞모습. 표정과 소품만 바뀐다. 움직이지 않는다 (배터리 원칙) ----
const INK = '#1d2a38';
const curve = (d) => `<path d="${d}" stroke="${INK}" stroke-width="3" fill="none" stroke-linecap="round"/>`;
const EYES = {
  open: `<circle cx="33" cy="47" r="5.5" fill="${INK}"/><circle cx="67" cy="47" r="5.5" fill="${INK}"/><circle cx="35" cy="45" r="1.9" fill="#fff"/><circle cx="69" cy="45" r="1.9" fill="#fff"/>`,
  sleepy: curve('M27 47q6 5 12 0M61 47q6 5 12 0'),
  happy: curve('M27 49q6 -7 12 0M61 49q6 -7 12 0'),
};
const MOUTHS = {
  smile: '<path d="M35 61Q50 66 65 61Q61 77 50 77Q39 77 35 61Z" fill="#8c2f35"/><path d="M38 62l4 5 4-4 4 5 4-5 4 4 4-5Q50 66 38 62Z" fill="#fff"/>',
  yawn: '<ellipse cx="50" cy="67" rx="6" ry="7" fill="#8c2f35"/>',
  yum: `${curve('M37 62Q50 74 63 62')}<path d="M54 67q1 10 6 9q5-2 1-12Z" fill="#ee7f86"/>`,
};
const CAPTAIN = '<path d="M24 25Q50 -9 76 25Q50 15 24 25Z" fill="#34486e" stroke="#ffd27a" stroke-width="2"/><circle cx="50" cy="12" r="4.2" fill="#f5ede3"/><path d="M43 19l14-3M43 16l14 3" stroke="#f5ede3" stroke-width="2" stroke-linecap="round"/>';
const ZZZ = '<g fill="#ffd27a" font-family="sans-serif" font-weight="800"><text x="78" y="26" font-size="15">z</text><text x="88" y="14" font-size="11">z</text></g>';
const FACE = {
  '웃음': ['open', 'smile', ''], '신남': ['happy', 'smile', ''], '졸림': ['sleepy', 'yawn', ZZZ], '냠냠': ['happy', 'yum', ''], '선장': ['open', 'smile', CAPTAIN],
};
const made = new Map();

export function sharkPicture(face) {
  const key = Object.hasOwn(FACE, face) ? face : '웃음';
  if (!made.has(key)) {
    const [eyes, mouth, extra] = FACE[key];
    made.set(key, `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 92"><path d="M40 24C41 14 46 5 57 1C54 9 56 17 61 24Z" fill="#5b8cb3"/><path d="M12 92C10 50 27 21 50 21S90 50 88 92Z" fill="#74a6cc"/><path d="M23 92C22 66 34 54 50 54S78 66 77 92Z" fill="#f7f1e8"/><circle cx="25" cy="58" r="4.5" fill="#f2a6a0" opacity=".75"/><circle cx="75" cy="58" r="4.5" fill="#f2a6a0" opacity=".75"/>${EYES[eyes]}${MOUTHS[mouth]}${extra}<path d="M0 84q8-7 17 0t17 0 17 0 17 0 17 0 15 0V92H0Z" fill="#3d7fc7"/></svg>`)}`);
  }
  return made.get(key);
}
