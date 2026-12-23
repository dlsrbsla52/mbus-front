import { api } from '../client';
import { toApiLocalDate } from '../date-serializer';
import { requireListOf } from '../response-values';
import type { ApiResponse } from '../types';
import { toSalesZone, type SalesZone, type SalesZoneCreateInput, type SalesZoneDistrictsInput } from '../zone-model';

const BASE_PATH = '/api/v1/admin/sales/zone';

const zonePath = (zoneId: string) => `${BASE_PATH}/${encodeURIComponent(zoneId)}`;

const unwrap = <T>(p: Promise<{ data: ApiResponse<T> }>): Promise<T> =>
  p.then((res) => res.data.data);

/** 판매 구역. 바꾸는 API는 모두 바뀐 구역을 돌려준다. `ADMIN_MASTER`·`ADMIN_DEVELOPER` + `MANAGE` 전용. */
export const AdminSalesZoneService = {
  /** `GET /api/v1/admin/sales/zone` — `date`에 적용 중이거나 그 뒤에 시작하는 지역이 함께 온다. 생략하면 서버가 오늘로 본다. */
  list: (date?: string): Promise<SalesZone[]> =>
    unwrap<unknown>(api.get(BASE_PATH, { params: { date: date ? toApiLocalDate(date) : undefined } })).then((list) =>
      requireListOf(list, '판매 구역', toSalesZone),
    ),

  /** `POST /api/v1/admin/sales/zone` — 구역 만들기. */
  create: (input: SalesZoneCreateInput): Promise<SalesZone> => unwrap<unknown>(api.post(BASE_PATH, input)).then(toSalesZone),

  /** `PUT /api/v1/admin/sales/zone/{zoneId}` — 이름 바꾸기. */
  rename: (zoneId: string, name: string): Promise<SalesZone> =>
    unwrap<unknown>(api.put(zonePath(zoneId), { name: name.trim() })).then(toSalesZone),

  /** `POST .../districts` — 지역 넣기. 겹치는 지역이 하나라도 있으면 저장하지 않는다(409 `A0058`). */
  addDistricts: (zoneId: string, input: SalesZoneDistrictsInput): Promise<SalesZone> =>
    unwrap<unknown>(
      api.post(`${zonePath(zoneId)}/districts`, { ...input, effectiveFrom: toApiLocalDate(input.effectiveFrom) }),
    ).then(toSalesZone),

  /** `DELETE .../districts/{districtId}?effectiveTo=` — 지역 빼기. 마지막 적용일이 시작일보다 앞이면 배정을 지운다. */
  removeDistrict: (zoneId: string, districtId: string, effectiveTo: string): Promise<SalesZone> =>
    unwrap<unknown>(
      api.delete(`${zonePath(zoneId)}/districts/${encodeURIComponent(districtId)}`, {
        params: { effectiveTo: toApiLocalDate(effectiveTo) },
      }),
    ).then(toSalesZone),
};
