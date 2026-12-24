// 상어의 한마디 (2026-12-24 덕주 결정, 시안 B "카드 위로 빼꼼", 일반 여행만): 홈의 지금 카드 위로 상어가 고개를 내밀고 한마디 한다.
// 진행용 파일의 `한마디` 줄이 먼저이고, 없으면 단계 종류와 탈것에 맞는 말을 고른다. 특정 여행지 이야기는 여기 넣지 않는다.
// 말투 (2026-12-24 덕주 요청 "더 센스 있게"): 육지에 올라온 상어가 진지하게 던지는 농담. 상어는 아빠의 별명이라 아빠를 남처럼 말하지 않는다.
import { SHARK_FACES } from './trip-format.js';
import { daysBetween } from './progress.js';

const LINES = {
  before: [['상어 벌써 가방 안에 들어가 있음.', '윙크'], ['짐은 상어가 지킴. 넌 설렘만 챙겨.', '웃음'], ['여행 언제 가니? 현기증 난다고!', '신남']],
  eve: [['내일이다! 상어는 이미 신발 신고 누웠음.', '졸림']],
  after: [['몸은 집인데 지느러미는 아직 여행 중.', '감동']],
  gap: [['오늘은 상어도 휴무. 찾지 마세요.', '졸림']],
  paused: [['오늘은 마음 가는 대로. 상어는 뒤에서 졸졸.', '신남']],
  start: [['지느러미 장착 완료. 곧 출발!', '신남']],
  early: [['알람이 이겼다. 상어가 졌다.', '졸림'], ['눈은 떴는데 지느러미는 아직 취침 중.', '졸림']],
  night: [['오늘 할 일 끝. 지느러미 접고 푹 쉬자.', '졸림']],
  meal: [['상어 지금 배고픔. 말 걸면 뭅니다.', '냠냠'], ['사진은 3초 준다. 그다음은 못 참음.', '사진사'], ['한 입만? 상어한테 그런 말은 없다.', '모른 척'], ['친척만 아니면 다 먹는다.', '요리사']],
  stay: [['사진 찍어 줄까? 상어 팔이 좀 짧지만.', '사진사'], ['천천히 봐. 상어는 지느러미 말리는 중.', '웃음'], ['방금 표정 좋았는데. 다시 해 봐.', '윙크']],
  move: [['자, 헤엄쳐 가자. 아, 여기 육지지.', '식은땀'], ['폰, 지갑, 상어. 다 챙겼지?', '가이드']],
  '걷기': [['상어는 발이 없는데 왜 다리가 아프지.', '지침'], ['걸은 만큼 더 먹어도 됨. 상어 공식 인정.', '윙크'], ['걷는 속도는 상어한테 맞춰 줘. 뒤뚱뒤뚱.', '가이드']],
  '전철': [['출입문 닫습니다. 잠깐, 꼬리 아직 밖인데요.', '기관사'], ['졸리면 기대. 상어 옆구리 은근 푹신함.', '기관사'], ['창밖 보는 척하면서 조는 사람 봤다.', '웃음'], ['내릴 역 말고 먹을 것 생각하는 중.', '냠냠']],
  '버스': [['창가 자리는 가위바위보. 상어는 보밖에 못 냄.', '웃음'], ['흔들려도 괜찮아. 상어는 파도로 단련됨.', '신남']],
  '배': [['드디어 홈구장. 길은 상어한테 물어봐.', '선장'], ['육지 것들은 꽉 잡아. 상어가 운전한다.', '선장']],
  '로프웨이': [['아래 보지 마. 상어도 안 보는 중.', '놀람']],
  '케이블카': [['오르막은 기계가, 감탄은 우리가.', '신남']],
  '비행기': [['상어 기장입니다. 창문은 열리지 않습니다.', '파일럿']],
};

const pick = (list, n) => { const [text, face] = list[n % list.length]; return { text, face }; };
const dayCount = (date) => Math.abs(daysBetween('2020-01-01', date));

/** 파일에 말이 없는 단계가 쓸 말의 종류 */
const lineName = (step) => (step.kind === '식사' ? 'meal' : step.kind === '체류' ? 'stay' : LINES[step.modes[0]] ? step.modes[0] : 'move');

/** 같은 단계에서는 다시 그려도 같은 말, 하루 안의 같은 종류 단계끼리는 차례로 다른 말이 나온다. @returns {{text: string, face: string}} */
export function sharkSays({ pos, local, paused = false }) {
  const say = (name) => pick(LINES[name], dayCount(local.date));
  if (pos.phase === 'before') return say(pos.next && daysBetween(local.date, pos.next.date) === 1 ? 'eve' : 'before');
  if (pos.phase !== 'trip') return say(pos.phase);
  if (paused) return say('paused');
  const { current: step, day } = pos;
  if (!step) return say('start');
  if (step.sharkLine) return { text: step.sharkLine.text, face: SHARK_FACES.includes(step.sharkLine.face) ? step.sharkLine.face : '웃음' };
  if (local.time >= '20:00' && step === day.steps.at(-1)) return say('night');
  if (local.time < '06:00') return pick(LINES.early, day.steps.indexOf(step));
  const name = lineName(step);
  return pick(LINES[name], day.number + day.steps.filter((s) => !s.sharkLine && lineName(s) === name).indexOf(step));
}
