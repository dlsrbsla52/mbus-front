'use client';

import { useState } from 'react';
import { Plus } from 'lucide-react';
import DataTable, { type DataTableColumn } from '@/components/common/DataTable';
import EmptyState from '@/components/common/EmptyState';
import FormField, { TextInput } from '@/components/common/FormField';
import PageHeader from '@/components/common/PageHeader';
import { useSidoRegions } from '@/hooks/manager/sales/useRegions';
import { useRevalidateSales } from '@/hooks/manager/sales/useRevalidateSales';
import { useSalesZones } from '@/hooks/manager/sales/useSalesPolicy';
import { isValidLocalDate, kstToday } from '@/lib/api/date-serializer';
import type { Region } from '@/lib/api/region-model';
import { ZONE_TYPE_LABEL, type SalesZone } from '@/lib/api/zone-model';
import { districtState, zoneRegionLabel } from '@/lib/sales/zone-form';
import { QueryState, SuccessMessage, primaryButton, rowActionButton, secondaryButton } from '../shared';
import ZoneDetailDrawer from './ZoneDetailDrawer';
import { ZoneCreateDrawer } from './ZoneForms';

/** 목록 한 줄에 이름을 보일 지역 수. 나머지는 개수만 보이고 상세에서 모두 본다. */
const LISTED_REGIONS = 5;

/** 판매 구역 목록과 구역 하나를 처리하는 상세 드로어(이름, 지역 넣기·빼기). 조회 날짜에 적용 중이거나 예정인 지역을 보인다. */
export default function SalesZoneManager() {
  const today = kstToday();
  const [date, setDate] = useState(today);
  const zones = useSalesZones(date);
  const sidos = useSidoRegions();
  const revalidate = useRevalidateSales();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [notice, setNotice] = useState('');
  const dateValid = isValidLocalDate(date);
  const selected = zones.data?.find((zone) => zone.id === selectedId);

  const openDetail = (id: string) => {
    setNotice('');
    setSelectedId(id);
  };

  const createButton = (
    <button
      type="button"
      onClick={() => {
        setNotice('');
        setCreating(true);
      }}
      className={`inline-flex items-center gap-1.5 ${primaryButton}`}
    >
      <Plus className="h-4 w-4" aria-hidden="true" />
      구역 만들기
    </button>
  );

  const columns: DataTableColumn<SalesZone>[] = [
    {
      key: 'name',
      header: '구역 이름',
      cell: (zone) => (
        <button
          type="button"
          onClick={() => openDetail(zone.id)}
          className="text-left font-semibold text-brand-blue hover:underline focus:outline-none focus:ring-2 focus:ring-brand-blue"
        >
          {zone.name}
        </button>
      ),
    },
    {
      key: 'type',
      header: '종류',
      width: '120px',
      cell: (zone) => <span className="whitespace-nowrap">{ZONE_TYPE_LABEL[zone.zoneType] ?? zone.zoneType}</span>,
    },
    {
      key: 'agency',
      header: '파트너',
      width: '180px',
      cell: (zone) => zone.agencyName ?? <span className="text-brand-gray-400">—</span>,
    },
    { key: 'regions', header: '지역', cell: (zone) => <RegionSummary zone={zone} date={date} sidos={sidos.data} /> },
    {
      key: 'actions',
      header: <span className="sr-only">상세</span>,
      // 내용 폭에 맞춘다(버튼 글자가 줄바꿈되지 않게).
      width: '1%',
      align: 'right',
      cell: (zone) => (
        <button
          type="button"
          onClick={() => openDetail(zone.id)}
          aria-label={`${zone.name} 자세히 보기`}
          className={`${rowActionButton} text-brand-gray-700 hover:bg-brand-gray-100`}
        >
          자세히
        </button>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="판매 구역(요율 기준)"
        description="파트너의 요율 기준이 되는 지역을 구역으로 나눕니다. 구역은 요율을 가르는 데에만 쓰고, 파트너는 구역과 상관없이 모든 지역의 정류장을 부킹할 수 있습니다."
        actions={createButton}
      />

      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end gap-3 rounded-lg border border-brand-gray-200 bg-white p-4">
          <div className="w-64">
            <FormField
              label="조회 날짜"
              htmlFor="sales-zone-date"
              error={dateValid ? undefined : '날짜를 선택하세요.'}
              hint="이날 적용 중이거나 뒤에 시작하는 지역"
            >
              <TextInput
                id="sales-zone-date"
                type="date"
                value={date}
                max="9999-12-31"
                onChange={(event) => setDate(event.target.value)}
                className="tabular-nums"
              />
            </FormField>
          </div>
          {date !== today && (
            <button type="button" onClick={() => setDate(today)} className={`mb-6 ${secondaryButton}`}>
              오늘
            </button>
          )}
        </div>

        <SuccessMessage message={notice} />
        {dateValid && (
          <QueryState
            error={zones.error}
            hasData={zones.data != null}
            fallback="판매 구역을 불러오지 못했습니다."
            onRetry={() => void zones.mutate()}
          >
            <DataTable
              columns={columns}
              rows={zones.data ?? []}
              rowKey={(zone) => zone.id}
              loading={!zones.data}
              empty={
                <EmptyState title="등록된 판매 구역이 없습니다." description="구역을 만든 뒤 지역을 넣으세요." action={createButton} />
              }
            />
          </QueryState>
        )}
      </div>

      {creating && (
        <ZoneCreateDrawer
          onClose={() => setCreating(false)}
          onCreated={async (zone) => {
            setCreating(false);
            setNotice(`판매 구역을 만들었습니다: ${zone.name}. 이어서 지역을 넣으세요.`);
            await revalidate({ type: 'SALES_ZONE' });
            setSelectedId(zone.id);
          }}
        />
      )}

      {selected && (
        <ZoneDetailDrawer key={selected.id} zone={selected} date={date} sidos={sidos.data} onClose={() => setSelectedId(null)} />
      )}
    </>
  );
}

function RegionSummary({ zone, date, sidos }: { zone: SalesZone; date: string; sidos: readonly Region[] | undefined }) {
  if (zone.districts.length === 0) return <span className="font-semibold text-warning-strong">지역 없음</span>;
  const active = zone.districts.filter((district) => districtState(district, date) === 'ACTIVE');
  const scheduledCount = zone.districts.length - active.length;
  return (
    <div className="flex flex-col gap-0.5">
      {active.length > 0 && (
        <span>
          {active
            .slice(0, LISTED_REGIONS)
            .map((district) => zoneRegionLabel(district, sidos))
            .join(', ')}
          {active.length > LISTED_REGIONS && ` 외 ${active.length - LISTED_REGIONS}곳`}
        </span>
      )}
      {scheduledCount > 0 && <span className="text-xs text-brand-gray-500">적용 예정 {scheduledCount}곳</span>}
    </div>
  );
}
