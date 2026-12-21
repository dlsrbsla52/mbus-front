import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MANAGER_NAV,
  PARTNER_BOOKING_NAV,
  PARTNER_NAV,
  RESERVATION_NAV,
  SALES_ZONE_NAV,
  STOP_GRADE_NAV,
} from '../../constants/navigation.ts';
import { PARTNER_HOME, decideAccess, isPartnerPath } from './access.ts';

const PERMISSIONS = {
  MEMBER: ['READ'],
  BUSINESS: ['READ', 'WRITE'],
  PARTNER: ['READ', 'WRITE'],
  ADMIN_USER: ['READ', 'WRITE', 'MANAGE'],
  ADMIN_MASTER: ['READ', 'WRITE', 'MANAGE'],
  ADMIN_DEVELOPER: ['READ', 'WRITE', 'MANAGE'],
};
const MEMBER_TYPES = Object.keys(PERMISSIONS);
const ADMINS = ['ADMIN_USER', 'ADMIN_MASTER', 'ADMIN_DEVELOPER'];

const user = (memberType, emailVerified = true) =>
  Object.freeze({ memberType, permissions: PERMISSIONS[memberType], emailVerified });
const ruleOf = ({ requirePermission, requireMemberType }) => ({
  ...(requirePermission && { requirePermission }),
  ...(requireMemberType && { requireMemberType }),
});

const ALLOW = { kind: 'allow' };
const redirect = (to) => ({ kind: 'redirect', to });

const PARTNER_RULE = { requireMemberType: ['PARTNER'] };
/** 관리자 틀(`ManagerShell`)이 기본으로 요구하는 조건. */
const MANAGER_RULE = { requirePermission: 'MANAGE' };

test('파트너 경로: /manager/partner와 그 아래만이고 끝의 /는 무시한다', () => {
  for (const path of [
    '/manager/partner',
    '/manager/partner/',
    '/manager/partner/stops',
    '/manager/partner/stops/',
    '/manager/partner/bookings/booking-1',
    PARTNER_HOME,
  ]) {
    assert.equal(isPartnerPath(path), true, path);
  }
  for (const path of [
    '/manager/partner-booking',
    '/manager/partner-booking/',
    '/manager/partnerx',
    '/manager',
    '/manager/',
    '/manager/password',
    '/partner',
    '/partner/stops',
    '/mypage/manager/partner',
    '/',
    '',
  ]) {
    assert.equal(isPartnerPath(path), false, path);
  }
});

test('파트너는 파트너 화면에 들어간다', () => {
  for (const nav of PARTNER_NAV) {
    assert.deepEqual(decideAccess(nav.href, ruleOf(nav), user('PARTNER')), ALLOW, nav.href);
    assert.deepEqual(decideAccess(`${nav.href}/`, ruleOf(nav), user('PARTNER')), ALLOW, `${nav.href}/`);
  }
  assert.deepEqual(decideAccess('/manager/partner/bookings/booking-1', PARTNER_RULE, user('PARTNER')), ALLOW);
  assert.deepEqual(decideAccess(PARTNER_HOME, {}, user('PARTNER')), ALLOW);
});

test('파트너가 관리자 화면을 열면 조건과 상관없이 파트너 첫 화면으로 간다', () => {
  assert.equal(PARTNER_HOME, '/manager/partner/stops');
  for (const nav of MANAGER_NAV.flatMap((group) => group.items)) {
    assert.deepEqual(decideAccess(nav.href, { ...MANAGER_RULE, ...ruleOf(nav) }, user('PARTNER')), redirect(PARTNER_HOME), nav.href);
    // 조건이 없는 화면도 같다.
    assert.deepEqual(decideAccess(nav.href, {}, user('PARTNER')), redirect(PARTNER_HOME), nav.href);
  }
  assert.deepEqual(decideAccess('/manager/', MANAGER_RULE, user('PARTNER')), redirect(PARTNER_HOME));
  assert.deepEqual(decideAccess('/manager/partner-booking/', {}, user('PARTNER')), redirect(PARTNER_HOME));
  assert.deepEqual(decideAccess('/manager/partnerx', {}, user('PARTNER')), redirect(PARTNER_HOME));
});

test('파트너가 회원 화면을 열어도 파트너 첫 화면으로 간다(이메일 인증보다 먼저 본다)', () => {
  for (const path of ['/reservation', '/reservation/new', '/mypage', '/mypage/password']) {
    assert.deepEqual(decideAccess(path, {}, user('PARTNER')), redirect(PARTNER_HOME), path);
    assert.deepEqual(
      decideAccess(path, { requireEmailVerified: true, requirePermission: 'WRITE' }, user('PARTNER', false)),
      redirect(PARTNER_HOME),
      path,
    );
  }
});

test('비밀번호 변경 화면은 파트너와 관리자가 함께 쓴다', () => {
  for (const memberType of ['PARTNER', ...ADMINS]) {
    for (const path of ['/manager/password', '/manager/password/']) {
      assert.deepEqual(decideAccess(path, {}, user(memberType)), ALLOW, `${memberType} ${path}`);
    }
  }
});

test('파트너가 아니면 파트너 화면에서 나간다. 관리자는 /manager, 회원은 /403', () => {
  const paths = [...PARTNER_NAV.map((nav) => nav.href), '/manager/partner', '/manager/partner/stops/'];
  for (const path of paths) {
    for (const rule of [PARTNER_RULE, {}]) {
      for (const memberType of ADMINS) {
        assert.deepEqual(decideAccess(path, rule, user(memberType)), redirect('/manager'), `${memberType} ${path}`);
      }
      for (const memberType of ['MEMBER', 'BUSINESS']) {
        assert.deepEqual(decideAccess(path, rule, user(memberType)), redirect('/403'), `${memberType} ${path}`);
      }
    }
  }
});

test('파트너 화면에서는 이메일 인증보다 회원 유형을 먼저 본다', () => {
  const rule = { ...PARTNER_RULE, requireEmailVerified: true };
  assert.deepEqual(decideAccess(PARTNER_HOME, rule, user('ADMIN_USER', false)), redirect('/manager'));
  assert.deepEqual(decideAccess(PARTNER_HOME, rule, user('MEMBER', false)), redirect('/403'));
});

test('예약 관리와 새 메뉴 셋의 화면: 일반 관리자는 403, 최고 관리자와 개발자 관리자는 들어간다', () => {
  for (const nav of [RESERVATION_NAV, PARTNER_BOOKING_NAV, SALES_ZONE_NAV, STOP_GRADE_NAV]) {
    assert.deepEqual(decideAccess(nav.href, ruleOf(nav), user('ADMIN_USER')), redirect('/403'), nav.label);
    assert.deepEqual(decideAccess(`${nav.href}/`, ruleOf(nav), user('ADMIN_USER')), redirect('/403'), nav.label);
    for (const memberType of ['ADMIN_MASTER', 'ADMIN_DEVELOPER']) {
      assert.deepEqual(decideAccess(nav.href, ruleOf(nav), user(memberType)), ALLOW, `${nav.label} ${memberType}`);
    }
  }
});

test('이메일 인증이 필요한 화면은 인증 화면으로 보내고, 권한보다 먼저 본다', () => {
  const rule = { requireEmailVerified: true };
  assert.deepEqual(decideAccess('/reservation/new', rule, user('MEMBER', false)), redirect('/verify-email'));
  assert.deepEqual(decideAccess('/reservation/new', rule, user('MEMBER')), ALLOW);
  assert.deepEqual(
    decideAccess('/reservation/new', { ...rule, requirePermission: 'WRITE' }, user('MEMBER', false)),
    redirect('/verify-email'),
  );
  // 요구하지 않는 화면은 인증 전에도 들어간다.
  assert.deepEqual(decideAccess('/mypage', {}, user('MEMBER', false)), ALLOW);
  assert.deepEqual(decideAccess('/mypage', { requireEmailVerified: false }, user('MEMBER', false)), ALLOW);
});

test('권한이 없으면 403이다', () => {
  assert.deepEqual(decideAccess('/reservation/new', { requirePermission: 'WRITE' }, user('MEMBER')), redirect('/403'));
  assert.deepEqual(decideAccess('/reservation/new', { requirePermission: 'WRITE' }, user('BUSINESS')), ALLOW);
  assert.deepEqual(decideAccess('/manager', MANAGER_RULE, user('BUSINESS')), redirect('/403'));
  assert.deepEqual(decideAccess('/manager', MANAGER_RULE, user('ADMIN_USER')), ALLOW);
});

test('회원 유형 조건은 하나로도 목록으로도 받고, 목록이면 하나만 맞으면 된다', () => {
  const decide = (requireMemberType, memberType) => decideAccess('/manager/role', { requireMemberType }, user(memberType));
  assert.deepEqual(decide('ADMIN_MASTER', 'ADMIN_MASTER'), ALLOW);
  assert.deepEqual(decide('ADMIN_MASTER', 'ADMIN_DEVELOPER'), redirect('/403'));
  const both = Object.freeze(['ADMIN_MASTER', 'ADMIN_DEVELOPER']);
  assert.deepEqual(decide(both, 'ADMIN_DEVELOPER'), ALLOW);
  assert.deepEqual(decide(both, 'ADMIN_USER'), redirect('/403'));
});

test('권한과 회원 유형을 모두 만족해야 한다', () => {
  const rule = { requirePermission: 'MANAGE', requireMemberType: ['ADMIN_MASTER'] };
  assert.deepEqual(decideAccess('/manager/role', rule, { ...user('ADMIN_MASTER'), permissions: ['READ'] }), redirect('/403'));
  assert.deepEqual(decideAccess('/manager/role', rule, user('ADMIN_USER')), redirect('/403'));
  assert.deepEqual(decideAccess('/manager/role', rule, user('ADMIN_MASTER')), ALLOW);
});

test('보낸 곳에서 다시 판단하면 들어갈 수 있다(계속 도는 이동이 없다)', () => {
  // 화면마다 실제로 거는 조건. 403과 이메일 인증 화면은 가드가 없다.
  const rules = new Map([
    ['/manager', MANAGER_RULE],
    ['/manager/password', {}],
    ['/reservation', {}],
    ['/reservation/new', { requireEmailVerified: true }],
    ['/mypage', {}],
    ...MANAGER_NAV.flatMap((group) => group.items).map((nav) => [nav.href, { ...MANAGER_RULE, ...ruleOf(nav) }]),
    ...PARTNER_NAV.map((nav) => [nav.href, ruleOf(nav)]),
  ]);
  const destinations = new Map([...rules, ['/403', {}], ['/verify-email', {}]]);

  for (const [path, rule] of rules) {
    for (const memberType of MEMBER_TYPES) {
      for (const emailVerified of [true, false]) {
        const label = `${memberType} ${path} emailVerified=${emailVerified}`;
        const visitor = user(memberType, emailVerified);
        const decision = decideAccess(path, rule, visitor);
        if (decision.kind === 'allow') continue;
        assert.equal(decision.kind, 'redirect', label);
        assert.notEqual(decision.to, path, label);
        assert.ok(destinations.has(decision.to), `${label} → ${decision.to}`);
        assert.deepEqual(decideAccess(decision.to, destinations.get(decision.to), visitor), ALLOW, `${label} → ${decision.to}`);
      }
    }
  }
});
