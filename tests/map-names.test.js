import test from 'node:test';
import assert from 'node:assert/strict';
import { hangulFromKana } from '../js/kana.js';
import { addKoreanNames } from '../js/map-names.js';

test('히라가나 읽기를 외래어 표기법대로 한글로 옮긴다', () => {
  const pairs = { とうきょう: '도쿄', おおさか: '오사카', きょうと: '교토', さっぽろ: '삿포로', とっとり: '돗토리', ぐんま: '군마', つしま: '쓰시마', かごしま: '가고시마', ちば: '지바', きゅうしゅう: '규슈', けいおう: '게이오', りょうごく: '료고쿠', いのうえ: '이노우에', みなみいけ: '미나미이케', 'ひがし どおり': '히가시 도리', ひばり3ちょうめ: '히바리 3초메', ひばりよんちょうめ: '히바리 4초메' };
  for (const [kana, hangul] of Object.entries(pairs)) assert.equal(hangulFromKana(kana), hangul, kana);
  for (const other of ['東京', 'Tokyo', '', null, undefined, '12', 'んあ', 'ひばり駅']) assert.equal(hangulFromKana(other), null); // 옮길 수 없으면 옮기지 않는다
});

// 시험용 작은 벡터 타일: 지물마다 { 이름표: 값 }
const len = (field, data) => [field * 8 + 2, data.length, ...data];
const str = (s) => [...new TextEncoder().encode(s)];
function makeTile(features) {
  const keys = [...new Set(features.flatMap((f) => Object.keys(f)))];
  const values = [...new Set(features.flatMap((f) => Object.values(f)))];
  const layer = [120, 2, ...len(1, str('place')), ...features.flatMap((f) => len(2, [24, 1, ...len(2, Object.entries(f).flatMap(([k, v]) => [keys.indexOf(k), values.indexOf(v)])), ...len(4, [9, 50, 34])])), ...keys.flatMap((k) => len(3, str(k))), ...values.flatMap((v) => len(4, len(1, str(v)))), 40, 128, 32];
  const size = layer.length < 128 ? [layer.length] : [(layer.length % 128) | 128, layer.length >> 7];
  return new Uint8Array([26, ...size, ...layer]).buffer;
}
function readTile(buffer) {
  const u = new Uint8Array(buffer);
  const walk = (from, to, on) => {
    for (let at = from; at < to;) {
      const num = () => { let v = 0; let s = 0; let b; do { b = u[at]; at += 1; v |= (b & 127) << s; s += 7; } while (b > 127); return v; };
      const tag = num();
      const n = num();
      if (tag % 8 === 2) { on(tag >> 3, at, at + n); at += n; }
    }
  };
  const [keys, values, tags] = [[], [], []];
  const string = (a, b) => new TextDecoder().decode(u.subarray(a, b));
  walk(0, u.length, (f, a, b) => walk(a, b, (g, c, d) => {
    if (g === 3) keys.push(string(c, d));
    if (g === 4) walk(c, d, (h, e, z) => values.push(string(e, z)));
    if (g === 2) { const t = []; walk(c, d, (h, e, z) => { if (h === 2) t.push(...u.subarray(e, z)); }); tags.push(t); }
  }));
  return tags.map((t) => Object.fromEntries(t.flatMap((k, i) => (i % 2 ? [] : [[keys[k], values[t[i + 1]]]]))));
}

test('바탕 지도 타일: 읽기만 있는 곳에 한글 이름을 더하고 나머지는 그대로 둔다', () => {
  const a = { name: '雲雀', 'name:ja-Hira': 'ひばり' };
  const b = { name: '東', 'name:ja-Hira': 'ひがし', 'name:ko': '동쪽' };
  const c = { name: '南' };
  assert.deepEqual(readTile(addKoreanNames(makeTile([a, b, c, a]))), [{ ...a, 'name:ko': '히바리' }, b, c, { ...a, 'name:ko': '히바리' }]);
  assert.deepEqual(readTile(addKoreanNames(makeTile([a, c]))), [{ ...a, 'name:ko': '히바리' }, c]); // 한글 이름표가 없던 층
  for (const same of [makeTile([c]), makeTile([{ name: 'はな', 'name:ja-Hira': '花' }]), new Uint8Array([26, 200, 1, 9]).buffer, new ArrayBuffer(0)]) assert.equal(addKoreanNames(same), same); // 더할 것이 없거나 깨진 타일은 받은 그대로
});
