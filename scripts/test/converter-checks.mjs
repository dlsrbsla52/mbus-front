/**
 * 응답 변환(`to…`)이 함께 지키는 규칙을 확인하는 테스트 도우미.
 *
 * - 필수 칸이 없거나 `null`이거나 타입이 다르면 던진다. 빈 문자열은 그대로 받는다.
 * - 선택 칸이 없거나 `null`이면 결과에 그 칸이 없다(`undefined`도 넣지 않는다).
 * - 계약에 없는 칸은 버리고, 받은 값은 바꾸지 않는다.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

function deepFreeze(value) {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

/** 바꾸면 오류가 나는 사본. 변환이 받은 값을 고치지 않는지 함께 확인한다. */
export const frozen = (value) => deepFreeze(structuredClone(value));

const without = (source, key) => Object.fromEntries(Object.entries(source).filter(([name]) => name !== key));

function wrongTypeOf(value) {
  if (typeof value === 'string') return 123;
  if (Array.isArray(value)) return {};
  if (typeof value === 'object') return '글자';
  return String(value);
}

/**
 * `required`와 `optional`에는 계약에 있는 칸만, 변환 결과와 같은 모양으로 넣는다.
 * 안쪽 값은 `convert`에서 바깥 응답에 넣고 그 자리만 꺼내면 같은 규칙으로 확인할 수 있다.
 * 값 자체가 없어도 되는 자리(선택 칸)면 `nullable`을 켠다.
 */
export function checkConverter(name, convert, { required, optional = {}, nullable = false }) {
  const full = { ...required, ...optional };

  test(`${name}: 계약에 있는 칸을 모두 그대로 옮긴다`, () => {
    assert.deepEqual(convert(frozen(full)), full);
  });

  if (Object.keys(optional).length > 0) {
    test(`${name}: 선택 칸이 없거나 null이면 결과에 그 칸이 없다`, () => {
      assert.deepEqual(convert(frozen(required)), required);
      for (const key of Object.keys(optional)) {
        assert.deepEqual(convert(frozen(without(full, key))), without(full, key), `${key} 없음`);
        assert.deepEqual(convert(frozen({ ...full, [key]: null })), without(full, key), `${key} null`);
      }
    });
  }

  test(`${name}: 필수 칸이 없거나 null이거나 타입이 다르면 던진다`, () => {
    // 올바른 값은 통과해야 한다. 늘 던지는 함수가 이 테스트를 통과하지 못하게 한다.
    assert.deepEqual(convert(frozen(full)), full);
    for (const [key, value] of Object.entries(required)) {
      assert.throws(() => convert(frozen(without(full, key))), `${key} 없음`);
      assert.throws(() => convert(frozen({ ...full, [key]: null })), `${key} null`);
      assert.throws(() => convert(frozen({ ...full, [key]: wrongTypeOf(value) })), `${key} 타입`);
    }
    if (!nullable) {
      for (const raw of [null, undefined, '글자', 1, []]) {
        assert.throws(() => convert(raw), `응답 ${JSON.stringify(raw)}`);
      }
    }
  });

  const textKeys = Object.keys(required).filter((key) => typeof required[key] === 'string');
  if (textKeys.length > 0) {
    test(`${name}: 필수 글자 칸의 빈 문자열은 그대로 받는다`, () => {
      for (const key of textKeys) {
        assert.deepEqual(convert(frozen({ ...full, [key]: '' })), { ...full, [key]: '' }, key);
      }
    });
  }

  test(`${name}: 계약에 없는 칸은 버린다`, () => {
    assert.deepEqual(convert(frozen({ ...full, unknownText: '남으면 안 된다', unknownObject: { a: 1 }, unknownNull: null })), full);
  });
}
