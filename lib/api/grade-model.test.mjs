import assert from 'node:assert/strict';
import test from 'node:test';
import { checkConverter, frozen } from '../../scripts/test/converter-checks.mjs';
import {
  EXISTING_SALE_OUTCOME_LABEL,
  EXISTING_SALE_OUTCOMES,
  GRADE_BLOCKING_ERROR_LABEL,
  GRADE_TABLE_STATUS_LABEL,
  SALES_GRADES,
  toExistingSaleResponse,
  toGradeActivateResponse,
  toGradeReport,
  toGradeTable,
  toGradeTableRowsResponse,
  toManagedStop,
  toRouteFileImportResponse,
} from './grade-model.ts';

// 정류장 이름·번호·등급은 모두 지어낸 값이다.
const uuid = (n) => `00000000-0000-7000-8000-${String(n).padStart(12, '0')}`;
const all = ({ required, optional = {} }) => ({ ...required, ...optional });

// ── 이름표

test('등급표 상태와 막는 오류 이름표', () => {
  assert.deepEqual([...SALES_GRADES], ['SSA', 'SA', 'A', 'B']);
  assert.deepEqual(GRADE_TABLE_STATUS_LABEL, { DRAFT: '준비 중', CURRENT: '적용 중', RETIRED: '지난 등급표' });
  assert.deepEqual(GRADE_BLOCKING_ERROR_LABEL, {
    ROW_COUNT_MISMATCH: '줄 수가 다름',
    INVALID_STOP_ID: '정류장 ID 형식 오류',
    INVALID_ARS_NO: '정류장 코드 형식 오류',
    UNKNOWN_GRADE: '알 수 없는 등급',
    DUPLICATED_STOP_ID: '정류장 ID가 겹침',
  });
});

test('기존 판매분 결과 이름표', () => {
  assert.deepEqual(EXISTING_SALE_OUTCOME_LABEL, {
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
  });
  assert.deepEqual([...EXISTING_SALE_OUTCOMES].sort(), Object.keys(EXISTING_SALE_OUTCOME_LABEL).sort());
});

// ── 노선정류소

const REJECTED_ROW = { stopId: '900000001', reason: '테스트 사유' };
const ROUTE_IMPORT = { insertedCount: 3, existingCount: 2, rejectedCount: 1, rejected: [REJECTED_ROW] };

checkConverter('toRouteFileImportResponse', toRouteFileImportResponse, { required: ROUTE_IMPORT });

checkConverter(
  'toRouteFileImportResponse.rejected',
  (raw) => toRouteFileImportResponse({ ...ROUTE_IMPORT, rejected: [raw] }).rejected[0],
  { required: REJECTED_ROW },
);

test('toRouteFileImportResponse: 거절 개수와 목록 길이가 달라도 받고, 0과 빈 목록도 받는다', () => {
  const different = { ...ROUTE_IMPORT, rejectedCount: 300 };
  assert.deepEqual(toRouteFileImportResponse(frozen(different)), different);
  const none = { insertedCount: 0, existingCount: 0, rejectedCount: 0, rejected: [] };
  assert.deepEqual(toRouteFileImportResponse(frozen(none)), none);
});

// ── 등급표

const TABLE = {
  required: {
    id: uuid(50),
    baseDate: '2030-06-01',
    status: 'DRAFT',
    declaredCount: 100,
    rowCount: 0,
    createdAt: '2030-06-15T10:00:00+09:00',
  },
  optional: { memo: '테스트 메모', activatedAt: '2030-06-16T10:00:00+09:00' },
};

checkConverter('toGradeTable', toGradeTable, TABLE);

test('toGradeTable: 모르는 상태는 그대로 둔다', () => {
  assert.equal(toGradeTable({ ...TABLE.required, status: 'NEW_STATUS' }).status, 'NEW_STATUS');
});

checkConverter('toGradeTableRowsResponse', toGradeTableRowsResponse, { required: { receivedCount: 1000, rowCount: 2500 } });

checkConverter('toGradeActivateResponse', toGradeActivateResponse, {
  required: { registeredCount: 10, unregisteredCount: 2 },
});

test('toGradeActivateResponse: 0을 받는다', () => {
  const none = { registeredCount: 0, unregisteredCount: 0 };
  assert.deepEqual(toGradeActivateResponse(frozen(none)), none);
});

// ── 확인 결과

const BLOCKING_ERROR = {
  required: { type: 'UNKNOWN_GRADE', message: '테스트 문구' },
  optional: { lineNo: 1, stopId: '900000001', arsNo: '90001', stopName: '테스트 정류장 1' },
};

const STOP_ISSUE = {
  required: { stopId: '900000001', arsNo: '90001', stopName: '테스트 정류장 1' },
  optional: { currentArsNo: '90002', currentStopName: '테스트 정류장 2' },
};

const COUNTS = { SSA: 1, SA: 2, A: 3, B: 0 };

const REPORT = {
  table: all(TABLE),
  countsByGrade: COUNTS,
  blockingErrorCount: 1,
  blockingErrors: [all(BLOCKING_ERROR)],
  missingCount: 1,
  missingStops: [STOP_ISSUE.required],
  codeMismatchCount: 1,
  codeMismatches: [all(STOP_ISSUE)],
  nameDifferenceCount: 1,
  nameDifferences: [all(STOP_ISSUE)],
  canActivate: false,
};

checkConverter('toGradeReport', toGradeReport, { required: REPORT });
checkConverter('toGradeReport.table', (raw) => toGradeReport({ ...REPORT, table: raw }).table, TABLE);
checkConverter('toGradeReport.countsByGrade', (raw) => toGradeReport({ ...REPORT, countsByGrade: raw }).countsByGrade, {
  required: COUNTS,
});
checkConverter(
  'toGradeReport.blockingErrors',
  (raw) => toGradeReport({ ...REPORT, blockingErrors: [raw] }).blockingErrors[0],
  BLOCKING_ERROR,
);
for (const list of ['missingStops', 'codeMismatches', 'nameDifferences']) {
  checkConverter(`toGradeReport.${list}`, (raw) => toGradeReport({ ...REPORT, [list]: [raw] })[list][0], STOP_ISSUE);
}

test('toGradeReport: 목록이 잘려 와서 개수와 길이가 달라도 받는다', () => {
  const cut = { ...REPORT, blockingErrorCount: 900, missingCount: 901, codeMismatchCount: 902, nameDifferenceCount: 903 };
  assert.deepEqual(toGradeReport(frozen(cut)), cut);
});

test('toGradeReport: 문제가 없으면 빈 목록과 0을 그대로 받는다', () => {
  const clean = {
    ...REPORT,
    countsByGrade: { SSA: 0, SA: 0, A: 0, B: 0 },
    blockingErrorCount: 0,
    blockingErrors: [],
    missingCount: 0,
    missingStops: [],
    codeMismatchCount: 0,
    codeMismatches: [],
    nameDifferenceCount: 0,
    nameDifferences: [],
    canActivate: true,
  };
  assert.deepEqual(toGradeReport(frozen(clean)), clean);
});

test('toGradeReport: 모르는 막는 오류 종류는 그대로 둔다', () => {
  const report = toGradeReport({ ...REPORT, blockingErrors: [{ ...BLOCKING_ERROR.required, type: 'NEW_TYPE' }] });
  assert.equal(report.blockingErrors[0].type, 'NEW_TYPE');
});

// ── 관리 대상 정류장

checkConverter('toManagedStop', toManagedStop, {
  required: { stopId: uuid(10), standardStopId: '900000001', stopName: '테스트 정류장 1', status: 'ACTIVE' },
  optional: { arsNo: '90001', grade: 'SA', regionName: '테스트시 테스트구' },
});

// ── 기존 판매분

const SALE_RESULT = {
  required: {
    index: 0,
    arsNo: '90001',
    stopName: '테스트 정류장 1',
    endDate: '2030-12-31',
    outcome: 'NAME_DIFFERENT',
    hasActiveBooking: false,
  },
  optional: { matchedStopName: '테스트 정류장 2', standardStopId: '900000001' },
};

checkConverter('toExistingSaleResponse', toExistingSaleResponse, {
  required: { readyCount: 1, createdCount: 0, results: [all(SALE_RESULT), SALE_RESULT.required] },
});

checkConverter(
  'toExistingSaleResponse.results',
  (raw) => toExistingSaleResponse({ readyCount: 0, createdCount: 0, results: [raw] }).results[0],
  SALE_RESULT,
);

test('toExistingSaleResponse: 형식이 틀린 줄의 빈 코드와 빈 날짜를 받고 줄 순서를 지킨다', () => {
  const invalid = { ...SALE_RESULT.required, index: 1, arsNo: '', endDate: '', outcome: 'INVALID' };
  const response = { readyCount: 0, createdCount: 0, results: [invalid, SALE_RESULT.required] };
  assert.deepEqual(toExistingSaleResponse(frozen(response)), response);
});

test('toExistingSaleResponse: 모르는 결과는 그대로 둔다', () => {
  const response = { readyCount: 0, createdCount: 0, results: [{ ...SALE_RESULT.required, outcome: 'NEW_OUTCOME' }] };
  assert.equal(toExistingSaleResponse(response).results[0].outcome, 'NEW_OUTCOME');
});
