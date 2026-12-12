'use client';

import { useId } from 'react';
import type { CommissionPolicyVersionsInput } from '@/lib/api/sales-model';
import { versionRuleText, type AreaComparison } from '@/lib/sales/version-compare';
import { CompareSummary, CompareTable, ConfirmHeading, Notice } from '../version/VersionCompare';
import DistrictChips from './DistrictChips';

/**
 * 요율 판 묶음의 등록 전 확인. 켠 영역마다 그 시작일에 적용되던 판과 견줘 바뀐 값만 강조하고, 요율 판 규칙과
 * "모두 함께 저장되거나 하나도 저장되지 않는다"를 한 번 알린다. 할증 자치구를 비우면 따로 강하게 알린다.
 */
export default function PolicyCompare({
  draft,
  comparisons,
}: {
  draft: CommissionPolicyVersionsInput;
  comparisons: AreaComparison[];
}) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <ConfirmHeading id={headingId} />
        <p className="text-sm text-brand-gray-600">
          <span className="font-semibold tabular-nums text-brand-black">{draft.effectiveFrom}</span>부터 적용할 판{' '}
          <strong className="tabular-nums">{comparisons.length}개</strong>({comparisons.map((comparison) => comparison.title).join(', ')})를
          함께 등록합니다. 모두 함께 저장되거나 하나도 저장되지 않습니다.
        </p>
      </div>

      {comparisons.map((comparison) => (
        <AreaCompare key={comparison.area} comparison={comparison} effectiveFrom={draft.effectiveFrom} />
      ))}

      <p className="text-sm text-brand-gray-600">
        <span className="font-semibold text-brand-black">변경 사유(모든 판 공통)</span> {draft.reason ?? '없음'}
      </p>
      <Notice tone="info">{versionRuleText('COMMISSION_RATE_TABLE')}</Notice>
    </section>
  );
}

function AreaCompare({ comparison, effectiveFrom }: { comparison: AreaComparison; effectiveFrom: string }) {
  const titleId = useId();
  const { districts } = comparison;
  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-3 rounded-lg border border-brand-gray-200 p-4">
      <h4 id={titleId} className="text-sm font-bold text-brand-black">
        {comparison.title}
      </h4>
      {comparison.clearsDistricts && (
        <Notice tone="danger">
          <strong>할증 자치구 없음으로 바뀝니다.</strong> {effectiveFrom}부터 모든 정류장에 기본 요율을 씁니다. 의도한 것이
          아니면 이전으로 돌아가 자치구를 넣으세요.
        </Notice>
      )}
      <CompareSummary effectiveFrom={effectiveFrom} base={comparison.base} rows={comparison.rows} sameDate={comparison.sameDate} />
      <CompareTable base={comparison.base} rows={comparison.rows} caption={`${comparison.title} 기준 판과 새 판`} />
      {districts && districts.added.length + districts.removed.length > 0 && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <p className="mb-1.5 text-xs font-semibold text-brand-gray-600">더해지는 자치구 {districts.added.length}곳</p>
            <DistrictChips districts={districts.added} tone="added" />
          </div>
          <div>
            <p className="mb-1.5 text-xs font-semibold text-brand-gray-600">빠지는 자치구 {districts.removed.length}곳</p>
            <DistrictChips districts={districts.removed} tone="removed" />
          </div>
        </div>
      )}
    </section>
  );
}
