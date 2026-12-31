import test from 'node:test';
import assert from 'node:assert/strict';
import { infoIcon, infoIconStyle } from '../js/info-icons.js';

test('정보 칸 이름에 맞는 그림을 고르고, 모르는 이름은 쪽지 그림을 쓴다', () => {
  const note = infoIcon('처음 보는 이름');
  const names = ['숙소', '비상 연락처', '돈과 결제', '생활', '날씨', '가는 날 공항 (첫날)', '수하물', '준비물', '입장권 예매', '예약 일정', '교통', '화장실 (확인함)', '길 상황'];
  const icons = names.map(infoIcon);
  assert.ok(icons.every((i) => i !== note));
  assert.equal(new Set(icons).size, names.length); // 서로 다른 그림
  assert.equal(infoIcon('견본 (숙소 근처)'), note); // 괄호 속 말로 고르지 않는다
  assert.match(infoIconStyle('숙소'), /^--si: url\("data:image\/svg\+xml,[^"]+"\)$/);
});
