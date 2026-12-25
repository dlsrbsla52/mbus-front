import assert from 'node:assert/strict';
import test from 'node:test';
import { desiredStartDateError } from './start-date.ts';

const TODAY = '2030-06-15';
const NOT_A_DATE = '계약 시작 희망일을 날짜로 고르세요.';
const BEFORE_TODAY = '계약 시작 희망일은 오늘부터 고를 수 있습니다.';

test('어제는 고를 수 없고 오늘과 내일은 고를 수 있다', () => {
  assert.equal(desiredStartDateError('2030-06-14', TODAY), BEFORE_TODAY);
  assert.equal(desiredStartDateError('2030-06-15', TODAY), null);
  assert.equal(desiredStartDateError('2030-06-16', TODAY), null);
});

test('달과 해가 바뀌는 자리에서도 오늘을 기준으로 본다', () => {
  assert.equal(desiredStartDateError('2029-12-31', '2030-01-01'), BEFORE_TODAY);
  assert.equal(desiredStartDateError('2030-01-01', '2029-12-31'), null);
  assert.equal(desiredStartDateError('2030-07-01', '2030-06-30'), null);
});

test('비었으면 날짜로 고르라고 한다', () => {
  assert.equal(desiredStartDateError('', TODAY), NOT_A_DATE);
  assert.equal(desiredStartDateError(undefined, TODAY), NOT_A_DATE);
});

test('달력에 없는 날짜는 날짜로 고르라고 한다', () => {
  for (const value of ['2030-07-32', '2030-13-01', '2031-02-29', '날짜 아님']) {
    assert.equal(desiredStartDateError(value, TODAY), NOT_A_DATE, value);
  }
  assert.equal(desiredStartDateError('2032-02-29', TODAY), null);
});
