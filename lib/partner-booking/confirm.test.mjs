import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CONFIRM_NOTE_FIELDS,
  CONFIRM_NOTE_MAX_LENGTH,
  confirmFailureRows,
  confirmNotesFormValues,
  confirmTargetKeyword,
  contractLastDay,
  defaultConfirmEndDate,
  defaultConfirmStartDate,
  fillConfirmItems,
  initialConfirmForm,
  initialConfirmUpdateForm,
  toConfirmNotesRequest,
  toConfirmRequest,
  toConfirmUpdateRequest,
  validateConfirmForm,
  validateConfirmNotes,
} from './confirm.ts';

// 설계 변경 2(확정 단계) 3·8·9장: 확정 드로어, 확정 정보 수정, 글자 칸 수정.
// 설계 변경 1의 승인 드로어 테스트(approval.test.mjs)를 옮기고 바뀐 규칙으로 고쳤다. 이름, 날짜, 금액은 모두 지어낸 값이다.

const booking = (bookingId, overrides = {}) => ({
  bookingId,
  bookingGroupId: 'group-1',
  stopId: `stop-${bookingId}`,
  stopName: `테스트 정류장 ${bookingId}`,
  status: 'APPROVED',
  desiredStartDate: '2030-07-01',
  advertiserName: '테스트병원',
  contractMonths: 6,
  requesterName: '테스트직원',
  createdAt: '2030-06-01T10:00:00+09:00',
  agencyId: 'agency-1',
  agencyName: '테스트파트너',
  requesterId: 'member-1',
  standardStopId: '900000001',
  ...overrides,
});

const NO_NOTES = { creativeNote: '', reportNote: '', replacementNote: '', note: '' };
const formItem = (bookingId, overrides = {}) => ({
  bookingId,
  unitPrice: '',
  unitPriceEdited: false,
  regionName: '',
  regionEdited: false,
  ...NO_NOTES,
  ...overrides,
});
const form = (overrides = {}) => ({
  bookingDate: '2030-06-20',
  contractStartDate: '2030-07-01',
  contractEndDate: '2030-12-31',
  paymentType: 'MONTHLY',
  contractTargetId: 'target-1',
  items: [formItem('b1'), formItem('b2')],
  ...overrides,
});

const assertMessage = (value, label) => {
  assert.equal(typeof value, 'string', label);
  assert.notEqual(value.trim(), '', label);
};
/** 그 칸에만 비어 있지 않은 문구가 있다. */
const assertOnlyError = (errors, field, label) => {
  assert.deepEqual(Object.keys(errors), [field], label);
  assertMessage(errors[field], label);
};
/** 그 부킹의 그 칸에만 오류가 있다. */
const assertOnlyItemError = (errors, bookingId, field, label) => {
  assert.deepEqual(Object.keys(errors), ['items'], label);
  assert.deepEqual(Object.keys(errors.items), [bookingId], label);
  assert.deepEqual(Object.keys(errors.items[bookingId]), [field], label);
  assertMessage(errors.items[bookingId][field], label);
};

// ─── 개월 수로 정한 마지막 날 ────────────────────────────────────────────────

test('기간의 마지막 날은 시작일에 개월 수를 더한 날의 전날이다', () => {
  assert.equal(contractLastDay('2030-07-01', 1), '2030-07-31');
  assert.equal(contractLastDay('2030-07-01', 6), '2030-12-31');
  assert.equal(contractLastDay('2030-12-15', 1), '2031-01-14');
  assert.equal(contractLastDay('2030-07-01', 60), '2035-06-30');
});

test('더한 달에 그 날이 없으면 그 달 말일이 기간의 끝이라 그 전날이 마지막 날이다', () => {
  // 1월 31일에 1개월이면 2월 28일 0시까지다(설계 변경 2 9장).
  assert.equal(contractLastDay('2030-01-31', 1), '2030-02-27');
  assert.equal(contractLastDay('2032-01-31', 1), '2032-02-28');
  assert.equal(contractLastDay('2030-03-31', 1), '2030-04-29');
  assert.equal(contractLastDay('2030-08-31', 6), '2031-02-27');
});

test('시작일이 날짜가 아니거나 개월 수가 1 이상의 정수가 아니면 비운다', () => {
  for (const startDate of ['', '2030-02-30', '2030-7-1', '날짜 아님']) assert.equal(contractLastDay(startDate, 6), '', startDate);
  for (const months of [0, -1, 1.5, Number.NaN]) assert.equal(contractLastDay('2030-07-01', months), '', String(months));
});

// ─── 시작일·종료일·대상 검색어의 처음 값 ─────────────────────────────────────

const desired = (...dates) => dates.map((desiredStartDate) => ({ desiredStartDate }));

test('시작일은 희망 시작일로 채운다', () => {
  assert.equal(defaultConfirmStartDate(desired('2030-07-01')), '2030-07-01');
  assert.equal(defaultConfirmStartDate(desired('2030-06-16')), '2030-06-16');
});

test('희망 시작일이 지났어도 오늘로 바꾸지 않고 희망 시작일로 채운다(확정은 지난 시작일을 받는다)', () => {
  assert.equal(defaultConfirmStartDate(desired('2020-01-01')), '2020-01-01');
});

test('여러 건이면 희망 시작일이 모두 같을 때만 채운다', () => {
  assert.equal(defaultConfirmStartDate(desired('2030-07-01', '2030-07-01', '2030-07-01')), '2030-07-01');
  assert.equal(defaultConfirmStartDate(desired('2030-07-01', '2030-07-02')), '');
  assert.equal(defaultConfirmStartDate(desired('2030-07-01', '2030-06-10')), '');
});

test('여러 건의 희망 시작일이 모두 지났어도 서로 다르면 비운다', () => {
  assert.equal(defaultConfirmStartDate(desired('2020-06-10', '2020-06-14')), '');
});

test('부킹이 없으면 시작일을 비운다', () => {
  assert.equal(defaultConfirmStartDate([]), '');
});

const months = (...values) => values.map((contractMonths) => (contractMonths === undefined ? {} : { contractMonths }));

test('종료일은 개월 수가 모두 같으면 시작일로 계산한 마지막 날로 채운다', () => {
  assert.equal(defaultConfirmEndDate('2030-07-01', months(6)), '2030-12-31');
  assert.equal(defaultConfirmEndDate('2030-07-01', months(12, 12, 12)), '2031-06-30');
  assert.equal(defaultConfirmEndDate('2030-01-31', months(1)), '2030-02-27');
});

test('개월 수가 다르거나 없는 부킹이 있거나 부킹이 없거나 시작일이 날짜가 아니면 종료일을 비운다', () => {
  assert.equal(defaultConfirmEndDate('2030-07-01', months(6, 12)), '');
  assert.equal(defaultConfirmEndDate('2030-07-01', months(6, undefined)), '');
  assert.equal(defaultConfirmEndDate('2030-07-01', months(undefined)), '');
  assert.equal(defaultConfirmEndDate('2030-07-01', []), '');
  assert.equal(defaultConfirmEndDate('', months(6)), '');
  assert.equal(defaultConfirmEndDate('2030-02-30', months(6)), '');
});

const named = (...names) => names.map((advertiserName) => ({ advertiserName }));

test('계약 대상 검색어는 신청한 병원명이 모두 같으면 그 이름이다(앞뒤 공백은 빼고 견준다)', () => {
  assert.equal(confirmTargetKeyword(named('테스트병원')), '테스트병원');
  assert.equal(confirmTargetKeyword(named('테스트병원', ' 테스트병원 ', '테스트병원\n')), '테스트병원');
});

test('병원명이 다르거나 부킹이 없으면 검색어를 비운다', () => {
  assert.equal(confirmTargetKeyword(named('테스트병원', '테스트의원')), '');
  assert.equal(confirmTargetKeyword(named('테스트병원', '테스트 병원')), '');
  assert.equal(confirmTargetKeyword([]), '');
});

test('확정 드로어의 처음 값: 시작일·종료일을 채우고 나머지와 건별 칸은 비운다', () => {
  const bookings = [booking('b2'), booking('b1')];
  assert.deepEqual(initialConfirmForm(bookings), {
    bookingDate: '',
    contractStartDate: '2030-07-01',
    contractEndDate: '2030-12-31',
    paymentType: '',
    contractTargetId: '',
    items: [formItem('b2'), formItem('b1')],
  });
});

test('확정 드로어의 처음 값: 희망 시작일이 다르면 시작일과 종료일을 비운다', () => {
  const values = initialConfirmForm([booking('b1'), booking('b2', { desiredStartDate: '2030-08-01' })]);
  assert.equal(values.contractStartDate, '');
  assert.equal(values.contractEndDate, '');
});

// ─── 확정 정보 수정의 처음 값 ────────────────────────────────────────────────

const confirmed = (bookingId, overrides = {}, confirmation = {}) =>
  booking(bookingId, {
    status: 'CONFIRMED',
    confirmation: {
      groupId: 'confirm-1',
      contractTargetId: 'target-1',
      contractTargetName: '테스트병원',
      bookingDate: '2030-06-20',
      contractStartDate: '2030-07-01',
      contractEndDate: '2031-01-31',
      paymentType: 'LUMP_SUM',
      grade: 'SA',
      unitPrice: 1000000,
      unitPriceSource: 'GRADE',
      creativeNote: '테스트 시안',
      ...confirmation,
    },
    ...overrides,
  });

test('확정 정보 수정: 모든 부킹의 값이 같으면 그 값으로 채우고 건별 단가와 지역은 지금 값이다', () => {
  const bookings = [confirmed('b1', {}, { regionName: '테스트시 테스트구' }), confirmed('b2', {}, { unitPrice: 2000000, unitPriceSource: 'MANUAL' })];
  assert.deepEqual(initialConfirmUpdateForm(bookings), {
    bookingDate: '2030-06-20',
    contractStartDate: '2030-07-01',
    contractEndDate: '2031-01-31',
    paymentType: 'LUMP_SUM',
    contractTargetId: 'target-1',
    items: [
      formItem('b1', { unitPrice: '1000000', regionName: '테스트시 테스트구' }),
      formItem('b2', { unitPrice: '2000000' }),
    ],
  });
});

test('확정 정보 수정: 부킹마다 값이 다른 칸은 비운다', () => {
  const values = initialConfirmUpdateForm([
    confirmed('b1'),
    confirmed('b2', {}, { bookingDate: '2030-06-21', contractEndDate: '2031-02-28', paymentType: 'MONTHLY', contractTargetId: 'target-2' }),
  ]);
  assert.equal(values.bookingDate, '');
  assert.equal(values.contractStartDate, '2030-07-01');
  assert.equal(values.contractEndDate, '');
  assert.equal(values.paymentType, '');
  assert.equal(values.contractTargetId, '');
});

test('확정 정보 수정: 확정 정보가 없는 부킹이 섞이면 공통 칸을 비우고 그 부킹의 단가와 지역도 비운다', () => {
  const values = initialConfirmUpdateForm([confirmed('b1'), booking('b2', { status: 'CONFIRMED' })]);
  assert.deepEqual(
    { ...values, items: undefined },
    { bookingDate: '', contractStartDate: '', contractEndDate: '', paymentType: '', contractTargetId: '', items: undefined },
  );
  assert.deepEqual(values.items, [formItem('b1', { unitPrice: '1000000' }), formItem('b2')]);
});

// ─── 미리 확인으로 단가와 지역 채우기 ───────────────────────────────────────

const checkedItem = (bookingId, overrides = {}) => ({ bookingId, stopName: `테스트 정류장 ${bookingId}`, ...overrides });

test('고치지 않은 단가와 지역 칸을 미리 확인 응답의 값으로 채운다', () => {
  const items = [formItem('b1'), formItem('b2'), formItem('b3')];
  const response = {
    items: [
      checkedItem('b1', { grade: 'SA', unitPrice: 1000000, unitPriceSource: 'GRADE', regionName: '테스트시 테스트구' }),
      checkedItem('b2', { grade: 'A', unitPrice: 900000, unitPriceSource: 'STOP' }),
      checkedItem('b3', { grade: 'B' }),
    ],
  };
  assert.deepEqual(fillConfirmItems(items, response), [
    formItem('b1', { unitPrice: '1000000', regionName: '테스트시 테스트구' }),
    formItem('b2', { unitPrice: '900000' }),
    formItem('b3'),
  ]);
});

test('사람이 고친 단가와 지역은 덮지 않는다', () => {
  const items = [
    formItem('b1', { unitPrice: '1200000', unitPriceEdited: true }),
    formItem('b2', { regionName: '직접 넣은 지역', regionEdited: true }),
    formItem('b3', { unitPrice: '', unitPriceEdited: true }),
  ];
  const response = {
    items: [
      checkedItem('b1', { unitPrice: 1000000, unitPriceSource: 'GRADE', regionName: '테스트시 테스트구' }),
      checkedItem('b2', { unitPrice: 900000, unitPriceSource: 'STOP', regionName: '테스트시 다른구' }),
      checkedItem('b3', { unitPrice: 800000, unitPriceSource: 'GRADE' }),
    ],
  };
  assert.deepEqual(fillConfirmItems(items, response), [
    formItem('b1', { unitPrice: '1200000', unitPriceEdited: true, regionName: '테스트시 테스트구' }),
    formItem('b2', { unitPrice: '900000', regionName: '직접 넣은 지역', regionEdited: true }),
    formItem('b3', { unitPrice: '', unitPriceEdited: true }),
  ]);
});

test('다시 확인해 단가나 지역이 없어지면 고치지 않은 칸을 비운다', () => {
  const items = [formItem('b1', { unitPrice: '1000000', regionName: '테스트시 테스트구' })];
  assert.deepEqual(fillConfirmItems(items, { items: [checkedItem('b1')] }), [formItem('b1')]);
});

test('응답에 없는 부킹은 그대로 두고 글자 칸과 순서는 바꾸지 않는다', () => {
  const items = [formItem('b2', { note: '테스트 비고' }), formItem('b1', { creativeNote: '테스트 시안' })];
  const next = fillConfirmItems(items, { items: [checkedItem('b1', { unitPrice: 1000000, unitPriceSource: 'GRADE' })] });
  assert.deepEqual(next, [formItem('b2', { note: '테스트 비고' }), formItem('b1', { creativeNote: '테스트 시안', unitPrice: '1000000' })]);
});

test('채워도 받은 목록은 바뀌지 않는다', () => {
  const items = Object.freeze([Object.freeze(formItem('b1'))]);
  const next = fillConfirmItems(items, { items: [checkedItem('b1', { unitPrice: 1000000, unitPriceSource: 'GRADE' })] });
  assert.notEqual(next, items);
  assert.equal(items[0].unitPrice, '');
});

// ─── 검사 ────────────────────────────────────────────────────────────────────

test('확정: 날짜, 납부 방식, 대상이 맞으면 오류가 없다', () => {
  for (const mode of ['CONFIRM', 'UPDATE']) {
    assert.deepEqual(validateConfirmForm(mode, form()), {}, mode);
    assert.deepEqual(validateConfirmForm(mode, form({ paymentType: 'LUMP_SUM' })), {}, mode);
  }
});

test('확정: 시작일은 지난 날이어도 되고 부킹일은 아무 날짜나 된다', () => {
  for (const mode of ['CONFIRM', 'UPDATE']) {
    const past = form({ bookingDate: '2020-01-01', contractStartDate: '2020-01-01', contractEndDate: '2020-01-31' });
    assert.deepEqual(validateConfirmForm(mode, past), {}, mode);
    assert.deepEqual(validateConfirmForm(mode, form({ bookingDate: '2031-12-31' })), {}, mode);
  }
});

test('종료일은 시작일과 같은 날부터다. 하루 앞이면 오류다', () => {
  for (const mode of ['CONFIRM', 'UPDATE']) {
    const start = '2030-07-01';
    assert.deepEqual(validateConfirmForm(mode, form({ contractStartDate: start, contractEndDate: start })), {}, mode);
    assert.deepEqual(validateConfirmForm(mode, form({ contractStartDate: start, contractEndDate: '2030-07-02' })), {}, mode);
    assertOnlyError(validateConfirmForm(mode, form({ contractStartDate: start, contractEndDate: '2030-06-30' })), 'contractEndDate', mode);
  }
});

test('날짜가 비었거나 달력에 없으면 그 칸에 오류를 단다', () => {
  for (const mode of ['CONFIRM', 'UPDATE']) {
    for (const value of ['', '2030-02-30', '2030-13-01', 'abc']) {
      assertOnlyError(validateConfirmForm(mode, form({ bookingDate: value })), 'bookingDate', `${mode} 부킹일 ${value}`);
      assertOnlyError(validateConfirmForm(mode, form({ contractEndDate: value })), 'contractEndDate', `${mode} 종료일 ${value}`);
      const errors = validateConfirmForm(mode, form({ contractStartDate: value }));
      assertMessage(errors.contractStartDate, `${mode} 시작일 ${value}`);
      // 시작일이 날짜가 아니면 종료일은 날짜인지만 본다.
      assert.equal(errors.contractEndDate, undefined, `${mode} 시작일 ${value}`);
    }
  }
});

test('납부 방식은 월납이나 일시납이어야 한다', () => {
  for (const mode of ['CONFIRM', 'UPDATE']) {
    for (const paymentType of ['', 'QUARTERLY', 'monthly']) {
      assertOnlyError(validateConfirmForm(mode, form({ paymentType })), 'paymentType', `${mode} ${paymentType}`);
    }
  }
});

test('계약 대상을 고르지 않으면 오류다', () => {
  for (const mode of ['CONFIRM', 'UPDATE']) {
    for (const contractTargetId of ['', '   ']) {
      assertOnlyError(validateConfirmForm(mode, form({ contractTargetId })), 'contractTargetId', mode);
    }
  }
});

test('사람이 고친 단가는 0보다 큰 정수 원이어야 한다', () => {
  for (const mode of ['CONFIRM', 'UPDATE']) {
    const withPrice = (unitPrice) => form({ items: [formItem('b1'), formItem('b2', { unitPrice, unitPriceEdited: true })] });
    assert.deepEqual(validateConfirmForm(mode, withPrice('1')), {}, mode);
    assert.deepEqual(validateConfirmForm(mode, withPrice(' 1000000 ')), {}, mode);
    for (const unitPrice of ['0', '-1000', '1000.5', 'abc', '1'.repeat(14)]) {
      assertOnlyItemError(validateConfirmForm(mode, withPrice(unitPrice)), 'b2', 'unitPrice', `${mode} ${unitPrice}`);
    }
  }
});

test('고쳤지만 비운 단가(자동 값을 쓴다)와 고치지 않은 단가는 보지 않는다', () => {
  for (const mode of ['CONFIRM', 'UPDATE']) {
    assert.deepEqual(validateConfirmForm(mode, form({ items: [formItem('b1', { unitPrice: '  ', unitPriceEdited: true })] })), {}, mode);
    assert.deepEqual(validateConfirmForm(mode, form({ items: [formItem('b1', { unitPrice: 'abc' })] })), {}, mode);
  }
});

test('확정: 글자 칸은 비워도 되고 앞뒤 공백을 뺀 500자까지다', () => {
  assert.equal(CONFIRM_NOTE_MAX_LENGTH, 500);
  assert.deepEqual([...CONFIRM_NOTE_FIELDS], ['creativeNote', 'reportNote', 'replacementNote', 'note']);
  for (const field of CONFIRM_NOTE_FIELDS) {
    for (const value of ['', '가'.repeat(500), `  ${'가'.repeat(500)}\n`]) {
      assert.deepEqual(validateConfirmForm('CONFIRM', form({ items: [formItem('b1', { [field]: value })] })), {}, `${field} ${value.length}`);
    }
    assertOnlyItemError(validateConfirmForm('CONFIRM', form({ items: [formItem('b1', { [field]: '가'.repeat(501) })] })), 'b1', field, field);
  }
});

test('수정: 글자 칸은 보내지 않으므로 보지 않는다', () => {
  for (const field of CONFIRM_NOTE_FIELDS) {
    assert.deepEqual(validateConfirmForm('UPDATE', form({ items: [formItem('b1', { [field]: '가'.repeat(501) })] })), {}, field);
  }
});

test('지역은 보지 않는다', () => {
  const values = form({ items: [formItem('b1', { regionName: '가'.repeat(501), regionEdited: true })] });
  assert.deepEqual(validateConfirmForm('CONFIRM', values), {});
});

test('여러 칸이 틀리면 칸마다, 틀린 부킹마다 오류를 단다', () => {
  const errors = validateConfirmForm(
    'CONFIRM',
    form({
      bookingDate: '',
      contractTargetId: '',
      items: [
        formItem('b1', { unitPrice: '0', unitPriceEdited: true, note: '가'.repeat(501) }),
        formItem('b2'),
        formItem('b3', { reportNote: '가'.repeat(501) }),
      ],
    }),
  );
  assert.deepEqual(Object.keys(errors).sort(), ['bookingDate', 'contractTargetId', 'items']);
  assert.deepEqual(Object.keys(errors.items).sort(), ['b1', 'b3']);
  assert.deepEqual(Object.keys(errors.items.b1).sort(), ['note', 'unitPrice']);
  assert.deepEqual(Object.keys(errors.items.b3), ['reportNote']);
});

// ─── 요청 본문 ───────────────────────────────────────────────────────────────

test('확정 요청: 부킹 순서를 지키고 날짜·납부 방식·대상은 받은 그대로, 건마다 칸 하나다', () => {
  assert.deepEqual(toConfirmRequest(form({ items: [formItem('b3'), formItem('b1'), formItem('b2')] })), {
    bookingIds: ['b3', 'b1', 'b2'],
    contractTargetId: 'target-1',
    bookingDate: '2030-06-20',
    contractStartDate: '2030-07-01',
    contractEndDate: '2030-12-31',
    paymentType: 'MONTHLY',
    items: [{ bookingId: 'b3' }, { bookingId: 'b1' }, { bookingId: 'b2' }],
  });
});

test('확정 요청: 사람이 바꾼 단가만 숫자로 보내고, 채워 둔 자동 단가는 보내지 않는다', () => {
  const request = toConfirmRequest(
    form({
      items: [
        formItem('b1', { unitPrice: '1000000' }),
        formItem('b2', { unitPrice: ' 1200000 ', unitPriceEdited: true }),
        formItem('b3', { unitPrice: '', unitPriceEdited: true }),
      ],
    }),
  );
  assert.deepEqual(request.items, [{ bookingId: 'b1' }, { bookingId: 'b2', unitPrice: 1200000 }, { bookingId: 'b3' }]);
});

test('확정 요청: 사람이 넣은 지역만 앞뒤 공백을 빼고 보낸다', () => {
  const request = toConfirmRequest(
    form({
      items: [
        formItem('b1', { regionName: '테스트시 테스트구' }),
        formItem('b2', { regionName: ' 직접 넣은 지역 ', regionEdited: true }),
        formItem('b3', { regionName: '   ', regionEdited: true }),
      ],
    }),
  );
  assert.deepEqual(request.items, [{ bookingId: 'b1' }, { bookingId: 'b2', regionName: '직접 넣은 지역' }, { bookingId: 'b3' }]);
});

test('확정 요청: 글자 칸은 앞뒤 공백을 빼고, 비었거나 공백뿐이면 칸을 만들지 않는다', () => {
  const request = toConfirmRequest(
    form({
      items: [
        formItem('b1', { creativeNote: ' 테스트 시안 ', reportNote: '  ', replacementNote: '테스트 교체', note: '첫 줄\n둘째 줄\n' }),
        formItem('b2', { note: '\n' }),
      ],
    }),
  );
  assert.deepEqual(request.items, [
    { bookingId: 'b1', creativeNote: '테스트 시안', replacementNote: '테스트 교체', note: '첫 줄\n둘째 줄' },
    { bookingId: 'b2' },
  ]);
});

test('확정 정보 수정 요청: 글자 칸은 늘 없고 사람이 바꾼 단가와 지역만 보낸다', () => {
  const values = form({
    paymentType: 'LUMP_SUM',
    items: [
      formItem('b2', { unitPrice: '1000000', creativeNote: '테스트 시안', note: '테스트 비고' }),
      formItem('b1', { unitPrice: '900000', unitPriceEdited: true, regionName: '직접 넣은 지역', regionEdited: true, reportNote: '테스트' }),
    ],
  });
  assert.deepEqual(toConfirmUpdateRequest(values), {
    bookingIds: ['b2', 'b1'],
    contractTargetId: 'target-1',
    bookingDate: '2030-06-20',
    contractStartDate: '2030-07-01',
    contractEndDate: '2030-12-31',
    paymentType: 'LUMP_SUM',
    items: [{ bookingId: 'b2' }, { bookingId: 'b1', unitPrice: 900000, regionName: '직접 넣은 지역' }],
  });
});

test('납부 방식이 비었거나 바꾼 단가가 0보다 큰 정수가 아니면 요청을 만들지 않고 던진다', () => {
  for (const toRequest of [toConfirmRequest, toConfirmUpdateRequest]) {
    // 올바른 값은 통과해야 한다. 늘 던지는 함수가 이 테스트를 통과하지 못하게 한다.
    assert.equal(toRequest(form({ items: [formItem('b1', { unitPrice: '1', unitPriceEdited: true })] })).items[0].unitPrice, 1, toRequest.name);
    assert.throws(() => toRequest(form({ paymentType: '' })), toRequest.name);
    for (const unitPrice of ['0', 'abc', '1000.5']) {
      assert.throws(() => toRequest(form({ items: [formItem('b1', { unitPrice, unitPriceEdited: true })] })), `${toRequest.name} ${unitPrice}`);
    }
  }
});

test('요청을 만들어도 받은 값은 바뀌지 않는다', () => {
  const values = Object.freeze(
    form({ items: Object.freeze([Object.freeze(formItem('b1', { unitPrice: ' 1000 ', unitPriceEdited: true, note: ' 테스트 ' }))]) }),
  );
  toConfirmRequest(values);
  toConfirmUpdateRequest(values);
  assert.equal(values.items[0].unitPrice, ' 1000 ');
  assert.equal(values.items[0].note, ' 테스트 ');
});

// ─── 걸린 부킹 보여 주기(설계 변경 1의 approvalFailureRows를 옮김) ──────────

const CONFLICT = { contractId: 'contract-1', contractorName: '테스트광고주', startDate: '2030-06-01', endDate: '2030-07-31' };
const failure = (bookingId, overrides = {}) => ({
  bookingId,
  stopName: `서버 정류장 ${bookingId}`,
  errorCode: 'R0008',
  message: '더미 서버 문구',
  conflicts: [CONFLICT],
  ...overrides,
});
const rejected = (...failures) => ({ confirmed: false, items: [], failures });

test('걸린 부킹을 응답 순서대로 정류장, 이유, 겹친 계약과 함께 보여 준다', () => {
  const second = { ...CONFLICT, contractId: 'contract-2', contractorName: '테스트계약', startDate: '2030-09-01', endDate: '2031-02-28' };
  const rows = confirmFailureRows(
    [booking('b1'), booking('b2')],
    rejected(
      failure('b2', { conflicts: [CONFLICT, second] }),
      failure('b1', { errorCode: 'R0020', message: '더미 서버 문구 2', conflicts: [] }),
    ),
  );
  assert.deepEqual(rows, [
    { bookingId: 'b2', stopName: '서버 정류장 b2', message: '더미 서버 문구', conflicts: [CONFLICT, second] },
    { bookingId: 'b1', stopName: '서버 정류장 b1', message: '더미 서버 문구 2', conflicts: [] },
  ]);
});

test('응답에 정류장 이름이 없으면 보낸 부킹의 이름, 그것도 없으면 부킹 ID를 쓴다', () => {
  const rows = confirmFailureRows(
    [booking('b1')],
    rejected(failure('b1', { stopName: undefined, errorCode: 'R0017' }), failure('unknown', { stopName: undefined, errorCode: 'R0017' })),
  );
  assert.deepEqual(rows.map((row) => row.stopName), ['테스트 정류장 b1', 'unknown']);
});

test('회원 예약용 서버 문구는 부킹용 문구로 바꾸고, 문구가 없어도 이유 자리가 비지 않는다', () => {
  const serverMessage = '회원 예약용 더미 문구';
  const [changed] = confirmFailureRows([booking('b1')], rejected(failure('b1', { errorCode: 'R0006', message: serverMessage, conflicts: [] })));
  assertMessage(changed.message);
  assert.notEqual(changed.message, serverMessage);
  for (const errorCode of ['R0008', 'R0015', 'R0020', 'A0063', 'NEW_CODE']) {
    const [empty] = confirmFailureRows([booking('b1')], rejected(failure('b1', { errorCode, message: '' })));
    assertMessage(empty.message, errorCode);
  }
});

test('걸린 것이 없으면 줄이 없다', () => {
  assert.deepEqual(confirmFailureRows([booking('b1')], { confirmed: true, confirmGroupId: 'confirm-1', items: [], failures: [] }), []);
});

// ─── 글자 칸 수정 ────────────────────────────────────────────────────────────

test('글자 칸 수정의 처음 값은 확정 정보의 값이고 없는 칸은 비운다', () => {
  assert.deepEqual(confirmNotesFormValues({ creativeNote: '테스트 시안', note: '테스트 비고' }), {
    creativeNote: '테스트 시안',
    reportNote: '',
    replacementNote: '',
    note: '테스트 비고',
  });
  assert.deepEqual(confirmNotesFormValues(undefined), NO_NOTES);
});

test('글자 칸은 비워도 되고 앞뒤 공백을 뺀 500자까지다', () => {
  assert.deepEqual(validateConfirmNotes(NO_NOTES), {});
  for (const field of CONFIRM_NOTE_FIELDS) {
    assert.deepEqual(validateConfirmNotes({ ...NO_NOTES, [field]: `  ${'가'.repeat(500)} ` }), {}, field);
    assertOnlyError(validateConfirmNotes({ ...NO_NOTES, [field]: '가'.repeat(501) }), field, field);
  }
});

test('글자 칸 수정 요청: 앞뒤 공백을 빼고, 비운 칸은 만들지 않는다(서버가 비운다)', () => {
  assert.deepEqual(
    toConfirmNotesRequest({ creativeNote: ' 테스트 시안 ', reportNote: '', replacementNote: '  ', note: '첫 줄\n둘째 줄\n' }),
    { creativeNote: '테스트 시안', note: '첫 줄\n둘째 줄' },
  );
  assert.deepEqual(toConfirmNotesRequest(NO_NOTES), {});
});
