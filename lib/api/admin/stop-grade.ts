import type {
  GradeActivateResponse, GradeReport, GradeTable, GradeTableCreateInput, GradeTableRow, GradeTableRowsResponse,
  ManagedStop, ManagedStopListParams, RouteFileImportResponse, RouteFileStopRow,
} from '../grade-model';
import type { PageResult } from '../types';
import { notImplemented } from '../../not-implemented';

export const AdminStopGradeService = {
  /** 한 번에 1,000줄까지. */
  uploadRouteStops: (rows: RouteFileStopRow[]): Promise<RouteFileImportResponse> => notImplemented(rows),
  tables: (): Promise<GradeTable[]> => notImplemented(),
  createTable: (input: GradeTableCreateInput): Promise<GradeTable> => notImplemented(input),
  /** 한 번에 1,000줄까지. */
  uploadRows: (tableId: string, rows: GradeTableRow[]): Promise<GradeTableRowsResponse> => notImplemented(tableId, rows),
  report: (tableId: string): Promise<GradeReport> => notImplemented(tableId),
  activate: (tableId: string): Promise<GradeActivateResponse> => notImplemented(tableId),
  remove: (tableId: string): Promise<void> => notImplemented(tableId),
  managedStops: (params: ManagedStopListParams = {}): Promise<PageResult<ManagedStop>> => notImplemented(params),
};
