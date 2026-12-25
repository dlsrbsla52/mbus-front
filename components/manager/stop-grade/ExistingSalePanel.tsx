'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import ConfirmDialog from '@/components/common/ConfirmDialog';
import type { DataTableColumn } from '@/components/common/DataTable';
import FormField, { TextInput } from '@/components/common/FormField';
import { PARTNER_BOOKING_NAV, RESERVATION_NAV, SALES_AGENCY_NAV } from '@/constants/navigation';
import { type UploadOutcome, useChunkUpload } from '@/hooks/manager/stop-grade/useChunkUpload';
import { AdminExistingSaleService } from '@/lib/api/admin/existing-sale';
import {
  EXISTING_SALE_OUTCOME_LABEL,
  type ExistingSaleOutcome,
  type ExistingSaleResponse,
  type ExistingSaleResult,
  type ExistingSaleRow,
} from '@/lib/api/grade-model';
import { formatCount } from '@/lib/api/sales-model';
import { SALE_COLUMNS, parseExcludedRegions, parseSaleRows } from '@/lib/stop-grade/parse';
import {
  countByOutcome,
  mergeSaleResponses,
  saleCreateActions,
  saleCreateHalt,
  saleRowsToCreate,
  salesWithActiveBooking,
} from '@/lib/stop-grade/sale';
import { FormError, SectionHeading, SuccessMessage, primaryButton } from '../sales/shared';
import { Notice } from '../sales/version/VersionCompare';
import { CountList, RowsDetails, StopName, UploadProgress } from './shared';
import SheetInput, { type Sheet } from './SheetInput';

/** 넣지 않는 줄마다 관리자가 할 일. */
const OUTCOME_HINT: Partial<Record<ExistingSaleOutcome, string>> = {
  NOT_FOUND: '정류장 코드가 등급표에 있는지 확인해 주세요.',
  AMBIGUOUS: '코드가 같은 정류장이 둘 이상입니다. 이름을 등급표와 똑같이 고쳐 주세요.',
  NOT_REGISTERED: '1단계에서 정류장을 채우고 2단계에서 등급표를 다시 적용해 주세요.',
  ALREADY_SOLD: '이미 들어간 판매분이거나 다른 계약이 있습니다.',
  ENDED: '넣을 필요가 없는 줄입니다.',
  INVALID: '코드와 종료일을 확인해 주세요. 종료일은 2030-06-15, 2030.06.15, 30.06.15처럼 적습니다.',
  DUPLICATED: '같은 정류장이 앞에 또 있습니다.',
  FAILED: '넣는 중에 서버 오류가 났습니다. 다시 확인한 뒤 넣어 주세요.',
};

const CODE_COLUMN: DataTableColumn<ExistingSaleResult> = {
  key: 'arsNo',
  header: '정류장 코드',
  width: '110px',
  cell: (sale) => <span className="font-mono text-xs">{sale.arsNo || '비어 있음'}</span>,
};
const NAME_COLUMN: DataTableColumn<ExistingSaleResult> = {
  key: 'stopName',
  header: '정류장명',
  cell: (sale) => <StopName name={sale.stopName} />,
};
const END_DATE_COLUMN: DataTableColumn<ExistingSaleResult> = {
  key: 'endDate',
  header: '광고종료일',
  width: '120px',
  cell: (sale) => <span className="whitespace-nowrap tabular-nums">{sale.endDate || '비어 있음'}</span>,
};
const OUTCOME_COLUMN: DataTableColumn<ExistingSaleResult> = {
  key: 'outcome',
  header: '넣지 않는 이유',
  cell: (sale) => (
    <div className="min-w-48">
      <p className="font-semibold text-brand-black">{EXISTING_SALE_OUTCOME_LABEL[sale.outcome] ?? sale.outcome}</p>
      {OUTCOME_HINT[sale.outcome] && <p className="text-xs text-brand-gray-500">{OUTCOME_HINT[sale.outcome]}</p>}
    </div>
  ),
};

const saleKey = (sale: ExistingSaleResult): string => String(sale.index);

/** 확인 결과의 한 줄과 그 배열 자리. 이름 확인 표시는 서버가 준 `index`가 아니라 이 자리로 저장한다. */
type PreviewLine = ExistingSaleResult & { position: number };

const lineKey = (line: PreviewLine): string => String(line.position);

/** 나눠 받은 응답을 합친다. 결과 순번이 보낸 자리와 어긋나 합치지 못하면 `null`. */
function mergeOrNull(responses: readonly ExistingSaleResponse[]): ExistingSaleResponse | null {
  try {
    return mergeSaleResponses(responses);
  } catch {
    return null;
  }
}

/** 부킹이 이미 잡혀 있는 판매분. 판매분은 들어가고 부킹은 관리자가 따로 취소한다. */
function ActiveBookings({ results }: { results: readonly ExistingSaleResult[] }) {
  const sales = salesWithActiveBooking(results);
  if (sales.length === 0) return null;
  return (
    <>
      <Notice tone="warning">
        <p className="font-semibold">부킹이 잡혀 있는 정류장이 {formatCount(sales.length, '곳')} 있습니다.</p>
        <p>
          판매분을 넣어도 부킹은 그대로 남습니다.{' '}
          <Link href={PARTNER_BOOKING_NAV.href} className="font-semibold underline">
            {PARTNER_BOOKING_NAV.label}
          </Link>
          와{' '}
          <Link href={RESERVATION_NAV.href} className="font-semibold underline">
            {RESERVATION_NAV.label}
          </Link>
          에서 확인하고 취소해 주세요.
        </p>
      </Notice>
      <RowsDetails
        title="부킹이 잡혀 있는 정류장"
        count={sales.length}
        unit="곳"
        columns={[CODE_COLUMN, NAME_COLUMN, END_DATE_COLUMN]}
        rows={sales}
        rowKey={saleKey}
        defaultOpen
      />
    </>
  );
}

/** 3단계. 이미 팔린 정류장을 계약으로 넣는다. 미리 확인하고, 이름이 다른 줄은 확인한 것만 넣는다. */
export default function ExistingSalePanel({ hasCurrentTable }: { hasCurrentTable: boolean }) {
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [excludedText, setExcludedText] = useState('');
  const [preview, setPreview] = useState<{ rows: ExistingSaleRow[]; results: ExistingSaleResult[] } | null>(null);
  /** 이름이 다른 줄 가운데 같은 정류장으로 확인한 것. 확인 결과(`preview.results`)의 배열 자리다. */
  const [confirmed, setConfirmed] = useState<ReadonlySet<number>>(new Set());
  /** 넣은 결과. 넣기가 멈췄으면 그때까지 넣은 결과이고, 줄 순서가 어긋나 합치지 못했으면 `null`이다. */
  const [created, setCreated] = useState<ExistingSaleResponse | null>(null);
  /** 지금 확인 결과로 넣기가 한 번이라도 멈췄다. 넣기 진행을 지워도 남고, 다시 확인을 마쳐야 지운다. */
  const [interrupted, setInterrupted] = useState(false);
  const [asking, setAsking] = useState(false);
  const [actionError, setActionError] = useState('');
  const checking = useChunkUpload<ExistingSaleRow, ExistingSaleResponse>();
  const creating = useChunkUpload<ExistingSaleRow, ExistingSaleResponse>();

  const excludedRegions = useMemo(() => parseExcludedRegions(excludedText), [excludedText]);
  const parsed = useMemo(() => (sheet ? parseSaleRows(sheet.text, excludedRegions) : null), [sheet, excludedRegions]);
  const rows = parsed?.ok ? parsed.rows : [];
  const rowsToCreate = preview ? saleRowsToCreate(preview.rows, preview.results, confirmed) : [];
  const createActions = preview ? saleCreateActions({ phase: creating.status.phase, interrupted }) : [];
  /** 보내는 중이거나, 넣기가 멈춘 뒤 다시 확인하기 전에는 자료와 확인 표시를 바꾸지 못한다. */
  const editable = checking.status.phase === 'idle' && creating.status.phase === 'idle' && !interrupted;

  /** 자료나 제외할 값이 바뀌면 앞서 확인한 결과는 쓰지 않는다. */
  const discardResults = () => {
    setPreview(null);
    setConfirmed(new Set());
    setCreated(null);
    setInterrupted(false);
    setActionError('');
  };

  /** 확인을 마치면 새 결과로 넣을 줄과 이름 확인을 다시 고른다. 넣기가 멈췄던 표시도 여기서 지운다. */
  const finishPreview = ({ done, results: responses }: UploadOutcome<ExistingSaleResponse>) => {
    if (!done) return;
    const merged = mergeOrNull(responses);
    if (!merged) {
      setActionError('확인 결과의 줄 순서가 보낸 줄과 맞지 않습니다. 다시 확인해 주세요.');
      return;
    }
    if (merged.results.length !== rows.length) {
      setActionError('보낸 줄 수와 확인된 줄 수가 다릅니다. 다시 확인해 주세요.');
      return;
    }
    setPreview({ rows, results: merged.results });
    setConfirmed(new Set());
    setCreated(null);
    setInterrupted(false);
  };

  /**
   * 넣기를 마친 뒤. 모두 넣었으면 자료를 비우고 결과를 보여 준다.
   * 중간에 멈췄거나 결과의 줄 순서가 어긋났으면 이미 넣은 줄이 있을 수 있으므로, 그때까지 넣은 결과를 보여 주고 다시 확인부터 받는다.
   */
  const finishCreate = ({ done, results: responses }: UploadOutcome<ExistingSaleResponse>) => {
    const merged = mergeOrNull(responses);
    if (done && merged) {
      discardResults();
      setSheet(null);
      setCreated(merged);
      return;
    }
    setCreated(merged);
    setInterrupted(true);
  };

  /** 같은 자료로 다시 확인한다. 끝날 때까지 앞선 확인 결과와 멈춘 표시는 그대로 두어 넣기가 다시 나오지 않게 한다. */
  const recheck = async () => {
    creating.reset();
    setActionError('');
    finishPreview(await checking.start(rows, AdminExistingSaleService.preview));
  };

  const toggle = (position: number) => {
    const next = new Set(confirmed);
    if (!next.delete(position)) next.add(position);
    setConfirmed(next);
  };

  return (
    <section aria-labelledby="existing-sale-heading" className="flex flex-col gap-4">
      <SectionHeading
        id="existing-sale-heading"
        title="3. 기존 판매분 넣기"
        description="이미 팔린 정류장을 광고종료일까지의 계약으로 넣어 부킹되지 않게 합니다. 오늘부터 적용됩니다."
      />
      {!hasCurrentTable && (
        <Notice tone="warning">적용 중인 등급표가 없습니다. 판매 목록의 정류장은 등급표에서 찾으므로 2단계를 먼저 마쳐 주세요.</Notice>
      )}
      {created && !interrupted && <CreatedResult response={created} />}

      <FormField
        label="제외할 지역 구분"
        htmlFor="sale-excluded-regions"
        hint="넣지 않을 줄의 '지역 구분' 값을 시트에 적힌 그대로 적습니다. 여러 개면 쉼표로 나눕니다. 비워 두면 지역 구분으로는 빼지 않습니다."
        error={
          parsed?.ok && excludedRegions.length > 0 && parsed.excludedCount === 0
            ? '적은 값과 같은 줄이 없어 아무 줄도 빼지 않았습니다. 시트의 글자와 똑같은지 확인해 주세요.'
            : undefined
        }
      >
        <TextInput
          id="sale-excluded-regions"
          value={excludedText}
          disabled={!editable}
          autoComplete="off"
          onChange={(event) => {
            setExcludedText(event.target.value);
            discardResults();
          }}
        />
      </FormField>

      <SheetInput
        label="판매 목록 붙여 넣기"
        columns={SALE_COLUMNS}
        sheet={sheet}
        onChange={(next) => {
          setSheet(next);
          discardResults();
        }}
        failure={parsed?.ok === false ? parsed : null}
        disabled={!editable}
      >
        {parsed?.ok && (
          <>
            <CountList
              items={[
                { label: '읽은 줄', value: rows.length + parsed.excludedCount + parsed.noEndDateCount, unit: '줄' },
                { label: '뺀 줄: 제외할 지역 구분', value: parsed.excludedCount, unit: '줄', tone: 'warning' },
                { label: '뺀 줄: 광고종료일 없음', value: parsed.noEndDateCount, unit: '줄', tone: 'warning' },
                { label: '남은 줄', value: rows.length, unit: '줄', tone: 'success' },
              ]}
            />
            {rows.length === 0 && <FormError message="넣을 줄이 없습니다. 제목 줄 아래 내용까지 복사했는지, 제외할 지역 구분이 맞는지 확인해 주세요." />}
          </>
        )}
      </SheetInput>

      <FormError message={actionError} />
      {rows.length > 0 && !preview && checking.status.phase === 'idle' && (
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={async () => {
              setActionError('');
              finishPreview(await checking.start(rows, AdminExistingSaleService.preview));
            }}
            disabled={!hasCurrentTable}
            className={primaryButton}
          >
            남은 {formatCount(rows.length, '줄')} 확인하기
          </button>
          <p className="text-sm text-brand-gray-600">아직 넣지 않습니다. 넣을 수 있는지 먼저 확인합니다.</p>
        </div>
      )}
      <UploadProgress
        status={checking.status}
        label="확인하기"
        busyLabel="확인하는 중"
        unit="줄"
        onResume={async () => finishPreview(await checking.resume())}
        onReset={checking.reset}
      />

      {preview && !interrupted && (
        <PreviewResult results={preview.results} createCount={rowsToCreate.length} confirmed={confirmed} onToggle={toggle} disabled={!editable} />
      )}
      {createActions.includes('CREATE') && (
        <div>
          <button
            type="button"
            onClick={() => setAsking(true)}
            disabled={rowsToCreate.length === 0}
            className={primaryButton}
          >
            {formatCount(rowsToCreate.length, '줄')} 넣기
          </button>
        </div>
      )}
      <UploadProgress status={creating.status} label="넣기" busyLabel="넣는 중" unit="줄" />
      {interrupted && (
        <div className="flex flex-col gap-3">
          {created ? (
            <CreatedResult response={created} interrupted />
          ) : (
            <Notice tone="warning">
              넣은 결과의 줄 순서가 보낸 줄과 맞지 않아 줄별 결과를 보여 줄 수 없습니다. 이미 넣은 줄이 있을 수 있으니 다시 확인한 뒤 남은 줄을
              넣어 주세요.
            </Notice>
          )}
          {createActions.includes('RECHECK') && checking.status.phase === 'idle' && (
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" onClick={() => void recheck()} className={primaryButton}>
                다시 확인하기
              </button>
              <p className="text-sm text-brand-gray-600">같은 자료로 다시 확인합니다. 넣을 줄과 이름 확인은 새 결과로 다시 고릅니다.</p>
            </div>
          )}
        </div>
      )}

      <ConfirmDialog
        open={asking}
        title="기존 판매분 넣기"
        message={`판매분 ${formatCount(rowsToCreate.length, '줄')}을 계약으로 넣을까요? 오늘부터 광고종료일까지 그 정류장은 부킹할 수 없습니다. 넣은 뒤에는 이 화면에서 되돌릴 수 없습니다.`}
        confirmLabel="넣기"
        onConfirm={async () => {
          setAsking(false);
          setActionError('');
          finishCreate(await creating.start(rowsToCreate, AdminExistingSaleService.create, saleCreateHalt));
        }}
        onCancel={() => setAsking(false)}
      />
    </section>
  );
}

/** 넣기 전 확인 결과. 이름이 다른 줄은 두 이름을 나란히 보고 같은 정류장인 것만 고른다. */
function PreviewResult({
  results,
  createCount,
  confirmed,
  onToggle,
  disabled,
}: {
  results: readonly ExistingSaleResult[];
  createCount: number;
  /** 같은 정류장으로 확인한 줄의 `results` 배열 자리. */
  confirmed: ReadonlySet<number>;
  onToggle: (position: number) => void;
  disabled: boolean;
}) {
  const counts = countByOutcome(results);
  const lines: PreviewLine[] = results.map((sale, position) => ({ ...sale, position }));
  const ready = lines.filter((sale) => sale.outcome === 'READY');
  const nameDifferent = lines.filter((sale) => sale.outcome === 'NAME_DIFFERENT');
  const skipped = lines.filter((sale) => sale.outcome !== 'READY' && sale.outcome !== 'NAME_DIFFERENT');

  const nameColumns: DataTableColumn<PreviewLine>[] = [
    {
      key: 'confirm',
      header: '같은 정류장',
      width: '100px',
      align: 'center',
      cell: (sale) => (
        <input
          type="checkbox"
          checked={confirmed.has(sale.position)}
          onChange={() => onToggle(sale.position)}
          disabled={disabled}
          aria-label={`${sale.stopName}, ${sale.matchedStopName ?? '이름 없음'}: 같은 정류장으로 확인`}
          className="h-4 w-4 accent-brand-blue"
        />
      ),
    },
    CODE_COLUMN,
    { ...NAME_COLUMN, header: '판매 목록 이름' },
    { key: 'matchedStopName', header: '등급표 이름', cell: (sale) => <StopName name={sale.matchedStopName} /> },
    END_DATE_COLUMN,
  ];

  return (
    <section aria-labelledby="sale-preview-heading" className="flex flex-col gap-3">
      <h3 id="sale-preview-heading" className="text-base font-bold text-brand-black">
        확인 결과
      </h3>
      <CountList
        items={[
          { label: '넣을 줄', value: createCount, unit: '줄', tone: 'success' },
          {
            label: '이름이 달라 확인 필요',
            value: counts.NAME_DIFFERENT - confirmed.size,
            unit: '줄',
            tone: 'warning',
            hint: confirmed.size > 0 ? `확인한 줄 ${formatCount(confirmed.size, '줄')}` : undefined,
          },
          { label: '넣지 않는 줄', value: skipped.length, unit: '줄', tone: 'danger' },
        ]}
      />
      <RowsDetails
        title="이름이 다른 줄"
        count={nameDifferent.length}
        unit="줄"
        description="코드는 같고 이름이 다릅니다. 두 이름이 같은 정류장이면 표시해 주세요. 표시한 줄만 넣습니다."
        columns={nameColumns}
        rows={nameDifferent}
        rowKey={lineKey}
        defaultOpen
      />
      <RowsDetails
        title="넣지 않는 줄"
        count={skipped.length}
        unit="줄"
        columns={[CODE_COLUMN, NAME_COLUMN, END_DATE_COLUMN, OUTCOME_COLUMN]}
        rows={skipped}
        rowKey={lineKey}
        defaultOpen
      />
      <RowsDetails
        title="넣을 수 있는 줄"
        count={ready.length}
        unit="줄"
        columns={[CODE_COLUMN, NAME_COLUMN, END_DATE_COLUMN]}
        rows={ready}
        rowKey={lineKey}
      />
      <ActiveBookings results={results} />
    </section>
  );
}

/**
 * 넣은 결과. 확인한 뒤에 계약이 생긴 정류장처럼 빠진 줄이 있으면 이유와 함께 보여 준다.
 * `interrupted`면 넣기가 멈추기 전까지 넣은 결과이고, 남은 줄은 다시 확인한 뒤 넣는다고 알린다.
 */
function CreatedResult({ response, interrupted = false }: { response: ExistingSaleResponse; interrupted?: boolean }) {
  const skipped = response.results.filter((sale) => sale.outcome !== 'CREATED');
  return (
    <div className="flex flex-col gap-3">
      {interrupted ? (
        <Notice tone="warning">
          <p className="font-semibold">넣기가 멈추기 전까지 기존 판매분 {formatCount(response.createdCount, '줄')}을 넣었습니다.</p>
          <p>
            남은 줄은 이어서 넣지 않습니다. 다시 확인하면 이미 넣은 줄은 &lsquo;{EXISTING_SALE_OUTCOME_LABEL.ALREADY_SOLD}&rsquo;으로 나오고 남은
            줄만 넣을 수 있습니다.
          </p>
        </Notice>
      ) : (
        <SuccessMessage message={`기존 판매분 ${formatCount(response.createdCount, '줄')}을 넣었습니다.`} />
      )}
      <CountList
        items={[
          { label: '넣은 줄', value: response.createdCount, unit: '줄', tone: 'success' },
          { label: '넣지 않은 줄', value: skipped.length, unit: '줄', tone: 'danger' },
        ]}
      />
      <RowsDetails
        title="넣지 않은 줄"
        count={skipped.length}
        unit="줄"
        columns={[CODE_COLUMN, NAME_COLUMN, END_DATE_COLUMN, OUTCOME_COLUMN]}
        rows={skipped}
        rowKey={saleKey}
        defaultOpen
      />
      <ActiveBookings results={response.results} />
      {!interrupted && (
        <Notice tone="info">
          판매분을 모두 넣었으면 이제{' '}
          <Link href={SALES_AGENCY_NAV.href} className="font-semibold text-brand-blue underline">
            {SALES_AGENCY_NAV.label}
          </Link>{' '}
          메뉴에서 파트너 계정을 만들 수 있습니다.
        </Notice>
      )}
    </div>
  );
}
