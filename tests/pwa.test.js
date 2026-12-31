// PWA 파일 시험: 앱 버전이 파일 내용과 맞는지, 서비스 워커가 저장할 파일이 다 있는지.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { appFiles, appFilesHash, ROOT, VERSION_FILE } from '../scripts/version-hash.mjs';

test('앱 버전이 앱 파일 내용과 맞는다 (틀리면 node scripts/update-version.mjs)', () => {
  const version = readFileSync(VERSION_FILE, 'utf8').match(/APP_VERSION = '(\d{4}-\d{2}-\d{2})\.([0-9a-f]{8})'/);
  assert.ok(version, 'APP_VERSION 형식: YYYY-MM-DD.해시8자리');
  assert.equal(version[2], appFilesHash(), '앱 파일이 바뀌었습니다. node scripts/update-version.mjs를 실행하세요.');
});

test('저장 목록의 파일이 모두 있고, 앱 코드와 Leaflet·MapLibre 파일이 빠지지 않았다', () => {
  const files = appFiles();
  for (const f of files) if (f !== './') assert.ok(existsSync(new URL(f, ROOT)), f);
  const must = [
    ...readdirSync(new URL('js/', ROOT)).filter((f) => f.endsWith('.js')).map((f) => `js/${f}`),
    ...readdirSync(new URL('lib/leaflet/', ROOT)).filter((f) => /\.(js|css)$/.test(f)).map((f) => `lib/leaflet/${f}`),
    ...readdirSync(new URL('lib/leaflet/images/', ROOT)).map((f) => `lib/leaflet/images/${f}`),
    ...readdirSync(new URL('lib/maplibre/', ROOT)).filter((f) => /\.(js|css)$/.test(f)).map((f) => `lib/maplibre/${f}`),
    'index.html', 'manifest.json', 'css/app.css', 'css/themes.css', 'css/theme-art.css',
  ];
  for (const f of must) assert.ok(files.includes(f), `${f}가 js/version.js의 APP_FILES에 없습니다`);
  assert.ok(files.every((f) => !/^https?:/.test(f)), '바깥 주소(지도 타일, 사진)는 저장하지 않는다');
});

test('manifest: 이름, 상대 경로, 아이콘', () => {
  const m = JSON.parse(readFileSync(new URL('manifest.json', ROOT), 'utf8'));
  assert.equal(m.name, '상어투어');
  assert.equal(m.start_url, './');
  assert.equal(m.scope, './');
  assert.equal(m.display, 'standalone');
  for (const icon of m.icons) {
    assert.ok(existsSync(new URL(icon.src, ROOT)), icon.src);
    assert.ok(appFiles().includes(icon.src), `${icon.src}가 저장 목록에 없습니다`);
  }
  assert.ok(m.icons.some((i) => i.purpose === 'maskable'));
});

test('파일과 링크는 상대 경로로만 참조한다 (GitHub Pages 하위 경로, WebView 앱 확장)', () => {
  for (const f of ['index.html', 'sw.js', 'js/app.js', 'js/map.js', 'manifest.json']) {
    const text = readFileSync(new URL(f, ROOT), 'utf8');
    assert.doesNotMatch(text, /(src|href)=["']\/|register\(['"]\/|['"]\/(js|css|lib|icons)\//, f);
  }
});
