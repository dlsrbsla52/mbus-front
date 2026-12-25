import type { SalesGrade } from './partner-model';
import { optionalFields, requireBoolean, requireFields, requireListOf, requireNumber, requireText } from './response-values';

export const SALES_GRADES = ['SSA', 'SA', 'A', 'B'] as const satisfies readonly SalesGrade[];

export type GradeTableStatus = 'DRAFT' | 'CURRENT' | 'RETIRED';

export const GRADE_TABLE_STATUS_LABEL: Record<GradeTableStatus, string> = {
  DRAFT: '준비 중',
  CURRENT: '적용 중',
  RETIRED: '지난 등급표',
};

export type GradeBlockingErrorType =
  | 'ROW_COUNT_MISMATCH'
  | 'INVALID_STOP_ID'
  | 'INVALID_ARS_NO'
  | 'UNKNOWN_GRADE'
  | 'DUPLICATED_STOP_ID';

export const GRADE_BLOCKING_ERROR_LABEL: Record<GradeBlockingErrorType, string> = {
  ROW_COUNT_MISMATCH: '줄 수가 다름',
  INVALID_STOP_ID: '정류장 ID 형식 오류',
  INVALID_ARS_NO: '정류장 코드 형식 오류',
  UNKNOWN_GRADE: '알 수 없는 등급',
  DUPLICATED_STOP_ID: '정류장 ID가 겹침',
};

export type ManagedStopStatus = 'ACTIVE' | 'INACTIVE';

// ── 노선정류소

/** `stopId`는 9자리 정류장 ID다. 좌표는 문자열이다(`xCrd` 경도, `yCrd` 위도). */
export interface RouteFileStopRow {
  stopId: string;
  arsNo?: string;
  stopName: string;
  xCrd: string;
  yCrd: string;
}

export interface RouteFileRejectedRow {
  stopId: string;
  reason: string;
}

export interface RouteFileImportResponse {
  insertedCount: number;
  existingCount: number;
  rejectedCount: number;
  rejected: RouteFileRejectedRow[];
}

// ── 등급표

/** `stopId`는 9자리 정류장 ID다. 값은 파일에서 읽은 글자 그대로 보낸다. */
export interface GradeTableRow {
  lineNo: number;
  stopId: string;
  arsNo: string;
  stopName: string;
  grade: string;
}

export interface GradeTableRowsResponse {
  receivedCount: number;
  rowCount: number;
}

export interface GradeTable {
  id: string;
  baseDate: string;
  status: GradeTableStatus;
  declaredCount: number;
  rowCount: number;
  memo?: string;
  createdAt: string;
  activatedAt?: string;
}

export interface GradeTableCreateInput {
  baseDate: string;
  declaredCount: number;
  memo?: string;
}

export interface GradeBlockingError {
  type: GradeBlockingErrorType;
  lineNo?: number;
  stopId?: string;
  arsNo?: string;
  stopName?: string;
  message: string;
}

export interface GradeStopIssue {
  stopId: string;
  arsNo: string;
  stopName: string;
  currentArsNo?: string;
  currentStopName?: string;
}

export interface GradeReport {
  table: GradeTable;
  countsByGrade: Record<SalesGrade, number>;
  blockingErrorCount: number;
  blockingErrors: GradeBlockingError[];
  missingCount: number;
  missingStops: GradeStopIssue[];
  codeMismatchCount: number;
  codeMismatches: GradeStopIssue[];
  nameDifferenceCount: number;
  nameDifferences: GradeStopIssue[];
  canActivate: boolean;
}

export interface GradeActivateResponse {
  registeredCount: number;
  unregisteredCount: number;
}

/** 여기의 `stopId`만 UUID다. */
export interface ManagedStop {
  stopId: string;
  standardStopId: string;
  arsNo?: string;
  stopName: string;
  grade?: SalesGrade;
  status: ManagedStopStatus;
  regionName?: string;
}

export interface ManagedStopListParams {
  keyword?: string;
  grade?: SalesGrade;
  page?: number;
  size?: number;
}

// ── 기존 판매분

export const EXISTING_SALE_OUTCOMES = [
  'READY', 'CREATED', 'NAME_DIFFERENT', 'NOT_FOUND', 'AMBIGUOUS',
  'NOT_REGISTERED', 'ALREADY_SOLD', 'ENDED', 'INVALID', 'DUPLICATED',
  'FAILED',
] as const;
export type ExistingSaleOutcome = (typeof EXISTING_SALE_OUTCOMES)[number];

export const EXISTING_SALE_OUTCOME_LABEL: Record<ExistingSaleOutcome, string> = {
  READY: '넣을 수 있음',
  CREATED: '넣음',
  NAME_DIFFERENT: '이름이 다름',
  NOT_FOUND: '등급표에 없음',
  AMBIGUOUS: '정류장을 정할 수 없음',
  NOT_REGISTERED: '정류장이 등록되지 않음',
  ALREADY_SOLD: '이미 계약이 있음',
  ENDED: '종료일이 지남',
  INVALID: '형식 오류',
  DUPLICATED: '파일 안에서 겹침',
  FAILED: '넣지 못함',
};

export interface ExistingSaleRow {
  arsNo: string;
  stopName: string;
  endDate: string;
  confirmed?: boolean;
}

export interface ExistingSaleResult {
  index: number;
  arsNo: string;
  stopName: string;
  endDate: string;
  outcome: ExistingSaleOutcome;
  matchedStopName?: string;
  standardStopId?: string;
  hasActiveBooking: boolean;
}

export interface ExistingSaleResponse {
  readyCount: number;
  createdCount: number;
  results: ExistingSaleResult[];
}

// ── 응답 변환 (규칙은 `response-values.ts`)

function toRouteFileRejectedRow(raw: unknown): RouteFileRejectedRow {
  const fields = requireFields(raw, '거절된 줄');
  return { stopId: requireText(fields, 'stopId'), reason: requireText(fields, 'reason') };
}

function toCountsByGrade(raw: unknown): Record<SalesGrade, number> {
  const fields = requireFields(raw, '등급별 정류장 수');
  return {
    SSA: requireNumber(fields, 'SSA'),
    SA: requireNumber(fields, 'SA'),
    A: requireNumber(fields, 'A'),
    B: requireNumber(fields, 'B'),
  };
}

function toGradeBlockingError(raw: unknown): GradeBlockingError {
  const fields = requireFields(raw, '막는 오류');
  return {
    type: requireText(fields, 'type'),
    message: requireText(fields, 'message'),
    ...optionalFields(fields, requireNumber, 'lineNo'),
    ...optionalFields(fields, requireText, 'stopId', 'arsNo', 'stopName'),
  };
}

function toGradeStopIssue(raw: unknown): GradeStopIssue {
  const fields = requireFields(raw, '등급표 정류장');
  return {
    stopId: requireText(fields, 'stopId'),
    arsNo: requireText(fields, 'arsNo'),
    stopName: requireText(fields, 'stopName'),
    ...optionalFields(fields, requireText, 'currentArsNo', 'currentStopName'),
  };
}

function toExistingSaleResult(raw: unknown): ExistingSaleResult {
  const fields = requireFields(raw, '줄별 결과');
  return {
    index: requireNumber(fields, 'index'),
    arsNo: requireText(fields, 'arsNo'),
    stopName: requireText(fields, 'stopName'),
    endDate: requireText(fields, 'endDate'),
    outcome: requireText(fields, 'outcome'),
    hasActiveBooking: requireBoolean(fields, 'hasActiveBooking'),
    ...optionalFields(fields, requireText, 'matchedStopName', 'standardStopId'),
  };
}

/** 세 개수와 `rejected`가 필수다. `rejectedCount`와 목록 길이가 달라도 던지지 않는다. */
export function toRouteFileImportResponse(raw: unknown): RouteFileImportResponse {
  const fields = requireFields(raw, '노선정류소 올리기 결과');
  return {
    insertedCount: requireNumber(fields, 'insertedCount'),
    existingCount: requireNumber(fields, 'existingCount'),
    rejectedCount: requireNumber(fields, 'rejectedCount'),
    rejected: requireListOf(fields.rejected, '거절된 줄', toRouteFileRejectedRow),
  };
}

/** `memo`·`activatedAt`은 선택이다. 개수가 숫자가 아니면 던진다. */
export function toGradeTable(raw: unknown): GradeTable {
  const fields = requireFields(raw, '등급표');
  return {
    id: requireText(fields, 'id'),
    baseDate: requireText(fields, 'baseDate'),
    status: requireText(fields, 'status'),
    declaredCount: requireNumber(fields, 'declaredCount'),
    rowCount: requireNumber(fields, 'rowCount'),
    createdAt: requireText(fields, 'createdAt'),
    ...optionalFields(fields, requireText, 'memo', 'activatedAt'),
  };
}

/** 두 개수 모두 필수다. */
export function toGradeTableRowsResponse(raw: unknown): GradeTableRowsResponse {
  const fields = requireFields(raw, '등급표 올리기 결과');
  return {
    receivedCount: requireNumber(fields, 'receivedCount'),
    rowCount: requireNumber(fields, 'rowCount'),
  };
}

/** `countsByGrade`에 네 등급이 모두 숫자로 있어야 한다. 하나라도 빠지면 던진다. 목록은 200건에서 잘려 오므로 개수와 길이가 달라도 정상이다. */
export function toGradeReport(raw: unknown): GradeReport {
  const fields = requireFields(raw, '등급표 확인 결과');
  return {
    table: toGradeTable(fields.table),
    countsByGrade: toCountsByGrade(fields.countsByGrade),
    blockingErrorCount: requireNumber(fields, 'blockingErrorCount'),
    blockingErrors: requireListOf(fields.blockingErrors, '막는 오류', toGradeBlockingError),
    missingCount: requireNumber(fields, 'missingCount'),
    missingStops: requireListOf(fields.missingStops, '등록되지 않은 정류장', toGradeStopIssue),
    codeMismatchCount: requireNumber(fields, 'codeMismatchCount'),
    codeMismatches: requireListOf(fields.codeMismatches, '코드가 다른 정류장', toGradeStopIssue),
    nameDifferenceCount: requireNumber(fields, 'nameDifferenceCount'),
    nameDifferences: requireListOf(fields.nameDifferences, '이름이 다른 정류장', toGradeStopIssue),
    canActivate: requireBoolean(fields, 'canActivate'),
  };
}

/** 두 개수 모두 필수다. 0은 정상이다. */
export function toGradeActivateResponse(raw: unknown): GradeActivateResponse {
  const fields = requireFields(raw, '등급표 적용 결과');
  return {
    registeredCount: requireNumber(fields, 'registeredCount'),
    unregisteredCount: requireNumber(fields, 'unregisteredCount'),
  };
}

/** 등급과 지역 이름은 선택이다(새 등급표에서 빠졌거나 지역 확인 전). */
export function toManagedStop(raw: unknown): ManagedStop {
  const fields = requireFields(raw, '정류장');
  return {
    stopId: requireText(fields, 'stopId'),
    standardStopId: requireText(fields, 'standardStopId'),
    stopName: requireText(fields, 'stopName'),
    status: requireText(fields, 'status'),
    ...optionalFields(fields, requireText, 'arsNo', 'regionName'),
    ...optionalFields(fields, requireText<SalesGrade>, 'grade'),
  };
}

/** 형식이 틀린 줄은 `arsNo`나 `endDate`가 빈 문자열로 올 수 있다. 던지지 않는다. */
export function toExistingSaleResponse(raw: unknown): ExistingSaleResponse {
  const fields = requireFields(raw, '기존 판매분 결과');
  return {
    readyCount: requireNumber(fields, 'readyCount'),
    createdCount: requireNumber(fields, 'createdCount'),
    results: requireListOf(fields.results, '기존 판매분 결과', toExistingSaleResult),
  };
}
