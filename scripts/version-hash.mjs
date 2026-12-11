// 앱 파일 목록(js/version.js의 APP_FILES)과 그 내용으로 계산한 값. update-version.mjs와 시험이 함께 쓴다.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

export const ROOT = new URL('..', import.meta.url);
export const VERSION_FILE = new URL('js/version.js', ROOT);

export function appFiles() {
  const text = readFileSync(VERSION_FILE, 'utf8');
  const list = text.slice(text.indexOf('self.APP_FILES = ['));
  return [...list.matchAll(/'([^']+)'/g)].map((m) => m[1]);
}

// version.js 자신과 './'(index.html과 같음)는 빼고 계산한다. sw.js도 넣는다.
export function appFilesHash() {
  const h = createHash('sha256');
  for (const f of [...appFiles().filter((f) => f !== './' && f !== 'js/version.js'), 'sw.js']) {
    h.update(f).update('\0').update(readFileSync(new URL(f, ROOT))).update('\0');
  }
  return h.digest('hex').slice(0, 8);
}
