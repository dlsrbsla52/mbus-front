import assert from 'node:assert/strict';
import test from 'node:test';
import { addDaysToLocalDate, isValidLocalDate, kstToday, toApiLocalDate, toApiOffsetDateTime } from './date-serializer.ts';

test('오늘은 한국 시간 기준이다(UTC 15시에 날짜가 바뀐다)', () => {
  assert.equal(kstToday(new Date('2030-03-31T14:59:59Z')), '2030-03-31');
  assert.equal(kstToday(new Date('2030-03-31T15:00:00Z')), '2030-04-01');
  assert.equal(kstToday(new Date('2030-12-31T15:00:00Z')), '2031-01-01');
});

test('LocalDate에 일수를 더하면 달·해·윤년을 넘긴다', () => {
  assert.equal(addDaysToLocalDate('2030-01-31', 1), '2030-02-01');
  assert.equal(addDaysToLocalDate('2030-12-31', 1), '2031-01-01');
  assert.equal(addDaysToLocalDate('2028-02-28', 1), '2028-02-29');
  assert.equal(addDaysToLocalDate('2030-03-01', -1), '2030-02-28');
});

test('달력에 있는 YYYY-MM-DD만 유효한 날짜다', () => {
  assert.equal(isValidLocalDate('2028-02-29'), true);
  for (const value of ['', '2030-02-29', '2030-13-01', '2030-1-01', '2030/01/01', '2030-01-01T00:00:00']) {
    assert.equal(isValidLocalDate(value), false, value);
  }
});

test('요청 LocalDate는 날짜 부분만 보낸다', () => {
  assert.equal(toApiLocalDate('2030-01-02'), '2030-01-02');
});

test('요청 OffsetDateTime은 한국 시각이고 시각을 주지 않으면 0시다', () => {
  assert.equal(toApiOffsetDateTime('2030-01-02'), '2030-01-02T00:00:00+09:00');
  assert.equal(toApiOffsetDateTime('2030-01-02', '23:59:59.999999'), '2030-01-02T23:59:59.999999+09:00');
});
