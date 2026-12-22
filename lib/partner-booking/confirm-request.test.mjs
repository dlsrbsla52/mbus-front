import assert from 'node:assert/strict';
import test from 'node:test';
import { confirmUpdateGroup, sameConfirmRequest } from './confirm.ts';

// 2차 프런트 리뷰의 "확인한 값으로만 승인"을 설계 변경 2의 확정으로 옮겼다(전: approval-request.test.mjs).
// 미리 확인에 쓴 요청과 지금 입력이 같은지, 확정 정보 수정으로 열 그룹. 지어낸 값만 쓴다.
const item = (bookingId, overrides = {}) => ({ bookingId, ...overrides });
const request = (overrides = {}) => ({
  bookingIds: ['b1', 'b2', 'b3'],
  contractTargetId: 'target-1',
  bookingDate: '2030-06-20',
  contractStartDate: '2030-07-01',
  contractEndDate: '2030-12-31',
  paymentType: 'MONTHLY',
  items: [item('b1', { unitPrice: 1000000, note: '테스트 비고' }), item('b2'), item('b3', { regionName: '테스트시 테스트구' })],
  ...overrides,
});

// ─── 확인한 요청과 지금 요청 ─────────────────────────────────────────────────

test('모든 값이 같으면 같은 요청이다', () => {
  assert.equal(sameConfirmRequest(request(), request()), true);
});

test('부킹과 건별 값은 순서가 달라도 같은 것들이면 같다', () => {
  const reordered = request({ bookingIds: ['b3', 'b1', 'b2'], items: [...request().items].reverse() });
  assert.equal(sameConfirmRequest(request(), reordered), true);
});

test('부킹이 빠지거나 더해지거나 바뀌면 다르다', () => {
  for (const bookingIds of [['b1', 'b2'], ['b1', 'b2', 'b3', 'b4'], ['b1', 'b2', 'b4'], []]) {
    const items = bookingIds.map((bookingId) => request().items.find((entry) => entry.bookingId === bookingId) ?? item(bookingId));
    assert.equal(sameConfirmRequest(request(), request({ bookingIds, items })), false, JSON.stringify(bookingIds));
  }
});

test('계약 대상, 부킹일, 시작일, 종료일, 납부 방식 가운데 하나라도 다르면 다르다', () => {
  const changes = {
    contractTargetId: 'target-2',
    bookingDate: '2030-06-21',
    contractStartDate: '2030-07-02',
    contractEndDate: '2030-12-30',
    paymentType: 'LUMP_SUM',
  };
  for (const [name, value] of Object.entries(changes)) {
    assert.equal(sameConfirmRequest(request(), request({ [name]: value })), false, name);
    assert.equal(sameConfirmRequest(request({ [name]: value }), request()), false, `${name} 거꾸로`);
  }
});

test('건별 단가, 지역, 글자 칸이 생기거나 없어지거나 바뀌면 다르다', () => {
  const withItem = (bookingId, next) => request({ items: request().items.map((entry) => (entry.bookingId === bookingId ? next : entry)) });
  const cases = {
    '단가 바뀜': withItem('b1', item('b1', { unitPrice: 1000001, note: '테스트 비고' })),
    '단가 없어짐': withItem('b1', item('b1', { note: '테스트 비고' })),
    '단가 생김': withItem('b2', item('b2', { unitPrice: 1000000 })),
    '지역 바뀜': withItem('b3', item('b3', { regionName: '다른시 다른구' })),
    '지역 없어짐': withItem('b3', item('b3')),
    '비고 바뀜': withItem('b1', item('b1', { unitPrice: 1000000, note: '다른 비고' })),
    '시안 생김': withItem('b2', item('b2', { creativeNote: '테스트 시안' })),
    '관리보고일자 생김': withItem('b2', item('b2', { reportNote: '테스트 관리보고일자' })),
    '교체 생김': withItem('b2', item('b2', { replacementNote: '테스트 교체' })),
  };
  for (const [name, changed] of Object.entries(cases)) {
    assert.equal(sameConfirmRequest(request(), changed), false, name);
    assert.equal(sameConfirmRequest(changed, request()), false, `${name} 거꾸로`);
  }
});

test('확정 정보 수정의 요청(글자 칸 없음)끼리도 견준다', () => {
  const update = (overrides = {}) => ({ ...request(overrides), items: [item('b1', { unitPrice: 1000000 }), item('b2'), item('b3')] });
  assert.equal(sameConfirmRequest(update(), update({ bookingIds: ['b2', 'b3', 'b1'] })), true);
  assert.equal(sameConfirmRequest(update(), update({ contractEndDate: '2031-01-31' })), false);
});

test('견주어도 받은 요청은 바뀌지 않는다', () => {
  const checked = Object.freeze({
    ...request(),
    bookingIds: Object.freeze(['b3', 'b1', 'b2']),
    items: Object.freeze(request().items.map((entry) => Object.freeze(entry)).reverse()),
  });
  const current = Object.freeze({ ...request(), bookingIds: Object.freeze(['b1', 'b2', 'b3']) });
  assert.equal(sameConfirmRequest(checked, current), true);
  assert.deepEqual(checked.bookingIds, ['b3', 'b1', 'b2']);
  assert.deepEqual(checked.items.map((entry) => entry.bookingId), ['b3', 'b2', 'b1']);
});

// ─── 확정 정보 수정으로 열 그룹 ──────────────────────────────────────────────

const booking = (bookingId) => ({ bookingId, status: 'CONFIRMED', confirmation: { groupId: 'confirm-1' } });

test('다시 읽은 그룹에 이 부킹이 있으면 그룹을 그대로 연다', () => {
  const group = [booking('b1'), booking('b2'), booking('b3')];
  assert.deepEqual(confirmUpdateGroup('b2', group), group);
});

test('다시 읽은 그룹에 이 부킹이 없으면 열지 않는다(확정 정보나 상태가 바뀌었다)', () => {
  assert.equal(confirmUpdateGroup('b9', [booking('b1'), booking('b2')]), null);
  assert.equal(confirmUpdateGroup('b1', []), null);
});
