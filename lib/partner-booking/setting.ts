import type { BookingSetting, BookingSettingInput } from '../api/booking-approval-model';
import { NO_EXPIRY_LABEL } from '../partner/hold-expiry';

/** 기본 유지 기간으로 넣을 수 있는 일수. */
export const MIN_HOLD_DAYS = 1;
export const MAX_HOLD_DAYS = 365;

/** 부킹 관리 화면의 "기본 유지 기간" 폼. */
export interface SettingFormValues {
  /** 켜면 만료 없음. 일수 칸은 보지 않는다. */
  noExpiry: boolean;
  /** 일수 칸의 글자. */
  defaultHoldDays: string;
}

/** 저장된 설정으로 폼을 채운다. 만료 없음이면 `{ noExpiry: true, defaultHoldDays: '' }`, 아니면 일수를 글자로 넣는다. */
export function settingFormValues(setting: BookingSetting): SettingFormValues {
  return setting.noExpiry
    ? { noExpiry: true, defaultHoldDays: '' }
    : { noExpiry: false, defaultHoldDays: String(setting.defaultHoldDays ?? '') };
}

/**
 * 일수 칸의 오류. 문제가 없으면 `null`. 만료 없음이면 일수 칸이 비었거나 틀려도 `null`이다.
 * 아니면 앞뒤 공백을 뺀 값이 숫자로만 된 정수이고 1~365여야 한다. 빈 값, 0, 366, 소수, 음수, 글자는 오류다.
 */
export function validateSettingForm(values: SettingFormValues): string | null {
  if (values.noExpiry) return null;
  const days = values.defaultHoldDays.trim();
  if (!/^\d+$/.test(days) || Number(days) < MIN_HOLD_DAYS || Number(days) > MAX_HOLD_DAYS) {
    return `기본 유지 기간은 ${MIN_HOLD_DAYS}~${MAX_HOLD_DAYS}일로 입력하세요.`;
  }
  return null;
}

/**
 * 요청 본문. 만료 없음이면 `{ noExpiry: true }`이고 `defaultHoldDays` 칸을 만들지 않는다.
 * 아니면 `{ noExpiry: false, defaultHoldDays: 숫자 }`. `validateSettingForm`을 통과하지 않는 값이면 던진다.
 */
export function toSettingRequest(values: SettingFormValues): BookingSettingInput {
  if (values.noExpiry) return { noExpiry: true };
  const error = validateSettingForm(values);
  if (error) throw new Error(error);
  return { noExpiry: false, defaultHoldDays: Number(values.defaultHoldDays.trim()) };
}

/** 설정을 글로 보여 준다. 만료 없음이면 `NO_EXPIRY_LABEL`(`lib/partner/hold-expiry.ts`), 아니면 `7일`처럼 일수 뒤에 "일"을 붙인다. */
export function holdDaysText(setting: BookingSetting): string {
  return setting.noExpiry ? NO_EXPIRY_LABEL : `${setting.defaultHoldDays}일`;
}
