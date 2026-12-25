import assert from 'node:assert/strict';
import test from 'node:test';
import { AxiosError } from 'axios';
import { useAuthStore } from '../../store/useAuthStore.ts';
import { AuthService } from '../api/auth.ts';
import { api } from '../api/client.ts';
import { deactivateAccount, deactivateFailure } from './deactivate.ts';

// 비밀번호와 회원은 지어낸 값이다.
const PASSWORD = 'dummy-password';
const VERIFY = '/api/v1/auth/verify';
const DEACTIVATE = '/api/v1/member/deactivate';
const USER = Object.freeze({
  id: '00000000-0000-7000-8000-000000000001',
  loginId: 'testmember',
  email: 'member@example.com',
  memberType: 'MEMBER',
  status: 'ACTIVE',
  permissions: ['READ'],
  emailVerified: true,
});

const nextTick = () => new Promise((resolve) => setImmediate(resolve));
const bodyOf = (config) => (config.data === undefined ? undefined : JSON.parse(config.data));

/** axios가 실제로 만드는 것과 같은 실패. `response`가 없으면 네트워크 오류다. */
const axiosError = (config, response) =>
  response
    ? new AxiosError(`Request failed with status code ${response.status}`, AxiosError.ERR_BAD_REQUEST, config, null, response)
    : new AxiosError('Network Error', AxiosError.ERR_NETWORK, config, null);

/**
 * 로그인한 상태로 시작하고 `api` 요청을 가짜 어댑터로 받는다. `failures`는 주소별 실패다
 * (`{ status, code, message }`, 네트워크 오류는 `'NETWORK'`). 없는 주소는 성공한다. 테스트가 끝나면 되돌린다.
 */
function fakeServer(t, failures = {}) {
  const original = api.defaults.adapter;
  t.after(() => {
    api.defaults.adapter = original;
    useAuthStore.getState().logout();
  });
  useAuthStore.getState().startSession('user');
  useAuthStore.getState().setUser(USER);

  const requests = [];
  const log = [];
  api.defaults.adapter = async (config) => {
    requests.push({ method: config.method, url: config.url, body: bodyOf(config) });
    log.push(`보냄 ${config.url}`);
    await nextTick();
    log.push(`답함 ${config.url}`);
    const failure = failures[config.url];
    if (failure === 'NETWORK') throw axiosError(config);
    const response = { status: failure?.status ?? 200, statusText: '', headers: {}, config };
    if (failure) throw axiosError(config, { ...response, data: { code: failure.code, message: failure.message, data: null } });
    return { ...response, data: { code: '00000', message: '성공', data: null } };
  };
  return { requests, log };
}

const isLoggedIn = () => {
  const { sessionSite, user } = useAuthStore.getState();
  return sessionSite === 'user' && user?.id === USER.id;
};
const isLoggedOut = () => {
  const { sessionSite, user } = useAuthStore.getState();
  return sessionSite === null && user === null;
};
/** 던진 오류를 돌려준다. 던지지 않으면 실패한다. */
const thrownBy = (promise) =>
  promise.then(
    () => assert.fail('던져야 한다'),
    (error) => error,
  );
const codeOf = (error) => error.response?.data?.code;

const WRONG_PASSWORD = { status: 401, code: '00220', message: '더미 본인 확인 실패' };
const TOO_MANY = { status: 429, code: 'A0033', message: '더미 시도 초과' };
const LAST_MASTER = { status: 409, code: 'A0067', message: '더미 마지막 최고 관리자' };
const LOGIN_REQUIRED = { status: 401, code: 'A0031', message: '더미 로그인 필요' };

// ─── 요청 ────────────────────────────────────────────────────────────────────

test('본인 확인은 비밀번호를 본문에 담아 보낸다', async (t) => {
  const { requests } = fakeServer(t);
  await AuthService.verifyIdentity(PASSWORD);
  assert.deepEqual(requests, [{ method: 'post', url: VERIFY, body: { password: PASSWORD } }]);
});

test('비활성화는 본인 확인이 끝난 뒤에 부르고 비밀번호는 본인 확인에만 보낸다', async (t) => {
  const { requests, log } = fakeServer(t);
  assert.equal(await deactivateAccount(PASSWORD), undefined);
  assert.deepEqual(log, [`보냄 ${VERIFY}`, `답함 ${VERIFY}`, `보냄 ${DEACTIVATE}`, `답함 ${DEACTIVATE}`]);
  assert.deepEqual(requests[0], { method: 'post', url: VERIFY, body: { password: PASSWORD } });
  assert.equal(requests[1].method, 'post');
  assert.equal(JSON.stringify(requests[1]).includes(PASSWORD), false);
});

test('비활성화에 성공해도 로그아웃 상태로 바꾸는 일은 부른 쪽에 맡긴다', async (t) => {
  fakeServer(t);
  await deactivateAccount(PASSWORD);
  assert.equal(isLoggedIn(), true);
});

// ─── 실패 ────────────────────────────────────────────────────────────────────

test('본인 확인에 실패하면 비활성화를 부르지 않고 그 오류를 던지며 로그인은 유지된다', async (t) => {
  for (const failure of [WRONG_PASSWORD, TOO_MANY]) {
    await t.test(failure.code, async (t) => {
      const { requests } = fakeServer(t, { [VERIFY]: failure });
      const error = await thrownBy(deactivateAccount(PASSWORD));
      assert.ok(error instanceof AxiosError);
      assert.equal(codeOf(error), failure.code);
      assert.deepEqual(requests.map((request) => request.url), [VERIFY]);
      assert.equal(isLoggedIn(), true);
    });
  }
});

test('본인 확인에서 서버에 닿지 못해도 비활성화를 부르지 않고 로그인은 유지된다', async (t) => {
  const { requests } = fakeServer(t, { [VERIFY]: 'NETWORK' });
  const error = await thrownBy(deactivateAccount(PASSWORD));
  assert.equal(error.code, AxiosError.ERR_NETWORK);
  assert.deepEqual(requests.map((request) => request.url), [VERIFY]);
  assert.equal(isLoggedIn(), true);
});

test('마지막 최고 관리자라서 비활성화하지 못하면 그 오류를 던지고 로그인은 유지된다', async (t) => {
  const { requests } = fakeServer(t, { [DEACTIVATE]: LAST_MASTER });
  const error = await thrownBy(deactivateAccount(PASSWORD));
  assert.equal(codeOf(error), 'A0067');
  assert.deepEqual(requests.map((request) => request.url), [VERIFY, DEACTIVATE]);
  assert.equal(isLoggedIn(), true);
});

test('로그인이 끝났으면(A0031) 어느 요청에서든 로그아웃된다', async (t) => {
  for (const [url, sent] of [[VERIFY, [VERIFY]], [DEACTIVATE, [VERIFY, DEACTIVATE]]]) {
    await t.test(url, async (t) => {
      const { requests } = fakeServer(t, { [url]: LOGIN_REQUIRED });
      const error = await thrownBy(deactivateAccount(PASSWORD));
      assert.equal(codeOf(error), 'A0031');
      assert.deepEqual(requests.map((request) => request.url), sent);
      assert.equal(isLoggedOut(), true);
    });
  }
});

// ─── 실패 문구 ───────────────────────────────────────────────────────────────

const failureOf = ({ status, code, message }) => axiosError({}, { status, data: { code, message, data: null } });

test('비밀번호가 틀리면 비밀번호 칸에 정해진 문구를 단다', () => {
  assert.deepEqual(deactivateFailure(failureOf(WRONG_PASSWORD)), {
    field: 'password',
    message: '비밀번호가 일치하지 않습니다.',
  });
});

test('그 밖의 실패는 칸 없이 서버 문구를 보여 준다', () => {
  for (const failure of [TOO_MANY, LAST_MASTER, { status: 500, code: '00100', message: '더미 서버 오류' }]) {
    assert.deepEqual(deactivateFailure(failureOf(failure)), { field: null, message: failure.message }, failure.code);
  }
});

test('서버 문구가 없으면 기본 문구를 보여 준다', () => {
  const fallback = { field: null, message: '비활성화에 실패했습니다.' };
  assert.deepEqual(deactivateFailure(axiosError({})), fallback);
  assert.deepEqual(deactivateFailure(new Error('더미 오류')), fallback);
  assert.deepEqual(deactivateFailure(failureOf({ status: 500, code: '00100' })), fallback);
});
