// 1단계 화면: 진행용 파일 불러오기, 버전·가공 시각, 형식 오류 표시.
// 홈·타임라인·단계 상세는 2단계에서 만든다. 화면은 상태가 바뀌면 통째로 다시 그린다.
import { parseTrip } from './trip-format.js';

const STORAGE_KEY = 'tour-guide.trip';
const app = document.getElementById('app');

// 상태: saved(폰에 저장된 파일), rejected(방금 불러왔지만 오류가 난 파일)
const state = { saved: loadSaved(), rejected: null };

function loadSaved() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const stored = JSON.parse(raw);
    const trip = parseTrip(stored.text);
    return trip.errors.length ? null : { ...stored, trip };
  } catch {
    return null;
  }
}

async function onFile(file) {
  const text = await file.text();
  const trip = parseTrip(text);
  if (trip.errors.length) {
    state.rejected = { name: file.name, trip };
  } else {
    const stored = { text, name: file.name, loadedAt: new Date().toISOString() };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
    state.saved = { ...stored, trip };
    state.rejected = null;
  }
  render();
}

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v);
  }
  node.append(...children.flat().filter((c) => c !== null && c !== undefined));
  return node;
}

function savedCard() {
  if (!state.saved) {
    return el('section', { class: 'card' }, el('h2', {}, '진행용 파일'), el('p', { class: 'muted' }, '아직 불러온 파일이 없어요.'));
  }
  const { trip, name, loadedAt } = state.saved;
  const steps = trip.days.reduce((n, d) => n + d.steps.length, 0);
  const first = trip.days[0].date;
  const last = trip.days[trip.days.length - 1].date;
  return el('section', { class: 'card', 'data-test': 'saved' },
    el('h2', {}, '진행용 파일'),
    el('dl', {},
      el('dt', {}, '여행'), el('dd', {}, trip.meta['여행']),
      el('dt', {}, '형식'), el('dd', { 'data-test': 'format' }, trip.meta['형식']),
      el('dt', {}, '가공'), el('dd', { 'data-test': 'processed' }, trip.meta['가공']),
      el('dt', {}, '원본'), el('dd', {}, trip.meta['원본'] ?? '없음'),
      el('dt', {}, '일정'), el('dd', {}, `${first} ~ ${last}, ${trip.days.length}일, 단계 ${steps}개`),
      el('dt', {}, '파일'), el('dd', {}, name),
      el('dt', {}, '불러옴'), el('dd', {}, new Date(loadedAt).toLocaleString('ko-KR')),
    ),
  );
}

function rejectedCard() {
  if (!state.rejected) return null;
  const { name, trip } = state.rejected;
  return el('section', { class: 'card', 'data-test': 'errors' },
    el('h2', { class: 'error' }, `형식 오류 ${trip.errors.length}개`),
    el('p', { class: 'muted' }, `"${name}"을 불러오지 않았어요. ${state.saved ? '앞서 불러온 파일을 그대로 써요.' : ''}`),
    el('ol', { class: 'errors' },
      trip.errors.map((e) => el('li', {}, el('span', { class: 'line' }, `${e.line}번째 줄`), e.message)),
    ),
  );
}

function render() {
  const input = el('input', { type: 'file', accept: '.md,.txt,text/markdown,text/plain', onchange: (ev) => {
    const file = ev.target.files[0];
    if (file) onFile(file);
  } });
  app.replaceChildren(...[
    rejectedCard(),
    savedCard(),
    el('label', { class: 'button' }, '진행용 파일 불러오기', input),
  ].filter(Boolean));
}

render();
