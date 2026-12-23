import assert from 'node:assert/strict';
import test from 'node:test';
import {
  confirmEndDateAfterStartChange,
  confirmGroupIdsOf,
  confirmNotesErrorMessage,
  confirmRegionHint,
  confirmRegionView,
  confirmUpdateTargets,
  currentUnitPrices,
  isBaseUnitPrice,
  isComputedConfirmEndDate,
  nextAutoUnitPrices,
  shownUnitPrices,
  unitPriceMismatches,
  withoutBaseUnitPrices,
} from './confirm.ts';

// 3차 프런트 리뷰: 시작일을 바꾸면 고치지 않은 종료일을 다시 계산, 확인 단계의 지역은 저장될 값, 기준 단가와 같은 단가는 보내지 않기,
// 저장된 단가가 확인 화면과 다르면 알리기, 글자 칸 수정의 R0006 문구, 목록에서 확정 정보 수정을 열기 전에 다시 읽기. 지어낸 값만 쓴다.

const months = (...values) => values.map((contractMonths) => (contractMonths === undefined ? {} : { contractMonths }));

// ─── 1. 시작일을 바꿀 때의 종료일 ────────────────────────────────────────────

test('계산해 채운 종료일은 시작일을 바꾸면 새 시작일로 다시 계산한다', () => {
  const previous = { contractStartDate: '2030-07-01', contractEndDate: '2030-12-31' };
  assert.equal(confirmEndDateAfterStartChange(previous, '2030-08-01', months(6)), '2031-01-31');
  assert.equal(confirmEndDateAfterStartChange(previous, '2030-01-31', months(6)), '2030-07-30');
  assert.equal(confirmEndDateAfterStartChange(previous, '2030-07-01', months(6)), '2030-12-31');
});

test('비어 있던 종료일도 새 시작일로 계산해 채운다', () => {
  assert.equal(confirmEndDateAfterStartChange({ contractStartDate: '', contractEndDate: '' }, '2030-07-01', months(12, 12)), '2031-06-30');
});

test('사람이 고친 종료일은 시작일을 바꿔도 그대로 둔다', () => {
  const previous = { contractStartDate: '2030-07-01', contractEndDate: '2031-01-31' };
  assert.equal(confirmEndDateAfterStartChange(previous, '2030-08-01', months(6)), '2031-01-31');
  assert.equal(confirmEndDateAfterStartChange(previous, '', months(6)), '2031-01-31');
});

test('개월 수가 서로 다르거나 없으면 계산하지 않는다(고치지 않은 종료일은 비운다)', () => {
  const previous = { contractStartDate: '2030-07-01', contractEndDate: '' };
  assert.equal(confirmEndDateAfterStartChange(previous, '2030-08-01', months(6, 12)), '');
  assert.equal(confirmEndDateAfterStartChange(previous, '2030-08-01', months(undefined)), '');
  assert.equal(confirmEndDateAfterStartChange(previous, '2030-08-01', []), '');
  // 계산한 값이 아닌 종료일은 개월 수와 상관없이 그대로다.
  assert.equal(
    confirmEndDateAfterStartChange({ contractStartDate: '2030-07-01', contractEndDate: '2030-09-30' }, '2030-08-01', months(6, 12)),
    '2030-09-30',
  );
});

test('새 시작일이 날짜가 아니면 고치지 않은 종료일을 비운다', () => {
  const previous = { contractStartDate: '2030-07-01', contractEndDate: '2030-12-31' };
  assert.equal(confirmEndDateAfterStartChange(previous, '', months(6)), '');
  assert.equal(confirmEndDateAfterStartChange(previous, '2030-02-30', months(6)), '');
});

test('"계약 개월 수로 계산해 채웠습니다"는 종료일이 지금 시작일로 계산한 값일 때만이다', () => {
  assert.equal(isComputedConfirmEndDate({ contractStartDate: '2030-07-01', contractEndDate: '2030-12-31' }, months(6)), true);
  assert.equal(isComputedConfirmEndDate({ contractStartDate: '2030-08-01', contractEndDate: '2030-12-31' }, months(6)), false, '시작일만 바뀜');
  assert.equal(isComputedConfirmEndDate({ contractStartDate: '2030-07-01', contractEndDate: '2031-01-31' }, months(6)), false, '사람이 고침');
  assert.equal(isComputedConfirmEndDate({ contractStartDate: '2030-07-01', contractEndDate: '' }, months(6)), false, '비었음');
  assert.equal(isComputedConfirmEndDate({ contractStartDate: '2030-07-01', contractEndDate: '2030-12-31' }, months(6, 12)), false, '개월 수 다름');
  assert.equal(isComputedConfirmEndDate({ contractStartDate: '', contractEndDate: '2030-12-31' }, months(6)), false, '시작일 없음');
});

// ─── 2. 지역 ─────────────────────────────────────────────────────────────────

const region = (regionName, regionEdited = regionName.trim() !== '') => ({ regionName, regionEdited });

test('확정: 확인 단계에는 미리 확인이 준 지역(저장될 값)을 보인다', () => {
  assert.deepEqual(confirmRegionView('CONFIRM', region(''), '테스트시 가구'), { regionName: '테스트시 가구' });
  assert.deepEqual(confirmRegionView('CONFIRM', region('테스트시 가구'), '테스트시 가구'), { regionName: '테스트시 가구' });
  assert.deepEqual(confirmRegionView('CONFIRM', region(' 테스트시 가구 '), '테스트시 가구'), { regionName: '테스트시 가구' });
  assert.deepEqual(confirmRegionView('CONFIRM', region(''), undefined), {});
});

test('확정: 넣은 지역이 저장될 지역과 다르면 정류장 지역을 쓴다고 알린다', () => {
  const view = confirmRegionView('CONFIRM', region('직접 넣은 지역'), '테스트시 가구');
  assert.equal(view.regionName, '테스트시 가구');
  assert.ok(view.notice?.includes('정류장 지역을 씁니다'), view.notice);
  // 고치지 않은 칸(자동으로 채운 값)은 알리지 않는다.
  assert.deepEqual(confirmRegionView('CONFIRM', { regionName: '앞서 채운 지역', regionEdited: false }, '테스트시 가구'), {
    regionName: '테스트시 가구',
  });
  // 저장될 지역을 모르면 알리지 않는다.
  assert.deepEqual(confirmRegionView('CONFIRM', region('직접 넣은 지역'), undefined), {});
});

test('수정: 넣은 지역이 지금 지역을 덮으므로 넣은 값을 보이고 알리지 않는다', () => {
  assert.deepEqual(confirmRegionView('UPDATE', region(' 직접 넣은 지역 '), '테스트시 가구'), { regionName: '직접 넣은 지역' });
  assert.deepEqual(confirmRegionView('UPDATE', region(''), '테스트시 가구'), { regionName: '테스트시 가구' });
  assert.deepEqual(confirmRegionView('UPDATE', region(''), undefined), {});
});

test('지역 칸 안내는 넣었을 때만 있고 확정과 수정의 문구가 다르다', () => {
  assert.equal(confirmRegionHint('CONFIRM', false), undefined);
  assert.equal(confirmRegionHint('UPDATE', false), undefined);
  const confirm = confirmRegionHint('CONFIRM', true);
  const update = confirmRegionHint('UPDATE', true);
  assert.ok(confirm?.includes('정류장'), confirm);
  assert.ok(update?.trim(), update);
  assert.notEqual(confirm, update);
});

// ─── 3. 기준 단가와 같은 단가는 보내지 않는다 ─────────────────────────────────

const confirmed = (bookingId, unitPrice) => ({ bookingId, confirmation: unitPrice === undefined ? undefined : { unitPrice } });

test('수정의 기준은 지금 확정 정보의 단가다', () => {
  const base = currentUnitPrices([confirmed('b1', 1000000), confirmed('b2', 900000), { bookingId: 'b3' }]);
  assert.deepEqual([...base], [['b1', 1000000], ['b2', 900000]]);
});

test('미리 확인의 자동 단가로 확정의 기준을 고친다. 직접 입력이 돌아오면 앞 기준을 둔다', () => {
  const before = new Map([['b1', 800000], ['b2', 700000], ['b4', 500000]]);
  const after = nextAutoUnitPrices(before, {
    items: [
      { bookingId: 'b1', stopName: '테스트 정류장 1', unitPrice: 1000000, unitPriceSource: 'GRADE' },
      { bookingId: 'b2', stopName: '테스트 정류장 2', unitPrice: 1200000, unitPriceSource: 'MANUAL' },
      { bookingId: 'b3', stopName: '테스트 정류장 3', unitPrice: 900000, unitPriceSource: 'STOP' },
      { bookingId: 'b4', stopName: '테스트 정류장 4' },
    ],
  });
  assert.deepEqual(Object.fromEntries(after), { b1: 1000000, b2: 700000, b3: 900000 });
  assert.deepEqual(Object.fromEntries(before), { b1: 800000, b2: 700000, b4: 500000 }, '받은 기준은 그대로');
});

test('단가 칸의 글자가 기준과 같은지 숫자로 견준다', () => {
  assert.equal(isBaseUnitPrice('1000000', 1000000), true);
  assert.equal(isBaseUnitPrice(' 01000000 ', 1000000), true);
  assert.equal(isBaseUnitPrice('1000001', 1000000), false);
  assert.equal(isBaseUnitPrice('1000000', undefined), false);
  assert.equal(isBaseUnitPrice('', 1000000), false);
  assert.equal(isBaseUnitPrice('abc', 1000000), false);
});

const request = (items) => ({
  bookingIds: items.map(({ bookingId }) => bookingId),
  contractTargetId: 'target-1',
  bookingDate: '2030-06-20',
  contractStartDate: '2030-07-01',
  contractEndDate: '2030-12-31',
  paymentType: 'MONTHLY',
  items,
});

test('사람이 넣은 단가가 기준과 같으면 그 건의 단가를 보내지 않는다', () => {
  const base = new Map([['b1', 1000000], ['b2', 900000]]);
  const sent = request([
    { bookingId: 'b1', unitPrice: 1000000, note: '테스트 비고' },
    { bookingId: 'b2', unitPrice: 950000, regionName: '직접 넣은 지역' },
    { bookingId: 'b3', unitPrice: 800000 },
    { bookingId: 'b4' },
  ]);
  assert.deepEqual(withoutBaseUnitPrices(sent, base), {
    ...sent,
    items: [
      { bookingId: 'b1', note: '테스트 비고' },
      { bookingId: 'b2', unitPrice: 950000, regionName: '직접 넣은 지역' },
      { bookingId: 'b3', unitPrice: 800000 },
      { bookingId: 'b4' },
    ],
  });
});

test('기준과 같은 단가를 빼도 받은 요청은 바뀌지 않는다', () => {
  const sent = Object.freeze(request(Object.freeze([Object.freeze({ bookingId: 'b1', unitPrice: 1000000 })])));
  const result = withoutBaseUnitPrices(sent, new Map([['b1', 1000000]]));
  assert.deepEqual(result.items, [{ bookingId: 'b1' }]);
  assert.equal(sent.items[0].unitPrice, 1000000);
  assert.deepEqual(withoutBaseUnitPrices(sent, new Map()), sent, '기준이 없으면 그대로');
});

// ─── 4. 확인 화면의 단가와 저장된 단가 ───────────────────────────────────────

test('확인 단계의 단가: 요청에 있으면 직접 입력, 없으면 미리 확인(또는 지금 확정 정보)의 값이다', () => {
  const checked = new Map([
    ['b1', { unitPrice: 1000000, unitPriceSource: 'GRADE' }],
    ['b2', { unitPrice: 900000, unitPriceSource: 'STOP' }],
    ['b3', {}],
    ['b9', { unitPrice: 1, unitPriceSource: 'GRADE' }],
  ]);
  const shown = shownUnitPrices(request([{ bookingId: 'b2', unitPrice: 950000 }, { bookingId: 'b1' }, { bookingId: 'b3' }]), checked);
  assert.deepEqual(
    [...shown],
    [
      ['b2', { unitPrice: 950000, source: 'MANUAL' }],
      ['b1', { unitPrice: 1000000, source: 'GRADE' }],
    ],
  );
});

test('저장된 단가가 확인 화면과 다른 건만 응답 순서대로 알린다', () => {
  const shown = new Map([['b1', { unitPrice: 1000000 }], ['b2', { unitPrice: 900000 }], ['b3', { unitPrice: 800000 }]]);
  const mismatches = unitPriceMismatches(shown, {
    items: [
      { bookingId: 'b3', stopName: '테스트 정류장 3', unitPrice: 850000, unitPriceSource: 'GRADE' },
      { bookingId: 'b1', stopName: '테스트 정류장 1', unitPrice: 1000000, unitPriceSource: 'GRADE' },
      { bookingId: 'b2', stopName: '테스트 정류장 2' },
      { bookingId: 'b4', stopName: '테스트 정류장 4', unitPrice: 1 },
    ],
  });
  assert.deepEqual(mismatches, [{ bookingId: 'b3', stopName: '테스트 정류장 3', shown: 800000, saved: 850000 }]);
  assert.deepEqual(unitPriceMismatches(shown, { items: [] }), []);
});

// ─── 5. 글자 칸 수정의 R0006 ─────────────────────────────────────────────────

const serverError = (status, code, message) => ({ response: { status, data: { code, message } } });

test('글자 칸 수정이 R0006으로 거절되면 확정 상태가 아니라고 알린다', () => {
  assert.equal(confirmNotesErrorMessage(serverError(400, 'R0006', '회원 예약용 더미 문구')), '확정 상태가 아니라 고칠 수 없습니다.');
});

test('글자 칸 수정의 다른 오류는 따로 문구를 정하지 않는다', () => {
  for (const error of [serverError(404, 'R0017', '더미 서버 문구'), serverError(400, '00400', '더미'), new Error('Network Error'), null, undefined]) {
    assert.equal(confirmNotesErrorMessage(error), null, JSON.stringify(error));
  }
});

// ─── 6. 목록에서 확정 정보 수정을 열기 전에 다시 읽기 ─────────────────────────

const booking = (bookingId, groupId, overrides = {}) => ({
  bookingId,
  status: 'CONFIRMED',
  stopName: `테스트 정류장 ${bookingId}`,
  confirmation: groupId ? { groupId } : undefined,
  ...overrides,
});

test('다시 읽을 확정 그룹은 처음 나온 순서대로 겹치지 않게 모은다', () => {
  assert.deepEqual(confirmGroupIdsOf([booking('b1', 'g2'), booking('b2', 'g1'), booking('b3', 'g2'), booking('b4')]), ['g2', 'g1']);
  assert.deepEqual(confirmGroupIdsOf([]), []);
});

test('다시 읽은 값으로 고른 순서대로 연다', () => {
  const selected = [booking('b2', 'g1'), booking('b1', 'g1')];
  const fresh = [booking('b1', 'g1', { stopName: '새 이름 1' }), booking('b3', 'g1'), booking('b2', 'g1', { stopName: '새 이름 2' })];
  const targets = confirmUpdateTargets(selected, fresh);
  assert.deepEqual(targets?.map((target) => [target.bookingId, target.stopName]), [
    ['b2', '새 이름 2'],
    ['b1', '새 이름 1'],
  ]);
});

test('고른 부킹이 다시 읽은 목록에 없거나 확정이 아니면 열지 않는다', () => {
  assert.equal(confirmUpdateTargets([booking('b1', 'g1'), booking('b2', 'g1')], [booking('b1', 'g1')]), null);
  assert.equal(confirmUpdateTargets([booking('b1', 'g1')], [booking('b1', 'g1', { status: 'APPROVED' })]), null);
  assert.equal(confirmUpdateTargets([], [booking('b1', 'g1')]), null);
});

test('다시 읽어 열어도 받은 값은 바뀌지 않는다', () => {
  const selected = Object.freeze([Object.freeze(booking('b1', 'g1'))]);
  const fresh = Object.freeze([Object.freeze(booking('b1', 'g1', { stopName: '새 이름' }))]);
  const targets = confirmUpdateTargets(selected, fresh);
  assert.notEqual(targets, fresh);
  assert.equal(selected[0].stopName, '테스트 정류장 b1');
});
