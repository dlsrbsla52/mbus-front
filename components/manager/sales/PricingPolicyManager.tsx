'use client';

import useSWR from 'swr';
import { useMemo, useState } from 'react';
import { useFieldArray, useForm, type Control, type FieldErrors, type UseFormRegister } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Plus, Trash2, X } from 'lucide-react';
import PageHeader from '@/components/common/PageHeader';
import DataTable, { type DataTableColumn } from '@/components/common/DataTable';
import EmptyState from '@/components/common/EmptyState';
import Modal from '@/components/common/Modal';
import FormField, { TextInput } from '@/components/common/FormField';
import {
  CellInput,
  FormError,
  InfoItem,
  QueryError,
  SuccessMessage,
  VersionStatusBadge,
  dangerButton,
  errorText,
  formatDateTime,
  primaryButton,
  secondaryButton,
} from '@/components/manager/sales/shared';
import { AdminPricingPolicyService } from '@/lib/api/admin/pricing-policy';
import { kstToday } from '@/lib/api/date-serializer';
import { RESULT_CODES, resultCodeOf } from '@/lib/api/result-codes';
import {
  PAYMENT_PLANS,
  PAYMENT_PLAN_LABEL,
  canDeletePricingPolicy,
  discountTierSummary,
  formatRate,
  formatWon,
  resolveVersionStatuses,
  sortVersionsDesc,
  type PaymentPlan,
  type PricingPolicy,
  type VersionStatus,
} from '@/lib/api/sales-model';
import {
  PRICING_LIMITS,
  earliestEffectiveFrom,
  effectiveFromHint,
  pricingPolicyFormDefaults,
  pricingPolicyFormSchema,
  toPricingPolicyInput,
  type PricingPolicyFormValues,
} from '@/lib/sales/validation';

const monthRange = (min: number, max: number) => (min === max ? `${min}개월` : `${min}~${max}개월`);

/** 판매 조건 판 목록·상세·새 판 등록·시작 전 판 삭제. */
export default function PricingPolicyManager() {
  const { data, error, isLoading, mutate } = useSWR('admin-pricing-policies', () => AdminPricingPolicyService.list());
  const today = kstToday();
  const policies = useMemo(() => sortVersionsDesc(data ?? []), [data]);
  const statuses = useMemo(() => resolveVersionStatuses(policies, today), [policies, today]);
  const hasCurrent = policies.some((policy) => statuses.get(policy.id) === 'CURRENT');
  const deletable = (policy: PricingPolicy) => canDeletePricingPolicy(policy, statuses.get(policy.id), today);

  const [detail, setDetail] = useState<PricingPolicy | null>(null);
  const [creating, setCreating] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');

  const onDelete = async (policy: PricingPolicy) => {
    if (!confirm(`${policy.effectiveFrom}부터 적용할 판매 조건을 삭제할까요? 삭제하면 되돌릴 수 없습니다.`)) return;
    setDeletingId(policy.id);
    setActionError('');
    setNotice('');
    try {
      await AdminPricingPolicyService.remove(policy.id);
      setDetail(null);
      setNotice(`${policy.effectiveFrom} 판을 삭제했습니다.`);
      await mutate();
    } catch (e) {
      setActionError(errorText(e, '판매 조건을 삭제하지 못했습니다.'));
    } finally {
      setDeletingId(null);
    }
  };

  const columns: DataTableColumn<PricingPolicy>[] = [
    {
      key: 'effectiveFrom',
      header: '적용 시작일',
      width: '170px',
      cell: (policy) => (
        <div className="flex flex-col items-start gap-1">
          <button
            type="button"
            onClick={() => setDetail(policy)}
            className="font-mono text-sm font-semibold text-brand-blue hover:underline"
          >
            {policy.effectiveFrom}
          </button>
          <VersionStatusBadge status={statuses.get(policy.id)} />
        </div>
      ),
    },
    ...PAYMENT_PLANS.map(
      (plan): DataTableColumn<PricingPolicy> => ({
        key: plan,
        header: `${PAYMENT_PLAN_LABEL[plan]} 할인·보너스`,
        cell: (policy) => (
          <div className="text-xs">
            <p className="text-brand-black">{discountTierSummary(policy.planRules[plan].discountTiers)}</p>
            <p className="mt-0.5 text-brand-gray-500">보너스 +{policy.planRules[plan].bonusMonths}개월</p>
          </div>
        ),
      }),
    ),
    {
      key: 'benefit',
      header: '혜택 개월',
      width: '100px',
      cell: (policy) => <span className="text-xs">{monthRange(policy.benefitMinMonths, policy.benefitMaxMonths)}</span>,
    },
    {
      key: 'surcharge',
      header: '단기 할증',
      width: '150px',
      cell: (policy) => (
        <span className="text-xs">
          {policy.shortTermSurchargeMonthly === 0
            ? '없음'
            : `월 ${formatWon(policy.shortTermSurchargeMonthly)} · ${policy.shortTermMaxMonths}개월 이하`}
        </span>
      ),
    },
    {
      key: 'actions',
      header: '',
      width: '80px',
      align: 'right',
      cell: (policy) =>
        deletable(policy) ? (
          <button
            type="button"
            onClick={() => void onDelete(policy)}
            disabled={deletingId === policy.id}
            aria-label={`${policy.effectiveFrom} 판 삭제`}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-danger hover:bg-danger-soft disabled:opacity-40"
          >
            <Trash2 className="h-3.5 w-3.5" />
            삭제
          </button>
        ) : null,
    },
  ];

  return (
    <>
      <PageHeader
        title="판매 조건"
        description="납부 방식별 할인 구간·보너스 개월, 단기 할증, 해지 조건을 적용 시작일별 판으로 관리합니다. 시작한 판은 고칠 수 없고, 바꾸려면 새 판을 등록합니다."
        actions={
          <button
            type="button"
            onClick={() => {
              setNotice('');
              setCreating(true);
            }}
            className={`inline-flex items-center gap-1.5 ${primaryButton}`}
          >
            <Plus className="h-4 w-4" />새 판 등록
          </button>
        }
      />

      <div className="flex flex-col gap-4">
        {data && !hasCurrent && (
          <p className="rounded-md border border-warning/40 bg-warning-soft px-4 py-3 text-sm text-amber-800">
            오늘 적용 중인 판매 조건이 없습니다. 판이 없으면 새 계약의 금액을 계산할 수 없습니다.
          </p>
        )}
        <SuccessMessage message={notice} />
        <FormError message={actionError} />
        {error && !data ? (
          <QueryError error={error} fallback="판매 조건을 불러오지 못했습니다." onRetry={() => void mutate()} />
        ) : (
          <DataTable
            columns={columns}
            rows={policies}
            rowKey={(policy) => policy.id}
            loading={isLoading}
            empty={
              <EmptyState
                title="등록된 판매 조건이 없습니다."
                description="첫 판을 등록하면 적용 시작일부터 새 계약에 쓰입니다."
              />
            }
          />
        )}
      </div>

      {detail && (
        <PricingPolicyDetailModal
          policy={detail}
          status={statuses.get(detail.id)}
          deletable={deletable(detail)}
          deleting={deletingId === detail.id}
          onDelete={() => void onDelete(detail)}
          onClose={() => setDetail(null)}
        />
      )}

      {creating && (
        <Modal open onClose={() => setCreating(false)} size="xl" title="판매 조건 새 판 등록">
          <PricingPolicyForm
            base={policies[0] ?? null}
            onCancel={() => setCreating(false)}
            onCreated={async (effectiveFrom) => {
              setCreating(false);
              setNotice(`${effectiveFrom}부터 적용할 판을 등록했습니다.`);
              await mutate();
            }}
          />
        </Modal>
      )}
    </>
  );
}

// ─── 상세 ─────────────────────────────────────────────────────────────────────

function PricingPolicyDetailModal({
  policy,
  status,
  deletable,
  deleting,
  onDelete,
  onClose,
}: {
  policy: PricingPolicy;
  status: VersionStatus | undefined;
  deletable: boolean;
  deleting: boolean;
  onDelete: () => void;
  onClose: () => void;
}) {
  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-mono">{policy.effectiveFrom}</span> 판매 조건
          <VersionStatusBadge status={status} />
        </span>
      }
      footer={
        <>
          {deletable && (
            <button type="button" onClick={onDelete} disabled={deleting} className={dangerButton}>
              {deleting ? '삭제 중…' : '이 판 삭제'}
            </button>
          )}
          <button type="button" onClick={onClose} className={secondaryButton}>
            닫기
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {PAYMENT_PLANS.map((plan) => (
            <section key={plan} className="rounded-lg border border-brand-gray-200 p-4">
              <h3 className="text-sm font-bold text-brand-black">{PAYMENT_PLAN_LABEL[plan]}</h3>
              <p className="mt-1 text-xs text-brand-gray-500">
                기간 보너스 +{policy.planRules[plan].bonusMonths}개월
              </p>
              <table className="mt-3 w-full text-sm">
                <thead>
                  <tr className="border-b border-brand-gray-200 text-xs text-brand-gray-500">
                    <th scope="col" className="py-1.5 text-left font-semibold">유상 정류장 수</th>
                    <th scope="col" className="py-1.5 text-right font-semibold">할인율</th>
                  </tr>
                </thead>
                <tbody>
                  {policy.planRules[plan].discountTiers.map((tier) => (
                    <tr key={tier.minPaidStops} className="border-b border-brand-gray-100 last:border-0">
                      <td className="py-1.5">{tier.minPaidStops}개 이상</td>
                      <td className="py-1.5 text-right font-mono">{formatRate(tier.discountRate)}</td>
                    </tr>
                  ))}
                  {policy.planRules[plan].discountTiers.length === 0 && (
                    <tr>
                      <td colSpan={2} className="py-2 text-xs text-brand-gray-500">
                        할인 구간이 없습니다.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </section>
          ))}
        </div>

        <dl className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
          <InfoItem label="혜택 적용 계약 개월">{monthRange(policy.benefitMinMonths, policy.benefitMaxMonths)}</InfoItem>
          <InfoItem label="단기 할증 월액">{formatWon(policy.shortTermSurchargeMonthly)}</InfoItem>
          <InfoItem label="단기 할증 적용 개월">{policy.shortTermMaxMonths}개월 이하</InfoItem>
          <InfoItem label="연간 무료 시안 변경">{policy.freeDesignChangesPerYear}회</InfoItem>
          <InfoItem label="해지 통보">해지 희망일 {policy.terminationNoticeDays}일 전까지</InfoItem>
          <InfoItem label="해지월 이후 청구">{policy.billingMonthsAfterTermination}개월</InfoItem>
          <InfoItem label="등록일시">{formatDateTime(policy.createdAt)}</InfoItem>
        </dl>
      </div>
    </Modal>
  );
}

// ─── 새 판 등록 ───────────────────────────────────────────────────────────────

function PricingPolicyForm({
  base,
  onCancel,
  onCreated,
}: {
  base: PricingPolicy | null;
  onCancel: () => void;
  onCreated: (effectiveFrom: string) => void | Promise<void>;
}) {
  const today = kstToday();
  const schema = useMemo(() => pricingPolicyFormSchema(today), [today]);
  const [serverError, setServerError] = useState('');
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<PricingPolicyFormValues>({
    resolver: zodResolver(schema),
    defaultValues: pricingPolicyFormDefaults(base),
  });

  const onSubmit = async (values: PricingPolicyFormValues) => {
    setServerError('');
    try {
      await AdminPricingPolicyService.create(toPricingPolicyInput(values));
      await onCreated(values.effectiveFrom);
    } catch (e) {
      const message = errorText(e, '판매 조건을 등록하지 못했습니다.');
      if (resultCodeOf(e) === RESULT_CODES.PRICING_SURCHARGE_OVERLAPS_BENEFIT) {
        // 할증 개월과 혜택 개월이 겹친다는 거절은 고칠 칸이 정해져 있으므로 그 칸에 단다.
        setError('shortTermMaxMonths', { type: 'server', message }, { shouldFocus: true });
        return;
      }
      setServerError(message);
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-6" noValidate>
      <FormError message={serverError} />
      {base && (
        <p className="rounded-md border border-brand-gray-200 bg-brand-gray-50 px-3 py-2 text-xs text-brand-gray-600">
          가장 최근 판(<span className="font-mono">{base.effectiveFrom}</span>)의 값을 채웠습니다. 바꿀 곳만 고치세요.
        </p>
      )}

      <div className="max-w-xs">
        <FormField
          label="적용 시작일"
          htmlFor="pricing-effective-from"
          required
          error={errors.effectiveFrom?.message}
          hint={effectiveFromHint('PRICING_POLICY', today)}
        >
          <TextInput
            id="pricing-effective-from"
            type="date"
            min={earliestEffectiveFrom('PRICING_POLICY', today)}
            max="9999-12-31"
            {...register('effectiveFrom')}
            invalid={!!errors.effectiveFrom}
          />
        </FormField>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {PAYMENT_PLANS.map((plan) => (
          <PlanRuleEditor key={plan} plan={plan} control={control} register={register} errors={errors} />
        ))}
      </div>

      <fieldset className="grid grid-cols-1 gap-4 rounded-lg border border-brand-gray-200 p-4 sm:grid-cols-2 lg:grid-cols-3">
        <legend className="px-1 text-sm font-bold text-brand-black">공통 조건</legend>
        <NumberField
          id="benefitMinMonths"
          label="혜택 최소 계약 개월"
          unit="개월"
          error={errors.benefitMinMonths?.message}
          hint={`이 개월 수 이상 계약에 할인·보너스를 줍니다(1~${PRICING_LIMITS.benefitMonths}).`}
          {...register('benefitMinMonths', { deps: ['benefitMaxMonths', 'shortTermMaxMonths'] })}
        />
        <NumberField
          id="benefitMaxMonths"
          label="혜택 최대 계약 개월"
          unit="개월"
          error={errors.benefitMaxMonths?.message}
          hint={`1~${PRICING_LIMITS.benefitMonths}`}
          {...register('benefitMaxMonths')}
        />
        <NumberField
          id="shortTermSurchargeMonthly"
          label="단기 할증 월액"
          unit="원"
          error={errors.shortTermSurchargeMonthly?.message}
          hint="0이면 할증하지 않습니다."
          {...register('shortTermSurchargeMonthly', { deps: ['shortTermMaxMonths'] })}
        />
        <NumberField
          id="shortTermMaxMonths"
          label="단기 할증 적용 개월(이하)"
          unit="개월"
          error={errors.shortTermMaxMonths?.message}
          hint={`0~${PRICING_LIMITS.shortTermMaxMonths}. 0이면 할증하지 않습니다. 할증 월액이 있으면 혜택 최소 계약 개월보다 작아야 합니다(겹치지 않게).`}
          {...register('shortTermMaxMonths')}
        />
        <NumberField
          id="freeDesignChangesPerYear"
          label="연간 무료 시안 변경"
          unit="회"
          error={errors.freeDesignChangesPerYear?.message}
          hint={`0~${PRICING_LIMITS.freeDesignChangesPerYear}`}
          {...register('freeDesignChangesPerYear')}
        />
        <NumberField
          id="terminationNoticeDays"
          label="해지 통보 일수"
          unit="일 전"
          error={errors.terminationNoticeDays?.message}
          hint={`0~${PRICING_LIMITS.terminationNoticeDays}`}
          {...register('terminationNoticeDays')}
        />
        <NumberField
          id="billingMonthsAfterTermination"
          label="해지월 이후 청구"
          unit="개월"
          error={errors.billingMonthsAfterTermination?.message}
          hint={`0~${PRICING_LIMITS.billingMonthsAfterTermination}`}
          {...register('billingMonthsAfterTermination')}
        />
      </fieldset>

      <div className="flex items-center justify-end gap-2 border-t border-brand-gray-200 pt-4">
        <button type="button" onClick={onCancel} disabled={isSubmitting} className={secondaryButton}>
          취소
        </button>
        <button type="submit" disabled={isSubmitting} className={primaryButton}>
          {isSubmitting ? '등록 중…' : '판 등록'}
        </button>
      </div>
    </form>
  );
}

function NumberField({
  id,
  label,
  unit,
  error,
  hint,
  ...rest
}: React.InputHTMLAttributes<HTMLInputElement> & { id: string; label: string; unit: string; error?: string; hint?: string }) {
  return (
    <FormField label={label} htmlFor={id} required error={error} hint={hint}>
      <div className="flex items-center gap-2">
        <TextInput id={id} inputMode="numeric" className="text-right font-mono" invalid={!!error} {...rest} />
        <span className="shrink-0 text-xs text-brand-gray-500">{unit}</span>
      </div>
    </FormField>
  );
}

/** 납부 방식 하나의 보너스 개월과 할인 구간 표 편집. */
function PlanRuleEditor({
  plan,
  control,
  register,
  errors,
}: {
  plan: PaymentPlan;
  control: Control<PricingPolicyFormValues>;
  register: UseFormRegister<PricingPolicyFormValues>;
  errors: FieldErrors<PricingPolicyFormValues>;
}) {
  const { fields, append, remove } = useFieldArray({ control, name: `plans.${plan}.discountTiers` });
  const planErrors = errors.plans?.[plan];
  const tableError = planErrors?.discountTiers?.root?.message ?? planErrors?.discountTiers?.message;
  const label = PAYMENT_PLAN_LABEL[plan];

  return (
    <section className="flex flex-col gap-3 rounded-lg border border-brand-gray-200 p-4" aria-label={`${label} 조건`}>
      <h3 className="text-sm font-bold text-brand-black">{label}</h3>

      <NumberField
        id={`bonus-${plan}`}
        label="기간 보너스"
        unit="개월"
        error={planErrors?.bonusMonths?.message}
        hint={`혜택 개월 범위의 계약에 청구 없이 더하는 노출 개월입니다(0~${PRICING_LIMITS.bonusMonths}).`}
        {...register(`plans.${plan}.bonusMonths`)}
      />

      <div>
        <p className="text-sm font-semibold text-brand-black">
          할인 구간 <span className="ml-1 text-danger">*</span>
        </p>
        <p className="mt-0.5 text-xs text-brand-gray-500">
          유상 정류장 수가 구간 값 이상인 가장 큰 구간의 할인율을 씁니다. 첫 구간은 1개부터, 아래로 갈수록 커지게 입력합니다.
        </p>
        <table className="mt-2 w-full text-sm">
          <thead>
            <tr className="text-xs text-brand-gray-500">
              <th scope="col" className="pb-1 text-left font-semibold">유상 정류장 수(이상)</th>
              <th scope="col" className="pb-1 text-left font-semibold">할인율(%)</th>
              <th scope="col" className="w-10 pb-1">
                <span className="sr-only">삭제</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {fields.map((field, index) => {
              const rowErrors = planErrors?.discountTiers?.[index];
              return (
                <tr key={field.id} className="align-top">
                  <td className="py-1 pr-2">
                    <CellInput
                      inputMode="numeric"
                      aria-label={`${label} ${index + 1}번째 구간 정류장 수`}
                      error={rowErrors?.minPaidStops?.message}
                      {...register(`plans.${plan}.discountTiers.${index}.minPaidStops`)}
                    />
                  </td>
                  <td className="py-1 pr-2">
                    <CellInput
                      inputMode="decimal"
                      aria-label={`${label} ${index + 1}번째 구간 할인율`}
                      error={rowErrors?.discountRate?.message}
                      {...register(`plans.${plan}.discountTiers.${index}.discountRate`)}
                    />
                  </td>
                  <td className="py-1 text-right">
                    <button
                      type="button"
                      onClick={() => remove(index)}
                      disabled={fields.length === 1}
                      aria-label={`${label} ${index + 1}번째 구간 삭제`}
                      className="rounded-md p-1.5 text-brand-gray-500 hover:bg-brand-gray-100 hover:text-danger disabled:opacity-30"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {tableError && <p className="mt-1 text-xs text-danger">{tableError}</p>}
        <button
          type="button"
          onClick={() => append({ minPaidStops: '', discountRate: '' })}
          disabled={fields.length >= PRICING_LIMITS.discountTiers}
          className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-brand-blue hover:underline disabled:opacity-40"
        >
          <Plus className="h-3.5 w-3.5" />
          구간 추가
        </button>
      </div>
    </section>
  );
}
