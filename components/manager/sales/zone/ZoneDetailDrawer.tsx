'use client';

import { useId, useState } from 'react';
import Drawer from '@/components/common/Drawer';
import EmptyState from '@/components/common/EmptyState';
import { useRevalidateSales } from '@/hooks/manager/sales/useRevalidateSales';
import type { Region } from '@/lib/api/region-model';
import { formatPeriod } from '@/lib/api/sales-model';
import { ZONE_TYPE_LABEL, type SalesZone, type SalesZoneDistrict } from '@/lib/api/zone-model';
import { districtState, zoneRegionLabel } from '@/lib/sales/zone-form';
import VersionStatusBadge from '../version/VersionStatusBadge';
import {
  InfoItem,
  ModeHeading,
  SuccessMessage,
  dangerButton,
  primaryButton,
  rowActionButton,
  secondaryButton,
  useModeHeadingFocus,
} from '../shared';
import { ZoneDistrictAddForm, ZoneDistrictRemoveForm, ZoneRenameForm } from './ZoneForms';

/** 드로어가 보여 주는 것. 빼기는 고른 지역을 함께 들고 있는다. */
type Mode = 'view' | 'rename' | 'add' | { remove: SalesZoneDistrict };

/** 구역 하나를 한 드로어에서 처리한다: 이름 바꾸기, 지역 목록, 지역 넣기(적용 시작일)와 빼기(마지막 적용일). */
export default function ZoneDetailDrawer({
  zone,
  date,
  sidos,
  onClose,
}: {
  zone: SalesZone;
  /** 목록의 조회 날짜. 지역의 적용 중·적용 예정을 이날로 가른다. */
  date: string;
  sidos: readonly Region[] | undefined;
  onClose: () => void;
}) {
  const formId = useId();
  const revalidate = useRevalidateSales();
  const [mode, setMode] = useState<Mode>('view');
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const bodyRef = useModeHeadingFocus(mode);

  const switchMode = (next: Mode) => {
    setNotice('');
    setMode(next);
  };

  const formProps = {
    formId,
    zoneId: zone.id,
    onSubmittingChange: setSaving,
    onDone: async (message: string) => {
      setMode('view');
      setNotice(message);
      await revalidate({ type: 'SALES_ZONE' });
    },
  };

  const footer =
    mode === 'view' ? (
      <>
        <button type="button" onClick={onClose} className={secondaryButton}>
          닫기
        </button>
        <button type="button" onClick={() => switchMode('rename')} className={secondaryButton}>
          이름 바꾸기
        </button>
        <button type="button" onClick={() => switchMode('add')} className={primaryButton}>
          지역 넣기
        </button>
      </>
    ) : (
      <>
        <button type="button" onClick={() => switchMode('view')} disabled={saving} className={secondaryButton}>
          취소
        </button>
        <button
          type="submit"
          form={formId}
          disabled={saving}
          className={typeof mode === 'object' ? dangerButton : primaryButton}
        >
          {saving ? '처리 중…' : mode === 'rename' ? '저장' : mode === 'add' ? '넣기' : '빼기'}
        </button>
      </>
    );

  return (
    <Drawer
      open
      onClose={onClose}
      size="lg"
      busy={saving}
      title={zone.name}
      description="구역에 넣은 지역과 적용 기간을 보고 고칩니다."
      footer={footer}
    >
      <div ref={bodyRef} className="flex flex-col gap-5">
        <SuccessMessage message={notice} />
        {mode === 'view' ? (
          <>
            <ModeHeading>기본 정보</ModeHeading>
            <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <InfoItem label="종류">{ZONE_TYPE_LABEL[zone.zoneType] ?? zone.zoneType}</InfoItem>
              {zone.agencyName && <InfoItem label="파트너">{zone.agencyName}</InfoItem>}
            </dl>
            <DistrictList zone={zone} date={date} sidos={sidos} onRemove={(district) => switchMode({ remove: district })} />
          </>
        ) : mode === 'rename' ? (
          <>
            <ModeHeading>이름 바꾸기</ModeHeading>
            <ZoneRenameForm {...formProps} name={zone.name} />
          </>
        ) : mode === 'add' ? (
          <>
            <ModeHeading>지역 넣기</ModeHeading>
            <ZoneDistrictAddForm {...formProps} />
          </>
        ) : (
          <>
            <ModeHeading>지역 빼기</ModeHeading>
            <ZoneDistrictRemoveForm {...formProps} district={mode.remove} label={zoneRegionLabel(mode.remove, sidos)} />
          </>
        )}
      </div>
    </Drawer>
  );
}

function DistrictList({
  zone,
  date,
  sidos,
  onRemove,
}: {
  zone: SalesZone;
  date: string;
  sidos: readonly Region[] | undefined;
  onRemove: (district: SalesZoneDistrict) => void;
}) {
  return (
    <section aria-labelledby="zone-districts" className="flex flex-col gap-3">
      <div>
        <h3 id="zone-districts" className="text-sm font-bold text-brand-black">
          지역
        </h3>
        <p className="mt-0.5 text-xs tabular-nums text-brand-gray-500">{date}에 적용 중이거나 그 뒤에 시작하는 지역입니다.</p>
      </div>
      {zone.districts.length === 0 ? (
        <EmptyState title="넣은 지역이 없습니다." description="지역을 넣어야 그 지역의 정류장에 구역이 적용됩니다." />
      ) : (
        <ul className="flex flex-col divide-y divide-brand-gray-100 rounded-md border border-brand-gray-200">
          {zone.districts.map((district) => {
            const label = zoneRegionLabel(district, sidos);
            return (
              <li key={district.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
                <span className="font-semibold text-brand-black">{label}</span>
                <span className="flex items-center gap-2">
                  <span className="text-xs tabular-nums text-brand-gray-600">
                    {formatPeriod(district.effectiveFrom, district.effectiveTo)}
                  </span>
                  <VersionStatusBadge status={districtState(district, date) === 'ACTIVE' ? 'CURRENT' : 'SCHEDULED'} />
                  <button
                    type="button"
                    onClick={() => onRemove(district)}
                    aria-label={`${label} 빼기`}
                    className={`${rowActionButton} text-danger hover:bg-danger-soft`}
                  >
                    빼기
                  </button>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
