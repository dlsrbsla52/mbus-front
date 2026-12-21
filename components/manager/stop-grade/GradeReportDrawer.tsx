'use client';

import { useState, type ReactNode } from 'react';
import ConfirmDialog from '@/components/common/ConfirmDialog';
import type { DataTableColumn } from '@/components/common/DataTable';
import Drawer from '@/components/common/Drawer';
import SkeletonBlock from '@/components/common/Skeleton';
import { useGradeReport, useRevalidateStopGrade } from '@/hooks/manager/stop-grade/useStopGrade';
import { AdminStopGradeService } from '@/lib/api/admin/stop-grade';
import {
  GRADE_BLOCKING_ERROR_LABEL,
  GRADE_TABLE_STATUS_LABEL,
  SALES_GRADES,
  type GradeActivateResponse,
  type GradeBlockingError,
  type GradeStopIssue,
  type GradeTable,
} from '@/lib/api/grade-model';
import { formatCount } from '@/lib/api/sales-model';
import { activateBlockedReason, availableTableActions, unregisteredStopCount } from '@/lib/stop-grade/report';
import { FormError, QueryState, errorText, primaryButton, secondaryButton } from '../sales/shared';
import { Notice } from '../sales/version/VersionCompare';
import { CountList, RowsDetails, StopName } from './shared';

const code = (value: string | undefined): ReactNode => <span className="font-mono text-xs">{value || '비어 있음'}</span>;

const ERROR_COLUMNS: DataTableColumn<GradeBlockingError>[] = [
  {
    key: 'lineNo',
    header: '줄 번호',
    width: '90px',
    align: 'right',
    cell: (error) => (error.lineNo == null ? '—' : <span className="tabular-nums">{error.lineNo.toLocaleString('ko-KR')}</span>),
  },
  {
    key: 'type',
    header: '오류',
    width: '170px',
    cell: (error) => <span className="font-semibold text-danger">{GRADE_BLOCKING_ERROR_LABEL[error.type] ?? error.type}</span>,
  },
  { key: 'stop', header: '정류장', cell: (error) => <StopName name={error.stopName || error.stopId} /> },
  { key: 'message', header: '내용', cell: (error) => error.message },
];

const STOP_COLUMNS: DataTableColumn<GradeStopIssue>[] = [
  { key: 'stopId', header: '정류장 ID', width: '120px', cell: (stop) => code(stop.stopId) },
  { key: 'arsNo', header: '정류장 코드', width: '120px', cell: (stop) => code(stop.arsNo) },
  { key: 'stopName', header: '정류장명', cell: (stop) => <StopName name={stop.stopName} /> },
];

const CODE_MISMATCH_COLUMNS: DataTableColumn<GradeStopIssue>[] = [
  STOP_COLUMNS[0],
  { key: 'arsNo', header: '등급표 코드', width: '120px', cell: (stop) => code(stop.arsNo) },
  { key: 'currentArsNo', header: '등록된 코드', width: '120px', cell: (stop) => code(stop.currentArsNo) },
  STOP_COLUMNS[2],
];

const NAME_DIFFERENCE_COLUMNS: DataTableColumn<GradeStopIssue>[] = [
  STOP_COLUMNS[0],
  { key: 'stopName', header: '등급표 이름', cell: (stop) => <StopName name={stop.stopName} /> },
  { key: 'currentStopName', header: '등록된 이름', cell: (stop) => <StopName name={stop.currentStopName} /> },
];

/** 등급표를 확인하고 적용하는 드로어. 적용을 막는 오류, 등록되지 않을 정류장, 이름이 다른 정류장을 보여 준다. */
export default function GradeReportDrawer({
  table,
  currentTable,
  onClose,
  onActivated,
}: {
  table: GradeTable;
  /** 지금 적용 중인 등급표. 적용하면 지난 등급표가 된다. */
  currentTable: GradeTable | undefined;
  onClose: () => void;
  onActivated: (table: GradeTable, response: GradeActivateResponse) => void;
}) {
  const { data: report, error, mutate } = useGradeReport(table.id);
  const revalidate = useRevalidateStopGrade();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');

  const status = report?.table.status ?? table.status;
  const actions = availableTableActions(status);
  const reactivating = actions.includes('REACTIVATE');
  const applicable = actions.includes('ACTIVATE') || reactivating;
  const blockedReason = report ? activateBlockedReason(report) : null;
  const unregistered = report ? unregisteredStopCount(report) : 0;
  const applicableStops = report ? report.table.rowCount - unregistered : 0;

  const activate = async () => {
    setBusy(true);
    setActionError('');
    try {
      const response = await AdminStopGradeService.activate(table.id);
      onActivated(table, response);
    } catch (e) {
      setActionError(errorText(e, '등급표를 적용하지 못했습니다.'));
    } finally {
      setBusy(false);
      setConfirming(false);
      await revalidate();
    }
  };

  return (
    <>
      <Drawer
        open
        onClose={onClose}
        size="xl"
        busy={busy}
        title="등급표 확인"
        description={`기준일 ${table.baseDate} · ${GRADE_TABLE_STATUS_LABEL[status] ?? status}`}
        footer={
          <>
            {blockedReason && <p className="mr-auto text-sm font-semibold text-brand-gray-700">{blockedReason}</p>}
            <button type="button" onClick={onClose} disabled={busy} className={secondaryButton}>
              닫기
            </button>
            {applicable && (
              <button
                type="button"
                onClick={() => (reactivating ? void activate() : setConfirming(true))}
                disabled={busy || !report?.canActivate}
                className={primaryButton}
              >
                {busy ? '적용 중…' : reactivating ? '다시 적용' : '적용'}
              </button>
            )}
          </>
        }
      >
        <div className="flex flex-col gap-5">
          <FormError message={actionError} />
          <QueryState
            error={error}
            hasData={report != null}
            fallback="등급표를 확인하지 못했습니다."
            onRetry={() => void mutate()}
          >
            {!report ? (
              <SkeletonBlock lines={6} label="등급표를 확인하는 중" />
            ) : (
              <>
                <CountList
                  items={[
                    { label: '올린 줄', value: report.table.rowCount, unit: '줄' },
                    { label: '고쳐야 할 오류', value: report.blockingErrorCount, unit: '건', tone: 'danger' },
                    ...(applicable ? [{ label: '등록할 수 없는 정류장', value: unregistered, unit: '곳', tone: 'warning' as const }] : []),
                    ...(report.canActivate
                      ? [{ label: '적용할 수 있는 정류장', value: applicableStops, unit: '곳', tone: 'success' as const }]
                      : []),
                  ]}
                />

                {report.blockingErrorCount > 0 && (
                  <Notice tone="danger">
                    <p className="font-semibold">{blockedReason}</p>
                    <p>
                      시트에서 아래 오류를 고친 뒤 다시 올려 주세요. 줄 수가 그대로면 이 등급표에 다시 올리고, 줄 수가 달라졌으면 이
                      등급표를 삭제하고 새로 올립니다.
                    </p>
                  </Notice>
                )}
                {applicable && unregistered > 0 && (
                  <Notice tone="warning">
                    <p className="font-semibold">정류장 {formatCount(unregistered, '곳')}은 적용해도 등록되지 않습니다.</p>
                    <p>
                      정류장 관리에 없는 곳이 {formatCount(report.missingCount, '곳')}, 정류장 코드가 다른 곳이{' '}
                      {formatCount(report.codeMismatchCount, '곳')}입니다.
                      {report.missingCount > 0 && ' 없는 정류장은 1단계에서 채운 뒤 다시 적용하면 등록됩니다.'}
                    </p>
                  </Notice>
                )}

                <RowsDetails
                  title="고쳐야 할 오류"
                  count={report.blockingErrorCount}
                  unit="건"
                  description="줄 번호는 제목 줄과 빈 줄을 빼고 첫 자료부터 센 순서입니다."
                  columns={ERROR_COLUMNS}
                  rows={report.blockingErrors}
                  rowKey={(row, index) => `${index}-${row.type}`}
                  defaultOpen
                />

                <section aria-labelledby="grade-count-heading" className="flex flex-col gap-2">
                  <h3 id="grade-count-heading" className="text-sm font-bold text-brand-black">
                    등급별 줄 수
                  </h3>
                  <CountList
                    items={SALES_GRADES.map((grade) => ({ label: grade, value: report.countsByGrade[grade], unit: '줄' }))}
                  />
                </section>

                <RowsDetails
                  title="정류장 관리에 없는 정류장"
                  count={report.missingCount}
                  unit="곳"
                  description="등록되지 않습니다. 노선정류소를 올려 채울 수 있습니다."
                  columns={STOP_COLUMNS}
                  rows={report.missingStops}
                  rowKey={(row, index) => `${index}-${row.stopId}`}
                />
                <RowsDetails
                  title="정류장 코드가 다른 정류장"
                  count={report.codeMismatchCount}
                  unit="곳"
                  description="등록되지 않습니다. 어느 쪽 코드가 맞는지 확인해 주세요."
                  columns={CODE_MISMATCH_COLUMNS}
                  rows={report.codeMismatches}
                  rowKey={(row, index) => `${index}-${row.stopId}`}
                />
                <RowsDetails
                  title="이름만 다른 정류장"
                  count={report.nameDifferenceCount}
                  unit="곳"
                  description="ID와 코드가 같아 그대로 등록됩니다."
                  columns={NAME_DIFFERENCE_COLUMNS}
                  rows={report.nameDifferences}
                  rowKey={(row, index) => `${index}-${row.stopId}`}
                />
                {reactivating && (
                  <Notice tone="info">
                    적용 중인 등급표입니다. 다시 적용하면 그동안 정류장 관리에 새로 생긴 정류장만 더 등록합니다. 이미 등록된 정류장은
                    그대로입니다.
                  </Notice>
                )}
              </>
            )}
          </QueryState>
        </div>
      </Drawer>

      <ConfirmDialog
        open={confirming}
        title="등급표 적용"
        message={
          report && (
            <div className="flex flex-col gap-2">
              <p>
                기준일 {table.baseDate} 등급표를 적용할까요? 정류장 {formatCount(applicableStops, '곳')}에 등급이 적용됩니다.
                {unregistered > 0 && ` ${formatCount(unregistered, '곳')}은 등록되지 않습니다.`}
              </p>
              {currentTable && (
                <p>
                  지금 적용 중인 기준일 {currentTable.baseDate} 등급표는 지난 등급표가 되고, 다시 적용할 수 없습니다. 새 등급표에 없는
                  정류장은 부킹을 받지 않습니다.
                </p>
              )}
            </div>
          )
        }
        confirmLabel="적용"
        busyLabel="적용 중…"
        busy={busy}
        onConfirm={() => void activate()}
        onCancel={() => setConfirming(false)}
      />
    </>
  );
}
