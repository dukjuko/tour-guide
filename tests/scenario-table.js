// docs/test-scenarios.md의 표를 읽는다.
// 정형 칸(시각, 위치, 정확도, 지금 단계, 위치 판정)은 여기서 읽고,
// "그 밖에" 칸의 확인은 시험 코드에 번호별로 적는다 (2026-12-11 결정).

import { readFileSync } from 'node:fs';

export const SCENARIO_FILE = new URL('../docs/test-scenarios.md', import.meta.url);

function cells(line) {
  return line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
}

// "## 제목" 아래의 표들을 { 제목: { header, rows } }로 읽는다.
export function readTables(text = readFileSync(SCENARIO_FILE, 'utf8')) {
  const tables = {};
  let title = null;
  let table = null;
  for (const line of text.split(/\r?\n/)) {
    if (line.startsWith('## ')) { title = line.slice(3).trim(); table = null; continue; }
    if (!line.trim().startsWith('|')) { table = null; continue; }
    if (/^\|\s*-/.test(line.trim())) continue;
    if (!table) { table = { header: cells(line), rows: [] }; tables[title] = table; continue; }
    table.rows.push(Object.fromEntries(table.header.map((h, i) => [h, cells(line)[i] ?? ''])));
  }
  return tables;
}

// 위치 점: { U0: {lat, lng, note} }
export function readPoints(tables = readTables()) {
  return Object.fromEntries(tables['위치 점'].rows.map((r) => {
    const [lat, lng] = r['위도, 경도'].split(',').map(Number);
    return [r['이름'], { lat, lng, note: r['설명'] }];
  }));
}

// 단계 기호: { S1: { day: 1, time: '09:00', title } }. 표의 "단계" 칸에서 일차·시각을 읽는다.
export function readStepSymbols(tables = readTables()) {
  return Object.fromEntries(tables['예시 파일의 단계'].rows.map((r) => {
    const m = r['단계'].match(/^(?:(\d+)일차 )?(?:(\d{2}:\d{2}) )?(.+?)(?: \(.+\))?$/);
    return [r['기호'], { day: Number(m[1] ?? 1), time: m[2] ?? null, title: m[3] }];
  }));
}

/**
 * 시각·위치로 확인하는 시나리오(A~F, H)를 읽는다.
 * @returns {{id, section, at: 'YYYY-MM-DDTHH:MM', position, accuracy, current, judgement, extra}[]}
 * position: 위치 점 이름, 또는 'unavailable'(위치를 받지 못함) / 'denied'(권한 거부)
 */
export function readScenarios(tables = readTables()) {
  const out = [];
  for (const [title, table] of Object.entries(tables)) {
    const sec = title.match(/^([A-Z])\. /);
    if (!sec || !table.header.includes('지금 단계')) continue;
    const defaultDate = sec[1] === 'H' ? '2030-01-02' : '2030-01-01';
    for (const r of table.rows) {
      const when = r['시각'] ?? r['날짜·시각'];
      const [date, time] = when.includes(' ') ? when.split(' ') : [defaultDate, when];
      const pos = r['위치'];
      out.push({
        id: r['#'],
        section: sec[1],
        at: `${date}T${time}`,
        position: pos.startsWith('위치를 받지 못함') ? 'unavailable' : pos.startsWith('위치 권한 거부') ? 'denied' : pos,
        accuracy: r['정확도'] === '-' ? null : Number(r['정확도'].replace('m', '')),
        current: r['지금 단계'] === '없음' ? null : r['지금 단계'],
        judgement: r['위치 판정'].replace(/^"|"$/g, ''),
        extra: r['그 밖에'],
      });
    }
  }
  return out;
}

// G(안내 멈춤)는 차례로 이어지는 조작이라 따로 읽는다.
export function readPauseSteps(tables = readTables()) {
  const table = Object.entries(tables).find(([t]) => t.startsWith('G. '))[1];
  return table.rows.map((r) => ({ id: r['#'], when: r['날짜·시각'], action: r['조작'], expected: r['기대 결과'] }));
}
