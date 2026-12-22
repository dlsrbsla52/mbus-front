import { api } from '../client';
import { toApiLocalDate } from '../date-serializer';
import {
  toGradeActivateResponse,
  toGradeReport,
  toGradeTable,
  toGradeTableRowsResponse,
  toManagedStop,
  toRouteFileImportResponse,
  type GradeActivateResponse,
  type GradeReport,
  type GradeTable,
  type GradeTableCreateInput,
  type GradeTableRow,
  type GradeTableRowsResponse,
  type ManagedStop,
  type ManagedStopListParams,
  type RouteFileImportResponse,
  type RouteFileStopRow,
} from '../grade-model';
import { toGradePrice, type GradePrice, type GradePriceCreateInput } from '../grade-price-model';
import { requireListOf, requirePageOf } from '../response-values';
import type { ApiResponse, BackendPage, PageResult } from '../types';

const BASE_PATH = '/api/v1/admin/stop';
const TABLES_PATH = `${BASE_PATH}/grade-tables`;
const PRICES_PATH = `${BASE_PATH}/grade-prices`;

const tablePath = (tableId: string) => `${TABLES_PATH}/${encodeURIComponent(tableId)}`;

const unwrap = <T>(p: Promise<{ data: ApiResponse<T> }>): Promise<T> =>
  p.then((res) => res.data.data);

/**
 * 노선정류소 파일과 정류장 등급표. 줄을 보내는 API는 한 번에 1,000줄까지 받는다(400 `S0026`).
 * `ADMIN_MASTER`·`ADMIN_DEVELOPER` + `MANAGE` 전용.
 */
export const AdminStopGradeService = {
  /** `POST /api/v1/admin/stop/route-file/stops` — 노선정류소 줄 올리기. 이미 있는 정류장은 바꾸지 않는다. */
  uploadRouteStops: (rows: RouteFileStopRow[]): Promise<RouteFileImportResponse> =>
    unwrap<unknown>(api.post(`${BASE_PATH}/route-file/stops`, { rows })).then(toRouteFileImportResponse),

  /** `GET /api/v1/admin/stop/grade-tables` — 등급표 목록(최신순). */
  tables: (): Promise<GradeTable[]> =>
    unwrap<unknown>(api.get(TABLES_PATH)).then((list) => requireListOf(list, '등급표', toGradeTable)),

  /** `POST /api/v1/admin/stop/grade-tables` — 빈 등급표 만들기. 이어서 `uploadRows`로 줄을 올린다. */
  createTable: (input: GradeTableCreateInput): Promise<GradeTable> =>
    unwrap<unknown>(api.post(TABLES_PATH, { ...input, baseDate: toApiLocalDate(input.baseDate) })).then(toGradeTable),

  /** `POST .../grade-tables/{id}/stops` — 등급표 줄 올리기. 같은 `lineNo`는 덮어쓰므로 다시 보내도 된다. */
  uploadRows: (tableId: string, rows: GradeTableRow[]): Promise<GradeTableRowsResponse> =>
    unwrap<unknown>(api.post(`${tablePath(tableId)}/stops`, { rows })).then(toGradeTableRowsResponse),

  /** `GET .../grade-tables/{id}/report` — 적용하기 전 확인 결과. */
  report: (tableId: string): Promise<GradeReport> =>
    unwrap<unknown>(api.get(`${tablePath(tableId)}/report`)).then(toGradeReport),

  /** `POST .../grade-tables/{id}/activate` — 적용. 이미 적용 중이면 빠진 정류장만 더 등록한다. */
  activate: (tableId: string): Promise<GradeActivateResponse> =>
    unwrap<unknown>(api.post(`${tablePath(tableId)}/activate`)).then(toGradeActivateResponse),

  /** `DELETE .../grade-tables/{id}` — 준비 중인 등급표 지우기. */
  remove: (tableId: string): Promise<void> => unwrap<unknown>(api.delete(tablePath(tableId))).then(() => undefined),

  // ── 등급별 단가(설계 변경 2). 고치지 않고 적용 시작일로 쌓는다.

  /** `GET /api/v1/admin/stop/grade-prices` — 모든 등급별 단가와 오늘 기준 상태. */
  gradePrices: (): Promise<GradePrice[]> =>
    unwrap<unknown>(api.get(PRICES_PATH)).then((list) => requireListOf(list, '등급별 단가', toGradePrice)),

  /** `POST /api/v1/admin/stop/grade-prices` — 등록. 날짜는 `toApiLocalDate`를 거친다. 같은 등급과 시작일이면 409 `S0028`. */
  createGradePrice: (input: GradePriceCreateInput): Promise<GradePrice> =>
    unwrap<unknown>(api.post(PRICES_PATH, { ...input, effectiveFrom: toApiLocalDate(input.effectiveFrom) })).then(toGradePrice),

  /** `DELETE /api/v1/admin/stop/grade-prices/{id}` — 적용 시작일이 오늘 이후인 단가만 지운다(어제까지 시작했으면 409 `S0029`, 없으면 404 `S0030`). */
  deleteGradePrice: (id: string): Promise<void> =>
    unwrap<unknown>(api.delete(`${PRICES_PATH}/${encodeURIComponent(id)}`)).then(() => undefined),

  /** `GET /api/v1/admin/stop/managed` — 관리 대상 정류장과 등급. 등급이 없는 정류장은 부킹할 수 없다. */
  managedStops: ({ keyword, grade, page, size }: ManagedStopListParams = {}): Promise<PageResult<ManagedStop>> =>
    unwrap<BackendPage<unknown>>(
      api.get(`${BASE_PATH}/managed`, { params: { keyword: keyword?.trim() || undefined, grade, page, size } }),
    ).then((result) => requirePageOf(result, '정류장', toManagedStop)),
};
