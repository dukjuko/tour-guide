// 바탕 지도 타일(Mapbox Vector Tile)에서 한글 이름은 없고 히라가나 읽기만 있는 곳에 한글 이름을 더한다 (2026-12-30 덕주 제안).
// 타일을 받을 때 한 번만 하고, 저장하지 않는다. 형식이 예상과 다르면 받은 그대로 쓴다.
import { hangulFromKana } from './kana.js';

const text = new TextDecoder();
const bytes = new TextEncoder();

function varint(buf, at) {
  let value = 0;
  let scale = 1;
  for (let i = at; i < buf.length; i += 1) {
    value += (buf[i] & 127) * scale;
    if (buf[i] < 128) return [value, i + 1];
    scale *= 128;
  }
  throw new Error('타일이 잘렸다');
}
function writeVarint(value) {
  const out = [];
  let rest = value;
  while (rest > 127) { out.push((rest % 128) | 128); rest = Math.floor(rest / 128); }
  out.push(rest);
  return out;
}
/** 프로토콜 버퍼의 칸들: { field, data: 길이가 있는 칸의 내용 | null, start, end } (start~end는 표지까지 포함한 자리) */
function fields(buf) {
  const list = [];
  for (let at = 0; at < buf.length;) {
    const start = at;
    const [tag, next] = varint(buf, at);
    let data = null;
    if (tag % 8 === 2) {
      const [size, from] = varint(buf, next);
      at = from + size;
      if (at > buf.length) throw new Error('타일이 잘렸다');
      data = buf.subarray(from, at);
    } else if (tag % 8 === 0) at = varint(buf, next)[1];
    else if (tag % 8 === 1) at = next + 8;
    else if (tag % 8 === 5) at = next + 4;
    else throw new Error('모르는 칸');
    list.push({ field: Math.floor(tag / 8), data, start, end: at });
  }
  return list;
}
function join(parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}
const block = (field, data) => [new Uint8Array([field * 8 + 2, ...writeVarint(data.length)]), data];

function withKorean(layer) {
  const parts = fields(layer);
  const keys = parts.filter((p) => p.field === 3).map((p) => text.decode(p.data));
  const kana = keys.indexOf('name:ja-Hira');
  if (kana < 0) return null;
  let ko = keys.indexOf('name:ko');
  const values = parts.filter((p) => p.field === 4).map((p) => p.data);
  const added = []; // 새 한글 이름들
  const places = new Map(); // 읽기 값의 번호 → 새 이름의 번호
  const nameFor = (index) => {
    if (!places.has(index)) {
      const value = fields(values[index]).find((v) => v.field === 1);
      const name = value ? hangulFromKana(text.decode(value.data)) : null;
      places.set(index, name ? values.length + added.push(name) - 1 : null);
    }
    return places.get(index);
  };
  const newKey = ko < 0;
  if (newKey) ko = keys.length;
  const out = [];
  for (const p of parts) {
    const raw = layer.subarray(p.start, p.end);
    if (p.field !== 2) { out.push(raw); continue; }
    let found = null; // 이 지물의 읽기
    let has = false;
    for (const tags of fields(p.data)) {
      if (tags.field !== 2) continue;
      for (let at = 0; at < tags.data.length;) {
        const [key, a] = varint(tags.data, at);
        const [value, b] = varint(tags.data, a);
        if (key === kana) found = value;
        if (key === ko) has = true;
        at = b;
      }
    }
    const name = found === null || has ? null : nameFor(found);
    // 같은 칸(이름표 번호 짝)이 여러 번 나오면 이어 붙여 읽는 것이 형식의 규칙이라 뒤에 더하기만 한다
    if (name === null) out.push(raw);
    else out.push(...block(2, join([p.data, ...block(2, new Uint8Array([...writeVarint(ko), ...writeVarint(name)]))])));
  }
  if (!added.length) return null;
  if (newKey) out.push(...block(3, bytes.encode('name:ko')));
  for (const name of added) out.push(...block(4, join(block(1, bytes.encode(name)))));
  return join(out);
}

/** 벡터 타일(ArrayBuffer) → 한글 이름을 더한 타일. 더할 것이 없거나 읽을 수 없으면 받은 그대로 */
export function addKoreanNames(buffer) {
  try {
    const tile = new Uint8Array(buffer);
    let changed = false;
    const out = fields(tile).flatMap((p) => {
      const layer = p.field === 3 ? withKorean(p.data) : null;
      if (!layer) return [tile.subarray(p.start, p.end)];
      changed = true;
      return block(3, layer);
    });
    return changed ? join(out).buffer : buffer;
  } catch {
    return buffer;
  }
}

const SCHEME = 'ko-tiles';
/** MapLibre가 이 앱의 벡터 타일을 받을 때 addKoreanNames를 거치게 한다. L.maplibreGL의 transformRequest로 쓸 함수를 돌려준다 */
export function koreanTiles(maplibregl) {
  if (!maplibregl?.addProtocol) return undefined;
  maplibregl.addProtocol(SCHEME, async ({ url }, abort) => {
    const res = await fetch(url.replace(`${SCHEME}://`, 'https://'), { signal: abort.signal });
    if (!res.ok) throw Object.assign(new Error(`타일 ${res.status}`), { status: res.status }); // 404는 MapLibre가 빈 타일로 본다
    return { data: addKoreanNames(await res.arrayBuffer()), cacheControl: res.headers.get('cache-control'), expires: res.headers.get('expires') };
  });
  return (url, type) => ({ url: type === 'Tile' && /^https:\/\/tiles\.openfreemap\.org\/.*\.pbf/.test(url) ? url.replace('https://', `${SCHEME}://`) : url });
}
