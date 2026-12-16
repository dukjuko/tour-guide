// 상어투어 드라이브 받아 오기 (구글 Apps Script 웹 앱)
// 덕주의 드라이브 "여행 폴더 모음" 아래 여행 폴더들에서 진행용 파일과 GPX를 찾아, 맞는 열쇠를 가진 앱에만 내준다.
// 설치와 열쇠 관리는 docs/drive-fetch.md. 이 파일에는 열쇠나 폴더 번호를 적지 않는다 (공개 저장소).
//
// 스크립트 속성 (프로젝트 설정 → 스크립트 속성):
//   ROOT_FOLDER_ID   여행 폴더들이 들어 있는 드라이브 폴더 번호 (예: "여행·나들이")
//   EXEC_URL         이 웹 앱의 배포 주소 (…/exec). 연결 주소를 만들 때만 쓴다
//   KEY_<이름>       열쇠. 이름마다 하나 (KEY_가족, KEY_덕주). 지우거나 바꾸면 그 열쇠로 연결한 폰은 바로 못 받는다
//   ONLY_<이름>      (선택) 그 열쇠로 볼 수 있는 여행 폴더 이름의 일부를 쉼표로. 없으면 모든 여행
//
// 요청 (모두 key 필요):
//   ?key=…             여행 목록 {ok, at, trips: [{id, folder, title, file: {id, name, edition, updated, size}, gpx: [{id, name, updated, size}]}]}
//   ?key=…&file=…      파일 하나 {ok, id, name, updated, text}. 지금 여행 목록에 있는 파일만 내준다

const APP_URL = 'https://dukjuko.github.io/tour-guide/';
// 진행용 파일 이름: 진행용-<여행 이름>-<N>판.md (docs/drive-fetch.md "파일 이름")
const PROGRESS_RE = /^진행용-(.+)-(\d+)판\.(md|txt)$/;
const GPX_RE = /\.gpx$/i;
const MAX_BYTES = 2000000; // 이보다 큰 파일은 목록에 넣지 않는다
const MAX_DEPTH = 3; // 여행 폴더 안으로 내려가는 깊이 (여행 폴더 → 진행용 파일 폴더 → …)
const CACHE_SECONDS = 60; // 파일 하나를 받을 때 목록을 다시 훑지 않도록 잠깐 저장

function doGet(e) {
  const p = (e && e.parameter) || {};
  const props = PropertiesService.getScriptProperties().getProperties();
  const who = keyName_(props, p.key);
  if (!who) return json_({ ok: false, error: 'key' });
  const rootId = props.ROOT_FOLDER_ID;
  if (!rootId) return json_({ ok: false, error: 'setup', message: '스크립트 속성 ROOT_FOLDER_ID가 없어요.' });
  try {
    const trips = catalogFor_(who, rootId, props['ONLY_' + who]);
    if (!p.file) return json_({ ok: true, at: new Date().toISOString(), trips: trips });
    const known = findInCatalog_(trips, p.file);
    if (!known) return json_({ ok: false, error: 'file' });
    const f = DriveApp.getFileById(p.file);
    return json_({ ok: true, id: p.file, name: f.getName(), updated: f.getLastUpdated().toISOString(), text: f.getBlob().getDataAsString('UTF-8') });
  } catch (err) {
    return json_({ ok: false, error: 'drive', message: String(err && err.message || err) });
  }
}

// 맞는 열쇠의 이름 (KEY_ 뒤). 없으면 null
function keyName_(props, key) {
  if (typeof key !== 'string' || key.length < 32) return null;
  for (const name in props) {
    if (name.indexOf('KEY_') === 0 && props[name] === key) return name.slice(4);
  }
  return null;
}

function catalogFor_(who, rootId, only) {
  const cache = CacheService.getScriptCache();
  const cacheKey = 'catalog:' + who;
  const hit = cache.get(cacheKey);
  if (hit) return JSON.parse(hit);
  const trips = buildCatalog_(DriveApp.getFolderById(rootId), only);
  try { cache.put(cacheKey, JSON.stringify(trips), CACHE_SECONDS); } catch (err) { /* 너무 크면 저장하지 않는다 */ }
  return trips;
}

// 여행 폴더마다 진행용 파일 이름(여행 이름)별 가장 높은 판 하나와, 그 폴더 안의 GPX 모두.
// 같은 판이 둘이면 나중에 고친 파일을 쓴다.
function buildCatalog_(root, only) {
  const allow = (only || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean);
  const trips = [];
  const folders = root.searchFolders('trashed = false');
  while (folders.hasNext()) {
    const folder = folders.next();
    const folderName = folder.getName();
    if (allow.length && !allow.some(function (a) { return folderName.indexOf(a) >= 0; })) continue;
    const progress = {};
    const gpx = [];
    walk_(folder, 0, function (f) {
      const name = f.getName();
      const size = f.getSize();
      if (size > MAX_BYTES) return;
      const info = { id: f.getId(), name: name, updated: f.getLastUpdated().toISOString(), size: size };
      const m = name.match(PROGRESS_RE);
      if (m) {
        info.edition = Number(m[2]);
        const best = progress[m[1]];
        if (!best || info.edition > best.edition || (info.edition === best.edition && info.updated > best.updated)) progress[m[1]] = info;
      } else if (GPX_RE.test(name)) {
        gpx.push(info);
      }
    });
    gpx.sort(byName_);
    for (const title in progress) {
      trips.push({ id: folder.getId() + '/' + title, folder: folderName, title: title, file: progress[title], gpx: gpx });
    }
  }
  trips.sort(function (a, b) { return byName_({ name: a.folder + '/' + a.title }, { name: b.folder + '/' + b.title }); });
  return trips;
}

function walk_(folder, depth, fn) {
  const files = folder.searchFiles('trashed = false');
  while (files.hasNext()) fn(files.next());
  if (depth >= MAX_DEPTH) return;
  const sub = folder.searchFolders('trashed = false');
  while (sub.hasNext()) walk_(sub.next(), depth + 1, fn);
}

function findInCatalog_(trips, id) {
  for (const t of trips) {
    if (t.file.id === id) return t.file;
    for (const g of t.gpx) if (g.id === id) return g;
  }
  return null;
}

function byName_(a, b) {
  return a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

// ---- 편집기에서 실행하는 함수 (docs/drive-fetch.md) ----

// 가족 열쇠를 새로 만든다. 다시 실행하면 예전 가족 열쇠로 연결한 폰은 바로 못 받는다 (QR을 다시 찍어야 함).
function 가족열쇠만들기() {
  열쇠만들기_('가족');
}

// 덕주 폰 열쇠를 새로 만든다. 가족 열쇠와 따로 바꿀 수 있다.
function 덕주열쇠만들기() {
  열쇠만들기_('덕주');
}

function 열쇠만들기_(name) {
  const key = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  PropertiesService.getScriptProperties().setProperty('KEY_' + name, key);
  CacheService.getScriptCache().remove('catalog:' + name);
  Logger.log('KEY_' + name + ' 열쇠를 새로 넣었어요. 예전 열쇠로 연결한 폰은 이제 못 받아요. 연결주소보기로 새 주소를 확인하세요.');
}

// 앱에 넣을 연결 주소를 열쇠마다 실행 기록에 보여 준다. 이 주소를 폰에서 열거나 앱 설정에 붙여 넣는다.
// 주소에는 열쇠가 들어 있으니 단체 대화방이나 공개된 곳에 올리지 않는다.
function 연결주소보기() {
  const props = PropertiesService.getScriptProperties().getProperties();
  if (!props.EXEC_URL) {
    Logger.log('스크립트 속성 EXEC_URL이 없어요. 배포 주소(…/exec)를 넣어 주세요.');
    return;
  }
  let found = false;
  for (const name in props) {
    if (name.indexOf('KEY_') !== 0) continue;
    found = true;
    const link = Utilities.base64EncodeWebSafe(JSON.stringify({ u: props.EXEC_URL, k: props[name] }), Utilities.Charset.UTF_8).replace(/=+$/, '');
    Logger.log(name.slice(4) + ': ' + APP_URL + '#link=' + link);
  }
  if (!found) Logger.log('열쇠가 없어요. 가족열쇠만들기나 덕주열쇠만들기를 먼저 실행하세요.');
}

// 지금 여행 목록을 실행 기록에 보여 준다 (설치 확인용, 열쇠 없이 편집기에서만).
function 여행목록보기() {
  const props = PropertiesService.getScriptProperties().getProperties();
  if (!props.ROOT_FOLDER_ID) {
    Logger.log('스크립트 속성 ROOT_FOLDER_ID가 없어요.');
    return;
  }
  const trips = buildCatalog_(DriveApp.getFolderById(props.ROOT_FOLDER_ID), '');
  if (!trips.length) Logger.log('진행용 파일이 있는 여행 폴더가 없어요. 파일 이름이 "진행용-여행이름-N판.md"인지 확인하세요.');
  for (const t of trips) {
    Logger.log(t.folder + ' · ' + t.file.name + ' (' + t.file.edition + '판) · GPX ' + t.gpx.length + '개');
  }
}
