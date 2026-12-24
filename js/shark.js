// 상어의 한마디 (2026-12-24 덕주 결정, 시안 B "카드 위로 빼꼼", 일반 여행만): 홈의 지금 카드 위로 상어가 고개를 내밀고 한마디 한다.
// 진행용 파일의 `한마디` 줄이 먼저이고, 없으면 단계 종류와 탈것에 맞는 말을 고른다. 특정 여행지 이야기는 여기 넣지 않는다.
import { SHARK_FACES } from './trip-format.js';
import { daysBetween } from './progress.js';

const LINES = {
  before: [['가방은 상어가 지킴. 넌 설레기만 해.', '웃음'], ['가서 뭐 먹을지 벌써 고민 중.', '냠냠'], ['여행 언제 가니? 현기증 난다고!', '신남']],
  eve: [['내일이다! 근데 오늘 잠이 올까?', '졸림']],
  after: [['벌써 끝? 다음 여행 어디로 갈래?', '신남']],
  gap: [['오늘은 상어도 휴무.', '졸림']],
  paused: [['오늘은 마음 가는 대로. 계획은 잠시 안녕.', '신남']],
  start: [['준비 끝? 곧 출발이야!', '신남']],
  early: [['이 시간에 일어난 거 실화? 상어는 아직 자는 중.', '졸림']],
  night: [['오늘 진짜 많이 걸었다. 푹 쉬자.', '졸림']],
  meal: [['드디어 밥이다. 이거 먹으려고 온 거잖아.', '냠냠'], ['먹기 전에 사진부터. 국룰이지.', '냠냠'], ['상어 배고파서 말이 없음.', '냠냠']],
  stay: [['여기 사진 각인데? 한 장 가자.', '신남'], ['천천히 봐. 상어 어디 안 가.', '웃음'], ['프사 건질 타이밍.', '신남']],
  move: [['자, 다음 장소로 이동!', '웃음'], ['두고 온 거 없지? 가자.', '웃음']],
  '걷기': [['오늘 걸음 수 기대해도 됨.', '웃음'], ['상어는 발이 없어서 응원만 할게.', '웃음']],
  '전철': [['출발 진행! 오늘 기관사는 상어.', '기관사'], ['졸리면 자. 창밖은 상어가 볼게.', '기관사'], ['이동 시간엔 역시 음악이지.', '신남']],
  '버스': [['창가 자리 먼저 앉는 사람이 임자.', '웃음'], ['이동 시간엔 역시 음악이지.', '신남']],
  '배': [['물이다! 여긴 상어 홈그라운드.', '선장'], ['오늘 선장은 나야. 이의 없지?', '선장']],
  '로프웨이': [['상어가 하늘을 난다. 이게 되네?', '신남']],
  '케이블카': [['걸어서 안 올라가도 된다니, 최고.', '신남']],
  '비행기': [['상어 기장입니다. 곧 이륙합니다.', '파일럿']],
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
