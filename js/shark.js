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
  '전철': [['출발 진행! 오늘은 상어가 기관사야.', '기관사'], ['내릴 역은 상어가 잘 보고 있을게!', '기관사'], ['창밖 구경도 여행이지!', '신남']],
  '버스': [['손잡이 꼭 잡고 가자!', '웃음'], ['창밖 구경도 여행이지!', '신남']],
  '배': [['물이다! 상어 고향에 왔다!', '선장'], ['오늘은 상어가 선장이다!', '선장']],
  '로프웨이': [['상어가 하늘을 난다!', '신남']],
  '케이블카': [['영차영차, 올라간다!', '신남']],
  '비행기': [['안녕하세요, 상어 기장입니다. 곧 이륙합니다!', '파일럿']],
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
