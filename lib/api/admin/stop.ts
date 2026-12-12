import { api } from '../client';
import type { ApiSchema } from '../schema';
import { toPageResult } from '../types';
import type { ApiResponse, BackendPage, PageResult } from '../types';
import {
  normalizeArsNo,
  toStop,
  type AdminStopResponseRaw,
  type Stop,
  type StopType,
  type StopListParams,
} from '../stop-model';

export interface StopCreateRequest {
  /** 9자리 표준 정류소 ID. */
  stopId: string;
  /** 5자리 정류장 번호(ARS). 비우면 번호 없이 등록한다. */
  arsNo: string | null;
  name: string;
  latitude: number;
  longitude: number;
  stopsType: StopType;
}

/** 공공 API 일괄 등록 결과(iam `StopBulkRegisterResponse`). */
export type StopBulkRegisterResult = ApiSchema<'StopBulkRegisterResponse'>;

/** 수기 등록 요청 본문(iam `CreateSimpleStopRequest`). 좌표는 문자열로 보낸다. */
type CreateSimpleStopBody = ApiSchema<'CreateSimpleStopRequest'>;

const toCreateSimpleStopBody = (data: StopCreateRequest): CreateSimpleStopBody => ({
  stopId: data.stopId.trim(),
  arsNo: normalizeArsNo(data.arsNo),
  stopName: data.name,
  xCrd: String(data.longitude),
  yCrd: String(data.latitude),
  stopsType: data.stopsType,
});

const unwrap = <T>(p: Promise<{ data: ApiResponse<T> }>): Promise<T> =>
  p.then((res) => res.data.data);

/**
 * `GET /api/v1/admin/stop` 는 `GET /api/v1/stop` 과 동일하게 pk/stopId/arsNo/stopName 중 하나가 있으면
 * 해당 기준 조회, 없으면 keyword 기반 페이지 목록을 반환한다(둘 다 BackendPage 봉투).
 * ADMIN_MASTER/ADMIN_DEVELOPER + MANAGE 권한 전용.
 */
const adminStop = (params: object): Promise<PageResult<Stop>> =>
  api
    .get<ApiResponse<BackendPage<AdminStopResponseRaw>>>('/api/v1/admin/stop', { params })
    .then((res) => toPageResult(res.data.data, toStop));

export const AdminStopService = {
  /** 어드민 전용 정류소 목록 조회(정류장 관리 화면용). ADMIN_MASTER/ADMIN_DEVELOPER 전용. */
  list: (params: StopListParams = {}): Promise<PageResult<Stop>> => adminStop(params),
  /** 어드민 전용 정류소 검색(이름·정류장 번호·표준 정류소 ID). ADMIN_MASTER/ADMIN_DEVELOPER 전용. */
  search: (keyword: string, params: { page?: number; size?: number } = {}): Promise<Stop[]> => {
    const q = keyword.trim();
    if (!q) return Promise.resolve([]);
    return adminStop({ keyword: q, size: 20, ...params }).then((result) => result.content);
  },
  /** 어드민 전용 정류소 상세 조회(pk 기준). ADMIN_MASTER/ADMIN_DEVELOPER 전용. */
  detail: (id: string): Promise<Stop | null> =>
    adminStop({ pk: id }).then((result) => result.content[0] ?? null),

  createSimple: (data: StopCreateRequest) =>
    unwrap<null>(api.post('/api/v1/admin/stop/simple', toCreateSimpleStopBody(data))),
  registerBulk: () => unwrap<StopBulkRegisterResult>(api.post('/api/v1/admin/stop/register/bulk')),
};
