// 드라이브 받아 오기 화면 (docs/drive-fetch.md): 설정의 여행 상태·여행 목록·드라이브 연결, 맨 위 새 판 띠, QR 찍기 화면.
// ctx.remote: {link, remote, newer, ui} (js/remote-app.js context()), ctx.actions.remote: 컨트롤러
import { el } from './dom.js';
import { localParts } from './progress.js';
import { dateTimeLabel, shortDate, josa } from './screen-parts.js';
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

/** 맨 위 띠를 눌러 받은 결과 한 줄 (1분 동안, 누르면 닫힘). 설정 첫 화면과 여행 목록에는 같은 글이 있어 그리지 않는다. */
export function remoteBannerNote(ctx, now = Date.now()) {
  const note = ctx.remote?.ui.bannerNote;
  if (!note || now - note.at > BANNER_NOTE_MS) return null;
  return el('button', { type: 'button', class: `remote-note ${note.tone === 'done' ? 'remote-done' : 'warn'}`, 'data-test': 'remote-note',
    onclick: () => ctx.actions.remote.closeBannerNote() }, `${note.text} · 닫기`);
}

// 뒤로 가기를 눌렀을 때 방금 끝낸 화면으로 되돌아가지 않게 주소를 바꿔 끼운다
const toMain = () => location.replace('#settings');

// 받으면 설정 첫 화면으로 돌아가 바뀐 여행과 결과 한 줄을 보인다
async function pickTrip(ctx, id) {
  if (await ctx.actions.remote.pick(id) && location.hash === '#settings/trips') toMain();
}

const newerLabel = (n) => (n.why === 'gpx' ? 'GPX 받기' : '새로 받기');

function tripRow(ctx, t, shared) {
  // 저장된 파일이 없으면(깨진 파일 포함) 따라가던 여행도 다시 받을 수 있게 둔다
  const current = Boolean(ctx.saved) && ctx.remote.remote.follow?.tripId === t.id;
  const newer = current && ctx.remote.newer;
  const busy = Boolean(ctx.remote.ui.busy);
  // 받는 동안 그 줄의 버튼은 "받는 중…", 모든 버튼은 끝날 때까지 못 누른다 (2026-12-16 덕주 요청)
  const label = ctx.remote.ui.pickId === t.id ? '받는 중…' : newer ? newerLabel(newer) : ctx.saved ? '바꾸기' : '받기';
  const u = Date.parse(t.file.updated ?? '');
  return el('li', { class: current ? 'remote-trip current' : 'remote-trip', 'data-test': 'remote-trip' },
    el('div', {},
      el('div', { class: 'remote-trip-name' }, shared ? `${t.folder} · ${t.title}` : t.folder),
      el('div', { class: 'muted small' }, `버전 ${t.file.edition}${Number.isFinite(u) ? ` · ${shortDate(localParts(u, SEOUL).date)} 고침` : ''}`)),
    current && !newer && ctx.remote.ui.pickId !== t.id ? el('span', { class: 'remote-now', 'data-test': 'remote-now' }, '✓ 보는 중')
      : el('button', { type: 'button', class: 'small', 'data-test': 'remote-pick', disabled: busy, onclick: () => pickTrip(ctx, t.id) }, label));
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

// 결과 한 줄. 'done'은 받기·확인이 끝났다는 글 (흐린 글씨보다 눈에 띄게)
const messageLine = (ctx) => {
  const m = ctx.remote.ui.message;
  return m ? el('p', { class: m.tone === 'done' ? 'remote-done' : m.tone, 'data-test': 'remote-message' }, m.text) : null;
};

const scanButton = (ctx, secondary = false) => el('button', { type: 'button', class: secondary ? 'button secondary' : 'button', 'data-test': 'remote-scan', onclick: () => openScanner(ctx) }, 'QR 찍어 연결하기');

// 연결되면 여행을 고를 수 있는 설정 첫 화면으로 간다
function connectWith(remote, text) {
  if (remote.connect(text) && location.hash !== '#settings') toMain();
}

function pasteForm(ctx) {
  const input = el('input', { type: 'text', inputmode: 'url', autocomplete: 'off', placeholder: '연결 주소 붙여넣기', 'data-test': 'remote-paste' });
  return el('div', { class: 'inline remote-paste' }, input,
    el('button', { type: 'button', class: 'small', 'data-test': 'remote-connect', onclick: () => connectWith(ctx.actions.remote, input.value) }, '연결'));
}

/** 처음 설치한 폰: 연결도 받은 여행도 없을 때의 설정 첫 화면 */
export function connectCard(ctx) {
  return el('section', { class: 'card set-now', 'data-test': 'remote' },
    el('div', { class: 'card-label' }, '처음 한 번만'),
    el('h2', {}, '연결 QR을 찍어 주세요'),
    el('p', { class: 'muted' }, '이미 쓰는 가족 폰의 설정 → 드라이브 연결에서 QR을 볼 수 있어요.'),
    messageLine(ctx), scanButton(ctx));
}

/** 받은 여행이 없는 폰의 홈·일정·지도·정보. 설정을 거치지 않고 바로 QR을 찍는다 (2026-12-30 덕주 결정) */
export function firstCard(ctx) {
  if (ctx.remote.link) {
    return el('section', { class: 'card', 'data-test': 'no-trip' },
      el('h2', {}, '볼 여행을 골라 주세요'),
      el('p', { class: 'muted' }, '연결은 끝났어요. 이제 여행을 고르면 돼요.'),
      el('a', { class: 'button', href: '#settings' }, '여행 고르기'));
  }
  return el('section', { class: 'card', 'data-test': 'no-trip' },
    el('h2', {}, '아직 받은 여행이 없어요'),
    el('p', { class: 'muted' }, '먼저 쓰던 가족 폰의 설정 → 드라이브 연결에 있는 QR을 찍으면 여행을 받을 수 있어요.'),
    messageLine(ctx), scanButton(ctx),
    el('a', { class: 'button secondary', href: '#settings', 'data-test': 'no-trip-other' }, '다른 방법으로 받기'));
}

/**
 * "지금 여행" 카드의 아래쪽: 새 일정 버전이 있는지와 버튼.
 * 확인하지 못했을 때는 최신이라고 말하지 않는다 (2026-12-30 시안 검토).
 */
export function tripStatus(ctx) {
  const { link, remote, newer, ui } = ctx.remote;
  const line = (tone, text) => el('p', { class: `set-status ${tone}`, 'data-test': 'set-status' }, text);
  const note = (text) => el('p', { class: 'muted small' }, text);
  if (!link) return [line('muted', '드라이브에 연결하지 않아 새 일정 버전은 알 수 없어요.'), messageLine(ctx), scanButton(ctx, true)];
  if (!remote.follow) {
    if (remote.lost) return el('p', { class: 'set-status warn', 'data-test': 'remote-lost-line' }, `따라가던 진행용 파일(${remote.lost.name})이 드라이브 목록에서 빠져 새 일정 버전을 알려 줄 수 없어요. 파일 이름이 "진행용-이름-N판.md" 규칙에 맞는지 보고, 아래 목록에서 다시 골라 주세요.`);
    // 직접 고른 파일이거나, 드라이브에서 받았지만 폰을 다시 연결한 경우
    return line('muted', '이 여행은 새 일정 버전을 알려 주지 않는 상태예요. 아래 목록에서 고르면 알려 줘요.');
  }
  const busy = Boolean(ui.busy);
  const t = remote.trips?.find((x) => x.id === remote.follow.tripId);
  const here = remote.follow.name.match(/-(\d+)판\.md$/i)?.[1];
  const version = here ? `버전\u00a0${here}` : remote.follow.name;
  const checking = ui.busy === 'check';
  let status;
  if (checking) status = [line('muted', '새 일정 버전을 확인하는 중…')];
  else if (newer) {
    status = newer.why === 'gpx' ? [line('new', '새로 받을 GPX가 있어요'), note(`일정은 ${version} 그대로예요`)]
      // 버전 번호는 같고 파일만 고친 경우도 있다
      : [line('new', String(newer.trip.file.edition) === here ? `${version}의 고친 파일이 있어요` : `새 버전 ${newer.trip.file.edition}이 있어요`), note(`지금은 ${version}${josa(here, '을', '를')} 보고 있어요`)];
  } else if (remote.error || !t) status = [line('warn', '새 버전이 있는지 확인하지 못했어요'), note(`${errorLine(remote)} 받아 둔 ${version}${josa(here, '은', '는')} 그대로 볼 수 있어요.`)];
  else status = [line('ok', `새 버전 없음 (${version})`), note(`${when(remote.checkedAt)}에 확인`)];
  const main = newer && !checking
    ? el('button', { type: 'button', class: 'button', disabled: busy, 'data-test': 'remote-update', onclick: () => pickTrip(ctx, newer.trip.id) },
      ui.busy === 'pick' ? '받는 중…' : newer.why === 'gpx' ? 'GPX 받기' : `버전 ${newer.trip.file.edition} 받기`)
    : el('button', { type: 'button', class: 'button secondary', disabled: busy, 'data-test': 'remote-check', onclick: () => ctx.actions.remote.check() },
      checking ? '확인 중…' : ui.busy === 'pick' ? '받는 중…' : '다시 확인');
  return [status, messageLine(ctx), el('div', { class: 'set-two' }, main, el('a', { class: 'button secondary', href: '#settings/trips', 'data-test': 'set-trips' }, '여행 바꾸기'))];
}

const errorLine = (remote) => (ERROR_LINE[remote.error] ?? ERROR_LINE.server) + (remote.errorMessage ? ` (${remote.errorMessage})` : '');

/** 여행 목록: "여행 바꾸기" 화면, 그리고 따라가는 여행이 없을 때의 설정 첫 화면 */
export function tripList(ctx) {
  const { remote, ui } = ctx.remote;
  const trips = remote.trips;
  const checking = ui.busy === 'check';
  return el('section', { class: 'card', 'data-test': 'remote' },
    el('h2', {}, ctx.saved && remote.follow ? '여행 바꾸기' : '볼 여행을 고르세요'),
    remote.error && !ui.message ? el('p', { class: 'warn' }, errorLine(remote)) : null,
    messageLine(ctx),
    trips === null ? el('p', { class: 'muted' }, checking ? '여행 목록을 받는 중…' : '아직 여행 목록을 받지 못했어요.')
      : trips.length ? el('ul', { class: 'remote-trips' }, trips.map((t) => tripRow(ctx, t, trips.filter((x) => x.folder === t.folder).length > 1)))
        : el('p', { class: 'muted' }, '드라이브에 받을 수 있는 진행용 파일이 없어요.'),
    trips?.length ? el('p', { class: 'muted small' }, '고른 여행의 최신 버전을 받아요. 걷기 여행은 GPX도 함께 받아요.') : null,
    remote.follow ? el('p', { class: 'muted small' }, '보는 여행의 새 일정 버전은 앱을 열 때 5분이 지났으면, 열어 둔 동안에는 30분마다 확인해요.') : null,
    el('button', { type: 'button', class: 'small', disabled: Boolean(ui.busy), 'data-test': 'remote-check', onclick: () => ctx.actions.remote.check() }, checking ? '확인 중…' : '목록 다시 받기'));
}

/** "드라이브 연결" 화면. 연결하지 않은 폰에서는 연결하는 화면 */
export function linkSection(ctx) {
  const r = ctx.remote;
  if (!r.link) {
    return el('section', { class: 'card', 'data-test': 'remote' },
      el('h2', {}, '드라이브에 연결하기'),
      el('p', { class: 'muted' }, '받은 연결 주소를 붙여 넣거나 QR을 찍으세요. 한 번 연결하면 드라이브의 여행을 골라 받고, 새 일정 버전이 나오면 맨 위에 알려 줘요.'),
      messageLine(ctx), pasteForm(ctx), scanButton(ctx, true));
  }
  // 열쇠가 바뀌어 받을 수 없게 된 폰은 연결을 지우지 않고도 새 주소로 다시 연결한다
  const reconnect = r.remote.error === 'key';
  return [
    reconnect ? el('section', { class: 'card', 'data-test': 'remote' },
      el('h2', {}, '다시 연결하기'), el('p', { class: 'warn' }, ERROR_LINE.key), messageLine(ctx), pasteForm(ctx), scanButton(ctx, true)) : null,
    el('section', { class: 'card' },
      el('h2', {}, '다른 폰 연결하기'),
      el('p', { class: 'muted' }, '가족 폰의 설정에서 "QR 찍어 연결하기"를 누르고 이 QR을 찍으세요.'),
      el('button', { type: 'button', class: 'small', 'data-test': 'remote-qr-toggle', onclick: () => ctx.actions.remote.toggleQr() }, r.ui.showQr ? 'QR 닫기' : '연결 QR 보이기'),
      r.ui.showQr ? el('div', { class: 'remote-qr-box' },
        qrCanvas(linkUrl(location.href, r.link)),
        el('p', { class: 'warn small' }, '이 QR에는 열쇠가 들어 있어요. 가족 폰에만 보여 주고 사진으로 보내지 마세요.')) : null),
    // 되돌리려면 연결 QR을 다시 찍어야 해서 묻고 지운다. QR 버튼과 붙어 있지 않게 따로 둔다 (2026-12-16 다듬기 점검)
    el('section', { class: 'card' },
      el('h2', {}, '이 폰의 연결'),
      el('p', { class: 'muted' }, '드라이브에 연결되어 있어요. 연결을 지우면 새 일정 버전을 받을 수 없어요. 받아 둔 여행은 그대로 남고, 다시 연결하려면 QR을 다시 찍어야 해요.'),
      el('button', { type: 'button', class: 'small', 'data-test': 'remote-forget',
        onclick: () => {
          if (!confirm('이 폰의 드라이브 연결을 지울까요? 받아 둔 진행용 파일은 그대로 있어요. 다시 받으려면 연결 QR을 다시 찍어야 해요.')) return;
          ctx.actions.remote.forget();
          toMain();
        } }, '연결 지우기')),
  ];
}

const ERROR_LINE = {
  key: '이 연결로는 받을 수 없어요. 새 연결 주소나 QR로 다시 연결하세요.',
  network: '인터넷이나 드라이브에 닿지 못했어요.',
  server: '드라이브에서 받아 오지 못했어요.',
  file: '드라이브에서 받아 오지 못했어요.',
  setup: 'Apps Script 설정(스크립트 속성)이 덜 돼 있었어요.',
  drive: 'Apps Script가 드라이브를 읽다가 오류가 났어요.',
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
        connectWith(remote, text);
        return;
      }
    } catch { /* 다음에 다시 */ }
    if (scanner === mine) mine.timer = setTimeout(tick, 400);
  };
  tick();
}
