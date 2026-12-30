// 일본 지명의 히라가나 읽기를 한글로 옮긴다 (국립국어원 외래어 표기법의 일본어 표기). 바탕 지도의 이름에 쓴다 (js/map-names.js).
// 한자만 있는 이름은 읽는 법이 여럿이라 옮기지 않는다. 규칙에 없는 글자가 하나라도 있으면 null (틀린 이름보다 현지 이름이 낫다).
const table = (kana, first, middle = first) => [...kana.split(' ')].map((k, i) => [k, [first.split(' ')[i], middle.split(' ')[i]]]);
const SYLLABLES = new Map([
  ...table('あ い う え お', '아 이 우 에 오'),
  ...table('か き く け こ きゃ きゅ きょ', '가 기 구 게 고 갸 규 교', '카 키 쿠 케 코 캬 큐 쿄'), // 말의 첫머리에서는 예사소리
  ...table('が ぎ ぐ げ ご ぎゃ ぎゅ ぎょ', '가 기 구 게 고 갸 규 교'),
  ...table('さ し す せ そ しゃ しゅ しょ', '사 시 스 세 소 샤 슈 쇼'),
  ...table('ざ じ ず ぜ ぞ じゃ じゅ じょ', '자 지 즈 제 조 자 주 조'),
  ...table('た ち つ て と ちゃ ちゅ ちょ', '다 지 쓰 데 도 자 주 조', '타 치 쓰 테 토 차 추 초'),
  ...table('だ ぢ づ で ど ぢゃ ぢゅ ぢょ', '다 지 즈 데 도 자 주 조'),
  ...table('な に ぬ ね の にゃ にゅ にょ', '나 니 누 네 노 냐 뉴 뇨'),
  ...table('は ひ ふ へ ほ ひゃ ひゅ ひょ', '하 히 후 헤 호 햐 휴 효'),
  ...table('ば び ぶ べ ぼ びゃ びゅ びょ', '바 비 부 베 보 뱌 뷰 뵤'),
  ...table('ぱ ぴ ぷ ぺ ぽ ぴゃ ぴゅ ぴょ', '파 피 푸 페 포 퍄 퓨 표'),
  ...table('ま み む め も みゃ みゅ みょ', '마 미 무 메 모 먀 뮤 묘'),
  ...table('や ゆ よ ら り る れ ろ りゃ りゅ りょ わ を', '야 유 요 라 리 루 레 로 랴 류 료 와 오'),
]);
const CHOME = ['いっ', 'に', 'さん', 'よん', 'ご', 'ろく', 'なな', 'はっ', 'きゅう', 'じゅっ'];

/** 히라가나 읽기 → 한글. "ひばり3ちょうめ" → "히바리 3초메". 옮길 수 없으면 null */
export function hangulFromKana(reading) {
  const text = String(reading ?? '').normalize('NFKC').trim()
    .replace(new RegExp(`(?<=.{2})(${CHOME.join('|')})(?=ちょうめ$)`), (n) => CHOME.indexOf(n) + 1)
    .replace(/(?<=[^\s\d])(?=\d+ちょうめ$)/, ' ');
  if (!/[ぁ-ゖ]/.test(text)) return null;
  let out = '';
  let vowel = ''; // 바로 앞 소리의 홀소리. 긴소리를 적지 않으려고 본다
  let first = true;
  for (let i = 0; i < text.length;) {
    const c = text[i];
    const last = out.charCodeAt(out.length - 1);
    if (c === 'ん' || c === 'っ') { // 앞 글자의 받침 ㄴ, ㅅ
      if (!vowel || (last - 0xac00) % 28) return null;
      out = out.slice(0, -1) + String.fromCharCode(last + (c === 'ん' ? 4 : 19));
      vowel = '';
      i += 1;
      continue;
    }
    if (c === 'ー' && vowel) { i += 1; continue; }
    // 긴소리(おう, おお, うう)는 적지 않는다. "~の上(のうえ)"의 う는 긴소리가 아니다
    if ((c === 'う' && 'ou'.includes(vowel || '-') && !(text[i - 1] === 'の' && text[i + 1] === 'え')) || (c === 'お' && vowel === 'o')) { vowel = ''; i += 1; continue; }
    const key = SYLLABLES.has(text.slice(i, i + 2)) ? text.slice(i, i + 2) : c;
    const sound = SYLLABLES.get(key);
    if (sound) {
      const s = sound[first ? 0 : 1];
      out += s;
      const jung = Math.floor(((s.charCodeAt(0) - 0xac00) % 588) / 28);
      vowel = key === 'つ' || key === 'す' || key === 'ず' || key === 'づ' || jung === 13 || jung === 17 ? 'u' : jung === 8 || jung === 12 ? 'o' : 'x';
      first = false;
      i += key.length;
    } else if (/[\s\d・-]/.test(c)) {
      out += c;
      vowel = '';
      first = !/\d/.test(c);
      i += 1;
    } else return null;
  }
  return out;
}
