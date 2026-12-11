// js/version.js의 APP_VERSION을 앱 파일 내용으로 다시 계산해 적는다. 앱 파일을 고친 뒤 배포 전에 실행한다.
// 사용: node scripts/update-version.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { appFilesHash, VERSION_FILE } from './version-hash.mjs';

const text = readFileSync(VERSION_FILE, 'utf8');
const hash = appFilesHash();
const current = text.match(/APP_VERSION = '[^.]+\.([0-9a-f]{8})'/)?.[1];
if (current === hash) {
  console.log(`바뀐 앱 파일이 없습니다 (${hash}).`);
} else {
  const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(new Date());
  writeFileSync(VERSION_FILE, text.replace(/APP_VERSION = '[^']*'/, `APP_VERSION = '${date}.${hash}'`));
  console.log(`APP_VERSION = ${date}.${hash}`);
}
