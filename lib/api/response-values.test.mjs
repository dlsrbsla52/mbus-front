import assert from 'node:assert/strict';
import test from 'node:test';
import { requirePageOf } from './response-values.ts';

const page = (items) => ({ items, totalCnt: 41, pageRows: 20, pageNum: 1 });
const toName = (raw) => raw.name;

test('페이지 목록을 화면 모델로 바꾸고 순서와 페이지 정보를 지킨다', () => {
  assert.deepEqual(requirePageOf(page([{ name: '나' }, { name: '가' }]), '테스트', toName), {
    content: ['나', '가'],
    page: 1,
    size: 20,
    totalElements: 41,
    totalPages: 3,
  });
});

test('빈 목록은 받고, 목록이 빠진 응답은 결과 없음으로 바꾸지 않고 던진다', () => {
  assert.deepEqual(requirePageOf(page([]), '테스트', toName).content, []);
  for (const broken of [null, undefined, {}, page(undefined), page(null), page({})]) {
    assert.throws(() => requirePageOf(broken, '테스트', toName), JSON.stringify(broken));
  }
});
