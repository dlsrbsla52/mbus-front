import assert from 'node:assert/strict';
import test from 'node:test';
import { STOP_GRADE_KEY_ROOT, isStopGradeKey, stopGradeKeys } from './keys.ts';

const FULL = { keyword: '테스트', grade: 'SA', page: 2, size: 50 };

test('키는 등급표 화면 공통 앞부분과 종류로 시작하는 글자·숫자 배열이다', () => {
  const keys = [stopGradeKeys.tables(), stopGradeKeys.report('table-1'), stopGradeKeys.managedStops({}), stopGradeKeys.managedStops(FULL)];
  for (const key of keys) {
    assert.equal(Array.isArray(key), true);
    assert.equal(key[0], STOP_GRADE_KEY_ROOT);
    assert.equal(typeof key[1], 'string');
    assert.equal(key.every((part) => typeof part === 'string' || typeof part === 'number'), true, JSON.stringify(key));
  }
  // 등급표 목록, 보고서, 관리 대상 정류장은 종류가 서로 다르다.
  assert.equal(new Set(keys.map((key) => key[1])).size, 3);
});

test('조건이 같으면 같은 키, 하나라도 다르면 다른 키다', () => {
  assert.deepEqual(stopGradeKeys.tables(), stopGradeKeys.tables());
  assert.deepEqual(stopGradeKeys.report('table-1'), stopGradeKeys.report('table-1'));
  assert.notDeepEqual(stopGradeKeys.report('table-1'), stopGradeKeys.report('table-2'));

  const base = stopGradeKeys.managedStops(FULL);
  assert.deepEqual(stopGradeKeys.managedStops({ ...FULL }), base);
  for (const [name, value] of Object.entries({ keyword: '정류장', grade: 'B', page: 3, size: 20 })) {
    assert.notDeepEqual(stopGradeKeys.managedStops({ ...FULL, [name]: value }), base, `${name} 바꿈`);
    const rest = Object.fromEntries(Object.entries(FULL).filter(([key]) => key !== name));
    assert.notDeepEqual(stopGradeKeys.managedStops(rest), base, `${name} 뺌`);
  }
  // 검색어 'SA'와 등급 SA는 다른 조건이다.
  assert.notDeepEqual(stopGradeKeys.managedStops({ keyword: 'SA' }), stopGradeKeys.managedStops({ grade: 'SA' }));
});

test('쪽 번호·크기를 생략하면 0쪽 20건과, 빈 검색어는 없는 것과 같은 키다', () => {
  assert.deepEqual(stopGradeKeys.managedStops({}), stopGradeKeys.managedStops({ page: 0, size: 20 }));
  assert.deepEqual(stopGradeKeys.managedStops({ keyword: '  ' }), stopGradeKeys.managedStops({}));
  assert.deepEqual(stopGradeKeys.managedStops({ keyword: ' 테스트 ' }), stopGradeKeys.managedStops({ keyword: '테스트' }));
});

test('올리기·적용·삭제 뒤 등급표 화면의 키를 모두 다시 읽는다', () => {
  for (const key of [stopGradeKeys.tables(), stopGradeKeys.report('table-1'), stopGradeKeys.managedStops(FULL)]) {
    assert.equal(isStopGradeKey(key), true, JSON.stringify(key));
  }
});

test('글자, 빈 값, 다른 화면의 키는 등급표 화면의 키가 아니다', () => {
  for (const key of [STOP_GRADE_KEY_ROOT, '', null, undefined, [], {}, ['admin-sales', 'zones'], ['admin-partner-booking', 'list']]) {
    assert.equal(isStopGradeKey(key), false, JSON.stringify(key));
  }
});
