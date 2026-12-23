import assert from 'node:assert/strict';
import test from 'node:test';
import { NO_EXPIRY_LABEL } from '../partner/hold-expiry.ts';
import {
  MAX_HOLD_DAYS,
  MIN_HOLD_DAYS,
  holdDaysText,
  settingFormValues,
  toSettingRequest,
  validateSettingForm,
} from './setting.ts';

// 설계 변경 3·4·8장: 기본 유지 기간은 만료 없음 또는 1~365일.
const form = (defaultHoldDays, noExpiry = false) => ({ noExpiry, defaultHoldDays });

const assertMessage = (value, label) => {
  assert.equal(typeof value, 'string', label);
  assert.notEqual(value.trim(), '', label);
};

test('넣을 수 있는 일수는 1~365일이다', () => {
  assert.equal(MIN_HOLD_DAYS, 1);
  assert.equal(MAX_HOLD_DAYS, 365);
});

// ─── 검사 ────────────────────────────────────────────────────────────────────

test('일수는 1~365일이고 0일과 366일은 오류다', () => {
  for (const days of ['1', '2', '7', '364', '365']) assert.equal(validateSettingForm(form(days)), null, days);
  for (const days of ['0', '366']) assertMessage(validateSettingForm(form(days)), days);
});

test('일수가 비었거나 정수가 아니면 오류다', () => {
  for (const days of ['', '   ', '-1', '1.5', '7일', 'abc', '1e2']) {
    assertMessage(validateSettingForm(form(days)), JSON.stringify(days));
  }
});

test('일수의 앞뒤 공백은 뺀다', () => {
  assert.equal(validateSettingForm(form(' 7 ')), null);
});

test('만료 없음이면 일수 칸을 보지 않는다', () => {
  for (const days of ['', '0', '366', 'abc', '7']) {
    assert.equal(validateSettingForm(form(days, true)), null, JSON.stringify(days));
  }
});

// ─── 요청 본문 ───────────────────────────────────────────────────────────────

test('만료 없음이면 일수 칸을 만들지 않는다', () => {
  for (const days of ['', '7']) {
    const request = toSettingRequest(form(days, true));
    assert.deepEqual(request, { noExpiry: true });
    assert.equal(Object.hasOwn(request, 'defaultHoldDays'), false);
  }
});

test('일수는 숫자로 보낸다', () => {
  assert.deepEqual(toSettingRequest(form('7')), { noExpiry: false, defaultHoldDays: 7 });
  assert.deepEqual(toSettingRequest(form(' 365 ')), { noExpiry: false, defaultHoldDays: 365 });
  assert.deepEqual(toSettingRequest(form('1')), { noExpiry: false, defaultHoldDays: 1 });
});

test('검사를 통과하지 않는 일수는 보내지 않고 던진다', () => {
  // 올바른 값은 통과해야 한다. 늘 던지는 함수가 이 테스트를 통과하지 못하게 한다.
  assert.deepEqual(toSettingRequest(form('7')), { noExpiry: false, defaultHoldDays: 7 });
  for (const days of ['', '0', '366', 'abc', '1.5']) {
    assert.throws(() => toSettingRequest(form(days)), JSON.stringify(days));
  }
});

// ─── 폼 채우기와 보여 주기 ───────────────────────────────────────────────────

test('저장된 설정으로 폼을 채운다', () => {
  assert.deepEqual(settingFormValues({ noExpiry: true }), { noExpiry: true, defaultHoldDays: '' });
  assert.deepEqual(settingFormValues({ noExpiry: false, defaultHoldDays: 7 }), { noExpiry: false, defaultHoldDays: '7' });
});

test('채운 폼은 다시 같은 요청이 된다', () => {
  for (const setting of [{ noExpiry: true }, { noExpiry: false, defaultHoldDays: 1 }, { noExpiry: false, defaultHoldDays: 365 }]) {
    assert.deepEqual(toSettingRequest(settingFormValues(setting)), setting, JSON.stringify(setting));
  }
});

test('설정을 글로 보여 준다', () => {
  assert.equal(holdDaysText({ noExpiry: true }), NO_EXPIRY_LABEL);
  assert.equal(holdDaysText({ noExpiry: false, defaultHoldDays: 7 }), '7일');
  assert.equal(holdDaysText({ noExpiry: false, defaultHoldDays: 365 }), '365일');
});
