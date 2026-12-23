import assert from 'node:assert/strict';
import test from 'node:test';
import { canDeleteGradePrice, gradePriceFieldError, toGradePriceRequest, validateGradePriceForm } from './grade-price.ts';

// 설계 변경 2 6장·11장 14: 등급별 단가는 오늘부터, 0보다 큰 정수 원이다. 시작일이 오늘이거나 앞날인 줄만 지운다.
// 금액은 지어낸 값이다(정책 문서의 실제 단가를 쓰지 않는다).
const TODAY = '2030-06-15';
const form = (overrides = {}) => Object.freeze({ grade: 'SA', effectiveFrom: '2030-07-01', monthlyPrice: '1000000', ...overrides });

const assertMessage = (value, label) => {
  assert.equal(typeof value, 'string', label);
  assert.notEqual(value.trim(), '', label);
};
const assertOnlyError = (errors, field, label) => {
  assert.deepEqual(Object.keys(errors), [field], label);
  assertMessage(errors[field], label);
};

// ─── 검사 ────────────────────────────────────────────────────────────────────

test('등급, 적용 시작일, 금액이 맞으면 오류가 없다', () => {
  for (const grade of ['SSA', 'SA', 'A', 'B']) assert.deepEqual(validateGradePriceForm(form({ grade }), TODAY), {}, grade);
});

test('등급을 고르지 않았거나 모르는 등급이면 오류다', () => {
  for (const grade of ['', 'S', 'sa', 'C']) assertOnlyError(validateGradePriceForm(form({ grade }), TODAY), 'grade', grade);
});

test('적용 시작일은 오늘부터다. 어제는 오류다', () => {
  assert.deepEqual(validateGradePriceForm(form({ effectiveFrom: TODAY }), TODAY), {});
  assert.deepEqual(validateGradePriceForm(form({ effectiveFrom: '2030-06-16' }), TODAY), {});
  assertOnlyError(validateGradePriceForm(form({ effectiveFrom: '2030-06-14' }), TODAY), 'effectiveFrom', '어제');
  for (const effectiveFrom of ['', '2030-02-30', '2030-7-1', 'abc']) {
    assertOnlyError(validateGradePriceForm(form({ effectiveFrom }), TODAY), 'effectiveFrom', effectiveFrom);
  }
});

test('금액은 0보다 큰 정수 원이다. 0과 음수, 소수, 빈 값은 오류다', () => {
  assert.deepEqual(validateGradePriceForm(form({ monthlyPrice: '1' }), TODAY), {});
  assert.deepEqual(validateGradePriceForm(form({ monthlyPrice: ' 1000000 ' }), TODAY), {});
  for (const monthlyPrice of ['', '   ', '0', '-1', '1000.5', 'abc', '1'.repeat(14)]) {
    assertOnlyError(validateGradePriceForm(form({ monthlyPrice }), TODAY), 'monthlyPrice', JSON.stringify(monthlyPrice));
  }
});

test('여러 칸이 틀리면 칸마다 오류를 단다', () => {
  const errors = validateGradePriceForm(form({ grade: '', effectiveFrom: '2030-06-14', monthlyPrice: '0' }), TODAY);
  assert.deepEqual(Object.keys(errors).sort(), ['effectiveFrom', 'grade', 'monthlyPrice']);
});

// ─── 요청 본문 ───────────────────────────────────────────────────────────────

test('요청: 등급과 날짜는 그대로, 금액은 숫자다', () => {
  assert.deepEqual(toGradePriceRequest(form({ monthlyPrice: ' 1000000 ' })), { grade: 'SA', effectiveFrom: '2030-07-01', monthlyPrice: 1000000 });
});

test('요청: 등급이 비었거나 금액이 0보다 큰 정수가 아니면 던진다', () => {
  // 올바른 값은 통과해야 한다. 늘 던지는 함수가 이 테스트를 통과하지 못하게 한다.
  assert.equal(toGradePriceRequest(form({ monthlyPrice: '1' })).monthlyPrice, 1);
  assert.throws(() => toGradePriceRequest(form({ grade: '' })));
  for (const monthlyPrice of ['', '0', '1000.5', 'abc']) assert.throws(() => toGradePriceRequest(form({ monthlyPrice })), monthlyPrice);
});

// ─── 지울 수 있는 줄 ─────────────────────────────────────────────────────────

test('적용 시작일이 오늘이거나 앞날이면 지울 수 있고, 어제까지 시작했으면 지울 수 없다', () => {
  assert.equal(canDeleteGradePrice({ effectiveFrom: '2030-07-01' }, TODAY), true);
  assert.equal(canDeleteGradePrice({ effectiveFrom: '2030-06-16' }, TODAY), true);
  assert.equal(canDeleteGradePrice({ effectiveFrom: TODAY }, TODAY), true);
  assert.equal(canDeleteGradePrice({ effectiveFrom: '2030-06-14' }, TODAY), false);
  assert.equal(canDeleteGradePrice({ effectiveFrom: '2020-01-01' }, TODAY), false);
});

test('지울 수 있는지는 상태가 아니라 날짜로 정한다', () => {
  assert.equal(canDeleteGradePrice({ effectiveFrom: TODAY, state: 'CURRENT' }, TODAY), true);
  assert.equal(canDeleteGradePrice({ effectiveFrom: '2030-06-14', state: 'SCHEDULED' }, TODAY), false);
});

// ─── 서버 오류를 칸에 잇기 ───────────────────────────────────────────────────

const serverError = (status, code, message) => ({ response: { status, data: { code, message } } });

test('같은 등급과 적용 시작일이 있으면 시작일 칸에 서버 문구를 단다', () => {
  assert.deepEqual(gradePriceFieldError(serverError(409, 'S0028', '더미 서버 문구')), { field: 'effectiveFrom', message: '더미 서버 문구' });
  const fallback = gradePriceFieldError(serverError(409, 'S0028', ''));
  assert.equal(fallback.field, 'effectiveFrom');
  assertMessage(fallback.message);
});

test('다른 오류는 칸에 달지 않는다', () => {
  for (const error of [
    serverError(409, 'S0029', '더미 서버 문구'),
    serverError(404, 'S0030', '더미 서버 문구'),
    serverError(400, '00260', '더미 서버 문구'),
    new Error('Network Error'),
    { response: { status: 502 } },
    null,
    undefined,
  ]) {
    assert.equal(gradePriceFieldError(error), null, JSON.stringify(error));
  }
});
