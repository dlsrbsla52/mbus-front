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
import { canAccessNavItem, visibleNavGroups } from './nav-access.ts';

const ADMIN_PERMISSIONS = ['READ', 'WRITE', 'MANAGE'];
const admin = (memberType) => ({ memberType, permissions: ADMIN_PERMISSIONS });
const PARTNER = { memberType: 'PARTNER', permissions: ['READ', 'WRITE'] };
const TOP_ADMINS = [admin('ADMIN_MASTER'), admin('ADMIN_DEVELOPER')];
const EVERY_ADMIN = [...TOP_ADMINS, admin('ADMIN_USER')];

/** 최고 관리자와 개발자 관리자만 보는 메뉴. */
const TOP_ADMIN_MENUS = [RESERVATION_NAV, PARTNER_BOOKING_NAV, SALES_ZONE_NAV, STOP_GRADE_NAV];

const hrefs = (groups) => groups.flatMap((group) => group.items.map((item) => item.href));
const item = (label, rule = {}) => ({ label, href: `/manager/${label}`, icon: 'Map', ...rule });

test('메뉴 이름과 주소', () => {
  assert.deepEqual(
    [...TOP_ADMIN_MENUS, ...PARTNER_NAV].map(({ label, href }) => [label, href]),
    [
      ['예약 관리', '/manager/reservation'],
      ['부킹 관리', '/manager/partner-booking'],
      // 설계 변경 2: 구역은 막는 기준이 아니라 요율을 가르는 기준이다.
      ['판매 구역(요율 기준)', '/manager/sales/zone'],
      ['정류장 등급', '/manager/stop-grade'],
      ['정류장 찾기', '/manager/partner/stops'],
      ['부킹 현황판', '/manager/partner/board'],
      ['내 부킹', '/manager/partner/bookings'],
    ],
  );
});

test('예약 관리와 새 메뉴 셋은 최고 관리자와 개발자 관리자만 들어간다', () => {
  for (const nav of TOP_ADMIN_MENUS) {
    for (const user of TOP_ADMINS) assert.equal(canAccessNavItem(nav, user), true, `${nav.label} ${user.memberType}`);
    for (const user of [admin('ADMIN_USER'), PARTNER, null]) {
      assert.equal(canAccessNavItem(nav, user), false, `${nav.label} ${user?.memberType}`);
    }
  }
});

test('파트너 메뉴는 파트너만 들어간다', () => {
  for (const nav of PARTNER_NAV) {
    assert.equal(canAccessNavItem(nav, PARTNER), true, nav.label);
    for (const user of [...EVERY_ADMIN, null]) assert.equal(canAccessNavItem(nav, user), false, nav.label);
  }
});

test('사이드바: 일반 관리자에게는 예약 관리와 새 메뉴 셋이 없다', () => {
  const visible = hrefs(visibleNavGroups(MANAGER_NAV, admin('ADMIN_USER')));
  for (const nav of TOP_ADMIN_MENUS) assert.equal(visible.includes(nav.href), false, nav.label);
  assert.ok(visible.includes('/manager'));
});

test('사이드바: 최고 관리자와 개발자 관리자에게는 예약 관리와 새 메뉴 셋이 있다', () => {
  for (const user of TOP_ADMINS) {
    const visible = hrefs(visibleNavGroups(MANAGER_NAV, user));
    for (const nav of TOP_ADMIN_MENUS) assert.ok(visible.includes(nav.href), `${nav.label} ${user.memberType}`);
  }
});

test('사이드바: 파트너에게는 조건이 없는 메뉴까지 하나도 보이지 않는다', () => {
  assert.deepEqual(visibleNavGroups(MANAGER_NAV, PARTNER), []);
  assert.deepEqual(visibleNavGroups([{ title: '조건 없음', items: [item('open')] }], PARTNER), []);
});

test('사이드바: 들어갈 수 있는 항목만 순서대로 남기고 빈 묶음은 뺀다', () => {
  const open = item('open');
  const top = item('top', { requirePermission: 'MANAGE', requireMemberType: ['ADMIN_MASTER', 'ADMIN_DEVELOPER'] });
  const write = item('write', { requirePermission: 'WRITE' });
  const groups = [
    { title: '섞임', items: [top, open, write] },
    { title: '최고 관리자만', items: [top] },
    { title: '원래 빈 묶음', items: [] },
    { title: '조건 없음', items: [open] },
  ];

  assert.deepEqual(visibleNavGroups(groups, admin('ADMIN_USER')), [
    { title: '섞임', items: [open, write] },
    { title: '조건 없음', items: [open] },
  ]);
  assert.deepEqual(visibleNavGroups(groups, admin('ADMIN_MASTER')), [groups[0], groups[1], groups[3]]);
  assert.deepEqual(visibleNavGroups([], admin('ADMIN_MASTER')), []);
});

test('사이드바: 로그인 전이면 조건이 없는 항목만 남는다', () => {
  const open = item('open');
  const groups = [
    { title: '섞임', items: [open, item('write', { requirePermission: 'WRITE' })] },
    { title: '유형 조건', items: [item('admin', { requireMemberType: ['ADMIN_USER'] })] },
  ];
  for (const user of [null, undefined]) {
    assert.deepEqual(visibleNavGroups(groups, user), [{ title: '섞임', items: [open] }]);
  }
});

test('사이드바: 화면 가드와 같은 조건으로 고르고 메뉴 상수를 바꾸지 않는다', () => {
  const before = structuredClone(MANAGER_NAV);
  for (const user of EVERY_ADMIN) {
    const expected = MANAGER_NAV.flatMap((group) => group.items).filter((nav) => canAccessNavItem(nav, user));
    assert.deepEqual(hrefs(visibleNavGroups(MANAGER_NAV, user)), expected.map((nav) => nav.href), user.memberType);
  }
  assert.deepEqual(MANAGER_NAV, before);
});
