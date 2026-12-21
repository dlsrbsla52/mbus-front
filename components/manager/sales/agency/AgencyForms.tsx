'use client';

import { useId, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import ConfirmDialog from '@/components/common/ConfirmDialog';
import Drawer from '@/components/common/Drawer';
import FormField, { Select, TextInput } from '@/components/common/FormField';
import { AdminSalesAgencyService } from '@/lib/api/admin/sales';
import { kstToday } from '@/lib/api/date-serializer';
import {
  SALES_AGENCY_STATUSES,
  SALES_AGENCY_STATUS_LABEL,
  type SalesAgency,
  type SalesAgencyRateInput,
} from '@/lib/api/sales-model';
import {
  AGENCY_NAME_MAX_LENGTH,
  salesAgencyCreateSchema,
  salesAgencyRateFormDefaults,
  salesAgencyRateFormSchema,
  salesAgencyUpdateSchema,
  type SalesAgencyCreateFormValues,
  type SalesAgencyRateFormValues,
  type SalesAgencyUpdateFormValues,
} from '@/lib/sales/validation';
import { EffectiveFromField, NumberField, ReasonField } from '../version/fields';
import { FormError, errorText, primaryButton, secondaryButton } from '../shared';

/** 대행사 등록 드로어. 등록하면 그 대행사를 돌려줘 바로 상세(요율 등록)를 열 수 있게 한다. */
export function AgencyCreateDrawer({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (agency: SalesAgency) => void | Promise<void>;
}) {
  const formId = useId();
  const [serverError, setServerError] = useState('');
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SalesAgencyCreateFormValues>({
    resolver: zodResolver(salesAgencyCreateSchema),
    defaultValues: { name: '' },
  });

  const onSubmit = async (values: SalesAgencyCreateFormValues) => {
    setServerError('');
    try {
      await onCreated(await AdminSalesAgencyService.create(values));
    } catch (e) {
      setServerError(errorText(e, '파트너를 등록하지 못했습니다.'));
    }
  };

  return (
    <Drawer
      open
      onClose={onClose}
      size="md"
      busy={isSubmitting}
      title="파트너 등록"
      description="계약을 대신 판매하는 회사입니다. 등록한 뒤 상세에서 로그인 계정을 만들고 수수료율을 등록합니다."
      footer={
        <>
          <button type="button" onClick={onClose} disabled={isSubmitting} className={secondaryButton}>
            취소
          </button>
          <button type="submit" form={formId} disabled={isSubmitting} className={primaryButton}>
            {isSubmitting ? '등록 중…' : '등록'}
          </button>
        </>
      }
    >
      <form id={formId} onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
        <FormError message={serverError} />
        <FormField label="파트너 이름" htmlFor={`${formId}-name`} required error={errors.name?.message}>
          <TextInput
            id={`${formId}-name`}
            maxLength={AGENCY_NAME_MAX_LENGTH}
            autoComplete="off"
            invalid={!!errors.name}
            {...register('name')}
          />
        </FormField>
      </form>
    </Drawer>
  );
}

/**
 * 대행사 이름·상태 수정 폼(대행사 상세 드로어 안). 실행 줄은 드로어가 `formId` 로 잇는다.
 * 거래 중지로 바꾸면 백엔드가 그 회사 계정을 모두 로그아웃시키므로 저장하기 전에 확인받는다.
 */
export function AgencyInfoForm({
  formId,
  agency,
  onSaved,
  onSubmittingChange,
}: {
  formId: string;
  agency: SalesAgency;
  onSaved: (agency: SalesAgency) => void | Promise<void>;
  onSubmittingChange?: (submitting: boolean) => void;
}) {
  const [serverError, setServerError] = useState('');
  const [suspendValues, setSuspendValues] = useState<SalesAgencyUpdateFormValues | null>(null);
  const [saving, setSaving] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<SalesAgencyUpdateFormValues>({
    resolver: zodResolver(salesAgencyUpdateSchema),
    defaultValues: { name: agency.name, status: agency.status },
  });

  const save = async (values: SalesAgencyUpdateFormValues) => {
    setServerError('');
    setSaving(true);
    onSubmittingChange?.(true);
    try {
      await onSaved(await AdminSalesAgencyService.update(agency.id, values));
    } catch (e) {
      setServerError(errorText(e, '파트너를 수정하지 못했습니다.'));
    } finally {
      setSuspendValues(null);
      setSaving(false);
      onSubmittingChange?.(false);
    }
  };

  const onSubmit = (values: SalesAgencyUpdateFormValues) => {
    if (values.status === 'INACTIVE' && agency.status !== 'INACTIVE') {
      setSuspendValues(values);
      return;
    }
    return save(values);
  };

  return (
    <>
      <form id={formId} onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
        <FormError message={serverError} />
        <FormField label="파트너 이름" htmlFor={`${formId}-name`} required error={errors.name?.message}>
          <TextInput
            id={`${formId}-name`}
            maxLength={AGENCY_NAME_MAX_LENGTH}
            autoComplete="off"
            invalid={!!errors.name}
            {...register('name')}
          />
        </FormField>
        <FormField
          label="상태"
          htmlFor={`${formId}-status`}
          required
          error={errors.status?.message}
          hint="거래를 멈춘 파트너는 새 계약의 판매 채널로 선택하지 않습니다. 기존 계약과 수수료율 이력은 남습니다."
        >
          <Select id={`${formId}-status`} invalid={!!errors.status} {...register('status')}>
            {SALES_AGENCY_STATUSES.map((status) => (
              <option key={status} value={status}>
                {SALES_AGENCY_STATUS_LABEL[status]}
              </option>
            ))}
          </Select>
        </FormField>
      </form>
      <ConfirmDialog
        open={suspendValues != null}
        tone="danger"
        title="거래 중지"
        message="이 회사 계정이 모두 로그아웃됩니다. 거래 중으로 바꿀 때까지 로그인할 수 없습니다. 이미 잡은 부킹은 그대로 남습니다."
        confirmLabel="거래 중지"
        busy={saving}
        onConfirm={() => suspendValues && void save(suspendValues)}
        onCancel={() => setSuspendValues(null)}
      />
    </>
  );
}

/** 대행사 새 요율 입력 폼. 지금 요율을 미리 채우고, 검증을 통과하면 등록 전 확인으로 넘긴다(`onNext`). */
export function AgencyRateForm({
  formId,
  base,
  onNext,
}: {
  formId: string;
  base: { rate: number } | null;
  onNext: (input: SalesAgencyRateInput) => void;
}) {
  const today = kstToday();
  const schema = useMemo(() => salesAgencyRateFormSchema(today), [today]);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<SalesAgencyRateFormValues, unknown, SalesAgencyRateInput>({
    resolver: zodResolver(schema),
    defaultValues: salesAgencyRateFormDefaults(base),
  });
  return (
    <form id={formId} onSubmit={handleSubmit(onNext)} className="flex flex-col gap-4" noValidate>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <NumberField
          id={`${formId}-rate`}
          label="고정 수수료율"
          unit="%"
          decimal
          error={errors.rate?.message}
          hint="파트너 판매분에는 개수·금액·지역과 상관없이 이 수수료율 하나를 씁니다."
          {...register('rate')}
        />
        <EffectiveFromField
          id={`${formId}-effective-from`}
          kind="AGENCY_RATE"
          today={today}
          error={errors.effectiveFrom?.message}
          {...register('effectiveFrom')}
        />
      </div>
      <ReasonField id={`${formId}-reason`} error={errors.reason?.message} {...register('reason')} />
    </form>
  );
}
