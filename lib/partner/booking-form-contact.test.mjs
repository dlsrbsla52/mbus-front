import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CONTACT_EMAIL_MAX_LENGTH,
  CONTACT_NAME_MAX_LENGTH,
  CONTACT_PHONE_MAX_LENGTH,
  CONTACT_PHONE_MIN_LENGTH,
  MAX_CONTRACT_MONTHS,
  MIN_CONTRACT_MONTHS,
  fillLastContact,
  normalizeStopCode,
  parseContractMonths,
  validateBookingForm,
} from './booking-form.ts';

// 설계 변경 2 9장·11장 1·12: 신청 팝업의 개월 수, 담당자, 정류장 확인 칸과 lastContact로 채우기. 담당자 값은 지어낸 값이다.
const TODAY = '2030-06-15';
const values = (overrides = {}) =>
  Object.freeze({
    startDate: '2030-07-01',
    advertiserName: '테스트병원',
    memo: '',
    contractMonths: '6',
    contactName: '테스트담당',
    contactPhone: '010-0000-0000',
    contactEmail: 'contact@example.com',
    ...overrides,
  });

/** 오류가 달린 칸 이름. 문구는 비어 있지 않은지만 본다. */
function errorFields(overrides) {
  const errors = validateBookingForm(values(overrides), TODAY);
  for (const [field, message] of Object.entries(errors)) {
    assert.ok(typeof message === 'string' && message.trim() !== '', field);
  }
  return Object.keys(errors).sort();
}

test('정한 한도', () => {
  assert.equal(MIN_CONTRACT_MONTHS, 1);
  assert.equal(MAX_CONTRACT_MONTHS, 60);
  assert.equal(CONTACT_NAME_MAX_LENGTH, 50);
  assert.equal(CONTACT_PHONE_MIN_LENGTH, 9);
  assert.equal(CONTACT_PHONE_MAX_LENGTH, 20);
  assert.equal(CONTACT_EMAIL_MAX_LENGTH, 100);
});

// ─── 계약 개월 수 ────────────────────────────────────────────────────────────

test('개월 수는 1~60의 정수다. 0과 61은 받지 않는다', () => {
  assert.equal(parseContractMonths('1'), 1);
  assert.equal(parseContractMonths('12'), 12);
  assert.equal(parseContractMonths('60'), 60);
  assert.equal(parseContractMonths(' 6 '), 6);
  for (const text of ['', '   ', '0', '61', '1.5', '6.0', '-6', '+6', '6개월', 'abc', '1e1']) {
    assert.equal(parseContractMonths(text), null, JSON.stringify(text));
  }
});

test('신청 폼: 개월 수가 1~60이 아니거나 비었으면 그 칸에 오류를 단다', () => {
  for (const contractMonths of ['1', '60']) assert.deepEqual(errorFields({ contractMonths }), [], contractMonths);
  for (const contractMonths of ['', '0', '61', '1.5', 'abc', undefined]) {
    assert.deepEqual(errorFields({ contractMonths }), ['contractMonths'], String(contractMonths));
  }
});

// ─── 담당자 ──────────────────────────────────────────────────────────────────

test('담당자명은 비울 수 없고 앞뒤 공백을 뺀 50자까지다', () => {
  assert.deepEqual(errorFields({ contactName: '가' }), []);
  assert.deepEqual(errorFields({ contactName: '가'.repeat(50) }), []);
  assert.deepEqual(errorFields({ contactName: `  ${'가'.repeat(50)} ` }), []);
  for (const contactName of ['', '   ', '가'.repeat(51), undefined]) {
    assert.deepEqual(errorFields({ contactName }), ['contactName'], String(contactName));
  }
});

test('연락처는 숫자와 하이픈 9~20자다', () => {
  for (const contactPhone of ['021234567', '010-0000-0000', '0101234567', '1'.repeat(20), `${'1'.repeat(10)}-${'2'.repeat(9)}`, ' 010-0000-0000 ']) {
    assert.deepEqual(errorFields({ contactPhone }), [], contactPhone);
  }
});

test('연락처가 8자·21자이거나 하이픈만이거나 다른 문자가 있으면 오류다', () => {
  for (const contactPhone of [
    '',
    '   ',
    '1'.repeat(8),
    '1'.repeat(21),
    '-'.repeat(9),
    '010 0000 0000',
    '+82-10-0000-0000',
    '(02)1234-5678',
    '010.0000.0000',
    '010-0000-000가',
    undefined,
  ]) {
    assert.deepEqual(errorFields({ contactPhone }), ['contactPhone'], String(contactPhone));
  }
});

test('메일은 형식이 맞아야 하고 100자까지다', () => {
  const local = 'a'.repeat(CONTACT_EMAIL_MAX_LENGTH - '@example.com'.length);
  assert.deepEqual(errorFields({ contactEmail: 'a@example.com' }), []);
  assert.deepEqual(errorFields({ contactEmail: ' contact@example.co.kr ' }), []);
  assert.deepEqual(errorFields({ contactEmail: `${local}@example.com` }), [], '100자');
  assert.deepEqual(errorFields({ contactEmail: `${local}a@example.com` }), ['contactEmail'], '101자');
  for (const contactEmail of ['', '   ', 'contact', 'contact@', '@example.com', 'contact@example', 'con tact@example.com', 'a@b@example.com', undefined]) {
    assert.deepEqual(errorFields({ contactEmail }), ['contactEmail'], String(contactEmail));
  }
});

test('병원명, 개월 수, 담당자가 모두 비면 칸마다 오류를 단다', () => {
  assert.deepEqual(
    errorFields({ advertiserName: '', contractMonths: '', contactName: '', contactPhone: '', contactEmail: '' }),
    ['advertiserName', 'contactEmail', 'contactName', 'contactPhone', 'contractMonths'],
  );
});

// ─── 정류장 확인 칸 ──────────────────────────────────────────────────────────

test('정류장 확인: 9자리 정류장 ID와 4·5자리 번호는 앞뒤 공백을 빼고 그대로 쓴다', () => {
  assert.equal(normalizeStopCode('900000001'), '900000001');
  assert.equal(normalizeStopCode('90001'), '90001');
  // 4자리를 5자리로 채우는 것은 서버가 한다.
  assert.equal(normalizeStopCode('9001'), '9001');
  assert.equal(normalizeStopCode('0901'), '0901');
  assert.equal(normalizeStopCode(' 90001\n'), '90001');
});

test('정류장 확인: 그 밖의 자릿수와 숫자가 아닌 값은 받지 않는다', () => {
  for (const text of ['', '   ', '123', '123456', '1234567', '12345678', '1234567890', '90-001', '90 001', '9000a', '정류장']) {
    assert.equal(normalizeStopCode(text), null, JSON.stringify(text));
  }
});

// ─── 마지막 담당자로 채우기 ──────────────────────────────────────────────────

const LAST = { contactName: '지난담당', contactPhone: '010-1111-1111', contactEmail: 'last@example.com' };
const blankContact = (overrides = {}) =>
  Object.freeze({ advertiserName: '테스트병원', contactName: '', contactPhone: '', contactEmail: '', ...overrides });

test('고치지 않은 담당자 칸을 마지막 담당자로 채우고 다른 칸은 그대로 둔다', () => {
  assert.deepEqual(fillLastContact(blankContact(), LAST, new Set()), { advertiserName: '테스트병원', ...LAST });
});

test('사람이 고친 담당자 칸은 덮지 않는다(비워 둔 칸도)', () => {
  const values = blankContact({ contactName: '직접담당', contactPhone: '' });
  assert.deepEqual(fillLastContact(values, LAST, new Set(['contactName', 'contactPhone'])), {
    advertiserName: '테스트병원',
    contactName: '직접담당',
    contactPhone: '',
    contactEmail: LAST.contactEmail,
  });
});

test('마지막 담당자가 없으면 받은 값을 그대로 돌려준다', () => {
  const values = blankContact({ contactName: '직접담당' });
  assert.equal(fillLastContact(values, undefined, new Set()), values);
});

test('채워도 받은 값은 바뀌지 않는다', () => {
  const values = blankContact();
  const next = fillLastContact(values, LAST, new Set());
  assert.notEqual(next, values);
  assert.equal(values.contactName, '');
});
