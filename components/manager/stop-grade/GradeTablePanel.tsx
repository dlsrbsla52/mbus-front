'use client';

import { useMemo, useState } from 'react';
import { ClipboardCheck, Trash2, Upload } from 'lucide-react';
import ConfirmDialog from '@/components/common/ConfirmDialog';
import DataTable, { type DataTableColumn } from '@/components/common/DataTable';
import EmptyState from '@/components/common/EmptyState';
import FormField, { TextInput } from '@/components/common/FormField';
import { type UploadOutcome, useChunkUpload } from '@/hooks/manager/stop-grade/useChunkUpload';
import { useGradeTables, useRevalidateStopGrade } from '@/hooks/manager/stop-grade/useStopGrade';
import { AdminStopGradeService } from '@/lib/api/admin/stop-grade';
import { formatKstDateTime, isValidLocalDate, kstToday } from '@/lib/api/date-serializer';
import {
  GRADE_TABLE_STATUS_LABEL,
  type GradeTable,
  type GradeTableRow,
  type GradeTableRowsResponse,
  type GradeTableStatus,
} from '@/lib/api/grade-model';
import { formatCount } from '@/lib/api/sales-model';
import { GRADE_COLUMNS, parseGradeRows } from '@/lib/stop-grade/parse';
import { availableTableActions } from '@/lib/stop-grade/report';
import {
  FormError,
  QueryState,
  SectionHeading,
  SuccessMessage,
  errorText,
  primaryButton,
  rowActionButton,
} from '../sales/shared';
import { Notice } from '../sales/version/VersionCompare';
import GradeReportDrawer from './GradeReportDrawer';
import { CountList, UploadProgress } from './shared';
import SheetInput, { type Sheet } from './SheetInput';

const MEMO_MAX_LENGTH = 200;

const STATUS_CLASS: Record<GradeTableStatus, string> = {
  DRAFT: 'bg-warning-soft text-warning-strong',
  CURRENT: 'bg-success-soft text-success-strong',
  RETIRED: 'bg-brand-gray-100 text-brand-gray-600',
};

function GradeTableStatusBadge({ status }: { status: GradeTableStatus }) {
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_CLASS[status] ?? STATUS_CLASS.RETIRED}`}
    >
      {GRADE_TABLE_STATUS_LABEL[status] ?? status}
    </span>
  );
}

/** 2단계. 등급표를 올리고, 확인한 뒤 적용한다. */
export default function GradeTablePanel({ onNext }: { onNext: () => void }) {
  const { data: tables, error, mutate } = useGradeTables();
  const revalidate = useRevalidateStopGrade();
  const upload = useChunkUpload<GradeTableRow, GradeTableRowsResponse>();
  const [baseDate, setBaseDate] = useState(() => kstToday());
  const [memo, setMemo] = useState('');
  const [sheet, setSheet] = useState<Sheet | null>(null);
  /** 올릴 등급표. 목록에서 "다시 올리기"를 눌렀거나 이번에 만든 것이다. 없으면 새로 만든다. */
  const [target, setTarget] = useState<GradeTable | null>(null);
  const [creating, setCreating] = useState(false);
  const [checking, setChecking] = useState<GradeTable | null>(null);
  const [deleting, setDeleting] = useState<GradeTable | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [activated, setActivated] = useState(false);
  const [actionError, setActionError] = useState('');

  const parsed = useMemo(() => (sheet ? parseGradeRows(sheet.text) : null), [sheet]);
  const rows = parsed?.ok ? parsed.rows : [];
  const idle = upload.status.phase === 'idle' && !creating;
  const currentTable = tables?.find((table) => table.status === 'CURRENT');
  const countDiffers = target != null && rows.length > 0 && rows.length !== target.declaredCount;
  const dateValid = target != null || isValidLocalDate(baseDate);

  const clearMessages = () => {
    setNotice('');
    setActivated(false);
    setActionError('');
  };

  const finish = async (table: GradeTable, { done }: UploadOutcome<GradeTableRowsResponse>) => {
    if (done) {
      setSheet(null);
      setTarget(null);
      setMemo('');
      setNotice('등급표를 올렸습니다. 확인한 뒤 적용해야 등급이 바뀝니다.');
      setChecking(table);
    }
    await revalidate();
  };

  const onUpload = async () => {
    clearMessages();
    setCreating(true);
    let table: GradeTable;
    try {
      table =
        target ??
        (await AdminStopGradeService.createTable({
          baseDate,
          declaredCount: rows.length,
          ...(memo.trim() ? { memo: memo.trim() } : {}),
        }));
    } catch (e) {
      setActionError(errorText(e, '등급표를 만들지 못했습니다.'));
      return;
    } finally {
      setCreating(false);
    }
    setTarget(table);
    await finish(table, await upload.start(rows, (chunk) => AdminStopGradeService.uploadRows(table.id, chunk)));
  };

  const onDelete = async (table: GradeTable) => {
    clearMessages();
    setDeleteBusy(true);
    try {
      await AdminStopGradeService.remove(table.id);
      if (target?.id === table.id) setTarget(null);
      setNotice(`기준일 ${table.baseDate} 등급표를 삭제했습니다.`);
    } catch (e) {
      setActionError(errorText(e, '등급표를 삭제하지 못했습니다.'));
    } finally {
      setDeleteBusy(false);
      setDeleting(null);
      await revalidate();
    }
  };

  const columns: DataTableColumn<GradeTable>[] = [
    {
      key: 'baseDate',
      header: '기준일',
      cell: (table) => (
        <div>
          <p className="whitespace-nowrap font-semibold tabular-nums text-brand-black">{table.baseDate}</p>
          {table.memo && <p className="text-xs break-words text-brand-gray-500">{table.memo}</p>}
        </div>
      ),
    },
    { key: 'status', header: '상태', width: '120px', cell: (table) => <GradeTableStatusBadge status={table.status} /> },
    {
      key: 'rowCount',
      header: '줄 수',
      width: '170px',
      align: 'right',
      cell: (table) => (
        <div className="whitespace-nowrap tabular-nums">
          <p>{formatCount(table.rowCount, '줄')}</p>
          {table.rowCount !== table.declaredCount && (
            <p className="text-xs font-semibold text-danger">{formatCount(table.declaredCount, '줄')}이어야 합니다</p>
          )}
        </div>
      ),
    },
    {
      key: 'createdAt',
      header: '올린 때',
      width: '150px',
      cell: (table) => <span className="whitespace-nowrap text-xs tabular-nums">{formatKstDateTime(table.createdAt)}</span>,
    },
    {
      key: 'activatedAt',
      header: '적용한 때',
      width: '150px',
      cell: (table) => <span className="whitespace-nowrap text-xs tabular-nums">{formatKstDateTime(table.activatedAt)}</span>,
    },
    {
      key: 'actions',
      header: '동작',
      width: '1%',
      align: 'right',
      cell: (table) => {
        const actions = availableTableActions(table.status);
        return (
          <div className="flex justify-end gap-1">
            <button
              type="button"
              onClick={() => {
                clearMessages();
                setChecking(table);
              }}
              aria-label={`기준일 ${table.baseDate} 등급표 확인`}
              className={`${rowActionButton} text-brand-blue hover:bg-brand-blue-soft`}
            >
              <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />
              {actions.includes('ACTIVATE') ? '확인하고 적용' : actions.includes('REACTIVATE') ? '확인하고 다시 적용' : '확인'}
            </button>
            {actions.includes('UPLOAD') && (
              <button
                type="button"
                onClick={() => {
                  clearMessages();
                  setTarget(table);
                }}
                disabled={!idle}
                aria-label={`기준일 ${table.baseDate} 등급표 다시 올리기`}
                className={`${rowActionButton} text-brand-gray-700 hover:bg-brand-gray-100`}
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                다시 올리기
              </button>
            )}
            {actions.includes('DELETE') && (
              <button
                type="button"
                onClick={() => setDeleting(table)}
                disabled={!idle}
                aria-label={`기준일 ${table.baseDate} 등급표 삭제`}
                className={`${rowActionButton} text-danger hover:bg-danger-soft`}
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                삭제
              </button>
            )}
          </div>
        );
      },
    },
  ];

  return (
    <section aria-labelledby="grade-table-heading" className="flex flex-col gap-4">
      <SectionHeading
        id="grade-table-heading"
        title="2. 등급표 올리고 적용하기"
        description="등급표에 있는 정류장만 부킹을 받습니다. 올린 뒤 확인하고 적용해야 등급이 바뀝니다."
      />
      <SuccessMessage message={notice} />
      {activated && (
        <div>
          <button type="button" onClick={onNext} className={primaryButton}>
            3단계 기존 판매분으로 가기
          </button>
        </div>
      )}
      <FormError message={actionError} />

      <div className="flex flex-col gap-4 rounded-lg border border-brand-gray-200 bg-white p-4">
        {target && !idle ? (
          <p className="text-sm font-semibold tabular-nums text-brand-black">기준일 {target.baseDate} 등급표</p>
        ) : target ? (
          <Notice tone="info">
            <p>
              기준일 {target.baseDate} 등급표에 다시 올립니다. {formatCount(target.declaredCount, '줄')}로 만든 등급표라 줄 수가 같은 자료만
              올릴 수 있고, 앞서 올린 내용은 덮어씁니다.
            </p>
            <button type="button" onClick={() => setTarget(null)} className="mt-1 font-semibold text-brand-blue underline">
              새 등급표로 올리기
            </button>
          </Notice>
        ) : (
          <div className="grid gap-4 sm:grid-cols-[12rem_1fr]">
            <FormField
              label="기준일"
              htmlFor="grade-base-date"
              required
              error={dateValid ? undefined : '기준일을 입력해 주세요.'}
              hint="등급표를 정한 날짜입니다."
            >
              <TextInput
                id="grade-base-date"
                type="date"
                value={baseDate}
                max="9999-12-31"
                disabled={!idle}
                className="tabular-nums"
                onChange={(event) => setBaseDate(event.target.value)}
              />
            </FormField>
            <FormField label="메모" htmlFor="grade-memo" hint={`나중에 알아볼 말을 적습니다. 비워도 됩니다(${MEMO_MAX_LENGTH}자까지).`}>
              <TextInput
                id="grade-memo"
                value={memo}
                maxLength={MEMO_MAX_LENGTH}
                disabled={!idle}
                onChange={(event) => setMemo(event.target.value)}
              />
            </FormField>
          </div>
        )}

        <SheetInput
          label="등급표 붙여 넣기"
          columns={GRADE_COLUMNS}
          sheet={sheet}
          onChange={(next) => {
            clearMessages();
            setSheet(next);
          }}
          failure={parsed?.ok === false ? parsed : null}
          disabled={!idle}
        >
          {rows.length === 0 ? (
            <FormError message="제목 줄 아래에 자료가 없습니다. 내용까지 복사했는지 확인해 주세요." />
          ) : (
            <>
              <CountList items={[{ label: '읽은 줄', value: rows.length, unit: '줄' }]} />
              <p className="text-sm text-brand-gray-600">
                시트의 정류장 수와 같은지 확인하세요. 제목 줄이 여러 번 나와도 자료로 세지 않습니다.
              </p>
              {countDiffers && (
                <FormError
                  message={`이 등급표에는 ${formatCount(target.declaredCount, '줄')}인 자료만 올릴 수 있습니다. 줄 수가 달라졌으면 새 등급표로 올려 주세요.`}
                />
              )}
            </>
          )}
        </SheetInput>

        {rows.length > 0 && upload.status.phase === 'idle' && (
          <div>
            <button
              type="button"
              onClick={() => void onUpload()}
              disabled={!idle || !dateValid || countDiffers}
              className={primaryButton}
            >
              {formatCount(rows.length, '줄')} 올리기
            </button>
          </div>
        )}
        <UploadProgress
          status={upload.status}
          label="올리기"
          busyLabel="올리는 중"
          unit="줄"
          onResume={async () => {
            if (target) await finish(target, await upload.resume());
          }}
          onReset={upload.reset}
        />
      </div>

      <section aria-labelledby="grade-table-list-heading" className="flex flex-col gap-2">
        <h3 id="grade-table-list-heading" className="text-base font-bold text-brand-black">
          올린 등급표
        </h3>
        <QueryState
          error={error}
          hasData={tables != null}
          fallback="등급표 목록을 불러오지 못했습니다."
          onRetry={() => void mutate()}
        >
          <DataTable
            columns={columns}
            rows={tables ?? []}
            rowKey={(table) => table.id}
            loading={!tables}
            empty={<EmptyState title="올린 등급표가 없습니다." description="위에 등급표를 붙여 넣고 올려 주세요." />}
          />
        </QueryState>
      </section>

      {checking && (
        <GradeReportDrawer
          key={checking.id}
          table={checking}
          currentTable={currentTable?.id === checking.id ? undefined : currentTable}
          onClose={() => setChecking(null)}
          onActivated={(table, { registeredCount, unregisteredCount }) => {
            setChecking(null);
            setActivated(true);
            setNotice(
              `기준일 ${table.baseDate} 등급표를 적용했습니다. 새로 등록한 정류장 ${formatCount(registeredCount, '곳')}, 등록되지 않은 정류장 ${formatCount(unregisteredCount, '곳')}입니다.`,
            );
          }}
        />
      )}
      <ConfirmDialog
        open={deleting != null}
        tone="danger"
        title="등급표 삭제"
        message={
          deleting &&
          `기준일 ${deleting.baseDate} 등급표와 올린 ${formatCount(deleting.rowCount, '줄')}을 삭제할까요? 되돌릴 수 없습니다. 지금 적용 중인 등급은 바뀌지 않습니다.`
        }
        confirmLabel="삭제"
        busyLabel="삭제 중…"
        busy={deleteBusy}
        onConfirm={() => deleting && void onDelete(deleting)}
        onCancel={() => setDeleting(null)}
      />
    </section>
  );
}
