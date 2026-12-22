import assert from 'node:assert/strict';
import test from 'node:test';
import { MAX_SIMILAR_KEYWORDS, similarSearchKeywords } from './form.ts';
import { contractTargetKeys, isContractTargetKey } from './keys.ts';

// 이름은 모두 지어낸 값이다.

test('적은 이름, 공백을 뺀 이름, 두 글자 이상의 낱말로 찾는다', () => {
  assert.deepEqual(similarSearchKeywords(' 테스트 병원 '), ['테스트 병원', '테스트병원', '테스트', '병원']);
  assert.deepEqual(similarSearchKeywords('테스트병원 본관'), ['테스트병원 본관', '테스트병원본관', '테스트병원', '본관']);
});

test('같은 검색어는 한 번만 보낸다', () => {
  assert.deepEqual(similarSearchKeywords('테스트병원'), ['테스트병원']);
});

test('한 글자 낱말은 따로 찾지 않고, 검색어는 4개까지다', () => {
  assert.deepEqual(similarSearchKeywords('가 테스트'), ['가 테스트', '가테스트', '테스트']);
  assert.equal(similarSearchKeywords('하나둘 셋넷 다섯 여섯 일곱').length, MAX_SIMILAR_KEYWORDS);
});

test('이름이 비었으면 찾지 않는다', () => {
  for (const name of ['', '   ', '\n']) assert.deepEqual(similarSearchKeywords(name), [], JSON.stringify(name));
});

test('비슷한 이름 키는 계약 대상 키이고, 앞뒤 공백만 다른 이름은 같은 키다', () => {
  assert.equal(isContractTargetKey(contractTargetKeys.similar('테스트')), true);
  assert.deepEqual(contractTargetKeys.similar(' 테스트 '), contractTargetKeys.similar('테스트'));
  assert.notDeepEqual(contractTargetKeys.similar('테스트'), contractTargetKeys.list({ keyword: '테스트' }));
});
