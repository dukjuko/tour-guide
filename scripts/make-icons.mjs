// icons/icon.svg로 PNG 아이콘을 만든다. 맥의 Chrome을 Playwright로 띄운다 (npm install 필요).
// 사용: node scripts/make-icons.mjs
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';

const svg = readFileSync(new URL('../icons/icon.svg', import.meta.url), 'utf8');
const browser = await chromium.launch({ channel: 'chrome' });
// any: 그림을 꽉 채움, maskable: 안드로이드가 둥글게 잘라도 그림이 남도록 가운데 80%에 그림
for (const [name, size, scale] of [['icon-192.png', 192, 1], ['icon-512.png', 512, 1], ['icon-maskable-512.png', 512, 0.8]]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<body style="margin:0;background:#0e2a47;display:grid;place-items:center;height:100vh">
    <div style="width:${size * scale}px;height:${size * scale}px">${svg.replace('<svg ', '<svg width="100%" height="100%" ')}</div></body>`);
  await page.screenshot({ path: new URL(`../icons/${name}`, import.meta.url).pathname });
  await page.close();
}
await browser.close();
console.log('icons/icon-192.png, icon-512.png, icon-maskable-512.png');
