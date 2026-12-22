// 드라이브 받아 오기 화면 (docs/drive-fetch.md): 설정의 "드라이브에서 받기" 칸, 맨 위 새 판 띠, QR 찍기 화면.
// ctx.remote: {link, remote, newer, ui} (js/remote-app.js context()), ctx.actions.remote: 컨트롤러
import { el } from './dom.js';
import { localParts } from './progress.js';
import { dateTimeLabel } from './screen-parts.js';
import { linkUrl } from './remote.js';
import { makeQr } from '../lib/qrcode/qrcode.js';

const SEOUL = 'Asia/Seoul';
const when = (iso) => {
  const t = Date.parse(iso ?? '');
  if (!Number.isFinite(t)) return '';
  const p = localParts(t, SEOUL);
  return dateTimeLabel(p.date, p.time);
};

/** 맨 위 띠: 따라가는 여행에 새 판이 있거나 걷기 여행에서 새로 받을 GPX(바뀜, 더해짐, 지난번에 받지 못함)가 있을 때, 또는 따라가던 파일이 드라이브 목록에서 빠졌을 때 */
export function remoteBanner(ctx) {
  const n = ctx.remote?.newer;
  const lost = ctx.remote?.remote?.lost;
  if (!n && lost) {
    return el('button', { type: 'button', class: 'update-banner remote-banner', 'data-test': 'remote-lost',
      onclick: () => { location.hash = '#settings'; } }, '따라가던 진행용 파일이 드라이브 목록에서 빠졌어요 · 눌러서 다시 고르기');
  }
  if (!n) return null;
  const busy = ctx.remote.ui.busy === 'pick';
  const f = ctx.remote.remote.follow;
  const label = busy ? '드라이브에서 받는 중…'
    : n.why === 'gpx' ? '새로 받을 GPX가 있어요 · 눌러서 받기'
      : `새 일정 버전이 있어요 (버전 ${n.trip.file.edition}) · 눌러서 바꾸기`;
  return el('button', { type: 'button', class: 'update-banner remote-banner', 'data-test': 'remote-update', disabled: busy,
    title: f ? `지금 ${f.name}` : null,
    onclick: () => ctx.actions.remote.pick(n.trip.id, { fromBanner: true }) }, label);
}

const BANNER_NOTE_MS = 60000;

/** 맨 위 띠를 눌러 받은 결과 한 줄 (1분 동안, 누르면 닫힘). 설정 화면에서는 "드라이브에서 받기" 칸에 같은 글이 있어 그리지 않는다. */
export function remoteBannerNote(ctx, now = Date.now()) {
  const note = ctx.remote?.ui.bannerNote;
  if (!note || now - note.at > BANNER_NOTE_MS) return null;
  return el('button', { type: 'button', class: `remote-note ${note.tone === 'done' ? 'remote-done' : 'warn'}`, 'data-test': 'remote-note',
    onclick: () => ctx.actions.remote.closeBannerNote() }, `${note.text} · 닫기`);
}

function tripRow(ctx, t, shared) {
  const f = ctx.remote.remote.follow;
  const current = f?.tripId === t.id;
  const newer = current && ctx.remote.newer;
  const busy = Boolean(ctx.remote.ui.busy);
  // 받는 동안 그 줄의 버튼은 "받는 중…", 모든 버튼은 끝날 때까지 못 누른다 (2026-12-16 덕주 요청)
  const label = ctx.remote.ui.pickId === t.id ? '받는 중…' : current ? (newer ? '새로 받기' : '받음') : '받기';
  const button = el('button', { type: 'button', class: 'small', 'data-test': 'remote-pick', disabled: busy || (current && !newer), onclick: () => ctx.actions.remote.pick(t.id) },
    label);
  return el('li', { class: current ? 'remote-trip current' : 'remote-trip', 'data-test': 'remote-trip' },
    el('div', {},
      el('div', { class: 'remote-trip-name' }, shared ? `${t.folder} · ${t.title}` : t.folder),
      el('div', { class: 'muted small' }, `버전 ${t.file.edition} · ${when(t.file.updated)} 고침${t.gpx.length ? ` · GPX ${t.gpx.length}개` : ''}`)),
    button);
}

function qrCanvas(text) {
  const grid = makeQr(text);
  const cell = 5;
  const quiet = 4;
  const size = (grid.length + quiet * 2) * cell;
  const canvas = el('canvas', { width: size, height: size, class: 'remote-qr', 'data-test': 'remote-qr', 'aria-label': '다른 폰 연결 QR' });
  const g = canvas.getContext?.('2d');
  if (g) {
    g.fillStyle = '#fff';
    g.fillRect(0, 0, size, size);
    g.fillStyle = '#000';
    grid.forEach((row, r) => row.forEach((dark, c) => {
      if (dark) g.fillRect((c + quiet) * cell, (r + quiet) * cell, cell, cell);
    }));
  }
  return canvas;
}

function connectForm(ctx) {
  const input = el('input', { type: 'text', inputmode: 'url', autocomplete: 'off', placeholder: '연결 주소 붙여넣기', 'data-test': 'remote-paste' });
  return [
    el('div', { class: 'inline' },
      el('button', { type: 'button', class: 'button', 'data-test': 'remote-scan', onclick: () => openScanner(ctx) }, 'QR 찍어 연결하기')),
    el('div', { class: 'inline remote-paste' }, input,
      el('button', { type: 'button', class: 'small', onclick: () => ctx.actions.remote.connect(input.value) }, '연결')),
  ];
}

/** 설정 화면의 "드라이브에서 받기" 칸 */
export function remoteSection(ctx) {
  const r = ctx.remote;
  // 결과 한 줄. 'done'은 받기·확인이 끝났다는 글 (흐린 글씨보다 눈에 띄게)
  const msg = r.ui.message ? el('p', { class: r.ui.message.tone === 'done' ? 'remote-done' : r.ui.message.tone, 'data-test': 'remote-message' }, r.ui.message.text) : null;
  if (!r.link) {
    return el('section', { class: 'card', 'data-test': 'remote' },
      el('h2', {}, '드라이브에서 받기'),
      el('p', { class: 'muted' }, '이미 연결된 폰에 뜬 연결 QR을 한 번 찍으면, 드라이브의 진행용 파일을 골라 받고 새 일정 버전이 나오면 맨 위에 알려 줘요.'),
      msg, connectForm(ctx));
  }
  const remote = r.remote;
  const trips = remote.trips;
  const busy = r.ui.busy === 'check';
  return el('section', { class: 'card', 'data-test': 'remote' },
    el('h2', {}, '드라이브에서 받기'),
    remote.error && !r.ui.message ? el('p', { class: 'warn' }, (ERROR_LINE[remote.error] ?? ERROR_LINE.server) + (remote.errorMessage ? ` (${remote.errorMessage})` : '')) : null,
    remote.lost ? el('p', { class: 'warn', 'data-test': 'remote-lost-line' }, `따라가던 진행용 파일(${remote.lost.name})이 드라이브 목록에서 빠져 새 일정 버전을 알려 줄 수 없어요. 파일 이름이 "진행용-이름-N판.md" 규칙에 맞는지 보고, 아래 목록에서 다시 골라 주세요.`) : null,
    trips === null ? el('p', { class: 'muted' }, busy ? '여행 목록을 받는 중…' : '아직 여행 목록을 받지 못했어요.')
      : trips.length ? el('ul', { class: 'remote-trips' }, trips.map((t) => tripRow(ctx, t, trips.filter((x) => x.folder === t.folder).length > 1)))
        : el('p', { class: 'muted' }, '드라이브에 받을 수 있는 진행용 파일이 없어요.'),
    msg, // 누른 버튼(여행 목록, 지금 확인) 가까이에 둔다
    remote.follow ? el('p', { class: 'muted small', 'data-test': 'remote-follow' }, `지금 따라가는 여행: ${remote.follow.name}. 새 일정 버전이 나오면 맨 위에 알려 줘요.`)
      : trips?.length ? el('p', { class: 'muted small' }, '받을 여행을 고르세요. 직접 고른 파일을 쓰는 동안에는 새 일정 버전을 알려 주지 않아요.') : null,
    el('p', { class: 'muted small' }, remote.checkedAt ? `마지막 확인 ${when(remote.checkedAt)} (앱을 열 때 5분 지났으면, 열어 둔 동안 30분마다)` : ''),
    el('div', { class: 'inline' },
      el('button', { type: 'button', class: 'small', disabled: Boolean(r.ui.busy), 'data-test': 'remote-check', onclick: () => ctx.actions.remote.check() }, busy ? '확인 중…' : '지금 확인'),
      el('button', { type: 'button', class: 'small', 'data-test': 'remote-qr-toggle', onclick: () => ctx.actions.remote.toggleQr() }, r.ui.showQr ? 'QR 닫기' : '다른 폰 연결 QR 보이기')),
    r.ui.showQr ? el('div', { class: 'remote-qr-box' },
      qrCanvas(linkUrl(location.href, r.link)),
      el('p', { class: 'warn small' }, '이 QR에는 열쇠가 들어 있어요. 가족 폰에만 보여 주고 사진으로 보내지 마세요.')) : null,
    // 되돌리려면 연결 QR을 다시 찍어야 해서 묻고 지운다. QR 버튼과 붙어 있지 않게 따로 한 줄에 둔다 (2026-12-16 다듬기 점검)
    el('div', { class: 'remote-forget-row' },
      el('button', { type: 'button', class: 'small', 'data-test': 'remote-forget',
        onclick: () => { if (confirm('이 폰의 드라이브 연결을 지울까요? 받아 둔 진행용 파일은 그대로 있어요. 다시 받으려면 연결 QR을 다시 찍어야 해요.')) ctx.actions.remote.forget(); } },
      '이 폰의 연결 지우기')));
}

const ERROR_LINE = {
  key: '이 연결로는 받을 수 없어요. 새 연결 주소나 QR로 다시 연결하세요.',
  network: '마지막 확인 때 인터넷이나 드라이브에 닿지 못했어요.',
  server: '마지막 확인 때 드라이브에서 받아 오지 못했어요.',
  file: '마지막 확인 때 드라이브에서 받아 오지 못했어요.',
  setup: '마지막 확인 때 Apps Script 설정(스크립트 속성)이 덜 돼 있었어요.',
  drive: '마지막 확인 때 Apps Script가 드라이브를 읽다가 오류가 났어요.',
};

// ---- QR 찍기 (앱 안에서 카메라로). 화면을 다시 그려도 카메라가 끊기지 않게 따로 둔다 ----
let scanner = null; // {node, stream, timer, status}

/** app.js가 화면을 다시 그릴 때 맨 위에 다시 붙인다. 찍는 중이 아니면 null */
export const scannerNode = () => scanner?.node ?? null;

export function closeScanner() {
  if (!scanner) return;
  clearTimeout(scanner.timer);
  scanner.stream?.getTracks().forEach((t) => t.stop());
  scanner.node.remove();
  scanner = null;
}

async function openScanner(ctx) {
  const remote = ctx.actions.remote;
  const Detector = globalThis.BarcodeDetector;
  if (!Detector || !navigator.mediaDevices?.getUserMedia) {
    remote.notify('이 폰에서는 앱 안에서 QR을 못 찍어요. 폰 카메라로 QR을 찍거나, 받은 연결 주소를 붙여 넣으세요.', 'warn');
    return;
  }
  closeScanner();
  const video = el('video', { playsinline: true, muted: true, class: 'scanner-video' });
  const status = el('p', { class: 'muted' }, '연결 QR을 네모 안에 비춰 주세요.');
  const node = el('div', { class: 'scanner', 'data-test': 'scanner' },
    video, status,
    el('button', { type: 'button', class: 'button', onclick: () => closeScanner() }, '닫기'));
  scanner = { node, stream: null, timer: null };
  document.body.append(node);
  const mine = scanner;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
    if (scanner !== mine) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }
    mine.stream = stream;
    video.srcObject = stream;
    await video.play();
  } catch {
    closeScanner();
    remote.notify('카메라를 쓰지 못했어요. 카메라 권한을 허용하거나, 연결 주소를 붙여 넣으세요.', 'warn');
    return;
  }
  const detector = new Detector({ formats: ['qr_code'] });
  const tick = async () => {
    if (scanner !== mine) return;
    try {
      const codes = await detector.detect(video);
      const text = codes.find((c) => c.rawValue)?.rawValue;
      if (text) {
        closeScanner();
        remote.connect(text);
        return;
      }
    } catch { /* 다음에 다시 */ }
    if (scanner === mine) mine.timer = setTimeout(tick, 400);
  };
  tick();
}
