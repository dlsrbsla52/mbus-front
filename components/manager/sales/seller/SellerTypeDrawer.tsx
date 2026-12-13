'use client';

import { useId, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import Drawer from '@/components/common/Drawer';
import FormField, { Select } from '@/components/common/FormField';
import SkeletonBlock from '@/components/common/Skeleton';
import { useSellerTypePeriods } from '@/hooks/manager/sales/useSalesPolicy';
import { AdminSellerTypeService } from '@/lib/api/admin/sales';
import {
  PERIOD_STATUS_LABEL,
  SELLER_TYPES,
  SELLER_TYPE_LABEL,
  formatPeriod,
  type SellerTypePeriod,
  type SellerTypePeriodInput,
  type VersionStatus,
} from '@/lib/api/sales-model';
import { sellerTypeFormSchema, type LatestSellerTypePeriod, type SellerTypeFormValues } from '@/lib/sales/validation';
import VersionStatusBadge from '../version/VersionStatusBadge';
import { EffectiveFromField, ReasonField } from '../version/fields';
import { FormError, QueryError, errorText, primaryButton, secondaryButton } from '../shared';

/** 기간을 추가할 판매자. */
export interface SellerIdentity {
  memberId: string;
  memberName: string;
  loginId: string;
}

/**
 * 판매자 한 명의 판매자 유형 기간 드로어: 유형 변경 이력과 새 기간 등록. 시작일 하한은 마지막 기간으로 정하므로
 * 이력을 읽은 뒤에 폼을 연다. 이어지는 마지막 기간은 백엔드가 새 시작일 전날로 끝낸다.
 */
export default function SellerTypeDrawer({
  seller,
  today,
  onClose,
  onCreated,
}: {
  seller: SellerIdentity;
  /** 오늘(KST). 시작일 하한과 안내는 `lib/sales/validation.ts` 가 정한다. */
  today: string;
  onClose: () => void;
  onCreated: (message: string) => void | Promise<void>;
}) {
  const formId = useId();
  const periods = useSellerTypePeriods(seller.memberId);
  const [submitting, setSubmitting] = useState(false);

  return (
    <Drawer
      open
      onClose={onClose}
      size="md"
      busy={submitting}
      title="영업사원 유형 변경"
      description={`${seller.memberName || seller.loginId}(${seller.loginId})`}
      footer={
        <>
          <button type="button" onClick={onClose} disabled={submitting} className={secondaryButton}>
            취소
          </button>
          <button type="submit" form={formId} disabled={submitting || !periods.data} className={primaryButton}>
            {submitting ? '등록 중…' : '유형 변경 등록'}
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-6">
        <section aria-labelledby={`${formId}-history`} className="flex flex-col gap-2">
          <h3 id={`${formId}-history`} className="text-sm font-bold text-brand-black">
            유형 변경 이력
          </h3>
          {periods.error && !periods.data ? (
            <QueryError error={periods.error} fallback="유형 변경 이력을 불러오지 못했습니다." onRetry={() => void periods.mutate()} />
          ) : !periods.data ? (
            <SkeletonBlock lines={3} label="유형 변경 이력 불러오는 중" />
          ) : (
            <PeriodHistory periods={periods.versions} statuses={periods.statuses} />
          )}
        </section>
        {periods.data && (
          <SellerTypeForm
            formId={formId}
            memberId={seller.memberId}
            today={today}
            latest={periods.latest}
            onSubmittingChange={setSubmitting}
            onCreated={onCreated}
          />
        )}
      </div>
    </Drawer>
  );
}

function PeriodHistory({ periods, statuses }: { periods: SellerTypePeriod[]; statuses: ReadonlyMap<string, VersionStatus> }) {
  if (periods.length === 0) return <p className="text-sm text-brand-gray-500">등록된 유형이 없습니다. 유형을 등록하세요.</p>;
  return (
    <ul className="flex flex-col divide-y divide-brand-gray-100 rounded-md border border-brand-gray-200">
      {periods.map((period) => (
        <li key={period.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
          <span className="font-semibold text-brand-black">{SELLER_TYPE_LABEL[period.sellerType] ?? period.sellerType}</span>
          <span className="flex items-center gap-2">
            <span className="text-xs tabular-nums text-brand-gray-600">
              {formatPeriod(period.effectiveFrom, period.effectiveTo)}
            </span>
            <VersionStatusBadge status={statuses.get(period.id)} labels={PERIOD_STATUS_LABEL} />
          </span>
          {period.reason && <span className="w-full text-xs text-brand-gray-500">{period.reason}</span>}
        </li>
      ))}
    </ul>
  );
}

function SellerTypeForm({
  formId,
  memberId,
  today,
  latest,
  onSubmittingChange,
  onCreated,
}: {
  formId: string;
  memberId: string;
  today: string;
  latest: LatestSellerTypePeriod;
  onSubmittingChange: (submitting: boolean) => void;
  onCreated: (message: string) => void | Promise<void>;
}) {
  const schema = useMemo(() => sellerTypeFormSchema(today, latest), [today, latest]);
  const [serverError, setServerError] = useState('');
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<SellerTypeFormValues, unknown, SellerTypePeriodInput>({
    resolver: zodResolver(schema),
    defaultValues: { effectiveFrom: '', reason: '' },
  });

  const onSubmit = async (input: SellerTypePeriodInput) => {
    setServerError('');
    onSubmittingChange(true);
    try {
      await AdminSellerTypeService.create(memberId, input);
      await onCreated(`${input.effectiveFrom}부터 ${SELLER_TYPE_LABEL[input.sellerType]}으로 등록했습니다.`);
    } catch (e) {
      setServerError(errorText(e, '영업사원 유형을 등록하지 못했습니다.'));
    } finally {
      onSubmittingChange(false);
    }
  };

  return (
    <form id={formId} onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-4">
      <h3 className="text-sm font-bold text-brand-black">유형 변경</h3>
      <FormError message={serverError} />
      <FormField label="영업사원 유형" htmlFor={`${formId}-type`} required error={errors.sellerType?.message}>
        <Select id={`${formId}-type`} defaultValue="" invalid={!!errors.sellerType} {...register('sellerType')}>
          <option value="" disabled>
            선택하세요
          </option>
          {SELLER_TYPES.map((type) => (
            <option key={type} value={type}>
              {SELLER_TYPE_LABEL[type]}
            </option>
          ))}
        </Select>
      </FormField>
      <EffectiveFromField
        id={`${formId}-effective-from`}
        kind="SELLER_TYPE"
        today={today}
        latest={latest}
        error={errors.effectiveFrom?.message}
        {...register('effectiveFrom')}
      />
      <ReasonField id={`${formId}-reason`} error={errors.reason?.message} {...register('reason')} />
    </form>
  );
}
