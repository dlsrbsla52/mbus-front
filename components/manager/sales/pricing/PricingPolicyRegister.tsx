'use client';

import { useId, useMemo } from 'react';
import { useFieldArray, useForm, type Control, type FieldErrors, type UseFormRegister } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { AdminPricingPolicyService } from '@/lib/api/admin/pricing-policy';
import { kstToday } from '@/lib/api/date-serializer';
import { RESULT_CODES, resultCodeOf } from '@/lib/api/result-codes';
import {
  PAYMENT_PLANS,
  PAYMENT_PLAN_LABEL,
  type PaymentPlan,
  type PricingPolicy,
  type PricingPolicyInput,
} from '@/lib/api/sales-model';
import {
  PRICING_LIMITS,
  pricingPolicyFormDefaults,
  pricingPolicyFormSchema,
  type PricingPolicyFormValues,
} from '@/lib/sales/validation';
import { compareBaseOf, compareRows, pricingPolicyFields, sameDateNotice } from '@/lib/sales/version-compare';
import VersionCompare, { Notice } from '../version/VersionCompare';
import RegisterDrawer, { useRegisterFlow } from '../version/RegisterDrawer';
import { CellInput, EditableTable, EffectiveFromField, NumberField } from '../version/fields';
import { errorText } from '../shared';

/**
 * 판매 조건 새 판 드로어. 입력 → 등록 전 확인(그 시작일에 적용되던 판과 비교) → 등록.
 * 같은 시작일 판이 있으면 확인 단계에서 막는다(시작일마다 판 하나, 백엔드도 거절한다).
 */
export default function PricingPolicyRegister({
  versions,
  latest,
  onClose,
  onRegistered,
}: {
  versions: readonly PricingPolicy[];
  /** 가장 최근 판. 폼에 미리 채운다. */
  latest: PricingPolicy | null;
  onClose: () => void;
  onRegistered: (effectiveFrom: string) => void | Promise<void>;
}) {
  const today = kstToday();
  const formId = useId();
  const schema = useMemo(() => pricingPolicyFormSchema(today), [today]);
  const flow = useRegisterFlow<PricingPolicyInput>();
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<PricingPolicyFormValues, unknown, PricingPolicyInput>({
    resolver: zodResolver(schema),
    defaultValues: pricingPolicyFormDefaults(latest),
  });

  const blocked = flow.draft != null && (sameDateNotice('PRICING_POLICY', versions, flow.draft.effectiveFrom)?.blocking ?? false);

  const onSubmit = async () => {
    const draft = flow.draft;
    const ok = await flow.submit((input) => AdminPricingPolicyService.create(input).then(() => undefined), {
      fallback: '할인·계약 조건을 등록하지 못했습니다.',
      handleError: (e) => {
        if (resultCodeOf(e) !== RESULT_CODES.PRICING_SURCHARGE_OVERLAPS_BENEFIT) return false;
        // 할증 개월과 혜택 개월이 겹친다는 거절은 고칠 칸이 정해져 있으므로 입력 단계로 돌아가 그 칸에 단다.
        flow.back();
        setError('shortTermMaxMonths', { type: 'server', message: errorText(e, '단기 계약 기준과 할인·보너스 적용 기간이 겹칩니다.') });
        return true;
      },
    });
    if (ok && draft) await onRegistered(draft.effectiveFrom);
  };

  return (
    <RegisterDrawer
      open
      onClose={onClose}
      size="xl"
      title="할인·계약 조건 변경 등록"
      description="새 계약은 체결일에 적용되는 조건으로 금액을 정합니다."
      flow={flow}
      formId={formId}
      blocked={blocked}
      onSubmit={() => void onSubmit()}
      confirm={(draft) => {
        const base = compareBaseOf(versions, draft.effectiveFrom);
        return (
          <VersionCompare
            kind="PRICING_POLICY"
            effectiveFrom={draft.effectiveFrom}
            base={base}
            rows={compareRows(base.version ? pricingPolicyFields(base.version) : null, pricingPolicyFields(draft))}
            sameDate={sameDateNotice('PRICING_POLICY', versions, draft.effectiveFrom)}
          />
        );
      }}
      form={
        <form id={formId} onSubmit={handleSubmit(flow.next)} className="flex flex-col gap-6" noValidate>
          {latest && (
            <Notice tone="info">
              가장 최근 내용(<span className="tabular-nums">{latest.effectiveFrom}</span>부터)의 값을 채웠습니다. 바꿀 곳만 고치세요.
            </Notice>
          )}
          <div className="max-w-xs">
            <EffectiveFromField
              id={`${formId}-effective-from`}
              kind="PRICING_POLICY"
              today={today}
              error={errors.effectiveFrom?.message}
              {...register('effectiveFrom')}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {PAYMENT_PLANS.map((plan) => (
              <PlanRuleEditor key={plan} formId={formId} plan={plan} control={control} register={register} errors={errors} />
            ))}
          </div>

          <fieldset className="grid grid-cols-1 gap-4 rounded-lg border border-brand-gray-200 p-4 sm:grid-cols-2">
            <legend className="px-1 text-sm font-bold text-brand-black">공통 조건</legend>
            <NumberField
              id={`${formId}-benefit-min`}
              label="할인·보너스 적용 기간(최소)"
              unit="개월"
              error={errors.benefitMinMonths?.message}
              hint={`이 개월 수 이상 계약에 할인·보너스를 줍니다(1~${PRICING_LIMITS.benefitMonths}).`}
              {...register('benefitMinMonths', { deps: ['benefitMaxMonths', 'shortTermMaxMonths'] })}
            />
            <NumberField
              id={`${formId}-benefit-max`}
              label="할인·보너스 적용 기간(최대)"
              unit="개월"
              error={errors.benefitMaxMonths?.message}
              hint={`1~${PRICING_LIMITS.benefitMonths}`}
              {...register('benefitMaxMonths')}
            />
            <NumberField
              id={`${formId}-surcharge`}
              label="단기 계약 추가 요금(월)"
              unit="원"
              error={errors.shortTermSurchargeMonthly?.message}
              hint="정류장당 월 금액입니다. 0이면 추가 요금이 없습니다."
              {...register('shortTermSurchargeMonthly', { deps: ['shortTermMaxMonths'] })}
            />
            <NumberField
              id={`${formId}-surcharge-months`}
              label="단기 계약 기준(개월 이하)"
              unit="개월"
              error={errors.shortTermMaxMonths?.message}
              hint={`0~${PRICING_LIMITS.shortTermMaxMonths}. 추가 요금이 있으면 할인·보너스 적용 기간(최소)보다 작아야 합니다(겹치지 않게).`}
              {...register('shortTermMaxMonths')}
            />
            <NumberField
              id={`${formId}-design-changes`}
              label="연간 무료 시안 변경"
              unit="회"
              error={errors.freeDesignChangesPerYear?.message}
              hint={`0~${PRICING_LIMITS.freeDesignChangesPerYear}`}
              {...register('freeDesignChangesPerYear')}
            />
            <NumberField
              id={`${formId}-notice-days`}
              label="해지 통보 기한"
              unit="일 전"
              error={errors.terminationNoticeDays?.message}
              hint={`0~${PRICING_LIMITS.terminationNoticeDays}`}
              {...register('terminationNoticeDays')}
            />
            <NumberField
              id={`${formId}-billing-after`}
              label="해지 후 추가 청구 개월"
              unit="개월"
              error={errors.billingMonthsAfterTermination?.message}
              hint={`0~${PRICING_LIMITS.billingMonthsAfterTermination}`}
              {...register('billingMonthsAfterTermination')}
            />
          </fieldset>
        </form>
      }
    />
  );
}

/** 납부 방식 하나의 보너스 개월과 할인 구간 표. */
function PlanRuleEditor({
  formId,
  plan,
  control,
  register,
  errors,
}: {
  formId: string;
  plan: PaymentPlan;
  control: Control<PricingPolicyFormValues, unknown, PricingPolicyInput>;
  register: UseFormRegister<PricingPolicyFormValues>;
  errors: FieldErrors<PricingPolicyFormValues>;
}) {
  const { fields, append, remove } = useFieldArray({ control, name: `plans.${plan}.discountTiers` });
  const planErrors = errors.plans?.[plan];
  const tableError = planErrors?.discountTiers?.root?.message ?? planErrors?.discountTiers?.message;
  const label = PAYMENT_PLAN_LABEL[plan];

  return (
    <section className="flex flex-col gap-4 rounded-lg border border-brand-gray-200 p-4" aria-label={`${label} 조건`}>
      <h3 className="text-sm font-bold text-brand-black">{label}</h3>
      <NumberField
        id={`${formId}-bonus-${plan}`}
        label="보너스 개월"
        unit="개월"
        error={planErrors?.bonusMonths?.message}
        hint={`할인·보너스 적용 기간의 계약에 청구 없이 더하는 노출 개월입니다(0~${PRICING_LIMITS.bonusMonths}).`}
        {...register(`plans.${plan}.bonusMonths`)}
      />
      <EditableTable
        legend={`${label} 할인 구간`}
        required
        description="유료 정류장 수가 구간 값 이상인 가장 큰 구간의 할인율을 씁니다. 첫 구간은 1개부터, 아래로 갈수록 커지게 입력합니다."
        columns={[
          { header: '유료 정류장 수(이상)', align: 'right' },
          { header: '할인율(%)', align: 'right' },
        ]}
        rowKeys={fields.map((field) => field.id)}
        rowLabel={(index) => `${label} ${index + 1}번째 구간`}
        renderRow={(index) => {
          const rowErrors = planErrors?.discountTiers?.[index];
          return [
            <CellInput
              key="stops"
              inputMode="numeric"
              aria-label={`${label} ${index + 1}번째 구간 정류장 수`}
              error={rowErrors?.minPaidStops?.message}
              {...register(`plans.${plan}.discountTiers.${index}.minPaidStops`)}
            />,
            <CellInput
              key="rate"
              inputMode="decimal"
              aria-label={`${label} ${index + 1}번째 구간 할인율`}
              error={rowErrors?.discountRate?.message}
              {...register(`plans.${plan}.discountTiers.${index}.discountRate`)}
            />,
          ];
        }}
        onAdd={() => append({ minPaidStops: '', discountRate: '' })}
        onRemove={remove}
        minRows={1}
        maxRows={PRICING_LIMITS.discountTiers}
        addLabel="구간 추가"
        error={tableError}
      />
    </section>
  );
}
