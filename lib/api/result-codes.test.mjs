import assert from 'node:assert/strict';
import test from 'node:test';
import { RESULT_CODES, extractApiError, resultCodeOf } from './result-codes.ts';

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
