import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BUSINESS_NO_LENGTH,
  CONTRACT_TARGET_ADDRESS_MAX_LENGTH,
  CONTRACT_TARGET_MEMO_MAX_LENGTH,
  CONTRACT_TARGET_NAME_MAX_LENGTH,
  contractTargetFormValues,
  normalizeBusinessNo,
  similarContractTargets,
  toContractTargetInput,
  toContractTargetUpdateInput,
  validateContractTargetForm,
} from './form.ts';

// 설계 변경 3·9·11장(BE-8): 계약 대상 등록·수정 폼. 이름, 번호, 주소는 모두 지어낸 값이다.
const form = (overrides = {}) => ({ name: '테스트병원', businessNo: '', address: '', memo: '', ...overrides });

const target = (id, name, overrides = {}) => ({
  id,
  name,
  status: 'ACTIVE',
  createdAt: '2030-06-15T10:00:00+09:00',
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

test('칸 길이는 백엔드와 같다', () => {
  assert.equal(CONTRACT_TARGET_NAME_MAX_LENGTH, 100);
  assert.equal(CONTRACT_TARGET_ADDRESS_MAX_LENGTH, 200);
  assert.equal(CONTRACT_TARGET_MEMO_MAX_LENGTH, 500);
  assert.equal(BUSINESS_NO_LENGTH, 10);
});

// ─── 이름 ────────────────────────────────────────────────────────────────────

test('이름만 있으면 등록할 수 있다', () => {
  assert.deepEqual(validateContractTargetForm(form()), {});
  assert.deepEqual(toContractTargetInput(form()), { name: '테스트병원' });
});

test('이름은 필수다. 비었거나 공백뿐이면 오류다', () => {
  for (const name of ['', '   ', '\n\t']) {
    assertOnlyError(validateContractTargetForm(form({ name })), 'name', JSON.stringify(name));
  }
});

test('이름은 앞뒤 공백을 뺀 100자까지다', () => {
  assert.deepEqual(validateContractTargetForm(form({ name: '가'.repeat(100) })), {});
  assert.deepEqual(validateContractTargetForm(form({ name: `  ${'가'.repeat(100)} ` })), {});
  assertOnlyError(validateContractTargetForm(form({ name: '가'.repeat(101) })), 'name');
});

// ─── 사업자등록번호 ──────────────────────────────────────────────────────────

test('사업자등록번호의 하이픈과 앞뒤 공백을 뺀다', () => {
  assert.equal(normalizeBusinessNo('000-00-00000'), '0000000000');
  assert.equal(normalizeBusinessNo(' 0000000000 '), '0000000000');
  assert.equal(normalizeBusinessNo('---'), '');
  assert.equal(normalizeBusinessNo(''), '');
});

test('사업자등록번호는 비우거나 숫자 10자리다(하이픈은 빼고 센다)', () => {
  for (const businessNo of ['', '   ', '0000000000', '000-00-00000', '0-0-0-0-0-0-0-0-0-0']) {
    assert.deepEqual(validateContractTargetForm(form({ businessNo })), {}, JSON.stringify(businessNo));
  }
});

test('사업자등록번호가 9자리, 11자리이거나 숫자가 아닌 글자가 있으면 오류다', () => {
  for (const businessNo of ['000000000', '00000000000', '000-00-0000', '00000000O0', '000 00 00000']) {
    assertOnlyError(validateContractTargetForm(form({ businessNo })), 'businessNo', JSON.stringify(businessNo));
  }
});

test('사업자등록번호는 하이픈을 뺀 숫자로 보내고, 비었으면 칸을 만들지 않는다', () => {
  assert.deepEqual(toContractTargetInput(form({ businessNo: '000-00-00000' })), { name: '테스트병원', businessNo: '0000000000' });
  for (const businessNo of ['', '  ', '-']) {
    assert.equal(Object.hasOwn(toContractTargetInput(form({ businessNo })), 'businessNo'), false, JSON.stringify(businessNo));
  }
});

// ─── 주소와 메모 ─────────────────────────────────────────────────────────────

test('주소는 200자, 메모는 500자까지이고 비워도 된다', () => {
  assert.deepEqual(validateContractTargetForm(form({ address: '가'.repeat(200), memo: '가'.repeat(500) })), {});
  assertOnlyError(validateContractTargetForm(form({ address: '가'.repeat(201) })), 'address');
  assertOnlyError(validateContractTargetForm(form({ memo: '가'.repeat(501) })), 'memo');
  assert.deepEqual(validateContractTargetForm(form({ address: `  ${'가'.repeat(200)} `, memo: ` ${'가'.repeat(500)}\n` })), {});
});

test('글자는 앞뒤 공백을 빼서 보내고, 비었거나 공백뿐인 선택 칸은 만들지 않는다', () => {
  assert.deepEqual(
    toContractTargetInput(form({ name: ' 테스트병원 ', businessNo: ' 0000000000 ', address: ' 테스트 주소 ', memo: '\n테스트 메모 ' })),
    { name: '테스트병원', businessNo: '0000000000', address: '테스트 주소', memo: '테스트 메모' },
  );
  assert.deepEqual(toContractTargetInput(form({ address: '   ', memo: '\n' })), { name: '테스트병원' });
});

test('여러 칸이 틀리면 칸마다 오류를 단다', () => {
  const errors = validateContractTargetForm(form({ name: '', businessNo: '123', memo: '가'.repeat(501) }));
  assert.deepEqual(Object.keys(errors).sort(), ['businessNo', 'memo', 'name']);
});

// ─── 수정 ────────────────────────────────────────────────────────────────────

test('수정 요청은 같은 규칙에 상태를 더하고, 비운 칸은 보내지 않는다', () => {
  assert.deepEqual(toContractTargetUpdateInput(form({ businessNo: '000-00-00000', address: '테스트 주소' }), 'INACTIVE'), {
    name: '테스트병원',
    businessNo: '0000000000',
    address: '테스트 주소',
    status: 'INACTIVE',
  });
  assert.deepEqual(toContractTargetUpdateInput(form(), 'ACTIVE'), { name: '테스트병원', status: 'ACTIVE' });
});

test('수정 폼은 저장된 값으로 채우고 없는 칸은 비운다', () => {
  assert.deepEqual(contractTargetFormValues(target('target-1', '테스트병원')), form());
  assert.deepEqual(
    contractTargetFormValues(target('target-1', '테스트병원', { businessNo: '0000000000', address: '테스트 주소', memo: '테스트 메모' })),
    { name: '테스트병원', businessNo: '0000000000', address: '테스트 주소', memo: '테스트 메모' },
  );
});

test('폼 값을 바꾸지 않는다', () => {
  const values = Object.freeze(form({ name: ' 테스트병원 ', businessNo: '000-00-00000' }));
  validateContractTargetForm(values);
  toContractTargetInput(values);
  toContractTargetUpdateInput(values, 'ACTIVE');
  assert.equal(values.businessNo, '000-00-00000');
});

// ─── 비슷한 이름 ─────────────────────────────────────────────────────────────

test('같은 이름과, 공백·영문 대소문자만 다른 이름을 비슷하다고 본다', () => {
  const candidates = [target('t1', '테스트 병원'), target('t2', '테스트병원'), target('t3', 'TEST 병원'), target('t4', '다른곳')];
  assert.deepEqual(similarContractTargets('테스트병원', candidates).map((item) => item.id), ['t1', 't2']);
  assert.deepEqual(similarContractTargets('test병원', candidates).map((item) => item.id), ['t3']);
});

test('한쪽 이름이 다른 쪽을 품으면 비슷하다고 본다', () => {
  const candidates = [target('t1', '테스트병원 본관'), target('t2', '테스트'), target('t3', '다른병원')];
  assert.deepEqual(similarContractTargets('테스트병원', candidates).map((item) => item.id), ['t1', 't2']);
});

test('이름이 같은 대상을 먼저 주고 나머지는 받은 순서대로 준다', () => {
  const candidates = [target('t1', '테스트병원 본관'), target('t2', '테스트 병원'), target('t3', '새테스트병원'), target('t4', '테스트병원')];
  assert.deepEqual(similarContractTargets('테스트병원', candidates).map((item) => item.id), ['t2', 't4', 't1', 't3']);
});

test('사용 중지된 대상은 고를 수 없어 빼고, 적은 이름이 비었으면 아무것도 주지 않는다', () => {
  const candidates = [target('t1', '테스트병원', { status: 'INACTIVE' }), target('t2', '테스트병원')];
  assert.deepEqual(similarContractTargets('테스트병원', candidates).map((item) => item.id), ['t2']);
  for (const name of ['', '   ']) assert.deepEqual(similarContractTargets(name, candidates), [], JSON.stringify(name));
  assert.deepEqual(similarContractTargets('테스트병원', []), []);
});

test('비슷한 이름을 찾아도 받은 목록은 바뀌지 않는다', () => {
  const candidates = Object.freeze([Object.freeze(target('t1', '테스트병원 본관')), Object.freeze(target('t2', '테스트병원'))]);
  similarContractTargets('테스트병원', candidates);
  assert.deepEqual(candidates.map((item) => item.id), ['t1', 't2']);
});
