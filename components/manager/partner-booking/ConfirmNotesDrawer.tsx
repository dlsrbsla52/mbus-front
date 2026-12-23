'use client';

import { useId, useState, type FormEvent } from 'react';
import Drawer from '@/components/common/Drawer';
import FormField, { Textarea } from '@/components/common/FormField';
import { AdminPartnerBookingService } from '@/lib/api/admin/partner-booking';
import type { AdminPartnerBooking } from '@/lib/api/partner-model';
import { extractApiError, resultCodeOf } from '@/lib/api/result-codes';
import { stopNumberLabel } from '@/lib/api/stop-model';
import {
  CONFIRM_NOTE_FIELDS,
  CONFIRM_NOTE_MAX_LENGTH,
  confirmNotesErrorMessage,
  confirmNotesFormValues,
  toConfirmNotesRequest,
  validateConfirmNotes,
  type ConfirmNoteField,
  type ConfirmNotesValues,
} from '@/lib/partner-booking/confirm';
import { FormError, primaryButton, secondaryButton } from '../sales/shared';
import { CONFIRM_NOTE_LABEL } from './shared';

/**
 * 확정 한 건의 글자 칸 넷(시안·관리보고일자·교체·비고)만 고치는 드로어. 네 칸을 모두 보내 바꾸므로 비운 칸은 지워진다.
 * 확정 그룹과 이력은 그대로다.
 */
export default function ConfirmNotesDrawer({
  booking,
  onClose,
  onSaved,
  onFailed,
}: {
  booking: AdminPartnerBooking;
  onClose: () => void;
  onSaved: () => void;
  /** 저장하지 못했다. 그사이 상태가 바뀌었을 수 있어 다시 읽게 한다. */
  onFailed: () => void;
}) {
  const formId = useId();
  const [values, setValues] = useState<ConfirmNotesValues>(() => confirmNotesFormValues(booking.confirmation));
  const [errors, setErrors] = useState<Partial<Record<ConfirmNoteField, string>>>({});
  const [validated, setValidated] = useState(false);
  const [serverError, setServerError] = useState('');
  const [saving, setSaving] = useState(false);

  const change = (field: ConfirmNoteField, value: string) => {
    const next = { ...values, [field]: value };
    setValues(next);
    if (validated) setErrors(validateConfirmNotes(next));
  };

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const invalid = validateConfirmNotes(values);
    setValidated(true);
    setErrors(invalid);
    const first = CONFIRM_NOTE_FIELDS.find((field) => invalid[field]);
    if (first) {
      document.getElementById(`${formId}-${first}`)?.focus();
      return;
    }
    setServerError('');
    setSaving(true);
    try {
      await AdminPartnerBookingService.updateConfirmNotes(booking.bookingId, toConfirmNotesRequest(values));
      onSaved();
    } catch (e) {
      setServerError(
        confirmNotesErrorMessage(e) ??
          (resultCodeOf(e)
            ? extractApiError(e, '글자 칸을 저장하지 못했습니다.')
            : '저장 결과를 확인하지 못했습니다. 창을 닫고 상세에서 값을 확인한 뒤 다시 시도하세요.'),
      );
      setSaving(false);
      onFailed();
    }
  };

  return (
    <Drawer
      open
      onClose={onClose}
      busy={saving}
      title="시안·관리보고일자·교체·비고 수정"
      description={`${booking.stopName}(${stopNumberLabel({ arsNo: booking.arsNo ?? null })})의 확정 정보 가운데 글자 칸만 고칩니다. 비운 칸은 지워집니다.`}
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
        {CONFIRM_NOTE_FIELDS.map((field) => (
          <FormField
            key={field}
            label={CONFIRM_NOTE_LABEL[field]}
            htmlFor={`${formId}-${field}`}
            error={errors[field]}
            hint={`비워도 됩니다. ${values[field].trim().length}/${CONFIRM_NOTE_MAX_LENGTH}자`}
          >
            <Textarea id={`${formId}-${field}`} rows={2} value={values[field]} onChange={(event) => change(field, event.target.value)} />
          </FormField>
        ))}
      </form>
    </Drawer>
  );
}
