import assert from 'node:assert/strict';
import test from 'node:test';
import { checkConverter, frozen } from '../../scripts/test/converter-checks.mjs';
import { GRADE_PRICE_STATE_LABEL, GRADE_PRICE_STATES, toGradePrice } from './grade-price-model.ts';

// 설계 변경 2: 등급별 월 단가. 금액은 지어낸 값이다(정책 문서의 실제 단가를 쓰지 않는다).
const uuid = (n) => `00000000-0000-7000-8000-${String(n).padStart(12, '0')}`;

const PRICE = 1000000;
/** 금액을 뺀 칸. 금액은 숫자 글자도 받아 아래에서 따로 본다. */
const REQUIRED = {
  id: uuid(70),
  grade: 'SSA',
  effectiveFrom: '2030-07-01',
  state: 'SCHEDULED',
  createdBy: uuid(3),
  createdAt: '2030-06-15T10:00:00+09:00',
};

test('등급별 단가 상태 이름표', () => {
  assert.deepEqual(GRADE_PRICE_STATE_LABEL, { SCHEDULED: '적용 예정', CURRENT: '적용 중', SUPERSEDED: '지난 단가' });
  assert.deepEqual([...GRADE_PRICE_STATES].sort(), Object.keys(GRADE_PRICE_STATE_LABEL).sort());
});

const withoutPrice = (raw) => {
  const input = raw && typeof raw === 'object' && !Array.isArray(raw) ? { monthlyPrice: PRICE, ...raw } : raw;
  const { monthlyPrice, ...rest } = toGradePrice(input);
  assert.equal(monthlyPrice, PRICE);
  return rest;
};

checkConverter('toGradePrice', withoutPrice, { required: REQUIRED });

test('toGradePrice: 금액은 숫자와 숫자 글자를 숫자로 읽는다', () => {
  for (const monthlyPrice of [PRICE, String(PRICE), `${PRICE}.00`]) {
    assert.deepEqual(toGradePrice(frozen({ ...REQUIRED, monthlyPrice })), { ...REQUIRED, monthlyPrice: PRICE }, String(monthlyPrice));
  }
});

test('toGradePrice: 금액이 없거나 숫자가 아니면 던진다', () => {
  // 올바른 값은 통과해야 한다. 늘 던지는 함수가 이 테스트를 통과하지 못하게 한다.
  assert.equal(toGradePrice({ ...REQUIRED, monthlyPrice: PRICE }).monthlyPrice, PRICE);
  assert.throws(() => toGradePrice(REQUIRED));
  for (const monthlyPrice of [null, '', 'abc', '1,000,000', true, {}]) {
    assert.throws(() => toGradePrice({ ...REQUIRED, monthlyPrice }), JSON.stringify(monthlyPrice));
  }
});

test('toGradePrice: 모르는 등급과 상태는 그대로 둔다', () => {
  const raw = { ...REQUIRED, monthlyPrice: PRICE, grade: 'NEW_GRADE', state: 'NEW_STATE' };
  assert.deepEqual(toGradePrice(frozen(raw)), raw);
});
