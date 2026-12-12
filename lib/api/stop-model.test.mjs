import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ARS_NO_EMPTY_LABEL,
  isOptionalArsNo,
  isStandardStopId,
  matchesStopKeyword,
  normalizeArsNo,
  stopNumberLabel,
  stopOptionLabel,
  toStop,
} from './stop-model.ts';

const raw = (overrides = {}) => ({
  id: '00000000-0000-7000-8000-000000000001',
  stopId: '123456789',
  arsNo: '12345',
  stopName: '테스트 정류장',
  xCrd: '127.0000001',
  yCrd: '37.0000001',
  stopsType: 'GENERAL_LANE',
  createdAt: '2000-01-01T00:00:00+09:00',
  updatedAt: '2000-01-01T00:00:00+09:00',
  ...overrides,
});

test('toStop은 9자리 ID와 정류장 번호를 따로 담는다', () => {
  const stop = toStop(raw());
  assert.equal(stop.stopId, '123456789');
  assert.equal(stop.arsNo, '12345');
  assert.equal(stop.name, '테스트 정류장');
  assert.equal(stop.longitude, 127.0000001);
  assert.equal(stop.latitude, 37.0000001);
});

test('정류장 번호가 없거나 비어 있으면 null로 맞춘다', () => {
  for (const arsNo of [null, '', '   ']) {
    assert.equal(toStop(raw({ arsNo })).arsNo, null, `arsNo=${JSON.stringify(arsNo)}`);
  }
  assert.equal(normalizeArsNo(' 12345 '), '12345');
});

test('서버가 null 칸을 빼고 보내면(arsNo 키 없음) 번호 없는 정류장이다', () => {
  const withoutArsNo = raw();
  delete withoutArsNo.arsNo;
  assert.equal('arsNo' in withoutArsNo, false);
  assert.equal(toStop(withoutArsNo).arsNo, null);
});

test('단가 키가 없으면 미등록(null)이다', () => {
  assert.equal(toStop(raw()).unitPrice, null);
});

test('단가는 문자열 BigDecimal도 숫자로 바꾸고 0원과 미등록을 구분한다', () => {
  assert.equal(toStop(raw({ unitPrice: '12345.00' })).unitPrice, 12345);
  assert.equal(toStop(raw({ unitPrice: 0 })).unitPrice, 0);
  assert.equal(toStop(raw({ unitPrice: null })).unitPrice, null);
});

test('사람이 보는 번호는 정류장 번호이고, 없으면 "번호 없음"을 보여 준다', () => {
  assert.equal(stopNumberLabel({ arsNo: '12345' }), '12345');
  assert.equal(stopNumberLabel({ arsNo: null }), ARS_NO_EMPTY_LABEL);
  assert.equal(ARS_NO_EMPTY_LABEL, '번호 없음');
});

test('한 줄 표시는 정류장 번호를 쓰고, 없으면 9자리 ID를 대신 쓴다', () => {
  assert.equal(stopOptionLabel({ name: '테스트 정류장', arsNo: '12345', stopId: '123456789' }), '테스트 정류장 (12345)');
  assert.equal(stopOptionLabel({ name: '테스트 정류장', arsNo: null, stopId: '123456789' }), '테스트 정류장 (ID 123456789)');
  // 지도 마커 응답처럼 번호 필드가 아예 없을 때도 ID로 표시한다.
  assert.equal(stopOptionLabel({ name: '테스트 정류장', stopId: '123456789' }), '테스트 정류장 (ID 123456789)');
});

test('표준 정류소 ID는 9자리 숫자만 받는다', () => {
  assert.equal(isStandardStopId('123456789'), true);
  for (const value of ['', '12345', '12345678', '1234567890', '12345678a', ' 123456789', '123-45678']) {
    assert.equal(isStandardStopId(value), false, value);
  }
});

test('정류장 번호는 비워 두거나 5자리 숫자만 받는다', () => {
  for (const value of ['', '   ', '12345', ' 12345 ']) {
    assert.equal(isOptionalArsNo(value), true, JSON.stringify(value));
  }
  for (const value of ['1234', '123456', '1234a', '12-34', '123456789']) {
    assert.equal(isOptionalArsNo(value), false, value);
  }
});

test('지도 영역 검색은 이름, 정류장 번호, 9자리 ID로 찾는다', () => {
  const stop = { name: '테스트 정류장', arsNo: '12345', stopId: '123456789' };
  assert.equal(matchesStopKeyword(stop, ''), true);
  assert.equal(matchesStopKeyword(stop, '테스트'), true);
  assert.equal(matchesStopKeyword(stop, '2345'), true);
  assert.equal(matchesStopKeyword(stop, '456789'), true);
  assert.equal(matchesStopKeyword(stop, '없는 이름'), false);
  assert.equal(matchesStopKeyword({ ...stop, arsNo: null }, '98765'), false);
});
