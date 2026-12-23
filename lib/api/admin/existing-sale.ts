import { api } from '../client';
import { toExistingSaleResponse, type ExistingSaleResponse, type ExistingSaleRow } from '../grade-model';
import type { ApiResponse } from '../types';

const BASE_PATH = '/api/v1/admin/contract/existing-sales';

const unwrap = <T>(p: Promise<{ data: ApiResponse<T> }>): Promise<T> =>
  p.then((res) => res.data.data);

/**
 * 기존 판매분 넣기. 한 번에 1,000줄까지이고 결과는 보낸 순서로 온다. 날짜는 파일에서 읽은 글자 그대로 보낸다
 * (서버가 `yyyy-MM-dd`, `yyyy.MM.dd`, `yy.MM.dd`를 받는다). `ADMIN_MASTER`·`ADMIN_DEVELOPER` + `MANAGE` 전용.
 */
export const AdminExistingSaleService = {
  /** `POST /api/v1/admin/contract/existing-sales/preview` — 미리보기. 저장하지 않는다. */
  preview: (rows: ExistingSaleRow[]): Promise<ExistingSaleResponse> =>
    unwrap<unknown>(api.post(`${BASE_PATH}/preview`, { rows })).then(toExistingSaleResponse),

  /** `POST /api/v1/admin/contract/existing-sales` — 넣을 수 있는 줄을 저장한다. */
  create: (rows: ExistingSaleRow[]): Promise<ExistingSaleResponse> =>
    unwrap<unknown>(api.post(BASE_PATH, { rows })).then(toExistingSaleResponse),
};
