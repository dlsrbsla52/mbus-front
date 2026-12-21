import assert from 'node:assert/strict';
import test from 'node:test';
import { bookingErrorMessage } from './messages.ts';

const SERVER = '서버가 보낸 문구';
const FALLBACK = '기본 문구';
const isFilled = (text) => typeof text === 'string' && text.trim() !== '';

test('회원 예약용 문구가 오는 코드는 서버 문구 대신 부킹용 문구를 쓴다', () => {
  for (const code of ['R0003', 'R0004', 'R0006', 'R0009', 'R0014']) {
    const message = bookingErrorMessage(code, SERVER, FALLBACK);
    assert.ok(isFilled(message), code);
    assert.notEqual(message, SERVER, code);
    assert.notEqual(message, FALLBACK, code);
    // 서버 메시지가 있든 없든 같은 문구다.
    assert.equal(bookingErrorMessage(code, undefined, FALLBACK), message, code);
    assert.equal(bookingErrorMessage(code, '   ', FALLBACK), message, code);
  }
});

test('그 밖의 코드는 서버 메시지를 그대로 쓴다', () => {
  for (const code of ['A0057', 'R0008', 'R0011', 'R0015', 'R0016', 'R0017', 'NEW_CODE', '', undefined]) {
    assert.equal(bookingErrorMessage(code, SERVER, FALLBACK), SERVER, String(code));
  }
});

test('서버 메시지가 없거나 공백뿐이면 기본 문구를 쓴다', () => {
  for (const code of ['R0016', 'NEW_CODE', undefined]) {
    for (const message of [undefined, '', '   ', '\n\t']) {
      assert.equal(bookingErrorMessage(code, message, FALLBACK), FALLBACK, `${code} ${JSON.stringify(message)}`);
    }
  }
});
