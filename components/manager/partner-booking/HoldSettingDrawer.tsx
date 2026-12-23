'use client';

import { useId, useState, type FormEvent } from 'react';
import Drawer from '@/components/common/Drawer';
import FormField, { TextInput } from '@/components/common/FormField';
import { AdminPartnerBookingService } from '@/lib/api/admin/partner-booking';
import type { BookingSetting } from '@/lib/api/booking-approval-model';
import {
  MAX_HOLD_DAYS,
  MIN_HOLD_DAYS,
  settingFormValues,
  toSettingRequest,
  validateSettingForm,
  type SettingFormValues,
} from '@/lib/partner-booking/setting';
import { NO_EXPIRY_LABEL } from '@/lib/partner/hold-expiry';
import { FormError, errorText, primaryButton, secondaryButton } from '../sales/shared';

const RADIO = 'mt-0.5 h-4 w-4 accent-brand-black focus:outline-none focus:ring-2 focus:ring-brand-blue';

/**
 * 기본 유지 기간 바꾸기: 만료 없음, 또는 1~365일. 신청과 승인 때 이 값으로 만료 일시를 정하고,
 * 바꿔도 이미 있는 부킹의 만료 일시는 그대로다(그 부킹은 기한 변경으로 바꾼다).
 */
export default function HoldSettingDrawer({
  setting,
  onClose,
  onSaved,
}: {
  setting: BookingSetting;
  onClose: () => void;
  onSaved: (setting: BookingSetting) => void | Promise<void>;
}) {
  const formId = useId();
  const [values, setValues] = useState<SettingFormValues>(() => settingFormValues(setting));
  const [error, setError] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);
  const [serverError, setServerError] = useState('');
  const [saving, setSaving] = useState(false);

  const change = (next: SettingFormValues) => {
    setValues(next);
    if (checked) setError(validateSettingForm(next));
  };

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const invalid = validateSettingForm(values);
    setChecked(true);
    setError(invalid);
    if (invalid) {
      document.getElementById(`${formId}-days`)?.focus();
      return;
    }
    setServerError('');
    setSaving(true);
    try {
      await onSaved(await AdminPartnerBookingService.updateSetting(toSettingRequest(values)));
    } catch (e) {
      setServerError(errorText(e, '기본 유지 기간을 저장하지 못했습니다.'));
      setSaving(false);
    }
  };

  return (
    <Drawer
      open
      onClose={onClose}
      size="md"
      busy={saving}
      title="기본 유지 기간"
      description="파트너가 신청할 때와 관리자가 승인할 때 이 기간으로 만료 일시를 정합니다. 바꿔도 이미 있는 부킹의 만료 일시는 그대로입니다."
      footer={
        <>
          <button type="button" onClick={onClose} disabled={saving} className={secondaryButton}>
            취소
          </button>
          <button type="submit" form={formId} disabled={saving} className={primaryButton}>
            {saving ? '저장 중…' : '저장'}
          </button>
        </>
      }
    >
      <form id={formId} onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <FormError message={serverError} />
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-1 text-sm font-semibold text-brand-black">새 부킹의 유지 기간</legend>
          <label className="flex items-start gap-2 text-sm text-brand-black">
            <input
              type="radio"
              name="noExpiry"
              checked={values.noExpiry}
              onChange={() => change({ ...values, noExpiry: true })}
              className={RADIO}
            />
            <span>
              {NO_EXPIRY_LABEL}
              <span className="block text-xs text-brand-gray-500">
                가부킹 취소나 계약 전환 전까지 풀리지 않습니다. 회사 한도가 차면 가부킹을 취소해 비웁니다.
              </span>
            </span>
          </label>
          <label className="flex items-start gap-2 text-sm text-brand-black">
            <input
              type="radio"
              name="noExpiry"
              checked={!values.noExpiry}
              onChange={() => change({ ...values, noExpiry: false })}
              className={RADIO}
            />
            <span>기간을 정합니다</span>
          </label>
          <div className="pl-6">
            <FormField
              label="유지 일수"
              htmlFor={`${formId}-days`}
              required={!values.noExpiry}
              error={values.noExpiry ? null : error}
              hint={`${MIN_HOLD_DAYS}~${MAX_HOLD_DAYS}일. 신청하거나 승인한 때부터 셉니다.`}
            >
              <div className="flex items-center gap-2">
                <div className="w-28">
                <TextInput
                  id={`${formId}-days`}
                  inputMode="numeric"
                  value={values.defaultHoldDays}
                  disabled={values.noExpiry}
                  autoComplete="off"
                  className="text-right tabular-nums disabled:bg-brand-gray-50 disabled:text-brand-gray-400"
                  onChange={(event) => change({ ...values, defaultHoldDays: event.target.value })}
                />
                </div>
                <span className="text-sm text-brand-gray-700">일</span>
              </div>
            </FormField>
          </div>
        </fieldset>
      </form>
    </Drawer>
  );
}
