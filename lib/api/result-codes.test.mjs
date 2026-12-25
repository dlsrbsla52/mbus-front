import assert from 'node:assert/strict';
import test from 'node:test';
import { RESULT_CODES, RESULT_CODE_MESSAGES, extractApiError, isRetryLater, resultCodeOf } from './result-codes.ts';

const apiError = (code, message) => ({ response: { status: 400, data: { code, message } } });

test('서버 응답이 있으면 결과 코드를 돌려준다', () => {
  assert.equal(resultCodeOf(apiError('C0027', '겹칩니다.')), RESULT_CODES.PRICING_SURCHARGE_OVERLAPS_BENEFIT);
  assert.equal(resultCodeOf(apiError('A0040', '이번 달 1일 이후여야 합니다.')), 'A0040');
});

test('서버 응답이 없는 오류(네트워크·브라우저 단계)는 결과 코드가 없다', () => {
  assert.equal(resultCodeOf(new Error('Network Error')), undefined);
  assert.equal(resultCodeOf({ response: { status: 502 } }), undefined);
  assert.equal(resultCodeOf(undefined), undefined);
});

test('칸에 다는 문구는 서버 메시지를 그대로 쓴다', () => {
  assert.equal(extractApiError(apiError('C0027', '더미 서버 문구'), '대체 문구'), '더미 서버 문구');
  assert.equal(extractApiError(new Error('x'), '대체 문구'), '대체 문구');
});

test('서버 오류, DB 연결 실패, 본인 확인 실패 코드', () => {
  assert.equal(RESULT_CODES.SERVER_ERROR, '00100');
  assert.equal(RESULT_CODES.SERVICE_UNAVAILABLE, '00290');
  assert.equal(RESULT_CODES.AUTHENTICATION_FAILED, '00220');
});

test('서버 오류, DB 연결 실패, 본인 확인 실패는 서버 문구를 그대로 쓴다', () => {
  for (const code of ['00100', '00290', '00220']) {
    assert.equal(Object.hasOwn(RESULT_CODE_MESSAGES, code), false, code);
    assert.equal(extractApiError(apiError(code, '더미 서버 문구'), '대체 문구'), '더미 서버 문구', code);
  }
});

test('요청이 몰렸거나 DB에 연결하지 못했으면 잠시 후 다시 하면 된다', () => {
  for (const code of ['A0033', '00270', '00290']) assert.equal(isRetryLater(apiError(code, '더미 서버 문구')), true, code);
});

test('서버 오류나 본인 확인 실패, 응답이 없는 오류는 잠시 후 다시 할 일로 보지 않는다', () => {
  for (const code of ['00100', '00220', 'A0031', undefined]) {
    assert.equal(isRetryLater(apiError(code, '더미 서버 문구')), false, String(code));
  }
  assert.equal(isRetryLater(new Error('Network Error')), false);
});
