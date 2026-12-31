import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { THEMES, cleanTheme, themeOn, nextTheme, chooseTheme, setDaily } from '../js/theme.js';

const css = readFileSync(new URL('../css/themes.css', import.meta.url), 'utf8');

test('화면 색: 누를 때마다 다음 색, 네 번이면 처음으로', () => {
  let s = cleanTheme({ id: 'sunset' });
  const seen = [];
  for (let i = 0; i < 4; i++) { seen.push(themeOn(s, '2030-01-01').id); s = nextTheme(s, '2030-01-01'); }
  assert.deepEqual(seen, ['sunset', 'sea', 'blossom', 'midnight']);
  assert.equal(themeOn(s, '2030-01-01').id, 'sunset');
  assert.equal(themeOn(nextTheme(s, '2030-01-01'), '2030-05-05').id, 'sea'); // 날짜가 지나도 고른 색 그대로
});

test('날마다 바꾸기: 나흘이면 네 가지 색, 직접 고른 색은 그날만', () => {
  const s = { ...cleanTheme({ id: 'sea' }), daily: true };
  const days = ['2030-02-27', '2030-02-28', '2030-03-01', '2030-03-02'];
  const ids = days.map((d) => themeOn(s, d).id);
  assert.equal(new Set(ids).size, 4);
  const other = THEMES.find((t) => t.id !== ids[1]).id;
  const picked = chooseTheme(s, other, days[1]);
  assert.equal(themeOn(picked, days[1]).id, other);
  assert.equal(themeOn(picked, days[2]).id, ids[2]);
  const off = setDaily(picked, false, days[1]); // 끄면 보이던 색을 계속 쓴다
  assert.equal(themeOn(off, days[1]).id, other);
  assert.equal(themeOn(off, days[3]).id, other);
  assert.equal(themeOn(setDaily(off, true, days[1]), days[1]).id, ids[1]);
});

test('날마다 바꾸기는 처음부터 켜져 있고, 전에 색을 고른 폰은 그 색 그대로', () => {
  assert.equal(cleanTheme(null).daily, true);
  assert.deepEqual(cleanTheme({ id: 'blossom', daily: false, once: null }), { id: 'blossom', daily: false, once: null });
  assert.equal(cleanTheme({ id: 'sea' }).daily, false);
  assert.equal(cleanTheme(chooseTheme(cleanTheme(null), 'sea', '2030-01-01')).daily, true); // 처음 폰에서 눌러 봐도 켜진 채
});

test('저장된 값이 틀려도 기본값으로 읽는다', () => {
  for (const raw of [null, 3, 'x', {}, { id: 'none', daily: 1, once: { date: 5, id: 'sea' } }, { once: { date: '2030-01-01', id: 'none' } }]) {
    assert.deepEqual(cleanTheme(raw), { id: 'sunset', daily: true, once: null });
  }
});

test('글자가 바탕과 충분히 구분된다 (본문과 옅은 글자 4.5 이상)', () => {
  const lum = (h) => {
    const c = (h.length === 4 ? [...h.slice(1)].map((x) => x + x) : h.slice(1).match(/../g)).map((x) => parseInt(x, 16) / 255).map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  for (const { id } of THEMES.slice(1)) {
    const block = css.match(new RegExp(`\\n\\[data-theme=${id}\\] \\{([\\s\\S]*?)\\n\\}`))[1];
    const v = (name) => block.match(new RegExp(`--${name}: (#[0-9a-f]{3,6});`))[1];
    for (const bg of ['bg', 'card', 'current']) for (const fg of ['text', 'muted', 'sub', 'accent']) {
      assert.ok(ratio(v(fg), v(bg)) >= 4.5, `${id} ${fg}/${bg} ${ratio(v(fg), v(bg)).toFixed(1)}`);
    }
    if (id !== 'midnight') assert.ok(ratio(v('on-accent'), v('accent')) >= 4.5, id);
  }
});
