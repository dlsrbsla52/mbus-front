import assert from 'node:assert/strict';
import test from 'node:test';
import {
  accountFieldError,
  assignableRoles,
  availableAccountActions,
  createPartnerAccountSchema,
  createSuspendReasonSchema,
  createTemporaryPasswordSchema,
} from './account-form.ts';

// 지어낸 값만 쓴다.
const VALID = {
  loginId: 'test_partner1',
  password: 'Testpass1!',
  email: 'partner@example.test',
  phoneNumber: '01000000000',
  memberName: '테스트직원',
};

const pathsOf = (result) => [...new Set(result.error?.issues.map((issue) => issue.path.join('.')) ?? [])];
const parseAccount = (overrides = {}) => createPartnerAccountSchema().safeParse({ ...VALID, ...overrides });

const accepts = (field, values) => {
  for (const value of values) {
    const result = parseAccount({ [field]: value });
    assert.equal(result.success, true, `${field} ${JSON.stringify(value)}`);
  }
};
/** 다른 칸은 맞으므로 그 칸에만 오류가 달려야 한다. */
const rejects = (field, values) => {
  for (const value of values) {
    assert.deepEqual(pathsOf(parseAccount({ [field]: value })), [field], `${field} ${JSON.stringify(value)}`);
  }
};

const serverError = (code, message = '더미 서버 문구') => ({ response: { status: 409, data: { code, message } } });
const assertMessage = (value, label) => {
  assert.equal(typeof value, 'string', label);
  assert.notEqual(value.trim(), '', label);
};

// 길이만 다르고 나머지 규칙은 맞는 비밀번호.
const passwordOf = (length) => `${'a'.repeat(length - 2)}1!`;
const GOOD_PASSWORDS = ['Testpass1!', passwordOf(8), passwordOf(72), 'aB3@$!%*#?&'];
const BAD_PASSWORDS = ['', passwordOf(7), passwordOf(73), 'testpass!!', '12345678!', 'testpass11', 'testpass1-', ' Testpass1!'];

// ─── 계정 만들기 ─────────────────────────────────────────────────────────────

test('맞는 값은 그대로 요청 값이 된다', () => {
  const result = parseAccount();
  assert.equal(result.success, true);
  assert.deepEqual(result.data, VALID);
});

test('아이디는 4~50자이고 영문·숫자·밑줄만 받는다', () => {
  accepts('loginId', ['a'.repeat(4), 'a'.repeat(50), 'Test_01', '1234', '____']);
  rejects('loginId', ['', 'a'.repeat(3), 'a'.repeat(51), 'test-01', 'test.01', 'test 01', ' test01', '테스트계정', 'test@01']);
});

test('비밀번호는 8~72자이고 영문·숫자·특수문자가 모두 있어야 한다', () => {
  accepts('password', GOOD_PASSWORDS);
  rejects('password', BAD_PASSWORDS);
});

test('이메일은 형식이 맞고 100자까지다', () => {
  const emailOf = (length) => {
    const local = 'a'.repeat(64);
    return `${local}@${'d'.repeat(length - local.length - 1 - '.test'.length)}.test`;
  };
  assert.equal(emailOf(100).length, 100);
  accepts('email', ['partner@example.test', emailOf(100)]);
  rejects('email', ['', 'partner', 'partner@', '@example.test', 'part ner@example.test', emailOf(101)]);
});

test('전화번호는 01로 시작하는 휴대전화 번호이고 하이픈을 받지 않는다', () => {
  accepts('phoneNumber', ['01000000000', '0100000000', '01100000000', '01600000000', '01700000000', '01800000000', '01900000000']);
  rejects('phoneNumber', [
    '', '010000000', '010000000000', '010-0000-0000', '010 0000 0000', '01200000000', '01500000000', '0200000000', '0100000000a',
  ]);
});

test('이름은 앞뒤 공백을 뺀 1~10자이고, 결과에는 공백을 뺀 값이 들어간다', () => {
  accepts('memberName', ['가', '가'.repeat(10)]);
  rejects('memberName', ['', '   ', '가'.repeat(11)]);
  assert.equal(parseAccount({ memberName: ` ${'가'.repeat(10)}  ` }).data?.memberName, '가'.repeat(10));
});

// ─── 임시 비밀번호, 정지 사유 ────────────────────────────────────────────────

test('임시 비밀번호는 계정 만들기의 비밀번호와 같은 규칙이다', () => {
  const schema = createTemporaryPasswordSchema();
  for (const password of GOOD_PASSWORDS) {
    const result = schema.safeParse({ password });
    assert.equal(result.success, true, password);
    assert.deepEqual(result.data, { password });
  }
  for (const password of BAD_PASSWORDS) {
    assert.deepEqual(pathsOf(schema.safeParse({ password })), ['password'], JSON.stringify(password));
  }
});

test('정지·해제 사유는 앞뒤 공백을 뺀 1~500자다', () => {
  const schema = createSuspendReasonSchema();
  assert.deepEqual(schema.safeParse({ reason: '가' }).data, { reason: '가' });
  assert.deepEqual(schema.safeParse({ reason: '가'.repeat(500) }).data, { reason: '가'.repeat(500) });
  // 서버도 500자까지만 받으므로 공백을 뺀 값을 보낸다.
  assert.deepEqual(schema.safeParse({ reason: `  ${'가'.repeat(500)}\n` }).data, { reason: '가'.repeat(500) });
  for (const reason of ['', '   ', '\n\t', '가'.repeat(501)]) {
    assert.deepEqual(pathsOf(schema.safeParse({ reason })), ['reason'], `${reason.length}자`);
  }
});

// ─── 서버 오류 ───────────────────────────────────────────────────────────────

test('아이디나 이메일이 겹치면 그 칸에 안내를 단다', () => {
  const loginId = accountFieldError(serverError('00250'));
  assert.equal(loginId?.field, 'loginId');
  assertMessage(loginId?.message);
  const email = accountFieldError(serverError('00251'));
  assert.equal(email?.field, 'email');
  assertMessage(email?.message);
});

test('겹침 오류에 서버 문구가 없어도 안내가 비지 않는다', () => {
  assertMessage(accountFieldError(serverError('00250', ''))?.message);
  assertMessage(accountFieldError({ response: { status: 409, data: { code: '00251' } } })?.message);
});

test('다른 오류는 칸에 달지 않는다', () => {
  assert.notEqual(accountFieldError(serverError('00250')), null);
  const others = [
    serverError('00260'),
    serverError('A0049'),
    serverError('A0051'),
    serverError('99999'),
    { response: { status: 502 } },
    new Error('Network Error'),
    null,
    undefined,
  ];
  for (const error of others) assert.equal(accountFieldError(error), null, JSON.stringify(error));
});

// ─── 상태별 동작, 역할 ───────────────────────────────────────────────────────

test('계정 상태에 따라 할 수 있는 동작만 켠다', () => {
  assert.deepEqual(availableAccountActions('ACTIVE'), ['TEMPORARY_PASSWORD', 'SUSPEND', 'LOGOUT']);
  assert.deepEqual(availableAccountActions('SUSPENDED'), ['TEMPORARY_PASSWORD', 'UNSUSPEND']);
  assert.deepEqual(availableAccountActions('INACTIVE'), ['SUSPEND']);
  assert.deepEqual(availableAccountActions('WITHDRAWN'), []);
  assert.deepEqual(availableAccountActions('SOMETHING_NEW'), []);
});

test('역할 목록에서 파트너만 빼고 순서와 값은 그대로 둔다', () => {
  const roles = [
    { id: 'role-3', name: 'ADMIN_USER', displayName: '관리자' },
    { id: 'role-1', name: 'PARTNER', displayName: '파트너' },
    { id: 'role-2', name: 'MEMBER', displayName: '파트너' },
    { id: 'role-4', name: 'PARTNER_TEST', displayName: '테스트 역할' },
  ];
  const before = structuredClone(roles);
  assert.deepEqual(assignableRoles(roles), [before[0], before[2], before[3]]);
  assert.deepEqual(roles, before);
  assert.deepEqual(assignableRoles([]), []);
});
