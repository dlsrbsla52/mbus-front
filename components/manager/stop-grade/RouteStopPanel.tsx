'use client';

import { useMemo, useState } from 'react';
import type { DataTableColumn } from '@/components/common/DataTable';
import { type UploadOutcome, useChunkUpload } from '@/hooks/manager/stop-grade/useChunkUpload';
import { useRevalidateStopGrade } from '@/hooks/manager/stop-grade/useStopGrade';
import { AdminStopGradeService } from '@/lib/api/admin/stop-grade';
import type { RouteFileImportResponse, RouteFileRejectedRow, RouteFileStopRow } from '@/lib/api/grade-model';
import { formatCount } from '@/lib/api/sales-model';
import { ROUTE_STOP_COLUMNS, parseRouteStopRows } from '@/lib/stop-grade/parse';
import { mergeRouteImports } from '@/lib/stop-grade/upload';
import { FormError, SectionHeading, SuccessMessage, primaryButton } from '../sales/shared';
import { Notice } from '../sales/version/VersionCompare';
import { CountList, RowsDetails, UploadProgress } from './shared';
import SheetInput, { type Sheet } from './SheetInput';

const REJECTED_COLUMNS: DataTableColumn<RouteFileRejectedRow>[] = [
  {
    key: 'stopId',
    header: '정류장 ID',
    width: '160px',
    cell: (row) => <span className="font-mono text-xs">{row.stopId || '비어 있음'}</span>,
  },
  { key: 'reason', header: '넣지 않은 이유', cell: (row) => row.reason },
];

/** 1단계. 노선정류소 자료로 아직 등록되지 않은 정류장을 채운다. */
export default function RouteStopPanel({ hasCurrentTable, onNext }: { hasCurrentTable: boolean; onNext: () => void }) {
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [result, setResult] = useState<RouteFileImportResponse | null>(null);
  const upload = useChunkUpload<RouteFileStopRow, RouteFileImportResponse>();
  const revalidate = useRevalidateStopGrade();
  const parsed = useMemo(() => (sheet ? parseRouteStopRows(sheet.text) : null), [sheet]);
  const rows = parsed?.ok ? parsed.rows : [];
  const idle = upload.status.phase === 'idle';

  const finish = async ({ done, results }: UploadOutcome<RouteFileImportResponse>) => {
    if (done) {
      setResult(mergeRouteImports(results));
      setSheet(null);
    }
    await revalidate();
  };

  return (
    <section aria-labelledby="route-stop-heading" className="flex flex-col gap-4">
      <SectionHeading
        id="route-stop-heading"
        title="1. 노선정류소 올리기"
        description="등급표에 있지만 아직 등록되지 않은 정류장을 채웁니다. 이미 등록된 정류장은 바꾸지 않습니다."
      />

      {result && (
        <div className="flex flex-col gap-3">
          <SuccessMessage message={`노선정류소를 올렸습니다. 정류장 ${formatCount(result.insertedCount, '곳')}을 새로 등록했습니다.`} />
          <CountList
            items={[
              { label: '새로 등록', value: result.insertedCount, unit: '곳', tone: 'success' },
              { label: '이미 등록되어 그대로 둠', value: result.existingCount, unit: '곳' },
              { label: '넣지 않음', value: result.rejectedCount, unit: '곳', tone: 'danger' },
            ]}
          />
          <RowsDetails
            title="넣지 않은 정류장"
            count={result.rejectedCount}
            unit="곳"
            columns={REJECTED_COLUMNS}
            rows={result.rejected}
            rowKey={(row, index) => `${index}-${row.stopId}`}
            defaultOpen
          />
          {hasCurrentTable && (
            <Notice tone="info">
              적용 중인 등급표가 있습니다. 새로 등록한 정류장에 등급을 매기려면 2단계에서 그 등급표를 다시 적용하세요.
            </Notice>
          )}
          <div>
            <button type="button" onClick={onNext} className={primaryButton}>
              2단계 등급표로 가기
            </button>
          </div>
        </div>
      )}

      <SheetInput
        label="노선정류소 붙여 넣기"
        columns={ROUTE_STOP_COLUMNS}
        sheet={sheet}
        onChange={(next) => {
          setSheet(next);
          setResult(null);
        }}
        failure={parsed?.ok === false ? parsed : null}
        disabled={!idle}
      >
        {rows.length === 0 ? (
          <FormError message="제목 줄 아래에 자료가 없습니다. 내용까지 복사했는지 확인해 주세요." />
        ) : (
          <>
            <CountList items={[{ label: '읽은 정류장', value: rows.length, unit: '곳' }]} />
            <p className="text-sm text-brand-gray-600">
              같은 정류장이 여러 줄에 있으면 하나로 합쳤습니다. 이 가운데 아직 등록되지 않은 정류장만 등록합니다.
            </p>
          </>
        )}
      </SheetInput>

      {rows.length > 0 && idle && (
        <div>
          <button
            type="button"
            onClick={async () => finish(await upload.start(rows, AdminStopGradeService.uploadRouteStops))}
            className={primaryButton}
          >
            {formatCount(rows.length, '곳')} 올리기
          </button>
        </div>
      )}
      <UploadProgress
        status={upload.status}
        label="올리기"
        busyLabel="올리는 중"
        unit="곳"
        onResume={async () => finish(await upload.resume())}
        onReset={upload.reset}
      />
    </section>
  );
}
