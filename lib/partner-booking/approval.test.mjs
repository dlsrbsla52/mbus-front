import assert from 'node:assert/strict';
import test from 'node:test';
import {
  approvalFailureRows,
  approvalFieldError,
  defaultContractStartDate,
  selectionWithoutFailures,
  toApprovalRequest,
  toApprovalUpdateRequest,
  validateApprovalForm,
} from './approval.ts';

// 설계 변경 6·7·9장: 승인 드로어. 이름과 날짜는 모두 지어낸 값이다.
const TODAY = '2030-06-15';

const booking = (bookingId, overrides = {}) => ({
  bookingId,
  bookingGroupId: 'group-1',
  stopId: `stop-${bookingId}`,
  stopName: `테스트 정류장 ${bookingId}`,
  status: 'PENDING',
  desiredStartDate: '2030-07-01',
  requesterName: '테스트직원',
  createdAt: '2030-06-01T10:00:00+09:00',
  agencyId: 'agency-1',
  agencyName: '테스트파트너',
  requesterId: 'member-1',
  standardStopId: '900000001',
  zoneJudgement: 'ALLOWED',
  ...overrides,
});
const desired = (...dates) => dates.map((desiredStartDate) => ({ desiredStartDate }));
const selectionOf = (...items) => new Map(items.map((item) => [item.bookingId, item]));

const form = (overrides = {}) => ({
  contractStartDate: '2030-07-01',
  contractEndDate: '2030-12-31',
  contractTargetId: 'target-1',
  reason: '',
  ...overrides,
});

const CONFLICT = { contractId: 'contract-1', contractorName: '테스트광고주', startDate: '2030-06-01', endDate: '2030-07-31' };
const failure = (bookingId, overrides = {}) => ({
  bookingId,
  stopName: `서버 정류장 ${bookingId}`,
  errorCode: 'R0008',
  message: '더미 서버 문구',
  conflicts: [CONFLICT],
  ...overrides,
});
const rejected = (...failures) => ({ approved: false, failures });

const assertMessage = (value, label) => {
  assert.equal(typeof value, 'string', label);
  assert.notEqual(value.trim(), '', label);
};
/** 그 칸에만 비어 있지 않은 문구가 있다. */
const assertOnlyError = (errors, field, label) => {
  assert.deepEqual(Object.keys(errors), [field], label);
  assertMessage(errors[field], label);
};

// ─── 시작일 처음 값 ──────────────────────────────────────────────────────────

test('희망 시작일이 오늘 뒤면 희망 시작일로 채운다', () => {
  assert.equal(defaultContractStartDate(desired('2030-07-01'), TODAY), '2030-07-01');
  assert.equal(defaultContractStartDate(desired('2030-06-16'), TODAY), '2030-06-16');
});

test('희망 시작일이 오늘이거나 지났으면 오늘로 채운다', () => {
  assert.equal(defaultContractStartDate(desired(TODAY), TODAY), TODAY);
  assert.equal(defaultContractStartDate(desired('2030-06-14'), TODAY), TODAY);
  assert.equal(defaultContractStartDate(desired('2029-12-31'), TODAY), TODAY);
});

test('여러 건이면 값이 모두 같을 때만 채운다', () => {
  assert.equal(defaultContractStartDate(desired('2030-07-01', '2030-07-01', '2030-07-01'), TODAY), '2030-07-01');
  assert.equal(defaultContractStartDate(desired('2030-07-01', '2030-07-02'), TODAY), '');
  assert.equal(defaultContractStartDate(desired('2030-07-01', '2030-06-10'), TODAY), '');
});

test('여러 건의 희망 시작일이 모두 지났으면 모두 오늘이 되어 오늘로 채운다', () => {
  assert.equal(defaultContractStartDate(desired('2030-06-10', '2030-06-14', TODAY), TODAY), TODAY);
});

test('부킹이 없으면 비운다', () => {
  assert.equal(defaultContractStartDate([], TODAY), '');
});

// ─── 검사 ────────────────────────────────────────────────────────────────────

test('승인: 날짜와 대상이 맞으면 오류가 없다', () => {
  assert.deepEqual(validateApprovalForm('APPROVE', form(), TODAY), {});
  // 희망 시작일과 달라도 된다.
  assert.deepEqual(validateApprovalForm('APPROVE', form({ contractStartDate: '2030-08-01' }), TODAY), {});
});

test('승인: 시작일은 오늘부터다. 어제는 오류다', () => {
  assert.deepEqual(validateApprovalForm('APPROVE', form({ contractStartDate: TODAY }), TODAY), {});
  assertOnlyError(validateApprovalForm('APPROVE', form({ contractStartDate: '2030-06-14' }), TODAY), 'contractStartDate');
});

test('종료일은 시작일과 같은 날부터다. 하루 앞이면 오류다', () => {
  for (const mode of ['APPROVE', 'UPDATE']) {
    const start = '2030-07-01';
    assert.deepEqual(validateApprovalForm(mode, form({ contractStartDate: start, contractEndDate: start }), TODAY), {}, mode);
    assert.deepEqual(validateApprovalForm(mode, form({ contractStartDate: start, contractEndDate: '2030-07-02' }), TODAY), {}, mode);
    assertOnlyError(
      validateApprovalForm(mode, form({ contractStartDate: start, contractEndDate: '2030-06-30' }), TODAY),
      'contractEndDate',
      mode,
    );
  }
});

test('날짜가 비었거나 달력에 없으면 그 칸에 오류를 단다', () => {
  for (const mode of ['APPROVE', 'UPDATE']) {
    for (const value of ['', '2030-02-30', '2030-13-01', 'abc']) {
      assertOnlyError(validateApprovalForm(mode, form({ contractEndDate: value }), TODAY), 'contractEndDate', `${mode} 종료일 ${value}`);
      const errors = validateApprovalForm(mode, form({ contractStartDate: value }), TODAY);
      assertMessage(errors.contractStartDate, `${mode} 시작일 ${value}`);
      // 시작일이 날짜가 아니면 종료일은 날짜인지만 본다.
      assert.equal(errors.contractEndDate, undefined, `${mode} 시작일 ${value}`);
    }
  }
});

test('계약 대상을 고르지 않으면 오류다', () => {
  for (const mode of ['APPROVE', 'UPDATE']) {
    for (const contractTargetId of ['', '   ']) {
      assertOnlyError(validateApprovalForm(mode, form({ contractTargetId }), TODAY), 'contractTargetId', mode);
    }
  }
});

test('승인 사유는 비워도 되고 앞뒤 공백을 뺀 500자까지다', () => {
  for (const reason of ['', '   ', '가'.repeat(500), `  ${'가'.repeat(500)}\n`]) {
    assert.deepEqual(validateApprovalForm('APPROVE', form({ reason }), TODAY), {}, `${reason.length}자`);
  }
  assertOnlyError(validateApprovalForm('APPROVE', form({ reason: '가'.repeat(501) }), TODAY), 'reason');
});

test('수정: 시작일이 지났어도 되고 사유는 보지 않는다', () => {
  assert.deepEqual(validateApprovalForm('UPDATE', form({ contractStartDate: '2030-01-01', contractEndDate: '2030-01-31' }), TODAY), {});
  assert.deepEqual(validateApprovalForm('UPDATE', form({ reason: '가'.repeat(501) }), TODAY), {});
});

test('여러 칸이 틀리면 칸마다 오류를 단다', () => {
  const errors = validateApprovalForm('APPROVE', form({ contractStartDate: '2030-06-14', contractTargetId: '' }), TODAY);
  assert.deepEqual(Object.keys(errors).sort(), ['contractStartDate', 'contractTargetId']);
});

// ─── 요청 본문 ───────────────────────────────────────────────────────────────

test('승인 요청: 부킹 순서를 지키고 날짜와 대상은 받은 그대로 넣는다', () => {
  const bookings = [booking('b3'), booking('b1'), booking('b2')];
  assert.deepEqual(toApprovalRequest(bookings, form({ reason: '  테스트 사유 \n' })), {
    bookingIds: ['b3', 'b1', 'b2'],
    contractStartDate: '2030-07-01',
    contractEndDate: '2030-12-31',
    contractTargetId: 'target-1',
    reason: '테스트 사유',
  });
});

test('승인 요청: 사유가 비었거나 공백뿐이면 사유 칸을 만들지 않는다', () => {
  for (const reason of ['', '  \n ']) {
    const request = toApprovalRequest([booking('b1')], form({ reason }));
    assert.equal(Object.hasOwn(request, 'reason'), false, JSON.stringify(reason));
    assert.deepEqual(request.bookingIds, ['b1']);
  }
});

test('수정 요청: 사유 칸은 늘 없다', () => {
  assert.deepEqual(toApprovalUpdateRequest([booking('b2'), booking('b1')], form({ reason: '테스트 사유' })), {
    bookingIds: ['b2', 'b1'],
    contractStartDate: '2030-07-01',
    contractEndDate: '2030-12-31',
    contractTargetId: 'target-1',
  });
});

test('요청을 만들어도 받은 값은 바뀌지 않는다', () => {
  const bookings = Object.freeze([Object.freeze(booking('b1'))]);
  const values = Object.freeze(form({ reason: ' 테스트 ' }));
  toApprovalRequest(bookings, values);
  toApprovalUpdateRequest(bookings, values);
  assert.equal(values.reason, ' 테스트 ');
});

// ─── 걸린 정류장 모두 빼기 ───────────────────────────────────────────────────

test('걸린 부킹을 모두 빼고 남은 것은 순서를 지킨다', () => {
  const items = ['b1', 'b2', 'b3', 'b4'].map((id) => booking(id));
  const next = selectionWithoutFailures(selectionOf(...items), rejected(failure('b3'), failure('b1', { errorCode: 'A0063', conflicts: [] })));
  assert.deepEqual([...next], [['b2', items[1]], ['b4', items[3]]]);
});

test('선택에 없는 부킹이 걸렸으면 무시한다', () => {
  const items = ['b1', 'b2'].map((id) => booking(id));
  assert.deepEqual([...selectionWithoutFailures(selectionOf(...items), rejected(failure('other')))], [['b1', items[0]], ['b2', items[1]]]);
});

test('걸린 것이 없으면 선택이 그대로이고, 모두 걸렸으면 빈 선택이다', () => {
  const items = ['b1', 'b2'].map((id) => booking(id));
  assert.deepEqual([...selectionWithoutFailures(selectionOf(...items), { approved: true, failures: [] })], [['b1', items[0]], ['b2', items[1]]]);
  assert.equal(selectionWithoutFailures(selectionOf(...items), rejected(failure('b1'), failure('b2'))).size, 0);
});

test('걸린 것을 빼도 받은 선택은 바뀌지 않는다', () => {
  const items = ['b1', 'b2'].map((id) => booking(id));
  const selection = selectionOf(...items);
  selectionWithoutFailures(selection, rejected(failure('b1')));
  assert.deepEqual([...selection.keys()], ['b1', 'b2']);
});

// ─── 걸린 부킹 보여 주기 ─────────────────────────────────────────────────────

test('걸린 부킹을 응답 순서대로 정류장, 이유, 겹친 계약과 함께 보여 준다', () => {
  const second = { ...CONFLICT, contractId: 'contract-2', contractorName: '테스트계약', startDate: '2030-09-01', endDate: '2031-02-28' };
  const rows = approvalFailureRows(
    [booking('b1'), booking('b2')],
    rejected(failure('b2', { conflicts: [CONFLICT, second] }), failure('b1', { errorCode: 'A0057', message: '더미 서버 문구 2', conflicts: [] })),
  );
  assert.deepEqual(rows, [
    { bookingId: 'b2', stopName: '서버 정류장 b2', message: '더미 서버 문구', conflicts: [CONFLICT, second] },
    { bookingId: 'b1', stopName: '서버 정류장 b1', message: '더미 서버 문구 2', conflicts: [] },
  ]);
});

test('응답에 정류장 이름이 없으면 보낸 부킹의 이름, 그것도 없으면 부킹 ID를 쓴다', () => {
  const rows = approvalFailureRows(
    [booking('b1')],
    rejected(failure('b1', { stopName: undefined, errorCode: 'R0017' }), failure('unknown', { stopName: undefined, errorCode: 'R0017' })),
  );
  assert.deepEqual(rows.map((row) => row.stopName), ['테스트 정류장 b1', 'unknown']);
});

test('회원 예약용 서버 문구는 부킹용 문구로 바꾸고, 문구가 없어도 이유 자리가 비지 않는다', () => {
  const serverMessage = '회원 예약용 더미 문구';
  const [changed] = approvalFailureRows([booking('b1')], rejected(failure('b1', { errorCode: 'R0006', message: serverMessage, conflicts: [] })));
  assertMessage(changed.message);
  assert.notEqual(changed.message, serverMessage);
  const [empty] = approvalFailureRows([booking('b1')], rejected(failure('b1', { message: '' })));
  assertMessage(empty.message);
});

test('걸린 것이 없으면 줄이 없다', () => {
  assert.deepEqual(approvalFailureRows([booking('b1')], { approved: true, approvalGroupId: 'approval-1', failures: [] }), []);
});

// ─── 요청 전체 거절을 칸에 잇기 ──────────────────────────────────────────────

const serverError = (status, code, message) => ({ response: { status, data: { code, message } } });

test('계약 대상이 없거나 사용 중지면 대상 칸에 서버 문구를 단다', () => {
  assert.deepEqual(approvalFieldError(serverError(404, 'R0018', '더미 서버 문구 1')), {
    field: 'contractTargetId',
    message: '더미 서버 문구 1',
  });
  assert.deepEqual(approvalFieldError(serverError(409, 'R0019', '더미 서버 문구 2')), {
    field: 'contractTargetId',
    message: '더미 서버 문구 2',
  });
});

test('서버 문구가 비었으면 대상 칸에 기본 문구를 단다', () => {
  for (const code of ['R0018', 'R0019']) {
    const result = approvalFieldError(serverError(409, code, ''));
    assert.equal(result.field, 'contractTargetId', code);
    assertMessage(result.message, code);
  }
});

test('회사 섞임과 다른 오류는 칸에 달지 않는다', () => {
  for (const error of [
    serverError(400, 'R0021', '더미 서버 문구'),
    serverError(400, '00400', '더미 서버 문구'),
    serverError(409, 'R0006', '더미 서버 문구'),
    new Error('Network Error'),
    { response: { status: 502 } },
    null,
    undefined,
  ]) {
    assert.equal(approvalFieldError(error), null, JSON.stringify(error));
  }
});
