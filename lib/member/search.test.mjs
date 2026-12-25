import assert from 'node:assert/strict';
import test from 'node:test';
import { MEMBER_SEARCH_LIMIT, createLatestGate, memberSearchNotice } from './search.ts';

test('회원 검색은 100명까지 온다', () => {
  assert.equal(MEMBER_SEARCH_LIMIT, 100);
});

test('100명이 오면 검색어를 더 길게 입력하라고 하고, 그보다 적으면 알리지 않는다', () => {
  assert.equal(memberSearchNotice(0), null);
  assert.equal(memberSearchNotice(99), null);
  assert.match(memberSearchNotice(100), /검색어/);
  assert.match(memberSearchNotice(101), /검색어/);
});

test('가장 나중에 시작한 검색만 최신이다', () => {
  const gate = createLatestGate();
  const first = gate.begin();
  assert.equal(first(), true);
  const second = gate.begin();
  assert.equal(first(), false);
  assert.equal(second(), true);
  assert.equal(second(), true, '여러 번 물어도 그대로다');
});

test('취소하면 앞서 시작한 검색은 최신이 아니고, 다시 시작한 검색은 최신이다', () => {
  const gate = createLatestGate();
  const canceled = gate.begin();
  gate.cancel();
  assert.equal(canceled(), false);
  const next = gate.begin();
  assert.equal(next(), true);
  assert.equal(canceled(), false);
});

test('시작한 검색이 없을 때 취소해도 다음 검색에 영향이 없다', () => {
  const gate = createLatestGate();
  gate.cancel();
  assert.equal(gate.begin()(), true);
});

test('따로 만든 것끼리는 서로 영향을 주지 않는다', () => {
  const gate = createLatestGate();
  const other = createLatestGate();
  const isLatest = gate.begin();
  other.begin();
  other.cancel();
  assert.equal(isLatest(), true);
});

test('먼저 보낸 검색의 응답이 늦게 와도 나중 검색의 결과가 남는다', async () => {
  const gate = createLatestGate();
  let shown = null;
  const search = async (response) => {
    const isLatest = gate.begin();
    const members = await response;
    if (isLatest()) shown = members;
  };
  const slow = Promise.withResolvers();
  const fast = Promise.withResolvers();
  const searches = [search(slow.promise), search(fast.promise)];
  fast.resolve('나중 검색');
  await searches[1];
  slow.resolve('먼저 보낸 검색');
  await searches[0];
  assert.equal(shown, '나중 검색');
});
