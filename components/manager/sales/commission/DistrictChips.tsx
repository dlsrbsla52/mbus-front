'use client';

import { useRegionLookup } from '@/hooks/manager/sales/useRegions';
import { districtLabel } from '@/lib/api/region-model';
import type { PremiumDistrict } from '@/lib/api/sales-model';

const TONE_CLASS = {
  neutral: 'border-brand-gray-200 bg-white text-brand-black',
  added: 'border-success/40 bg-success-soft text-success-strong',
  removed: 'border-danger/30 bg-danger-soft text-danger line-through',
} as const;

/**
 * 할증 자치구 칩. 코드 대신 "시도 시군구" 이름을 보이고, 지역 기준 데이터에 없는 예전 값(자유 문자열로 저장한 판)은
 * 원문 그대로 두고 "코드 확인 필요"를 붙인다. 기준 데이터를 아직 못 읽었으면 원문 코드를 보인다.
 */
export default function DistrictChips({
  districts,
  tone = 'neutral',
  emptyText = '없음',
}: {
  districts: readonly PremiumDistrict[];
  tone?: keyof typeof TONE_CLASS;
  emptyText?: string;
}) {
  const { lookup } = useRegionLookup();
  if (districts.length === 0) return <p className="text-sm text-brand-gray-500">{emptyText}</p>;
  return (
    <ul className="flex flex-wrap gap-1.5">
      {districts.map((district) => {
        const label = districtLabel(district, lookup);
        return (
          <li
            key={`${district.sidoCode}/${district.sigunguCode}`}
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs ${
              label.status === 'unknown' ? 'border-warning/50 bg-warning-soft text-warning-strong' : TONE_CLASS[tone]
            }`}
          >
            {label.text}
            {label.status === 'unknown' && <span className="font-semibold no-underline">(알 수 없는 지역)</span>}
          </li>
        );
      })}
    </ul>
  );
}
