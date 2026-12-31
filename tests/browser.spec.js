// 헤드리스 브라우저 화면 시험 (docs/plan.md 시험 방법 1). `npm run test:browser`로 돌린다.
// 맥에 설치된 Chrome을 쓴다 (Playwright 브라우저를 따로 받지 않음). 시각은 Playwright 시계로 흉내 낸다.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { readPoints } from './scenario-table.js';

const P = readPoints(); // docs/test-scenarios.md의 위치 점

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SAMPLE = join(ROOT, 'examples/sample-trip.md');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.md': 'text/markdown', '.json': 'application/json', '.png': 'image/png' };

let server, browser, base;
const overrides = new Map(); // 시험 중에 바꿔 내보낼 파일 (새 버전 배포 흉내)

before(async () => {
  server = createServer(async (req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^\/+/, '') || 'index.html';
    try {
      const body = overrides.get(path) ?? await readFile(join(ROOT, path));
      res.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream' }).end(body);
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}/`;
  browser = await chromium.launch({ channel: 'chrome', headless: true });
});

after(async () => {
  await browser?.close();
  server?.close();
});

// 도쿄 시각으로 시계를 맞춘 새 페이지. 외부 주소(사진 등)는 막는다.
// where: 위치 점 이름과 정확도를 주면 위치 권한을 주고 그 위치를 흉내 낸다. 없으면 위치 권한이 없다.
async function openAt(isoTokyo, where = null) {
  const geo = where ? { geolocation: { latitude: P[where.point].lat, longitude: P[where.point].lng, accuracy: where.accuracy }, permissions: ['geolocation'] } : {};
  const context = await browser.newContext({ timezoneId: 'Asia/Tokyo', locale: 'ko-KR', viewport: { width: 412, height: 915 }, ...geo });
  const page = await context.newPage();
  await page.route(/^https:\/\//, (r) => r.abort());
  await page.clock.install({ time: new Date(`${isoTokyo}+09:00`) });
  await page.goto(base);
  return page;
}

// 화살표 뒤의 줄바꿈 없는 빈칸(arrowText)은 보통 빈칸과 같게 본다
const text = async (page, sel) => (await page.locator(sel).first().innerText()).replaceAll('\u00a0', ' ');

async function loadSample(page) {
  await page.goto(`${base}#settings/file`);
  await page.setInputFiles('input[type=file]', SAMPLE);
  await page.locator('[data-test=saved]').waitFor();
}

test('받은 여행이 없으면 홈에서 바로 QR을 찍거나 다른 방법을 고른다', async () => {
  const page = await openAt('2030-01-01T09:30');
  assert.match(await text(page, '[data-test=no-trip]'), /아직 받은 여행이 없어요/);
  // QR을 못 찍는 폰이면 까닭을 그 자리에서 말한다
  await page.evaluate(() => { globalThis.BarcodeDetector = undefined; });
  await page.locator('[data-test=remote-scan]').click();
  assert.match(await text(page, '[data-test=no-trip] [data-test=remote-message]'), /QR을 못 찍어요/);
  await page.locator('[data-test=no-trip-other]').click();
  await page.locator('[data-test=remote]').waitFor();
  await page.context().close();
});

test('홈: 지금 단계와 다음 단계, 시간이 지나면 바뀐다', async () => {
  const page = await openAt('2030-01-01T09:30');
  await loadSample(page);
  await page.goto(`${base}#home`);
  assert.match(await text(page, '[data-test=current]'), /우에노 공원 산책/);
  assert.match(await text(page, '[data-test=current] [data-test=todo]'), /^할 일\s*산책$/); // 할 일은 이름표가 붙은 상자로
  assert.match(await text(page, '[data-test=next]'), /우에노 → 아사쿠사/);
  // 역 번호: 다음 단계 카드에 탐·내림을 한 줄씩, 노선 색 테두리 (2026-12-15)
  assert.match(await text(page, '[data-test=next] [data-test=stations]'), /탐\s*G\s*16\s*우에노\s*\(上野\)\s*내림\s*G\s*19\s*아사쿠사\s*\(浅草\)/);
  assert.equal(await page.locator('[data-test=next] .station-badge').first().evaluate((e) => getComputedStyle(e).borderTopColor), 'rgb(255, 149, 0)');
  // 개찰구·출구 안내판: 안내판 글자 그대로, 출구는 노란 바탕 (2026-12-16)
  assert.match(await text(page, '[data-test=next] [data-test=signs]'), /나감\s*雷門方面改札\s*가미나리몬 쪽 개찰구 \(예시\)\s*출구\s*1番出口\s*1번 출구 \(예시\)/);
  assert.equal(await page.locator('[data-test=next] .sign-board.exit').evaluate((e) => getComputedStyle(e).backgroundColor), 'rgb(255, 210, 0)');
  assert.match(await text(page, 'main'), /편한 신발/); // 날짜 메모
  await page.clock.runFor('01:00:00'); // 10:30. 30초마다 다시 그린다
  assert.match(await text(page, '[data-test=current]'), /아사쿠사: 가미나리몬, 센소지/);
  await page.context().close();
});

test('여행 전과 여행 끝', async () => {
  let page = await openAt('2029-12-30T12:00');
  await loadSample(page);
  await page.goto(`${base}#home`);
  assert.match(await text(page, '[data-test=phase]'), /D-2\s*\S[\s\S]*1\/1 \(화\) 출발/);
  // 다가오는 예약: 지난 것(12/1, 12/29)은 숨기고 가까운 3개, 나머지와 날짜 미정은 정보 탭 안내 (2026-12-14)
  const items = await page.locator('[data-test=booking]').allInnerTexts();
  assert.equal(items.length, 3);
  assert.match(items[0], /오늘[\s\S]*12\/30 \(일\) 20:00[\s\S]*전망대 예매/);
  // 같은 날이면 시각이 있는 것 먼저 (2026-12-19)
  assert.match(items[1], /내일[\s\S]*12\/31 \(월\) 18:00[\s\S]*숙소 무료 취소/);
  assert.match(items[2], /내일[\s\S]*12\/31 \(월\)[\s\S]*열차 지정석/);
  assert.match(await text(page, '[data-test=bookings]'), /날짜 미정 1개는 정보 탭/);
  // 예약 주소는 사이트 이름만 보이는 링크로 (2026-12-15)
  const link = page.locator('[data-test=booking] [data-test=url]').first();
  assert.equal(await link.innerText(), 'example.com'); // 바깥 링크 표시는 CSS 그림 (2026-12-16)
  assert.equal(await link.getAttribute('href'), 'https://www.example.com/ticket/');
  assert.ok((await link.boundingBox()).height >= 48, '예약 주소의 누르는 높이');
  // 안내를 누르면 정보 탭의 예약 일정으로 바로 간다 (2026-12-24)
  await page.locator('.booking-more').click();
  await page.waitForSelector('[data-test=all-bookings]');
  const box = await page.locator('[data-test=all-bookings]').boundingBox();
  assert.ok(box.y >= 0 && box.y < 400, `예약 일정 위치 ${box.y}`);
  assert.equal(await page.locator('main [data-test=url], body [data-test=url]').first().getAttribute('href'), 'https://www.example.com/ticket/');
  await page.context().close();
  page = await openAt('2030-01-03T09:00');
  await loadSample(page);
  await page.goto(`${base}#home`);
  assert.match(await text(page, '[data-test=phase]'), /여행 끝/);
  await page.context().close();
});

test('타임라인: 지난 단계는 흐리게, 지금 단계 강조, 날짜 탭', async () => {
  const page = await openAt('2030-01-01T10:45');
  await loadSample(page);
  await page.goto(`${base}#timeline`);
  assert.equal(await page.locator('[data-test=timeline] li.past').count(), 2);
  assert.match(await text(page, '[data-test=timeline] li.current'), /아사쿠사/);
  assert.match(await text(page, '[data-test=timeline] li.current [data-test=marks]'), /마감 17:00/); // 시간을 맞춰야 하는 곳 표시
  assert.match(await text(page, '[data-test=timeline] li:first-child [data-test=marks]'), /할 일/);
  assert.match(await text(page, '[data-test=timeline] li:nth-child(2) [data-test=stations]'), /G\s*16\s*G\s*19/); // 역 번호는 이름 없이 작게, 사이 화살표는 CSS 그림 (2026-12-16)
  assert.equal(await page.locator('[data-test=timeline] [data-test=signs]').count(), 0); // 안내판은 일정 목록에 넣지 않는다
  // 탈것 (2026-12-16): 아이콘은 첫 탈것, 둘 이상이면 종류 글에 순서대로. 탈것이 없는 이동 단계는 전철 아이콘 그대로
  const second = page.locator('[data-test=timeline] li:nth-child(2)');
  assert.equal(await second.getAttribute('data-mode'), 'walk');
  assert.equal(await text(page, '[data-test=timeline] li:nth-child(2) [data-test=kind]'), '이동 · 걷기 → 전철');
  const icon = (loc) => loc.locator('a').evaluate((e) => getComputedStyle(e, '::after').maskImage || getComputedStyle(e, '::after').webkitMaskImage);
  const walkIcon = await icon(second);
  assert.match(walkIcon, /cx%3D%2213%22/); // 걷기 그림(사람 머리)
  assert.notEqual(await icon(page.locator('[data-test=timeline] li:nth-child(6)')), walkIcon); // 숙소로 돌아가기: 탈것 전철
  await page.getByRole('link', { name: '2일차' }).click();
  await page.locator('[data-test=timeline]', { hasText: '도쿄역' }).waitFor(); // 주소가 바뀐 뒤 다시 그려질 때까지
  assert.match(await text(page, '[data-test=timeline]'), /열차 출발/);
  assert.equal(await page.locator('[data-test=timeline] li.past').count(), 0);
  await page.context().close();
});

test('단계 상세: 가이드, 확인 필요, 마감, 사진, 길찾기', async () => {
  const page = await openAt('2030-01-01T10:45');
  await loadSample(page);
  await page.goto(`${base}#home`);
  await page.locator('[data-test=current]').click();
  await page.locator('[data-test=step]').waitFor();
  assert.equal(new URL(page.url()).hash, '#step/1-3');
  const body = await text(page, 'main');
  assert.match(body, /마감 17:00 \(본당, 예시\)/);
  assert.match(body, /확인 필요 2개/);
  assert.match(body, /첫 번째 좌표\(도착 판정\) 기준/);
  assert.equal(await page.locator('figure img').count(), 1);
  assert.equal(await page.locator('[data-test=map-search]').getAttribute('href'), 'https://www.google.com/maps/search/?api=1&query=%E6%B5%85%E8%8D%89%E5%AF%BA'); // 구글맵에서 사진·리뷰 보기
  await page.goto(`${base}#step/1-5`);
  const link = page.getByRole('link', { name: /길찾기/ });
  assert.match(await link.getAttribute('href'), /^https:\/\/www\.google\.com\/maps\/dir\//);
  assert.match(await text(page, 'main'), /고정: 입장 시간 예약, 예시/);
  await page.context().close();
});

test('점검 모드: 날짜·시각 미리보기, 빠르게 보내기, 위치 흉내, 다시 열어도 유지', async () => {
  const page = await openAt('2030-01-01T09:30');
  await loadSample(page);
  assert.equal(await page.locator('[data-test=inspect-banner]').count(), 0);
  await page.goto(`${base}#settings/inspect`);
  await page.locator('[data-test=inspect-toggle]').check();
  await page.locator('[data-test=inspect-banner]').waitFor();

  await page.locator('[data-test=inspect-date]').fill('2030-01-02');
  await page.locator('[data-test=inspect-time]').fill('09:10');
  await page.locator('[data-test=inspect-apply]').click();
  assert.match(await text(page, '[data-test=inspect-banner]'), /2030-01-02 09:10/);
  await page.goto(`${base}#home`);
  assert.match(await text(page, '[data-test=current]'), /도쿄역 구경/);

  await page.goto(`${base}#settings/inspect`);
  await page.getByRole('button', { name: '+1시간' }).click();
  assert.match(await text(page, '[data-test=inspect-banner]'), /2030-01-02 10:10/);

  await page.locator('[data-test=inspect-location-mode]').selectOption('step');
  await page.locator('[data-test=inspect-location-step]').selectOption('1-3');
  await page.locator('[data-test=inspect-north]').fill('55');
  await page.locator('[data-test=inspect-north]').dispatchEvent('change');
  assert.match(await text(page, '[data-test=inspect-banner]'), /아사쿠사: 가미나리몬, 센소지에서 북쪽 55m, 정확도 20m/);

  await page.reload();
  assert.match(await text(page, '[data-test=inspect-banner]'), /2030-01-02 10:10[\s\S]*북쪽 55m/);
  await page.goto(`${base}#home`);
  assert.match(await text(page, '[data-test=current]'), /열차 출발/);

  await page.goto(`${base}#settings/inspect`);
  await page.locator('[data-test=inspect-toggle]').uncheck();
  assert.equal(await page.locator('[data-test=inspect-banner]').count(), 0);
  assert.match(await text(page, '[data-test=clock]'), /01\/01 09:30/);
  await page.context().close();
});

test('틀린 파일은 줄 번호와 함께 오류를 보여주고 앞 파일을 그대로 쓴다', async () => {
  const page = await openAt('2030-01-01T09:30');
  await loadSample(page);
  const broken = (await readFile(SAMPLE, 'utf8')).replace('- 할 일: 산책', '할 일: 산책');
  await page.setInputFiles('input[type=file]', { name: 'broken.md', mimeType: 'text/markdown', buffer: Buffer.from(broken) });
  await page.locator('[data-test=errors]').waitFor();
  assert.match(await text(page, '[data-test=errors]'), /47번째 줄[\s\S]*목록 형식/);
  assert.match(await text(page, '[data-test=saved]'), /sample-trip\.md/);
  await page.context().close();
});

test('폰에 저장된 파일이 이 앱 버전에서 형식 오류가 나면 "파일 없음" 대신 이유를 보여준다 (2026-12-16)', async () => {
  const page = await openAt('2030-01-01T09:30');
  const broken = (await readFile(SAMPLE, 'utf8')).replace('- 할 일: 산책', '할 일: 산책');
  // 예전 앱 버전에서 불러와 저장된 파일이 새 버전 규칙에 안 맞는 경우를 흉내 낸다
  await page.evaluate((text) => localStorage.setItem('tour-guide.trip', JSON.stringify({ text, name: 'old.md', loadedAt: new Date().toISOString() })), broken);
  await page.reload();
  assert.match(await text(page, '[data-test=saved-broken]'), /저장된 진행용 파일을 읽을 수 없어요[\s\S]*old\.md[\s\S]*형식 오류 1개/);
  await page.goto(`${base}#settings`);
  assert.match(await text(page, '[data-test=errors]'), /폰에 저장된 "old\.md"을 이 앱 버전에서 읽을 수 없어요[\s\S]*47번째 줄/);
  assert.equal(JSON.parse(await page.evaluate(() => localStorage.getItem('tour-guide.trip'))).name, 'old.md'); // 저장된 글은 지우지 않는다
  // 새 파일을 불러오면 오류 안내가 사라지고 그 파일을 쓴다
  await page.goto(`${base}#settings/file`);
  await page.setInputFiles('input[type=file]', SAMPLE);
  await page.locator('[data-test=saved]').waitFor();
  assert.equal(await page.locator('[data-test=errors]').count(), 0);
  await page.context().close();
});

test('모르는 키가 있는 파일은 그 줄만 건너뛰고 불러와 경고를 보여준다 (2026-12-16)', async () => {
  const page = await openAt('2030-01-01T09:30');
  await loadSample(page);
  assert.equal(await page.locator('[data-test=warnings]').count(), 0);
  const future = (await readFile(SAMPLE, 'utf8')).replace('- 할 일: 산책', '- 할일: 산책');
  await page.setInputFiles('input[type=file]', { name: 'future.md', mimeType: 'text/markdown', buffer: Buffer.from(future) });
  await page.locator('[data-test=warnings]').waitFor();
  assert.match(await text(page, '[data-test=warnings]'), /건너뛴 줄 1개[\s\S]*47번째 줄[\s\S]*알 수 없는 키 "할일"/);
  assert.equal(await page.locator('[data-test=errors]').count(), 0);
  assert.match(await text(page, '[data-test=saved]'), /future\.md/);
  await page.reload();
  await page.locator('[data-test=warnings]').waitFor();
  await page.goto(`${base}#home`);
  assert.match(await text(page, '[data-test=current]'), /우에노 공원 산책/);
  await page.context().close();
});

const judgement = (page) => page.locator('[data-test=judgement]').getAttribute('data-judgement');

async function moveTo(page, point, accuracy) {
  await page.context().setGeolocation({ latitude: P[point].lat, longitude: P[point].lng, accuracy });
  await page.locator('[data-test=refresh-location]').click();
  await page.locator('[data-test=refresh-location]:not([disabled])').waitFor();
}

test('위치 판정: 체류 범위 경계와 위치 정확도 (B5, B6, C1, C2, C7)', async () => {
  const page = await openAt('2030-01-01T10:45', { point: 'K290', accuracy: 20 });
  await loadSample(page);
  await page.goto(`${base}#home`);
  await page.locator('[data-test=judgement][data-judgement=arrived]').waitFor();
  assert.match(await text(page, '[data-test=current]'), /도착함[\s\S]*첫 번째 좌표\(도착 판정\) 기준/); // 도착하면 가이드도 보인다
  await moveTo(page, 'K310', 3);
  assert.equal(await judgement(page), 'notYet');
  await moveTo(page, 'K310', 20); // 오차를 빼면 범위 안일 수도 있어 "아직"이라 하지 않는다 (C7)
  assert.equal(await judgement(page), 'lowAccuracy');
  assert.match(await text(page, '[data-test=judgement]'), /오차 20m, 거리 310m, 기준 300m/);
  await moveTo(page, 'K0', 290);
  assert.equal(await judgement(page), 'arrived');
  await moveTo(page, 'K0', 350);
  assert.equal(await judgement(page), 'lowAccuracy');
  assert.match(await text(page, '[data-test=judgement]'), /오차 350m, 거리 0m, 기준 300m/);
  await page.context().close();
});

test('다음 단계 장소에 도착함 (B3, D4)', async () => {
  const page = await openAt('2030-01-01T10:15', { point: 'K55', accuracy: 20 });
  await loadSample(page);
  await page.goto(`${base}#home`);
  await page.locator('[data-test=next-arrived]').waitFor();
  assert.match(await text(page, '[data-test=next-arrived]'), /아사쿠사: 가미나리몬, 센소지/);
  assert.equal(await page.locator('[data-test=next-arrived] figure img').count(), 0); // 사진은 홈에서 받지 않고 단계 상세에서 본다
  assert.match(await text(page, '[data-test=next-arrived] [data-test=more]'), /사진 1장 · 눌러서 보기/);
  assert.equal(await page.locator('[data-test=next]').count(), 0); // 같은 단계를 "다음"으로 또 보여주지 않는다
  await page.clock.setFixedTime(new Date('2030-01-01T11:30+09:00'));
  await moveTo(page, 'T240', 20);
  assert.equal(await page.locator('[data-test=next-arrived]').count(), 0);
  assert.equal(await judgement(page), 'notYet');
  await page.context().close();
});

test('위치 권한이 없으면 켜는 방법을 한 번만 알리고, 지금 단계는 그대로 (C6)', async () => {
  const page = await openAt('2030-01-01T10:45');
  await loadSample(page);
  await page.goto(`${base}#home`);
  await page.locator('[data-test=location-off]').waitFor();
  assert.equal(await page.locator('[data-test=judgement]').count(), 0);
  assert.equal(((await text(page, 'main')).match(/위치 꺼짐/g) ?? []).length, 1);
  await page.locator('[data-test=location-off] summary').click();
  assert.match(await text(page, '[data-test=location-off]'), /사이트 설정/);
  assert.match(await text(page, '[data-test=current]'), /아사쿠사/);
  // 허용하고 돌아와 새로 고치면 보통 위치 줄로 돌아온다
  await page.context().grantPermissions(['geolocation']);
  await page.context().setGeolocation({ latitude: 35.7148, longitude: 139.7967, accuracy: 10 });
  await page.locator('[data-test=refresh-location]').click();
  await page.locator('[data-test=location-status]', { hasText: '받음' }).waitFor();
  assert.equal(await page.locator('[data-test=location-off]').count(), 0);
  await page.context().close();
});

test('점검 모드 흉내 위치로 판정한다 (D1)', async () => {
  const page = await openAt('2030-01-01T09:40');
  await loadSample(page);
  await page.goto(`${base}#settings/inspect`);
  await page.locator('[data-test=inspect-toggle]').check();
  await page.locator('[data-test=inspect-location-mode]').selectOption('step');
  await page.locator('[data-test=inspect-location-step]').selectOption('1-2');
  await page.goto(`${base}#home`);
  await page.locator('[data-test=next-arrived]').waitFor();
  assert.match(await text(page, '[data-test=next-arrived]'), /우에노 → 아사쿠사/);
  assert.equal(await judgement(page), 'notYet');
  assert.match(await text(page, '[data-test=location-status]'), /흉내 위치/);
  await page.goto(`${base}#settings/inspect`);
  await page.locator('[data-test=inspect-location-mode]').selectOption('unavailable');
  await page.goto(`${base}#home`);
  assert.equal(await judgement(page), 'unavailable');
  await page.context().close();
});

// 지도의 번호 핀과 이름표가 다 그려질 때까지 기다린다. 핀은 겹치면 모이므로 수는 화면 크기와 확대에 따라 다르다.
const pins = (page) => page.waitForFunction(() => document.querySelectorAll('[data-test=map] :is(.step-marker, .map-flag)').length > 0);
const flagText = async (page, sel = '') => (await page.locator(`[data-test=map] .map-flag${sel}`).allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim());
const rects = (page, sel) => page.locator(sel).evaluateAll((es) => es.map((e) => { const q = e.getBoundingClientRect(); return { x: q.x, y: q.y, r: q.right, b: q.bottom }; }));
const inside = (q, m) => q.x >= m.x && q.y >= m.y && q.r <= m.r && q.b <= m.b;

test('지도: 여행 중인 날은 지금과 다음에 이름표를 달고 가까이 열며, 전환 버튼으로 하루 전체를 본다 (2026-12-30)', async () => {
  const page = await openAt('2030-01-01T10:45', { point: 'K290', accuracy: 20 });
  await loadSample(page);
  await page.goto(`${base}#map`);
  await page.waitForFunction(() => document.querySelectorAll('[data-test=map] .map-flag').length === 2);
  assert.deepEqual(await flagText(page, '.shown'), ['지금 가미나리몬']);
  assert.deepEqual(await flagText(page, ':not(.shown)'), ['다음 스카이트리 전망대']);
  const [map] = await rects(page, '[data-test=map]');
  const flags = await rects(page, '[data-test=map] .map-flag > span');
  const [seg] = await rects(page, '.map-seg');
  for (const f of flags) {
    assert.ok(inside(f, map), `이름표가 지도 안: ${JSON.stringify([f, map])}`);
    assert.ok(f.y >= seg.b || f.r <= seg.x || f.b <= seg.y, '이름표가 전환 버튼에 가리지 않는다');
  }
  // 이동 순서 선: 1→2·3은 지나와서 흐리게, 지금→다음은 굵게. 진한 보라에 흰 테두리 (2026-12-16)
  assert.deepEqual(await page.locator('[data-test=map] path.route-line').evaluateAll((es) => es.map((e) => e.getAttribute('stroke'))), ['#6a1fb0', '#6a1fb0']);
  assert.equal(await page.locator('[data-test=map] path.route-casing').count(), 2);
  assert.equal(await page.locator('[data-test=map] .route-arrow').count(), 2);
  assert.equal(await page.locator('[data-test=map] path.route-line.focus').count(), 1);
  assert.equal(await page.locator('[data-test=map] path.leaflet-interactive').count(), 2); // 함께 보는 곳(회색 점)과 내 위치
  assert.match(await text(page, '[data-test=map-card]'), /3\s*지금\s*10:30\s*여기서 직선 290m\s*아사쿠사/);
  assert.match(await text(page, '[data-test=map-list]'), /1\s*09:00\s*우에노 공원 산책[\s\S]*5\s*/);
  await page.locator('.leaflet-control-attribution', { hasText: 'OpenStreetMap' }).waitFor(); // 바탕 지도가 정해지면 저작자 표시
  // 하루 전체: 단추 표시가 바뀌고, 그날 장소가 모두 지도 안에 들어온다. 30초마다 다시 그려도 그대로다
  const pressed = () => page.locator('.map-seg [aria-pressed=true]').innerText();
  assert.equal(await pressed(), '가까이');
  await page.locator('[data-test=map-all]').click();
  await page.locator('[data-test=map] .step-marker > span', { hasText: '1' }).waitFor();
  for (const q of await rects(page, '[data-test=map] :is(.step-marker, .map-flag) > span')) assert.ok(inside(q, map), JSON.stringify(q));
  await page.clock.runFor(65000);
  assert.equal(await pressed(), '하루 전체');
  await page.locator('[data-test=map-near]').click();
  assert.equal(await pressed(), '가까이');
  // 지금 단계가 없는 날은 하루 전체로 연다
  await page.getByRole('link', { name: '2일차' }).click();
  await page.locator('.day-tabs a.active', { hasText: '2일차' }).waitFor(); // 주소가 먼저 바뀌고 화면은 그다음에 그려진다
  assert.equal(await pressed(), '하루 전체');
  assert.doesNotMatch(await text(page, '[data-test=map-card]'), /지금|다음 \d/);
  await page.context().close();
});

test('지도: 핀, 목록, 앞뒤 버튼으로 다른 장소를 보고, "지금으로"로 돌아온다 (2026-12-30)', async () => {
  const page = await openAt('2030-01-01T10:45');
  await loadSample(page);
  await page.goto(`${base}#map`);
  await page.waitForFunction(() => document.querySelectorAll('[data-test=map] .map-flag').length === 2);
  const card = () => text(page, '[data-test=map-card]');
  assert.equal(await page.locator('[data-test=map-now]').count(), 0);
  const depth = await page.evaluate(() => history.length);
  await page.getByRole('button', { name: '다음 장소' }).click();
  await page.locator('.mc-title', { hasText: '스카이트리' }).waitFor();
  assert.match(await card(), /5\s*다음/);
  assert.equal(await page.getByRole('button', { name: '다음 장소' }).isDisabled(), true); // 마지막 장소
  assert.equal(await page.locator('[data-test=map-list] li.selected').count(), 1);
  await page.locator('[data-test=map-list] a').first().click();
  await page.locator('.mc-title', { hasText: '우에노 공원' }).waitFor();
  assert.equal(await page.getByRole('button', { name: '앞 장소' }).isDisabled(), true);
  assert.deepEqual(await flagText(page, '.shown').then((t) => t.map((x) => /^1번/.test(x))), [true]);
  assert.equal(await page.evaluate(() => history.length), depth); // 넘겨 봐도 뒤로 가기가 쌓이지 않는다
  await page.locator('[data-test=map-now]').click();
  await page.locator('.mc-title', { hasText: '아사쿠사' }).waitFor();
  // 같은 곳에 단계가 둘이면 이름표를 누를 때마다 넘어간다
  await page.locator('[data-test=map] .map-flag.shown > span').click();
  await page.waitForFunction(() => document.querySelector('.map-card .num').textContent === '2');
  await page.context().close();
});

test('지도: 내 위치가 멀어도(여행 전 한국) 그날 장소들만 한 화면에 맞춰 연다 (2026-12-14)', async () => {
  const page = await openAt('2029-12-30T12:00');
  await page.context().grantPermissions(['geolocation']);
  await page.context().setGeolocation({ latitude: 37.5665, longitude: 126.978, accuracy: 20 }); // 서울
  await loadSample(page);
  await page.goto(`${base}#home`);
  await page.goto(`${base}#map/1`);
  await pins(page);
  await page.waitForTimeout(500);
  const xs = await page.locator('[data-test=map] :is(.step-marker, .map-flag)').evaluateAll((es) => es.map((e) => e.getBoundingClientRect().x));
  // 서울까지 넣어 맞추면 핀이 하나로 모인다. 그날 장소만 맞추면 화면 너비만큼 퍼진다.
  assert.ok(Math.max(...xs) - Math.min(...xs) > 150, `점이 퍼져 있어야 한다: ${xs}`);
  await page.context().close();
});

test('지도: 단계 상세의 "지도에서 보기"는 그 단계 장소와 앞·뒤 단계에 맞춰 연다 (2026-12-14, 이름표는 2026-12-30)', async () => {
  const page = await openAt('2029-12-30T12:00');
  await loadSample(page);
  // 핀이 실제로 가리키는 자리 (이름표는 자리 위나 아래에 달린다)
  const spot = (sel) => page.locator(`[data-test=map] ${sel}`).first().evaluate((e) => { const q = e.getBoundingClientRect(); return [q.x, q.y]; });
  await page.goto(`${base}#map/1`); // 먼저 하루 전체를 본다 (예전에는 이 위치와 크기가 그대로 남았다)
  await pins(page);
  await page.waitForTimeout(300);
  const dayView = await spot('.step-marker:has-text("5")');
  await page.goto(`${base}#step/1-5`);
  assert.equal(await page.locator('[data-test=step-map]').getAttribute('href'), '#map/1/1-5');
  await page.locator('[data-test=step-map]').click();
  await page.locator('[data-test=map] .map-flag.shown > span').waitFor();
  await page.waitForTimeout(300);
  assert.match(await text(page, '[data-test=map-card]'), /5\s*13:30[\s\S]*스카이트리 전망대/);
  assert.equal(await page.locator('[data-test=map-list] li.selected').count(), 1);
  // 고른 단계로 들어오는 선(가미나리몬 → 스카이트리)만 굵게, 나머지 선은 흐리게 (2026-12-16)
  assert.equal(await page.locator('[data-test=map] path.route-line.focus').getAttribute('stroke-width'), '5');
  assert.equal(await page.locator('[data-test=map] .route-arrow.focus').count(), 1);
  assert.deepEqual(await page.locator('[data-test=map] path.route-line:not(.focus)').evaluateAll((es) => es.map((e) => e.getAttribute('stroke-opacity'))), ['0.35']);
  // 앞 단계(2·3번 가미나리몬)와 고른 단계의 이름표가 지도 안에 다 보이고, 두 곳이 지도를 채운다
  const [map] = await rects(page, '[data-test=map]');
  const [prev] = await rects(page, '[data-test=map] .step-marker > span:text-is("2·3")');
  const [sel] = await rects(page, '[data-test=map] .map-flag.shown > span');
  assert.ok(inside(prev, map) && inside(sel, map), JSON.stringify([prev, sel, map]));
  const a = await spot('.map-flag.shown');
  const b = await spot('.step-marker:has-text("2·3")');
  assert.ok(Math.abs(a[0] - b[0]) > (map.r - map.x) * 0.45 || Math.abs(a[1] - b[1]) > (map.b - map.y) * 0.45, `두 곳이 지도를 채운다: ${a} ${b}`);
  await page.locator('[data-test=map-all]').click(); // 처음 날짜 화면과 같은 맞춤
  await page.waitForTimeout(300);
  const all = await spot('.map-flag.shown');
  assert.ok(Math.abs(all[0] - dayView[0]) < 3, `${all} ${dayView}`);
  await page.goto(`${base}#step/1-5`); // 다른 화면에 갔다가 다시 와도 다시 맞춘다
  await page.locator('[data-test=step-map]').click();
  await page.locator('[data-test=map] .map-flag.shown > span').waitFor();
  await page.waitForTimeout(300);
  const again = await spot('.map-flag.shown');
  assert.ok(Math.abs(again[0] - a[0]) < 3 && Math.abs(again[1] - a[1]) < 3, '다시 와도 같은 자리');
  await page.context().close();
});

test('지도 바탕: OpenFreeMap 벡터 지도(로마자+일본어), 못 불러오면 OpenStreetMap 그림 타일로 (2026-12-14)', async () => {
  // 스타일을 못 받으면(시험은 바깥 주소를 막는다) 그림 타일로 돌아간다
  let page = await openAt('2030-01-01T09:30');
  await loadSample(page);
  await page.goto(`${base}#map/1`);
  await page.waitForFunction(() => document.querySelector('[data-test=map]')?.dataset.base === 'raster', null, { timeout: 15000 });
  assert.match(await text(page, '.leaflet-control-attribution'), /OpenStreetMap/);
  await page.context().close();
  // 스타일을 받으면 벡터 지도 (스타일은 시험용으로 바탕색 한 겹만 돌려준다)
  page = await openAt('2030-01-01T09:30');
  const webgl = await page.evaluate(() => { const c = document.createElement('canvas'); return Boolean(c.getContext('webgl2') || c.getContext('webgl')); });
  await page.route('https://tiles.openfreemap.org/styles/liberty', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ version: 8, sources: {}, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#f2efe9' } }] }) }));
  await loadSample(page);
  await page.goto(`${base}#map/1`);
  await pins(page);
  await page.waitForTimeout(1500);
  const kind = await page.locator('[data-test=map]').getAttribute('data-base');
  if (webgl) {
    assert.equal(kind, 'vector');
    assert.match(await text(page, '.leaflet-control-attribution'), /OpenFreeMap[\s\S]*OpenStreetMap/);
  } else {
    assert.equal(kind, 'raster'); // WebGL이 없는 브라우저
  }
  await page.context().close();
});

test('인터넷이 없을 때 처음 연 지도는, 인터넷이 돌아온 뒤 다시 열면 로마자 지도로 바뀐다 (2026-12-23)', async () => {
  const page = await openAt('2030-01-01T09:30');
  const webgl = await page.evaluate(() => { const c = document.createElement('canvas'); return Boolean(c.getContext('webgl2') || c.getContext('webgl')); });
  let online = false;
  let asked = 0;
  await page.route('https://tiles.openfreemap.org/styles/liberty', (r) => {
    asked += 1;
    return online ? r.fulfill({ contentType: 'application/json', body: JSON.stringify({ version: 8, sources: {}, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#eee' } }] }) }) : r.abort();
  });
  await loadSample(page);
  await page.goto(`${base}#map/1`);
  const kind = (k) => page.waitForFunction((want) => document.querySelector('[data-test=map]')?.dataset.base === want, k, { timeout: 15000 });
  await kind('raster');
  const before = asked;
  await page.clock.runFor(95000); // 열어 둔 채 다시 그리는 동안에는 다시 묻지 않는다 (배터리)
  assert.equal(asked, before);
  online = true;
  await page.goto(`${base}#home`);
  await page.locator('[data-test=current]').waitFor();
  await page.goto(`${base}#map/1`);
  await kind(webgl ? 'vector' : 'raster');
  await page.waitForTimeout(500);
  assert.equal(await page.locator('[data-test=map]').getAttribute('data-base'), webgl ? 'vector' : 'raster');
  await page.context().close();
});

test('지도의 장소 카드에서 상세와 길찾기를, 회색 점의 팝업에서 함께 보는 곳을 연다', async () => {
  const page = await openAt('2030-01-02T09:10');
  await loadSample(page);
  await page.goto(`${base}#map/2`);
  await pins(page);
  assert.match(await page.locator('[data-test=map-go]').getAttribute('href'), /destination=35\.681151%2C139\.765977/);
  await page.locator('[data-test=map-detail]').click();
  await page.locator('[data-test=step]').waitFor();
  await page.context().close();
  const day1 = await openAt('2030-01-01T10:45'); // 1일차 단계 3에는 센소지 본당이 함께 보는 곳으로 있다
  await loadSample(day1);
  await day1.goto(`${base}#map/1`);
  await pins(day1);
  await day1.locator('[data-test=map-near]').click();
  await day1.locator('[data-test=map] path.leaflet-interactive').first().dispatchEvent('click');
  await day1.locator('.popup').waitFor();
  assert.equal(await day1.locator('.popup a', { hasText: '여기로 길찾기' }).count(), 1);
  assert.equal(await day1.locator('.popup a', { hasText: '상세 보기' }).count(), 1);
  await day1.context().close();
});

test('점검 모드: 지도에서 고른 위치로 판정한다', async () => {
  const page = await openAt('2030-01-01T09:30');
  await loadSample(page);
  await page.goto(`${base}#settings/inspect`);
  await page.locator('[data-test=inspect-toggle]').check();
  await page.locator('[data-test=inspect-location-mode]').selectOption('pick');
  assert.match(await text(page, '[data-test=inspect-banner]'), /지도 탭에서 위치를 고르세요/);
  await page.goto(`${base}#map/1`);
  await pins(page);
  const box = await page.locator('[data-test=map]').boundingBox();
  const tabs = await page.locator('nav.tabs').boundingBox();
  assert.ok(box.y + box.height <= tabs.y, '지도가 아래 탭에 가리지 않는다');
  await page.mouse.click(box.x + 20, box.y + 20); // 왼쪽 위, 핀과 전환 버튼이 없는 곳
  await page.locator('[data-test=inspect-banner]', { hasText: '지도에서 고른 위치' }).waitFor();
  await page.waitForFunction(() => document.querySelectorAll('[data-test=map] path.leaflet-interactive').length === 2); // 회색 점 + 내 위치가 지도에 생김
  await page.goto(`${base}#home`);
  assert.ok(['notYet', 'arrived'].includes(await judgement(page)));
  await page.context().close();
});

test('정보: 공통 정보와 숙소로 돌아가기, 단계 상세의 여기로 길찾기', async () => {
  const page = await openAt('2030-01-01T10:45');
  await loadSample(page);
  await page.goto(`${base}#info`);
  await page.locator('[data-test=info-list]').waitFor(); // 첫 화면은 숙소로 돌아가기와 칸 목록만 (2026-12-30)
  const lodgingUrl = /destination=35\.714019%2C139\.773929&travelmode=transit$/;
  assert.match(await page.locator('[data-test=go-lodging]').getAttribute('href'), lodgingUrl);
  await page.locator('[data-test=info-list] a', { hasText: '숙소' }).click();
  await page.locator('[data-test=lodging]').waitFor();
  assert.match(await page.locator('[data-test=go-lodging]').getAttribute('href'), lodgingUrl);
  assert.doesNotMatch(await text(page, 'main'), /좌표:/); // 숙소 좌표 줄은 길찾기 버튼으로 대신한다
  await page.locator('.back').click();
  await page.locator('[data-test=info-list] a', { hasText: '비상 연락처' }).click();
  await page.locator('[data-test=tel]').first().waitFor();
  assert.match(await text(page, 'main'), /비상 연락처[\s\S]*경찰\s*110/);
  for (const h of await page.locator('[data-test=tel]').evaluateAll((as) => as.slice(0, 2).map((a) => a.getBoundingClientRect().height))) assert.ok(h >= 48, `전화 칸 높이 ${h}`);
  assert.deepEqual(await page.locator('[data-test=tel]').evaluateAll((as) => as.map((a) => a.getAttribute('href'))).then((h) => h.slice(0, 2)), ['tel:110', 'tel:119']); // 누르면 전화
  await page.goto(`${base}#step/1-1`); // 길찾기 줄이 없는 단계
  assert.match(await page.locator('[data-test=directions-here]').getAttribute('href'), /destination=35\.714019%2C139\.773929$/);
  await page.context().close();
});

test('마감까지 남은 시간과 고정 일정까지 여유 시간 (B5, D2, E1)', async () => {
  const page = await openAt('2030-01-01T10:45', { point: 'K290', accuracy: 20 });
  await loadSample(page);
  await page.goto(`${base}#home`);
  assert.match(await text(page, '[data-test=deadline]'), /^17:00 마감\s*6시간 15분 남음\s*본당, 예시$/); // 시각과 남은 시간이 먼저, 무엇이 닫히는지는 아래에
  assert.equal(await page.locator('[data-test=slack]').count(), 0);
  await page.clock.setFixedTime(new Date('2030-01-01T12:29+09:00'));
  await page.clock.runFor(30000);
  assert.equal(await page.locator('[data-test=slack]').count(), 0); // E1: 61분 남음
  await page.clock.setFixedTime(new Date('2030-01-01T12:40+09:00'));
  await page.clock.runFor(30000);
  assert.match(await text(page, '.day-head [data-test=slack]'), /고정 일정[\s\S]*13:30 스카이트리 전망대\s*50분\s*남음/);
  await page.context().close();
});

test('전날 밤 브리핑: 저녁 6시 이후 내일 카드, 여행 전날 밤에도 (A7, F2, F4)', async () => {
  let page = await openAt('2030-01-01T18:00');
  await loadSample(page);
  await page.goto(`${base}#home`);
  const card = await text(page, '[data-test=tomorrow]');
  assert.match(card, /내일 · 2일차 · 1\/2 \(수\)[\s\S]*첫 출발 08:30[\s\S]*짐을 모두 들고[\s\S]*방을 한 번 더/);
  assert.match(await text(page, '[data-test=current]'), /스카이트리/); // 지금 단계를 밀어내지 않는다
  await page.context().close();

  page = await openAt('2029-12-31T18:00');
  await loadSample(page);
  await page.goto(`${base}#home`);
  assert.match(await text(page, '[data-test=tomorrow]'), /1일차[\s\S]*첫 출발 09:00/);
  await page.context().close();

  page = await openAt('2030-01-02T18:00');
  await loadSample(page);
  await page.goto(`${base}#home`);
  assert.equal(await page.locator('[data-test=tomorrow]').count(), 0); // 마지막 날
  await page.context().close();
});

test('오늘 일정 안내 멈춤: 그날만 멈추고, 다시 시작, 다음 날 자동으로 풀림 (G1~G4)', async () => {
  const page = await openAt('2030-01-01T11:00', { point: 'K0', accuracy: 20 });
  await loadSample(page);
  await page.goto(`${base}#timeline`);
  page.once('dialog', (d) => d.accept());
  await page.locator('[data-test=pause]').click();
  await page.locator('[data-test=resume]').waitFor();
  assert.equal(await page.locator('[data-test=timeline] li.current').count(), 0);

  await page.goto(`${base}#home`); // G1
  await page.locator('[data-test=paused]').waitFor();
  for (const sel of ['current', 'next', 'judgement', 'deadline', 'slack', 'head-next', 'progress', 'next-arrived']) {
    assert.equal(await page.locator(`[data-test=${sel}]`).count(), 0, sel);
  }

  await page.clock.setFixedTime(new Date('2030-01-01T12:40+09:00')); // G2: 다시 열어도 멈춤 유지
  await page.context().setGeolocation({ latitude: P.T0.lat, longitude: P.T0.lng, accuracy: 20 });
  await page.reload();
  await page.locator('[data-test=paused]').waitFor();
  assert.equal(await page.locator('[data-test=slack]').count(), 0);

  await page.locator('[data-test=resume]').click(); // G3: D2와 같은 화면
  await page.locator('[data-test=next-arrived]').waitFor();
  assert.match(await text(page, '[data-test=slack]'), /50분\s*남음/);

  page.once('dialog', (d) => d.accept()); // G4: 1일차에 다시 멈춘 채로 날짜가 넘어감
  await page.goto(`${base}#timeline`);
  await page.locator('[data-test=pause]').click();
  await page.locator('[data-test=resume]').waitFor();
  await page.clock.setFixedTime(new Date('2030-01-02T00:00+09:00'));
  await page.goto(`${base}#home`);
  await page.reload();
  assert.equal(await page.locator('[data-test=paused]').count(), 0);
  assert.match(await text(page, '[data-test=current]'), /첫 단계 전/);
  assert.match(await text(page, '[data-test=next]'), /숙소 → 도쿄역/);
  await page.context().close();
});

test('배치 (2026-12-31): 홈 카드는 시각이 가장 크고, 일정 요약은 접히고, 멈춤 버튼은 목록 아래, 정보 앞 네 칸은 큰 칸', async () => {
  const page = await openAt('2030-01-01T10:45', { point: 'K290', accuracy: 20 });
  await page.setViewportSize({ width: 360, height: 780 });
  const long = '견본 역에서 전철로 견본 공원에 갔다가 '.repeat(6).trim();
  const more = Array.from({ length: 5 }, (_, i) => `## 견본 정보 ${i + 1}\n\n- 견본\n\n`).join('');
  const trip = (await readFile(new URL('../examples/sample-trip.md', import.meta.url), 'utf8'))
    .replace(/^- 요약: .*$/m, `- 요약: ${long}`).replace(/^# 1일차/m, `${more}# 1일차`);
  await page.goto(`${base}#settings/file`);
  await page.setInputFiles('input[type=file]:not([data-test])', { name: 'l.md', mimeType: 'text/markdown', buffer: Buffer.from(trip) });
  await page.locator('[data-test=saved]').waitFor();
  await page.goto(`${base}#home`);
  const size = (sel) => page.locator(sel).first().evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
  await page.locator('[data-test=current]').waitFor();
  assert.ok(await size('[data-test=current] .step-time') > await size('[data-test=current] .step-title'));
  assert.equal(await page.locator('[data-test=current] .step-icon').isVisible(), true); // 무엇으로 가는지 보여주는 그림은 남긴다

  await page.goto(`${base}#timeline`);
  const sum = page.locator('.day-sum');
  const shut = (await sum.boundingBox()).height;
  assert.ok(shut < 60, `접힌 요약 높이 ${shut}`);
  assert.match(await text(page, '[data-test=timeline-notes] summary'), /^요약 모두 · /);
  await page.locator('[data-test=timeline-notes] summary').click();
  await page.waitForTimeout(50);
  assert.ok((await sum.boundingBox()).height > shut); // 메모를 펼치면 요약도 다 보인다
  const list = await page.locator('[data-test=timeline]').boundingBox();
  assert.ok((await page.locator('[data-test=pause]').boundingBox()).y >= list.y + list.height);

  await page.goto(`${base}#info`);
  await page.locator('.info-tile').first().waitFor();
  assert.equal(await page.locator('.info-tile').count(), 4);
  for (const a of await page.locator('[data-test=info-list] a').all()) assert.ok((await a.boundingBox()).height >= 48);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.context().close();
});

test('화면 색 (2026-12-31): "상어투어"를 누르면 바뀌고, 배치는 네 테마가 같고, 다시 열어도 남고, 설정에서 고르고 날마다 바꾼다', async () => {
  const page = await openAt('2030-01-01T10:45', { point: 'K290', accuracy: 20 });
  await page.setViewportSize({ width: 360, height: 780 });
  await loadSample(page);
  const now = () => page.evaluate(() => document.documentElement.dataset.theme);
  const next = page.locator('[data-test=theme-next]');
  const boxes = () => page.evaluate(() => (scrollTo(0, 0), [...document.querySelectorAll('header .clock, .tabs *, #app *')].map((e) => { const r = e.getBoundingClientRect(); return [e.tagName, r.x, r.y, r.width, r.height].map((v) => (typeof v === 'number' ? Math.round(v) : v)).join(); })));
  // 처음 폰: 날마다 바꾸기가 켜져 있다. 끄면 보이던 색 그대로, 고르면 계속 그 색
  await page.goto(`${base}#settings`);
  assert.match(await text(page, '[data-test=set-color]'), /날마다 바꾸기 \(오늘 밤바다\)/);
  await page.locator('[data-test=set-color]').click();
  assert.equal(await page.locator('[data-test=theme-daily]').isChecked(), true);
  assert.equal(await now(), 'sea');
  await page.locator('[data-test=theme-daily]').uncheck();
  assert.equal(await now(), 'sea');
  await page.locator('[data-test=theme-sunset]').click();
  for (const hash of ['#home', '#timeline/1', '#info', '#step/1-2', '#meals', '#settings/file']) {
    await page.goto(`${base}${hash}`);
    await page.waitForTimeout(80);
    assert.equal(await now(), 'sunset');
    const first = await boxes();
    for (const id of ['sea', 'blossom', 'midnight', 'sunset']) {
      await next.click();
      assert.equal(await now(), id);
      assert.deepEqual(await boxes(), first, `${hash} ${id}`);
    }
  }
  assert.ok((await next.boundingBox()).height >= 44);
  await page.goto(`${base}#settings/inspect`); // 입력하는 중에 눌러도 입력한 값이 남는다
  await page.locator('[data-test=inspect-toggle]').check();
  await page.locator('[data-test=inspect-time]').fill('09:09');
  await next.click();
  assert.equal(await page.locator('[data-test=inspect-time]').inputValue(), '09:09');
  assert.match(await next.getAttribute('aria-label'), /밤바다/);
  await page.locator('[data-test=inspect-toggle]').uncheck();

  await page.goto(`${base}#settings`);
  assert.match(await text(page, '[data-test=set-color]'), /화면 색\s*밤바다/);
  await page.locator('[data-test=set-color]').click();
  await page.locator('[data-test=theme-blossom]').click();
  assert.equal(await page.locator('[data-test=theme-blossom]').getAttribute('aria-pressed'), 'true');
  assert.equal(await page.locator('meta[name=theme-color]').getAttribute('content'), '#181116');
  await page.reload();
  await page.locator('[data-test=color]').waitFor();
  assert.equal(await now(), 'blossom'); // 다시 열어도 그대로

  await page.locator('[data-test=theme-daily]').check();
  await page.goto(`${base}#home`);
  const seen = [];
  for (const d of ['01', '02', '03', '04']) {
    await page.clock.setFixedTime(new Date(`2030-01-${d}T10:45+09:00`));
    await page.clock.runFor(30000);
    seen.push(await now());
  }
  assert.equal(new Set(seen).size, 4);
  await next.click(); // 직접 고르면 그날만
  assert.notEqual(await now(), seen[3]);
  await page.clock.setFixedTime(new Date('2030-01-05T10:45+09:00'));
  await page.clock.runFor(30000);
  assert.equal(await now(), seen[0]);
  await page.context().close();
});

test('안내 멈춤 확인 창에서 취소하면 멈추지 않는다', async () => {
  const page = await openAt('2030-01-01T11:00');
  await loadSample(page);
  await page.goto(`${base}#timeline`);
  page.once('dialog', (d) => d.dismiss());
  await page.locator('[data-test=pause]').click();
  assert.equal(await page.locator('[data-test=pause]').count(), 1);
  await page.context().close();
});

// 서비스 워커가 앱 파일을 다 저장하고 이 페이지를 맡을 때까지 기다린다.
async function waitForServiceWorker(page) {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) await new Promise((r) => navigator.serviceWorker.addEventListener('controllerchange', r, { once: true }));
  });
}

test('인터넷이 없어도 앱과 지도 화면이 열린다 (서비스 워커)', async () => {
  const page = await openAt('2030-01-01T10:45');
  await loadSample(page);
  await waitForServiceWorker(page);
  await page.context().setOffline(true);
  await page.reload();
  await page.goto(`${base}#home`);
  assert.match(await text(page, '[data-test=current]'), /아사쿠사/);
  await page.goto(`${base}#map`);
  await pins(page); // 타일 없이 핀만
  await page.goto(`${base}#settings`);
  assert.match(await text(page, '[data-test=app-version]'), /^\d{4}-\d{2}-\d{2}\.[0-9a-f]{8}$/);
  await page.context().close();
});

test('새 버전을 배포하면 받아 두고, 맨 위 줄을 눌러 적용한다', async () => {
  const page = await openAt('2030-01-01T10:45');
  await loadSample(page);
  await waitForServiceWorker(page);
  await page.goto(`${base}#settings`);
  const before = await text(page, '[data-test=app-version]');
  assert.equal(await page.locator('[data-test=update]').count(), 0);

  const version = await readFile(join(ROOT, 'js/version.js'), 'utf8');
  overrides.set('js/version.js', Buffer.from(version.replace(/APP_VERSION = '[^']*'/, "APP_VERSION = '2099-01-01.0123abcd'")));
  try {
    await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r.update()));
    await page.locator('[data-test=update]').waitFor();
    assert.match(await text(page, '[data-test=app-version]'), new RegExp(before.replace('.', '\\.'))); // 누르기 전에는 그대로
    await Promise.all([page.waitForEvent('load'), page.locator('[data-test=update]').click()]);
    await page.goto(`${base}#settings`);
    await page.locator('[data-test=app-version]', { hasText: '2099-01-01.0123abcd' }).waitFor();
    assert.equal(await page.locator('[data-test=update]').count(), 0);
    await page.goto(`${base}#settings/file`);
    assert.match(await text(page, '[data-test=saved]'), /sample-trip\.md/); // 불러온 진행용 파일은 그대로
  } finally {
    overrides.delete('js/version.js');
  }
  await page.context().close();
});

// 드라이브에서 받기 (가짜 앱스 스크립트). 2026-12-22 정합성 검토에서 찾은 세 가지를 지킨다
const STUB_LINK = Buffer.from(JSON.stringify({ u: 'https://script.google.com/macros/s/TEST_stub/exec', k: 'k'.repeat(40) })).toString('base64url');
const STUB_TRIP = `---
형식: tour-guide 진행용 파일 v0
여행: 시험 산행
가공: 2030-01-01 (시험)
시간대: Asia/Tokyo
모드: 걷기
---

# 여행 공통 정보

## 숙소

- 좌표: 37.0, 128.0 (OpenStreetMap)

# 1일차 · 2030-01-01 (화) 산행

- GPX: day-one.gpx
- 걷는 속도: 2.5~3.0 km/h

## 09:00 출발

- 종류: 체류
- 시각: 정확
- 좌표: 37.0, 128.0 (OpenStreetMap)
- 도착 반경: 80m
`;
const STUB_GPX = `<gpx><trk><trkseg>${Array.from({ length: 50 }, (_, i) => `<trkpt lat="${37 + i * 0.001}" lon="128.0"></trkpt>`).join('')}</trkseg></trk></gpx>`;

async function openWithDrive(state = {}) {
  const page = await openAt('2030-01-01T09:30');
  await page.route('https://script.google.com/**', (r) => {
    const f = new URL(r.request().url()).searchParams.get('file');
    const send = (o) => r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(o) });
    if (state.offline) return r.abort();
    if (state.badKey) return send({ ok: false, error: 'key' });
    if (!f) return send({ ok: true, trips: state.trips ?? [{ id: 'F/시험', folder: '시험', title: '시험', file: { id: 'md1', name: '진행용-시험-1판.md', edition: 1, updated: 'u1', size: 1 }, gpx: [{ id: 'g1', name: 'day-one.gpx', updated: 'gu1', size: 1 }] }] });
    if (f.startsWith('md')) return send({ ok: true, id: f, name: `진행용-시험-${f.slice(2)}판.md`, updated: `u${f.slice(2)}`, text: state.trip ?? STUB_TRIP });
    return state.gpxFail ? r.abort() : send({ ok: true, id: f, name: 'day-one.gpx', updated: 'gu1', text: STUB_GPX });
  });
  return page;
}
const stubTrip = (n, extra = {}) => ({ id: 'F/시험', folder: '시험', title: '시험', file: { id: `md${n}`, name: `진행용-시험-${n}판.md`, edition: n, updated: `u${n}`, size: 1 }, gpx: [{ id: 'g1', name: 'day-one.gpx', updated: 'gu1', size: 1 }], ...extra });
const openLink = (page) => page.evaluate((l) => { location.hash = `#link=${l}`; }, STUB_LINK);

test('앱이 이미 열려 있을 때 연결 주소로 들어와도 연결하고, 열쇠를 주소에 남기지 않는다 (2026-12-22)', async () => {
  const page = await openWithDrive();
  await openLink(page);
  await page.locator('[data-test=remote-pick]').waitFor();
  assert.equal(await page.evaluate(() => location.hash), '#settings');
  assert.ok(await page.evaluate(() => localStorage.getItem('tour-guide.link')));
  await page.context().close();
});

test('GPX만 받지 못했으면 "GPX 받기"로 다시 받는다 (2026-12-22)', async () => {
  const state = { gpxFail: true, trip: STUB_TRIP.replace('# 1일차', '## 비상 연락처\n\n- 119(구조·구급), 112(경찰)\n\n# 1일차') };
  const page = await openWithDrive(state);
  await openLink(page);
  const pick = page.locator('[data-test=remote-pick]');
  await pick.click();
  await page.getByText('GPX 1개 중 1개는 받지 못했어요').waitFor();
  const again = page.locator('[data-test=remote-update]');
  assert.equal(await again.count(), 1); // 화면 안의 버튼 하나만 (띠로 되풀이하지 않는다)
  assert.equal(await again.innerText(), 'GPX 받기');
  assert.match(await text(page, '[data-test=set-walk]'), /GPX 1일 중 1일 없음/);
  state.gpxFail = false;
  await again.click();
  await page.locator('[data-test=set-walk]', { hasText: 'GPX 1일 모두 받음' }).waitFor();
  assert.match(await text(page, '[data-test=set-status]'), /새 버전 없음 \(버전 1\)/);
  assert.match(await text(page, '[data-test=remote-message]'), /시험 버전 1과 GPX 1개를/);
  assert.equal(await page.locator('[data-test=remote-update]').count(), 0);
  await page.goto(`${base}#info`); // 한국 경찰 112도 누르면 전화 (2026-12-23)
  assert.deepEqual(await page.locator('[data-test=tel]').evaluateAll((as) => as.map((a) => a.getAttribute('href'))), ['tel:119', 'tel:112']);
  await page.context().close();
});

test('폰 저장 공간이 모자라면 까닭을 알리고, 앞 파일과 버튼은 그대로 쓴다 (2026-12-22)', async () => {
  const page = await openWithDrive();
  await loadSample(page);
  await openLink(page);
  const pick = page.locator('[data-test=remote-pick]');
  await pick.waitFor();
  await page.evaluate(() => { location.hash = '#settings/file'; });
  await page.locator('[data-test=saved]').waitFor();
  await page.evaluate(() => { let n = 1 << 20; let i = 0; while (n > 0) { try { localStorage.setItem(`fill${i}`, 'x'.repeat(n)); i += 1; } catch { n >>= 1; } } });
  await page.setInputFiles('input[type=file]:not([data-test])', { name: 'big.md', mimeType: 'text/markdown', buffer: Buffer.from(STUB_TRIP + '\n'.repeat(200000)) });
  await page.locator('[data-test=storage-full]').waitFor();
  assert.match(await text(page, '[data-test=storage-full]'), /앞서 불러온 파일을 그대로 써요/);
  assert.match(await text(page, '[data-test=saved]'), /sample-trip/);
  await page.context().close();
});

test('GPX만 저장 공간이 모자라 저장하지 못했으면, 공간을 비운 뒤 "GPX 받기"로 다시 받는다 (2026-12-23)', async () => {
  const page = await openWithDrive();
  await openLink(page);
  const pick = page.locator('[data-test=remote-pick]');
  await pick.waitFor();
  await page.evaluate(() => { const set = Storage.prototype.setItem; window.freeSpace = () => { Storage.prototype.setItem = set; }; Storage.prototype.setItem = function f(k, v) { if (k === 'tour-guide.gpx') throw new DOMException('full', 'QuotaExceededError'); return set.call(this, k, v); }; });
  await pick.click();
  await page.getByText('폰 저장 공간을 비운 뒤 설정에서 "GPX 받기"를 누르면').waitFor();
  assert.match(await text(page, '[data-test=gpx-result]'), /저장 공간이 모자라/);
  await page.evaluate(() => window.freeSpace());
  await page.locator('[data-test=remote-update]').click();
  await page.locator('[data-test=set-walk]', { hasText: 'GPX 1일 모두 받음' }).waitFor();
  assert.equal(await page.locator('[data-test=remote-update], [data-test=gpx-result]').count(), 0);
  await page.context().close();
});

test('저장 공간이 가득 차도 안내 멈춤이 되고, 잘못된 주소나 빈 점검 날짜에도 화면이 멈추지 않는다 (2026-12-23)', async () => {
  const page = await openAt('2030-01-01T09:30');
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('dialog', (d) => d.accept());
  await loadSample(page);
  await page.goto(`${base}#map/1/%`);
  await page.locator('[data-test=map]').waitFor();
  await page.goto(`${base}#settings/inspect`);
  await page.locator('[data-test=inspect-toggle]').check();
  await page.locator('[data-test=inspect-date]').fill('');
  await page.locator('[data-test=inspect-apply]').click();
  await page.locator('[data-test=inspect-toggle]').uncheck();
  await page.goto(`${base}#timeline/1`);
  await page.evaluate(() => { Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); }; });
  await page.locator('[data-test=pause]').click();
  await page.locator('[data-test=resume]').click();
  await page.locator('[data-test=pause]').waitFor();
  // 연결 주소로 처음 여는 앱도 멈추지 않고 까닭을 보여준다 (2026-12-25)
  await page.addInitScript(() => { Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); }; });
  await page.goto(`${base}?full#link=${STUB_LINK}`);
  await page.locator('[data-test=remote-message]', { hasText: '저장 공간이 모자라 연결을 저장하지 못했어요' }).waitFor();
  assert.deepEqual(errors, []);
  await page.context().close();
});

test('여행 전날 홈은 "내일"과 여행 이름을 보이고, 지도는 위치가 없는 단계의 번호를 알린다 (2026-12-30)', async () => {
  const page = await openAt('2029-12-31T10:00');
  const trip = `${STUB_TRIP}\n## 12:00 점심\n\n- 종류: 식사\n- 시각: 대략\n\n## 18:00 저녁\n\n- 종류: 식사\n- 시각: 대략\n`;
  await page.goto(`${base}#settings/file`);
  await page.setInputFiles('input[type=file]:not([data-test])', { name: 'd.md', mimeType: 'text/markdown', buffer: Buffer.from(trip) });
  await page.locator('[data-test=saved]').waitFor();
  await page.goto(`${base}#home`);
  assert.match(await text(page, '[data-test=phase]'), /^내일\s*시험 산행\s*1\/1 \(화\) 출발$/);
  await page.goto(`${base}#map/1`);
  assert.equal(await text(page, '[data-test=map-unplaced]'), '2, 3번은 위치가 없어 지도에 없어요.');
  await page.goto(`${base}#info`); // 칸이 하나뿐이면 목록 없이 바로 펼친다
  await page.locator('[data-test=lodging]').waitFor();
  assert.equal(await page.locator('[data-test=info-list]').count(), 0);
  await page.context().close();
});

test('폭 360px 화면에서 긴 일본어 이름·주소가 옆으로 넘치지 않는다 (2026-12-22)', async () => {
  const page = await openAt('2030-01-01T09:30');
  await page.setViewportSize({ width: 360, height: 800 });
  const long = '見本湖畔展望食堂見本県見本市見本町一丁目二十三番四十五号';
  const trip = STUB_TRIP.replace('모드: 걷기\n', '').replace(/- GPX.*\n- 걷는.*\n/, '').replace('## 09:00 출발', `## 09:00 점심: 견본 식당 (${long})`)
    .replace('- 도착 반경: 80m', `- 도착 반경: 80m\n- 장소: 가게 (${long})`)
    .replace('# 1일차', `## 예약 일정\n\n- 2030-01-05: 전망대 예매 https://www.shibuya-scramble-square.com/${'a'.repeat(30)}/\n\n# 1일차`);
  await page.goto(`${base}#settings/file`);
  await page.setInputFiles('input[type=file]:not([data-test])', { name: 'a.md', mimeType: 'text/markdown', buffer: Buffer.from(trip) });
  await page.locator('[data-test=saved]').waitFor();
  for (const [hash, sel] of [['#home', '[data-test=current]'], ['#step/1-1', '.step-head'], ['#info/bookings', '.booking-list']]) {
    await page.evaluate((h) => { location.hash = h; }, hash);
    await page.locator(sel).first().waitFor();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth) <= 360, `${hash} 가로 넘침`);
  }
  await page.context().close();
});

// 일반 여행 홈의 승차권 카드 (2026-12-22 덕주가 시안 C를 고름)
test('전철 이동은 승차권으로 보이고, 길찾기는 카드에서 바로 연다', async () => {
  const page = await openAt('2030-01-01T09:30');
  await loadSample(page);
  await page.evaluate(() => { location.hash = '#home'; });
  const next = page.locator('[data-test=next]');
  assert.equal(await next.evaluate((e) => e.classList.contains('ticket')), true);
  assert.equal(await page.locator('[data-test=current]').evaluate((e) => e.classList.contains('ticket')), false); // 전철이 아닌 단계는 보통 카드
  // 딱지표: 날짜 도장과 노선 색 선이 있고, 표 조각 사이에 틈이 없다 (2026-12-22)
  assert.match(await next.locator('.ticket-stamp').innerText(), /상어투어\s*1\.1/);
  assert.match(await next.locator('.ticket-line').evaluate((e) => getComputedStyle(e).backgroundImage), /rgb\(255, 149, 0\)/);
  assert.equal(await next.evaluate((c) => { const [m, s, f] = ['main', 'stub', 'foot'].map((k) => c.querySelector(`.ticket-${k}`).getBoundingClientRect()); return s.top <= m.bottom && f.top <= s.bottom; }), true);
  assert.match(await text(page, '[data-test=progress]'), /오늘 1 \/ \d+/);
  // 날짜 칸의 "다음"은 아래 다음 카드와 같은 단계다 (2026-12-30)
  assert.equal(await page.locator('[data-test=head-next] b').innerText().then((t) => /우에노/.test(t)), true);
  assert.equal(await page.locator('[data-test=head-next]').getAttribute('href'), await next.locator('a').first().getAttribute('href'));
  assert.equal(await page.locator('a a').count(), 0); // 링크 안에 링크가 없다
  // 버튼이 카드 밖으로 나가지 않고, 홈의 길찾기는 단계 상세의 길찾기와 같은 주소다
  assert.equal(await page.evaluate(() => [...document.querySelectorAll('.trip-card')].every((c) => [...c.querySelectorAll('.button')].every((b) => b.getBoundingClientRect().right <= c.getBoundingClientRect().right && b.getBoundingClientRect().left >= c.getBoundingClientRect().left))), true);
  const go = await next.locator('[data-test=go]').evaluateAll((l) => l.map((a) => a.href));
  assert.ok(go.length > 0);
  await next.locator('.step-title').click();
  await page.locator('[data-test=step]').waitFor();
  assert.deepEqual(await page.locator('main a.button').filter({ hasText: '길찾기' }).evaluateAll((l) => l.map((a) => a.href)), go);
  await page.context().close();
});

test('도착한 단계에는 길찾기를 보이지 않는다', async () => {
  const page = await openAt('2030-01-01T10:35', { point: 'K0', accuracy: 10 });
  await loadSample(page);
  await page.evaluate(() => { location.hash = '#home'; });
  await page.locator('[data-judgement=arrived]').waitFor();
  assert.equal(await page.locator('[data-test=current] [data-test=go]').count(), 0);
  await page.context().close();
});

test('날짜 메모는 첫 단계까지 맨 위에, 그 뒤에는 카드 아래에 있다. 걷기 여행은 첫 단계부터 카드 아래에 있다', async () => {
  const page = await openAt('2030-01-01T09:30');
  await loadSample(page);
  const place = async () => page.evaluate(() => { const n = document.querySelector('.notes'); return n && Boolean(n.compareDocumentPosition(document.querySelector('[data-test=current]')) & Node.DOCUMENT_POSITION_FOLLOWING); });
  await page.evaluate(() => { location.hash = '#home'; });
  await page.locator('[data-test=current]').waitFor();
  assert.equal(await place(), true);
  await page.clock.setFixedTime(new Date('2030-01-01T10:05+09:00'));
  await page.goto(`${base}?later#home`);
  assert.equal(await place(), false);
  await page.clock.setFixedTime(new Date('2030-01-01T09:30+09:00'));
  await page.goto(`${base}#settings/file`);
  await page.setInputFiles('input[type=file]:not([data-test])', { name: 'w.md', mimeType: 'text/markdown', buffer: Buffer.from(STUB_TRIP.replace('- 걷는 속도', '- 시험 메모\n- 걷는 속도')) });
  await page.locator('[data-test=saved]', { hasText: '시험 산행' }).waitFor();
  await page.evaluate(() => { location.hash = '#home'; });
  await page.locator('[data-test=day-notes]', { hasText: '시험 메모' }).waitFor();
  assert.equal(await place(), false);
  await page.context().close();
});

test('일정 탭은 지금 단계부터 열리고, 상세에서 돌아오면 보던 단계로 간다', async () => {
  const page = await openAt('2030-01-01T13:40');
  await page.setViewportSize({ width: 412, height: 480 });
  await loadSample(page);
  const inView = (sel) => page.locator(sel).evaluate((e) => { const r = e.getBoundingClientRect(); const tabs = document.querySelector('.day-tabs').getBoundingClientRect(); return tabs.top >= 0 && r.top >= tabs.bottom && r.top < innerHeight - 100; });
  await page.evaluate(() => { location.hash = '#timeline'; });
  await page.locator('[data-test=timeline]').waitFor();
  const y = await page.evaluate(() => scrollY);
  assert.ok(y > 0);
  assert.equal(await inView('[data-test=timeline] li.current'), true);
  await page.clock.runFor(120_000); // 주기적으로 다시 그려도 보던 자리를 지킨다
  assert.equal(await page.evaluate(() => scrollY), y);
  await page.evaluate(() => { location.hash = '#timeline/2'; });
  assert.equal(await page.evaluate(() => scrollY), 0); // 지금 단계가 없는 날은 맨 위부터
  await page.evaluate(() => { location.hash = '#step/1-3'; });
  await page.locator('a.back').click();
  await page.locator('[data-test=timeline]').waitFor();
  assert.equal(await inView('[data-test=timeline] li[data-step="1-3"]'), true);
  await page.context().close();
});

test('걷기 여행의 홈과 일정은 승차권 디자인으로 바뀌지 않는다', async () => {
  const page = await openAt('2030-01-01T09:30');
  await page.goto(`${base}#settings/file`);
  await page.setInputFiles('input[type=file]:not([data-test])', { name: 'w.md', mimeType: 'text/markdown', buffer: Buffer.from(STUB_TRIP) });
  await page.locator('[data-test=saved]').waitFor();
  await page.evaluate(() => { location.hash = '#home'; });
  await page.locator('[data-test=current]').waitFor();
  assert.equal(await page.locator('.trip-card, [data-test=progress]').count(), 0);
  await page.evaluate(() => { location.hash = '#timeline'; });
  assert.equal(await page.locator('.plan-head').count(), 0); // 걷기 여행의 날짜 탭은 위에 붙지 않는다
  // 단계가 많은 날에도 지금 단계가 첫 화면에 보이게 연다 (2026-12-25)
  await page.setViewportSize({ width: 412, height: 480 });
  const many = STUB_TRIP + Array.from({ length: 9 }, (_, i) => `\n## 09:${i + 15} 견본 단계 ${i + 1}\n\n- 종류: 체류\n- 시각: 정확\n- 장소: 견본 ${i + 1}\n`).join('');
  await page.goto(`${base}#settings/file`);
  await page.setInputFiles('input[type=file]:not([data-test])', { name: 'w2.md', mimeType: 'text/markdown', buffer: Buffer.from(many) });
  await page.locator('[data-test=saved]').waitFor();
  await page.evaluate(() => { location.hash = '#timeline'; });
  const now = await page.locator('[data-test=timeline] li.current').boundingBox();
  assert.ok(await page.evaluate(() => scrollY) > 0 && now.y >= 0 && now.y < 380, `지금 단계 위치 ${now.y}`);
  await page.context().close();
});

// 걷는 중의 홈과 구조 요청 (2026-12-22 덕주 결정). 북쪽으로 곧은 5.4km, 가운데가 가장 높은 산
const HILL = Array.from({ length: 50 }, (_, i) => [37 + i * 0.001, 128, 500 + (i <= 25 ? i * 20 : (50 - i) * 20)]);
const hillGpx = (ele = true) => `<gpx><trk><trkseg>${HILL.map(([a, b, e]) => `<trkpt lat="${a}" lon="${b}">${ele ? `<ele>${e}</ele>` : ''}</trkpt>`).join('')}</trkseg></trk></gpx>`;
const HILL_TRIP = STUB_TRIP.replace(/## 09:00 출발[\s\S]*$/, `## 08:00 산 버스 → 들머리

- 종류: 이동
- 시각: 정확
- 탈것: 버스
- 도착 장소: 들머리
- 도착 좌표: 37.0, 128.0 (OpenStreetMap)
- 도착 반경: 80m

## 09:00 들머리 → 시험봉

- 종류: 이동
- 시각: 대략
- 탈것: 걷기
- 도착 장소: 시험봉 (가장 높은 곳)
- 도착 좌표: 37.025, 128.0 (OpenStreetMap)
- 도착 반경: 80m

## 10:00 시험봉 → 날머리

- 종류: 이동
- 시각: 대략
- 할 일: 아이젠 차기
- 탈것: 걷기
- 도착 장소: 날머리 (끝)
- 도착 좌표: 37.049, 128.0 (OpenStreetMap)
- 도착 반경: 80m
- 도착 한계: 12:00 (버스 시각)

## 11:00 점심: 시험 식당

- 종류: 식사
- 시각: 대략
- 장소: 시험 식당
`);

async function openWalk(time, lat, { ele = true, accuracy = 10, offset = 0 } = {}) {
  const context = await browser.newContext({ timezoneId: 'Asia/Tokyo', locale: 'ko-KR', viewport: { width: 360, height: 780 },
    ...(lat ? { geolocation: { latitude: lat, longitude: 128 + offset, accuracy }, permissions: ['geolocation'] } : {}) });
  const page = await context.newPage();
  await page.route(/^https:\/\//, (r) => r.abort());
  await page.clock.install({ time: new Date(`2030-01-01T${time}+09:00`) });
  await page.goto(`${base}#settings/file`);
  await page.setInputFiles('input[type=file]:not([data-test])', { name: 'w.md', mimeType: 'text/markdown', buffer: Buffer.from(HILL_TRIP) });
  await page.locator('[data-test=saved]').waitFor();
  await page.goto(`${base}#settings/walk`);
  await page.setInputFiles('[data-test=gpx-input]', { name: 'day-one.gpx', mimeType: 'application/gpx+xml', buffer: Buffer.from(hillGpx(ele)) });
  await page.locator('[data-test=gpx-result]').waitFor();
  await page.goto(`${base}?r#home`);
  return page;
}

test('걷는 중의 홈: 남은 거리, 여유, 고도 그림이 보이고 구조 요청이 화면 안에 있다 (2026-12-22)', async () => {
  const page = await openWalk('09:20', 37.01);
  await page.locator('[data-test=location-status]', { hasText: '09:20에 받음 · 오차 10m' }).waitFor();
  assert.match(await text(page, '[data-test=walk-distance]'), /^4\.3\s*km$/); // 전체 5.4km - 걸은 1.1km
  assert.match(await text(page, '[data-test=walk-eta]'), /날머리 도착 예상/);
  assert.equal(await page.locator('[data-test=walk-limit]').getAttribute('data-status'), 'ok');
  assert.match(await text(page, '[data-test=walk-climb]'), /시험봉까지 1\.7km\s*오르막 약 300m/);
  assert.match((await page.locator('[data-test=walk-graph] text').allTextContents()).join(' '), /날머리.*시험봉.*지금/);
  assert.match(await text(page, '[data-test=current]'), /들머리 → 시험봉/);
  // 남은 거리는 맨 위에만, 고도 설명은 "자세히" 안에 (2026-12-31)
  assert.match(await text(page, '[data-test=walk-walked]'), /^걸은 거리 1\.1km \/ 전체 5\.4km$/);
  const note = page.getByText('GPX의 고도로 계산해요');
  assert.equal(await note.isVisible(), false);
  await page.locator('[data-test=walk-details] summary').click();
  assert.equal(await note.isVisible(), true);
  await page.locator('[data-test=walk-details] summary').click();
  const box = await page.locator('[data-test=rescue-open]').boundingBox();
  const tabs = await page.locator('.tabs').boundingBox();
  assert.ok(box.y + box.height <= tabs.y);
  assert.equal(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), 'rgb(0, 0, 0)');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.context().close();
});

test('걷는 중의 홈: 오늘 위치 기록이 없거나 30분 넘었으면 도착 예상과 여유를 말하지 않는다 (2026-12-29)', async () => {
  const page = await openWalk('09:20', 37.01);
  await page.locator('[data-test=location-status]', { hasText: '받음' }).waitFor();
  // 권한을 끄고 시각만 40분 뒤로: 앞서 받은 위치가 언제 것인지 적는다
  await page.context().clearPermissions();
  await page.clock.setFixedTime(new Date((await page.evaluate(() => Date.now())) + 40 * 60000));
  await page.goto(`${base}?old#home`);
  await page.locator('[data-test=walk-home]').waitFor();
  assert.match(await text(page, '[data-test=walk-home]'), /남은 거리 \(09:2\d 위치\)/);
  assert.equal(await page.locator('[data-test=walk-eta], [data-test=walk-dark]').count(), 0);
  assert.equal(await page.locator('[data-test=walk-limit]').getAttribute('data-status'), 'unknown');
  await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.includes('walk') || k.includes('log')) localStorage.removeItem(k); });
  await page.goto(`${base}?none#home`);
  await page.locator('[data-test=walk-home]', { hasText: '오늘 걷는 거리' }).waitFor();
  assert.match(await text(page, '[data-test=walk-distance]'), /^5\.4\s*km$/);
  assert.equal(await page.locator('[data-test=walk-walked]').count(), 0);
  await page.locator('[data-test=location-status]', { hasText: '위치 권한이 없어요' }).waitFor();
  assert.equal((await text(page, '[data-test=location-status]')).split('\n').length, 1);
  assert.match(await text(page, '[data-test=walk-limit]'), /12:00까지 날머리[\s\S]*위치를 받아야 알 수 있어요/);
  assert.equal(await page.locator('[data-test=walk-eta]').count(), 0);
  await page.context().close();
});

test('걷는 중의 홈: 늦어서 다음 일정 시각이 지나도 산속이면 도착 한계까지 걷는 단계를 보인다 (2026-12-22)', async () => {
  const page = await openWalk('11:20', 37.03);
  await page.locator('[data-test=walk-home]').waitFor();
  assert.match(await text(page, '[data-test=current]'), /시험봉 → 날머리/);
  assert.match(await text(page, '[data-test=walk-climb]'), /날머리까지 내리막/);
  await page.context().close();
  // 도착 한계가 지났으면 전처럼 시각을 따른다
  const later = await openWalk('12:05', 37.03);
  await later.locator('[data-test=current]', { hasText: '점심: 시험 식당' }).waitFor();
  assert.equal(await later.locator('[data-test=walk-home]').count(), 0);
  await later.context().close();
});

test('걷기 여행의 버스 단계와 도착한 뒤에는 전처럼 단계 카드를 보이고, 구조 요청은 남는다 (2026-12-22)', async () => {
  for (const [time, lat] of [['08:20', 36.9], ['10:50', 37.049]]) {
    const page = await openWalk(time, lat);
    await page.locator('[data-test=location-status]', { hasText: '받음' }).waitFor();
    assert.equal(await page.locator('[data-test=walk-home]').count(), 0);
    assert.equal(await page.locator('.step-card[data-test=current]').count(), 1);
    assert.equal(await page.locator('[data-test=rescue-open]').count(), 1);
    await page.context().close();
  }
});

test('걷는 중의 홈과 구조 요청은 고른 화면 색과 상관없이 같은 검은 화면이고, 색 바꾸기 버튼이 없다', async () => {
  const page = await openWalk('09:30', 37.01);
  await page.locator('[data-test=walk-home]').waitFor();
  await page.evaluate(() => localStorage.setItem('tour-guide.theme', JSON.stringify({ id: 'blossom' })));
  await page.reload();
  await page.locator('[data-test=walk-home]').waitFor();
  const look = () => page.evaluate(() => [document.documentElement.dataset.theme, getComputedStyle(document.body).backgroundColor, document.querySelectorAll('[data-test=theme-next]').length]);
  const art = () => page.evaluate(() => [getComputedStyle(document.body, '::after').content, getComputedStyle(document.querySelector('.tabs'), '::before').content]); // 맨 아래 풍경, 메뉴 윗선
  assert.deepEqual(await look(), ['sunset', 'rgb(0, 0, 0)', 0]);
  assert.deepEqual(await art(), ['none', 'none']);
  await page.evaluate(() => { location.hash = '#rescue'; });
  await page.waitForTimeout(80);
  assert.deepEqual(await look(), ['sunset', 'rgb(0, 0, 0)', 0]);
  assert.deepEqual(await art(), ['none', 'none']);
  await page.evaluate(() => { location.hash = '#timeline'; }); // 다른 탭은 고른 색
  await page.waitForTimeout(80);
  assert.equal((await look())[0], 'blossom');
  assert.deepEqual(await art(), ['""', '""']);
  await page.context().close();
});

test('걷기 여행 홈의 날짜 칸: 오늘의 걷기 숫자와 다음 단계를 보이고, 걷기 카드는 급할 때만 지금 카드 바로 아래에 있다 (2026-12-30)', async () => {
  const order = (page) => page.evaluate(() => [...document.querySelector('#app').children].map((e) => e.dataset.test ?? e.className.split(' ')[0]));
  const before = await openWalk('08:20', 36.9); // 버스 단계
  await before.locator('[data-test=current]').waitFor();
  assert.match(await text(before, '[data-test=day-facts]'), /걷는 거리\s*5\.4km\s*도착 한계\s*12:00\s*해 지는 시각\s*\d\d:\d\d/);
  assert.match(await text(before, '[data-test=head-next]'), /다음\s*\d\d:\d\d/);
  assert.deepEqual((await order(before)).slice(0, 4), ['day-head', 'current', 'next', 'walk']);
  await before.locator('[data-test=head-next]').click(); // 누르면 다음 단계의 상세
  await before.locator('[data-test=step]').waitFor();
  await before.context().close();

  const late = await openWalk('12:05', 37.03); // 도착 한계가 지났는데 아직 산속
  await late.locator('[data-test=walk-limit][data-status=passed]').waitFor();
  assert.deepEqual((await order(late)).slice(0, 3), ['day-head', 'current', 'walk']);
  assert.equal(await late.locator('[data-test=walk]').count(), 1);
  assert.equal(await late.locator('[data-test=day-facts] .late').count(), 1);
  await late.context().close();

  const done = await openWalk('10:50', 37.049); // 도착한 뒤
  await done.locator('[data-test=walk][data-arrived]').waitFor();
  assert.doesNotMatch(await text(done, '[data-test=day-facts]'), /도착 한계/);
  await done.context().close();
});

test('구조 요청: 새 위치를 받아 119 전화, 좌표, 말할 내용을 보인다. 받지 못하면 앞 위치를 쓴다 (2026-12-22)', async () => {
  const page = await openWalk('09:20', 37.01);
  await page.locator('[data-test=location-status]', { hasText: '받음' }).waitFor();
  await page.context().setGeolocation({ latitude: 37.0123456, longitude: 128, accuracy: 80 });
  await page.locator('[data-test=rescue-open]').click();
  await page.locator('[data-test=rescue-coords]', { hasText: '37.01235' }).waitFor(); // 3분 안이어도 새로 받는다
  assert.equal(await page.locator('[data-test=rescue-call]').getAttribute('href'), 'tel:119');
  assert.equal(await page.locator('[data-test=rescue-call]').evaluate((e) => getComputedStyle(e).color), 'rgb(255, 255, 255)');
  assert.match(await text(page, '[data-test=rescue-status]'), /오차 80m · 09:2\d에 받음/);
  assert.match(await text(page, '[data-test=rescue-say]'), /들머리에서 약 1\.4km[\s\S]*시험봉까지 약 1\.4km[\s\S]*고도/);
  await page.context().clearPermissions();
  await page.locator('[data-test=rescue-refresh]').click();
  await page.locator('[data-test=rescue-status]', { hasText: '앞서 받은 위치' }).or(page.locator('[data-test=rescue-status]', { hasText: '권한이 없어요' })).waitFor();
  assert.match(await text(page, '[data-test=rescue-coords]'), /37\.01235/);
  await page.context().close();
});

test('일반 여행에는 구조 요청과 걷기 홈이 없다 (2026-12-22)', async () => {
  const page = await openAt('2030-01-01T09:30');
  await loadSample(page);
  await page.goto(`${base}#home`);
  assert.equal(await page.locator('[data-test=walk-home], [data-test=rescue-open]').count(), 0);
  await page.goto(`${base}#rescue`);
  await page.locator('[data-test=current]').waitFor(); // 주소로 열어도 홈
  assert.equal(await page.locator('[data-test=rescue]').count(), 0);
  await page.context().close();
});

test('고도를 읽지 않던 앱에서 받은 GPX는 맨 위 띠로 한 번 다시 받게 한다 (2026-12-22)', async () => {
  const page = await openWithDrive();
  await openLink(page);
  const pick = page.locator('[data-test=remote-pick]');
  await pick.click();
  await page.locator('[data-test=set-walk]', { hasText: 'GPX 1일 모두 받음' }).waitFor();
  await page.reload();
  await page.locator('[data-test=set-status]').waitFor();
  assert.equal(await page.locator('[data-test=remote-update]').count(), 0); // 고도가 없는 GPX라도 새 앱에서 받았으면 다시 묻지 않는다
  await page.evaluate(() => { const g = JSON.parse(localStorage.getItem('tour-guide.gpx')); for (const k in g) delete g[k].ele; localStorage.setItem('tour-guide.gpx', JSON.stringify(g)); });
  await page.reload();
  await page.locator('[data-test=remote-update]').click();
  await page.waitForFunction(() => 'ele' in Object.values(JSON.parse(localStorage.getItem('tour-guide.gpx')))[0]);
  await page.locator('[data-test=remote-update]').waitFor({ state: 'detached' });
  await page.context().close();
});

test('배치: 좁은 폰(폭 320)에서도 옆으로 넘치지 않고, 날짜 탭이 다 보이고, 짧은 버튼이 두 줄이 되지 않는다 (2026-12-23)', async () => {
  const page = await openAt('2030-01-01T09:30');
  await page.setViewportSize({ width: 320, height: 700 });
  // 띄어쓰기 없는 긴 일본어 이름과 나흘 일정
  const lines = (await readFile(SAMPLE, 'utf8')).split('\n');
  const at = lines.findIndex((l) => /^## .*우에노 공원 산책/.test(l));
  assert.ok(at > 0);
  lines[at] = lines[at].replace('우에노 공원 산책', '우에노 공원 산책 (見本町展望台ビューレストラン見本店)');
  await page.goto(`${base}#settings/file`);
  await page.setInputFiles('input[type=file]', { name: 'long.md', mimeType: 'text/markdown', buffer: Buffer.from(lines.join('\n')) });
  await page.locator('[data-test=saved]').waitFor();
  for (const hash of ['#home', '#timeline/1', '#map/1', '#info', '#settings', '#settings/file', '#settings/inspect', '#settings/link', '#settings/about', '#step/1-1']) {
    await page.goto(`${base}${hash}`);
    await page.locator('.tabs a.active').waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0, hash);
  }
  await page.goto(`${base}#timeline/1`);
  await page.locator('.day-tabs a').first().waitFor();
  // 날짜 탭 넷이 한 줄에: 예시 파일의 날짜 수와 상관없이 넷으로 맞춰 잰다
  assert.ok(await page.evaluate(() => {
    const nav = document.querySelector('.day-tabs');
    while (nav.children.length < 4) nav.append(nav.lastElementChild.cloneNode(true));
    return nav.scrollWidth <= nav.clientWidth;
  }));
  await page.goto(`${base}#home`);
  const lineCount = await page.locator('[data-test=refresh-location]').evaluate((e) => {
    const range = document.createRange();
    range.selectNodeContents(e);
    return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size;
  });
  assert.equal(lineCount, 1);
  await page.context().close();
});

test('폰을 눕히면 지도 전체가 하단 메뉴 위에 보인다 (2026-12-23)', async () => {
  const page = await openAt('2030-01-01T09:30');
  await loadSample(page);
  for (const [width, height] of [[800, 360], [640, 320], [915, 412]]) {
    await page.setViewportSize({ width, height });
    await page.goto(`${base}?w=${width}#map`);
    await page.locator('.map').waitFor();
    const r = await page.evaluate(() => {
      const m = document.querySelector('.map').getBoundingClientRect();
      const side = document.querySelector('.day-tabs').getBoundingClientRect();
      return { map: m.bottom, tabs: document.querySelector('.tabs').getBoundingClientRect().top, h: m.height, beside: side.left >= m.right, wide: document.documentElement.scrollWidth };
    });
    assert.ok(r.map <= r.tabs, `${width}x${height}: 지도 아래 ${r.map}, 메뉴 위 ${r.tabs}`);
    assert.ok(r.h >= 180 && r.beside && r.wide <= width, JSON.stringify(r));
  }
  await page.setViewportSize({ width: 412, height: 915 }); // 세워서 쓰면 그대로 위아래로 쌓인다
  assert.ok(await page.evaluate(() => document.querySelector('.day-tabs').getBoundingClientRect().bottom <= document.querySelector('.map').getBoundingClientRect().top));
  await page.context().close();
});

test('일정이 있으면 받아 둔 자료를 지우지 말라고 브라우저에 부탁하고, 들어준 뒤에는 다시 부탁하지 않는다 (2026-12-23)', async () => {
  const page = await openAt('2030-01-01T09:30');
  await page.addInitScript(() => {
    navigator.storage.persisted = async () => localStorage.getItem('test-kept') === '1';
    navigator.storage.persist = async () => { localStorage.setItem('test-asked', String(Number(localStorage.getItem('test-asked') ?? 0) + 1)); return true; };
  });
  const asked = () => page.evaluate(() => localStorage.getItem('test-asked'));
  await page.reload();
  await page.waitForTimeout(100);
  assert.equal(await asked(), null); // 일정이 없으면 부탁하지 않는다
  await loadSample(page);
  await page.waitForFunction(() => localStorage.getItem('test-asked') === '1');
  await page.evaluate(() => localStorage.setItem('test-kept', '1'));
  await page.reload();
  await page.locator('[data-test=saved]').waitFor();
  await page.waitForTimeout(100);
  assert.equal(await asked(), '1');
  await page.context().close();
});

test('일정 탭의 메모는 접혀 있고 펼치면 다시 그려도 유지되며, 정보 탭은 바로 가기와 숙소 전화가 있다 (2026-12-23)', async () => {
  const page = await openAt('2030-01-01T09:30');
  await page.setViewportSize({ width: 360, height: 780 });
  const trip = STUB_TRIP.replace('## 숙소\n', '## 숙소\n\n- 견본 펜션: 견본길 31-1, 010-0000-1234 (늦으면 전화)\n')
    .replace('# 1일차', `## 비상 연락처\n\n- 구급차 119\n\n## 화장실 (2030-01-01 확인)\n\n${'- 견본 공원 화장실\n'.repeat(40)}\n# 1일차`)
    .replace('- GPX: day-one.gpx', '- 아침에 추워요.\n- 장갑을 챙겨요.\n- GPX: day-one.gpx');
  await page.goto(`${base}#settings/file`);
  await page.setInputFiles('input[type=file]:not([data-test])', { name: 'n.md', mimeType: 'text/markdown', buffer: Buffer.from(trip) });
  await page.locator('[data-test=saved]').waitFor();
  await page.goto(`${base}#timeline`);
  const notes = page.locator('[data-test=timeline-notes]');
  assert.equal(await notes.locator('summary').innerText(), '메모 2개');
  assert.equal(await notes.locator('li').first().isVisible(), false);
  await notes.locator('summary').click();
  await notes.locator('li').first().waitFor();
  await page.waitForTimeout(50);
  await page.evaluate(() => { location.hash = '#info'; });
  const list = page.locator('[data-test=info-list] a');
  await list.first().waitFor();
  assert.deepEqual(await list.allInnerTexts(), ['숙소', '비상 연락처', '화장실 (2030-01-01 확인)']);
  await list.first().click();
  await page.locator('[data-test=lodging]').waitFor();
  assert.equal(await page.locator('[data-test=lodging] [data-test=tel]').getAttribute('href'), 'tel:01000001234'); // 번지(31-1)는 전화가 아니다
  assert.equal(await page.locator('[data-test=lodging] [data-test=tel]').count(), 1);
  await page.locator('.tabs a', { hasText: '정보' }).click(); // 칸 안에서 정보 탭을 누르면 목록으로
  await list.last().click();
  await page.locator('h2', { hasText: '화장실' }).waitFor();
  assert.equal(await page.evaluate(() => scrollY), 0); // 긴 칸도 맨 위부터
  assert.equal(await page.locator('#app > .card').count(), 1);
  await page.goBack(); // 폰의 뒤로 가기
  await list.first().waitFor();
  await page.evaluate(() => { location.hash = '#info/%EC%97%86%EB%8A%94%20%EC%B9%B8'; }); // 이 여행에 없는 칸이면 목록
  await list.first().waitFor();
  await page.evaluate(() => { location.hash = '#timeline'; });
  await notes.locator('li').first().waitFor(); // 다시 그려도 펼친 채
  await page.context().close();
});

test('정보: 하위 목록이 "칸 | 칸"이면 표로 보이고, 예약의 안내 버튼이 그 칸을 연다 (2026-12-30)', async () => {
  const page = await openAt('2029-12-01T09:30');
  await page.goto(`${base}#settings/file`);
  const file = (await readFile(SAMPLE, 'utf8'))
    .replace('## 예약 일정\n', '## 열차 예매\n\n- 살 표\n  - 구분 | 갈 때 | 올 때\n  - 열차 | 1호 | 2호\n- 순서\n  - ① 자리를 골라요\n- 메모\n  - 가격 | 이 줄은 칸 수가 달라요\n  - 보통 줄\n\n## 예약 일정\n')
    .replace('- 2029-12-01: 스카이트리 입장 시간 예약', '- 2029-12-02: 열차 지정석 · 안내: 열차 예매 · 창가부터');
  await page.setInputFiles('input[type=file]', { name: 'table.md', mimeType: 'text/markdown', buffer: Buffer.from(file) });
  await page.locator('[data-test=saved]').waitFor();
  await page.goto(`${base}#home`);
  const guide = page.locator('[data-test=booking-guide]');
  assert.equal(await guide.innerText(), '열차 예매 방법 보기');
  await guide.click();
  const table = page.locator('[data-test=info-table]');
  await table.waitFor();
  assert.equal(await table.count(), 1); // 칸 수가 다른 목록은 표로 만들지 않는다
  assert.deepEqual(await table.locator('th[scope=col]').allInnerTexts(), ['구분', '갈 때', '올 때']);
  assert.deepEqual(await table.locator('tbody td').allInnerTexts(), ['1호', '2호']);
  await page.evaluate(() => { location.hash = '#info/bookings'; });
  // 메모는 접어 두고 "자세히"로 펼친다. 다시 그려도 펼친 채로 있다 (2026-12-30)
  const memo = page.locator('[data-test=booking-memo]').first();
  assert.equal(await memo.locator('div').isVisible(), false);
  assert.doesNotMatch(await text(page, '[data-test=booking] .booking-date + div'), /창가/);
  await memo.locator('summary').click();
  assert.equal(await memo.locator('div').isVisible(), true);
  await page.clock.runFor('00:01:00');
  assert.equal(await page.locator('[data-test=booking-memo]').first().locator('div').isVisible(), true);
  await page.context().close();
});

test('식단표: 날짜 탭 끝에서 열고, 지난 끼니에 별점을 남기면 다시 열어도 남는다 (2026-12-24)', async () => {
  const page = await openAt('2030-01-01T09:30');
  await loadSample(page);
  await page.goto(`${base}#timeline`);
  const tabs = page.locator('[data-test=plan-tabs] a');
  assert.deepEqual(await tabs.allInnerTexts(), ['1일차', '2일차', '식단표']);
  await tabs.last().click();
  const meal = page.locator('[data-test=meal]');
  await meal.first().waitFor();
  assert.match(await meal.first().innerText(), /점심 12:00 · 다음 끼니\s*덮밥 \(예시\)\s*아사쿠사 근처\s*예약 전\s*12\/29/);
  assert.match(await text(page, '[data-test=snack]'), /간식\s*인형 과자/);
  assert.equal(await page.locator('.tabs a.active').innerText(), '일정');
  assert.equal(await page.locator('[data-test=plan-tabs] a.active').innerText(), '식단표');
  await tabs.nth(1).click(); // 식단표에서 날짜를 누르면 그날 일정으로
  await page.locator('[data-test=timeline]').waitFor();
  assert.equal(await page.locator('[data-test=plan-tabs] a.active').innerText(), '2일차');
  await tabs.last().click();
  await meal.first().waitFor();
  assert.equal(await page.locator('[data-test=meal-rate]').count(), 0); // 먹기 전에는 별점이 없다
  await page.clock.setFixedTime(new Date('2030-01-01T14:00:00+09:00'));
  await page.reload();
  await page.locator('[data-test=meal-rate]').click();
  await page.locator('[data-test=meal-stars] button').nth(3).click();
  assert.match(await text(page, '[data-test=meal-rate]'), /냠냠\s*★ 4/);
  await page.reload();
  assert.match(await text(page, '[data-test=meal-rate]'), /★ 4/);
  await page.locator('[data-test=meal-rate]').click();
  await page.locator('[data-test=meal-clear]').click();
  assert.match(await text(page, '[data-test=meal-rate]'), /별점/);
  await meal.first().locator('a').click();
  await page.locator('a.back').waitFor();
  assert.match(page.url(), /#step\/1-4$/);
  await page.locator('a.back', { hasText: '식단표' }).click(); // 식단표에서 연 상세는 식단표로 돌아온다
  await meal.first().waitFor();
  await page.goto(`${base}#timeline`);
  await page.locator('[data-test=timeline] li a').first().click();
  assert.match(await text(page, 'a.back'), /1일차/); // 일정에서 연 상세는 그대로
  await page.context().close();
});

test('상어의 한마디를 누르면 도장판이 열리고, 찍은 도장은 다시 열어도 남는다 (2026-12-24)', async () => {
  const page = await openAt('2030-01-01T10:45');
  await loadSample(page);
  await page.goto(`${base}#home`);
  assert.match(await text(page, '[data-test=shark-line]'), /큰 등 앞에서/);
  assert.match(await text(page, '[data-test=stamp-count]'), /여기 스탬프 찍기/);
  await page.locator('[data-test=shark]').click();
  const stamp = page.locator('[data-test=stamp]');
  await stamp.first().click();
  assert.match(await text(page, '[data-test=stamp-total]'), /^1 \/ /);
  await page.reload();
  assert.match(await text(page, '[data-test=stamp-total]'), /^1 \/ /);
  await stamp.first().click(); // 찍은 도장은 다시 누르면 자세히
  assert.match(await text(page, '[data-test=stamp-detail]'), /10:45에 찍었어요/);
  await page.locator('[data-test=stamp-detail] a').click();
  await page.locator('a.back', { hasText: '스탬프 모으기' }).click();
  await stamp.first().click();
  if (!(await page.locator('[data-test=stamp-clear]').count())) await stamp.first().click();
  await page.locator('[data-test=stamp-clear]').click();
  assert.match(await text(page, '[data-test=stamp-total]'), /^0 \/ /);
  await page.context().close();
});

test('식단이 없는 여행에는 식단표 탭이 없고, 식단표 주소로 열어도 일정이 보인다 (2026-12-24)', async () => {
  const page = await openAt('2030-01-01T09:30');
  await page.goto(`${base}#settings/file`);
  await page.setInputFiles('input[type=file]:not([data-test])', { name: 'w.md', mimeType: 'text/markdown', buffer: Buffer.from(STUB_TRIP) });
  await page.locator('[data-test=saved]').waitFor();
  await page.evaluate(() => { location.hash = '#meals'; });
  await page.locator('[data-test=timeline]').waitFor();
  assert.equal(await page.locator('.meal-tab').count(), 0);
  await page.context().close();
});

test('글자를 크게 써서 폭이 320px보다 좁아져도 메뉴와 날짜 탭이 가려지거나 넘치지 않는다 (2026-12-30)', async () => {
  const page = await openAt('2030-01-01T09:30');
  await page.goto(`${base}#settings/file`);
  await page.setInputFiles('input[type=file]', SAMPLE);
  await page.locator('[data-test=saved]').waitFor();
  for (const width of [277, 240]) {
    await page.setViewportSize({ width, height: 700 });
    for (const hash of ['#home', '#timeline/1', '#map/1', '#info', '#settings', '#settings/file', '#settings/inspect', '#settings/link', '#settings/about']) {
      await page.goto(`${base}?w=${width}${hash}`);
      await page.locator(`.tabs a.active.icon-${hash.slice(1).split('/')[0]}`).waitFor(); // 앞 화면을 재지 않게
      if (/timeline|map/.test(hash)) await page.locator('.day-tabs').waitFor();
      const r = await page.evaluate(() => {
        const nav = document.querySelector('.day-tabs');
        // 예시 파일의 날짜 수와 상관없이 나흘로 맞춰 잰다
        while (nav && nav.querySelectorAll('a:not(.meal-tab)').length < 4) nav.prepend(nav.querySelector('a:not(.meal-tab)').cloneNode(true));
        return {
          over: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          menu: Math.max(...[...document.querySelectorAll('.tabs a')].map((a) => a.getBoundingClientRect().right)),
          days: nav ? nav.scrollWidth - nav.clientWidth : 0,
        };
      });
      assert.equal(r.over, 0, `${width} ${hash} 가로 넘침`);
      assert.ok(r.menu <= width + 0.5, `${width} ${hash} 아래 메뉴`);
      assert.ok(r.days <= 0, `${width} ${hash} 날짜 탭`);
    }
  }
  await page.context().close();
});

test('설정 첫 화면: 처음엔 QR, 연결하면 목록, 받으면 지금 여행. 끊기면 최신이라 하지 않고, 새 버전은 큰 버튼 하나 (2026-12-30)', async () => {
  const state = {};
  const page = await openWithDrive(state);
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto(`${base}#settings`);
  assert.match(await text(page, '[data-test=remote]'), /연결 QR을 찍어 주세요/);
  assert.equal(await page.locator('[data-test=set-inspect], [data-test=set-now]').count(), 0);
  await openLink(page);
  await page.locator('[data-test=remote-pick]').click();
  await page.locator('.set-status.ok').waitFor();
  assert.match(await text(page, '[data-test=set-now]'), /지금 여행[\s\S]*시험 산행[\s\S]*1\/1 \(화\), 하루/);
  // 떠났다 오면 받은 결과 한 줄이 지워지고 한 화면에 들어온다
  await page.evaluate(() => { location.hash = '#home'; });
  await page.evaluate(() => { location.hash = '#settings'; });
  await page.locator('[data-test=remote-message]').waitFor({ state: 'detached' });
  assert.ok(await page.evaluate(() => document.querySelector('.set-list').getBoundingClientRect().bottom <= document.querySelector('.tabs').getBoundingClientRect().top));
  state.offline = true;
  await page.locator('[data-test=remote-check]').click();
  await page.locator('.set-status.warn').waitFor();
  assert.doesNotMatch(await text(page, 'main'), /새 버전 없음/);
  await page.reload();
  await page.locator('.set-status.warn').waitFor();
  state.offline = false;
  state.trips = [stubTrip(2)];
  await page.locator('[data-test=remote-check]').click();
  await page.locator('[data-test=remote-update]').waitFor();
  assert.equal(await page.locator('[data-test=remote-update]').innerText(), '버전 2 받기');
  assert.equal(await page.locator('.top-bars').count(), 0); // 같은 말을 띠로 되풀이하지 않는다
  await page.evaluate(() => { location.hash = '#settings/walk'; });
  await page.locator('.top-bars [data-test=remote-update]').waitFor(); // 다른 화면에서는 띠로 알린다
  await page.evaluate(() => { location.hash = '#settings'; });
  await page.locator('[data-test=set-now] [data-test=remote-update]').click();
  await page.locator('.set-status.ok', { hasText: '버전\u00a02' }).waitFor();
  assert.match(await text(page, '[data-test=remote-message]'), /시험 버전 2와 GPX 1개를/);
  await page.context().close();
});

test('설정: 여행을 바꾸면 첫 화면으로 오고, 끊겨도 받아 둔 여행으로 바꾸며, 목록에서 빠지면 첫 화면에서 다시 고른다 (2026-12-30)', async () => {
  const second = stubTrip(3, { id: 'F/둘째', folder: '둘째', title: '둘째' });
  const state = { trips: [stubTrip(1), second] };
  const page = await openWithDrive(state);
  await openLink(page);
  const row = (name) => page.locator('[data-test=remote-trip]', { hasText: name });
  await row('시험').locator('button').click();
  await page.locator('.set-status.ok').waitFor();
  await page.locator('[data-test=set-trips]').click();
  await row('시험').locator('[data-test=remote-now]').waitFor();
  await row('둘째').locator('button').click();
  await page.locator('.set-status.ok', { hasText: '버전\u00a03' }).waitFor();
  assert.equal(await page.evaluate(() => location.hash), '#settings');
  state.offline = true;
  await page.locator('[data-test=set-trips]').click();
  await row('시험').locator('button').click();
  await page.locator('[data-test=remote-message]', { hasText: '폰에 있던 것으로' }).waitFor();
  state.offline = false;
  state.trips = [second];
  await page.locator('[data-test=remote-check]').click();
  await page.locator('[data-test=remote-lost-line]').waitFor();
  assert.equal(await page.locator('[data-test=remote-pick]').count(), 1);
  await page.context().close();
});

test('설정: 연결 QR은 눌러야 보이고 화면을 떠나면 닫힌다. 열쇠가 바뀌면 다시 연결할 수 있고, 연결을 지워도 여행은 남는다 (2026-12-30)', async () => {
  const state = {};
  const page = await openWithDrive(state);
  page.on('dialog', (d) => d.accept());
  await openLink(page);
  await page.locator('[data-test=remote-pick]').click();
  await page.locator('.set-status.ok').waitFor();
  await page.locator('[data-test=set-link]').click();
  await page.locator('[data-test=remote-qr-toggle]').click();
  await page.locator('[data-test=remote-qr]').waitFor();
  await page.locator('.back').click();
  await page.locator('[data-test=set-link]').click();
  await page.locator('[data-test=remote-qr-toggle]').waitFor();
  assert.equal(await page.locator('[data-test=remote-qr], [data-test=remote-paste]').count(), 0);
  await page.locator('.back').click();
  state.badKey = true;
  await page.locator('[data-test=remote-check]').click();
  await page.locator('[data-test=set-link]', { hasText: '다시 연결해야 해요' }).click();
  await page.locator('[data-test=remote-paste]').fill(`${base}#link=${STUB_LINK}`);
  state.badKey = false;
  await page.locator('[data-test=remote-connect]').click();
  await page.locator('[data-test=remote-pick]').waitFor();
  assert.equal(await page.evaluate(() => location.hash), '#settings');
  assert.match(await text(page, '[data-test=set-status]'), /아래 목록에서 고르면 알려 줘요/); // 받은 여행을 직접 고른 파일이라 하지 않는다
  await page.locator('[data-test=set-link]').click();
  await page.locator('[data-test=remote-forget]').waitFor();
  assert.match(await text(page, 'main'), /연결을 지우면 새 일정 버전을 받을 수 없어요[\s\S]*연결 지우기/); // 문구와 버튼이 같은 이야기 (2026-12-30)
  await page.locator('[data-test=remote-forget]').click();
  await page.locator('[data-test=set-status]', { hasText: '연결하지 않아' }).waitFor();
  assert.match(await text(page, '[data-test=set-now]'), /시험 산행/);
  assert.equal(await page.evaluate(() => localStorage.getItem('tour-guide.link')), null);
  await page.context().close();
});

test('미리 보기: 열차 안에서 열어 넘겨 읽고, 단계 상세에 다녀온다 (2026-12-30)', async () => {
  const page = await openAt('2030-01-01T10:05'); // 우에노 → 아사쿠사 전철
  await loadSample(page);
  const shown = (count) => page.locator('[data-test=preview-count]', { hasText: count }).waitFor(); // 화면이 그 장으로 바뀔 때까지
  await page.goto(`${base}#home`);
  const open = page.locator('[data-test=current] [data-test=preview-open]');
  assert.match(await open.getAttribute('class'), /secondary/); // 채운 버튼은 길찾기 하나
  await open.click();
  await shown('1일차 · 1 / 2');
  assert.match(await text(page, '[data-test=preview]'), /1일차 · 1 \/ 2[\s\S]*아사쿠사[\s\S]*오늘 10:30[\s\S]*3\.9m[\s\S]*큰 등 앞에서/);
  assert.equal(await page.locator('[data-test=preview-prev]').count(), 0); // 첫 장
  assert.doesNotMatch(await text(page, '[data-test=preview]'), /첫 번째 좌표/); // 실용 가이드는 단계 상세에만
  await page.locator('[data-test=preview-photo]').waitFor({ state: 'detached' }); // 사진을 못 받으면 자리도 없앤다
  // 지도·길찾기는 단계 상세에서, 돌아가기는 읽던 장으로 (지도까지 갔다 와도)
  await page.locator('[data-test=preview-step]').click();
  await page.locator('[data-test=step]').waitFor();
  assert.match(await text(page, 'main'), /여기로 길찾기/);
  await page.locator('[data-test=step-map]').click();
  await page.locator('.map').waitFor();
  await page.goBack();
  await page.locator('[data-test=step]').waitFor();
  assert.equal(await text(page, '.back'), '미리 보기');
  await page.locator('.back').click();
  await shown('1일차 · 1 / 2');
  // 다음 장, 다음 날, 끝
  await page.locator('[data-test=preview-next]').click();
  await shown('1일차 · 2 / 2');
  assert.match(await text(page, '[data-test=preview]'), /1일차 · 2 \/ 2[\s\S]*스카이트리/);
  assert.match(await text(page, '[data-test=preview-next]'), /2일차 보기/);
  // 옆으로 밀기: 왼쪽은 다음, 오른쪽은 이전, 위아래로 읽는 움직임은 그대로
  const drag = (dx, dy) => page.evaluate(([x, y]) => {
    const n = document.querySelector('[data-test=preview]');
    const touch = (cx, cy) => new Touch({ identifier: 1, target: n, clientX: cx, clientY: cy });
    n.dispatchEvent(new TouchEvent('touchstart', { touches: [touch(200, 300)], changedTouches: [touch(200, 300)] }));
    n.dispatchEvent(new TouchEvent('touchend', { touches: [], changedTouches: [touch(200 + x, 300 + y)] }));
  }, [dx, dy]);
  await drag(-80, 200);
  assert.match(page.url(), /#preview\/1-5$/);
  await drag(-120, 10);
  await shown('2일차 · 1 / 1');
  assert.match(await text(page, '[data-test=preview]'), /2일차 · 1 \/ 1[\s\S]*2일차 · 1\/2 \(수\) 09:00/);
  await drag(120, 10);
  await shown('1일차 · 2 / 2');
  await page.locator('[data-test=preview-next]').click();
  await shown('2일차 · 1 / 1');
  await page.locator('[data-test=preview-end]').click();
  await page.locator('[data-test=current]').waitFor(); // 홈
  // 체류 단계에는 버튼이 없고, 없는 단계 주소는 홈
  await page.clock.runFor('00:30:00');
  assert.equal(await page.locator('[data-test=preview-open]').count(), 0);
  await page.goto(`${base}#preview/9-9`);
  await page.locator('[data-test=current]').waitFor();
  await page.context().close();
});

test('미리 보기: 좁은 폭에서도 넘치지 않고, 끝까지 내리면 마지막 줄이 넘기는 버튼에 가리지 않는다', async () => {
  const page = await openAt('2030-01-01T10:05');
  await loadSample(page);
  for (const width of [280, 320, 360, 412]) {
    await page.setViewportSize({ width, height: 640 });
    for (const id of ['1-3', '1-5', '2-2']) {
      await page.goto(`${base}#preview/${id}`);
      await page.locator('[data-test=preview]').waitFor();
      const r = await page.evaluate(() => {
        window.scrollTo(0, document.body.scrollHeight);
        const box = (s) => document.querySelector(s).getBoundingClientRect();
        return { over: document.documentElement.scrollWidth - window.innerWidth, gap: box('.preview-nav').top - box('.preview-step').bottom, tabs: box('.tabs').top - box('.preview-nav').bottom };
      });
      assert.ok(r.over <= 0, `${width} ${id} 넘침 ${r.over}`);
      assert.ok(r.gap >= 0, `${width} ${id} 가림 ${r.gap}`);
      assert.ok(Math.abs(r.tabs) <= 1, `${width} ${id} 아래 탭과의 틈 ${r.tabs}`);
    }
  }
  await page.context().close();
});
