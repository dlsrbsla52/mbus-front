import assert from 'node:assert/strict';
import test from 'node:test';
import { bookingErrorMessage } from './messages.ts';
import { requestFailureMessage } from './request-failure.ts';

const TEXTS = Object.freeze({ fallback: '기본 문구', unknownResult: '처리됐는지 모름' });

test('응답을 받지 못했으면 처리됐는지 모른다고 알린다', () => {
  assert.equal(requestFailureMessage(undefined, undefined, TEXTS), TEXTS.unknownResult);
  assert.equal(requestFailureMessage(undefined, '서버 문구', TEXTS), TEXTS.unknownResult);
  assert.equal(requestFailureMessage('', '서버 문구', TEXTS), TEXTS.unknownResult);
});

test('서버가 거절했으면 부킹용 문구를 쓴다', () => {
  for (const code of ['R0004', 'R0009', 'R0014']) {
    assert.equal(requestFailureMessage(code, '회원 예약 문구', TEXTS), bookingErrorMessage(code, '회원 예약 문구', TEXTS.fallback), code);
    assert.notEqual(requestFailureMessage(code, '회원 예약 문구', TEXTS), TEXTS.unknownResult, code);
  }
});

test('부킹용 문구가 없는 코드는 서버 문구를, 그것도 없으면 기본 문구를 쓴다', () => {
  assert.equal(requestFailureMessage('A0049', '서버 문구', TEXTS), '서버 문구');
  assert.equal(requestFailureMessage('A0049', '  ', TEXTS), TEXTS.fallback);
  assert.equal(requestFailureMessage('A0049', undefined, TEXTS), TEXTS.fallback);
});
