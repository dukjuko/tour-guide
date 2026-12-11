// 헤드리스 브라우저 화면 시험 (docs/plan.md 시험 방법 1). `npm run test:browser`로 돌린다.
// 맥에 설치된 Chrome을 쓴다 (Playwright 브라우저를 따로 받지 않음). 시각은 Playwright 시계로 흉내 낸다.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SAMPLE = join(ROOT, 'examples/sample-trip.md');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.md': 'text/markdown' };

let server, browser, base;

before(async () => {
  server = createServer(async (req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^\/+/, '') || 'index.html';
    try {
      const body = await readFile(join(ROOT, path));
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
async function openAt(isoTokyo) {
  const context = await browser.newContext({ timezoneId: 'Asia/Tokyo', locale: 'ko-KR', viewport: { width: 412, height: 915 } });
  const page = await context.newPage();
  await page.route(/^https:\/\//, (r) => r.abort());
  await page.clock.install({ time: new Date(`${isoTokyo}+09:00`) });
  await page.goto(base);
  return page;
}

const text = (page, sel) => page.locator(sel).first().innerText();

async function loadSample(page) {
  await page.goto(`${base}#settings`);
  await page.setInputFiles('input[type=file]', SAMPLE);
  await page.locator('[data-test=saved]').waitFor();
}

test('파일이 없으면 홈에서 불러오기를 안내한다', async () => {
  const page = await openAt('2030-01-01T09:30');
  assert.match(await text(page, 'main'), /진행용 파일이 없어요/);
  await page.context().close();
});

test('홈: 지금 단계와 다음 단계, 시간이 지나면 바뀐다', async () => {
  const page = await openAt('2030-01-01T09:30');
  await loadSample(page);
  await page.goto(`${base}#home`);
  assert.match(await text(page, '[data-test=current]'), /우에노 공원 산책/);
  assert.match(await text(page, '[data-test=next]'), /우에노 → 아사쿠사/);
  assert.match(await text(page, 'main'), /편한 신발/); // 날짜 메모
  await page.clock.runFor('01:00:00'); // 10:30. 30초마다 다시 그린다
  assert.match(await text(page, '[data-test=current]'), /아사쿠사: 가미나리몬, 센소지/);
  await page.context().close();
});

test('여행 전과 여행 끝', async () => {
  let page = await openAt('2029-12-30T12:00');
  await loadSample(page);
  await page.goto(`${base}#home`);
  assert.match(await text(page, '[data-test=phase]'), /여행 전[\s\S]*2일 남았어요/);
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
  await page.locator('[data-test=inspect-toggle]').check();
  await page.locator('[data-test=inspect-banner]').waitFor();

  await page.locator('[data-test=inspect-date]').fill('2030-01-02');
  await page.locator('[data-test=inspect-time]').fill('09:10');
  await page.locator('[data-test=inspect-apply]').click();
  assert.match(await text(page, '[data-test=inspect-banner]'), /2030-01-02 09:10/);
  await page.goto(`${base}#home`);
  assert.match(await text(page, '[data-test=current]'), /도쿄역 구경/);

  await page.goto(`${base}#settings`);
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

  await page.goto(`${base}#settings`);
  await page.locator('[data-test=inspect-toggle]').uncheck();
  assert.equal(await page.locator('[data-test=inspect-banner]').count(), 0);
  assert.match(await text(page, '[data-test=clock]'), /01\/01 09:30/);
  await page.context().close();
});

test('틀린 파일은 줄 번호와 함께 오류를 보여주고 앞 파일을 그대로 쓴다', async () => {
  const page = await openAt('2030-01-01T09:30');
  await loadSample(page);
  const broken = (await readFile(SAMPLE, 'utf8')).replace('- 할 일: 산책', '- 할일: 산책');
  await page.setInputFiles('input[type=file]', { name: 'broken.md', mimeType: 'text/markdown', buffer: Buffer.from(broken) });
  await page.locator('[data-test=errors]').waitFor();
  assert.match(await text(page, '[data-test=errors]'), /38번째 줄[\s\S]*알 수 없는 키 "할일"/);
  assert.match(await text(page, '[data-test=saved]'), /sample-trip\.md/);
  await page.context().close();
});
