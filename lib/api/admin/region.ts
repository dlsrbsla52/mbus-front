import { api } from '../client';
import { toRegion, type Region, type RegionLevel, type RegionRaw } from '../region-model';
import type { ApiResponse } from '../types';

const REGION_PATH = '/api/v1/admin/regions';

const unwrap = <T>(p: Promise<{ data: ApiResponse<T> }>): Promise<T> => p.then((res) => res.data.data);

const listRegions = (params: { level: RegionLevel; parentCode?: string }): Promise<Region[]> =>
  unwrap<RegionRaw[]>(api.get(REGION_PATH, { params })).then((list) => {
    if (!Array.isArray(list)) throw new Error('서버 응답 형식이 맞지 않습니다: 지역 목록이 없습니다.');
    return list.map(toRegion);
  });

/**
 * 시도·시군구 기준 데이터(사용 중인 지역만, 코드순). `ADMIN_MASTER`·`ADMIN_DEVELOPER` + `MANAGE` 전용.
 * 시군구 이름은 시도 이름을 뺀 이름이다.
 */
export const AdminRegionService = {
  /** `GET /api/v1/admin/regions?level=SIDO` — 시도 목록. */
  sidos: (): Promise<Region[]> => listRegions({ level: 'SIDO' }),

  /** `GET /api/v1/admin/regions?level=SIGUNGU&parentCode=` — 시도 하나의 시군구 목록(시도 코드는 2자리 숫자). */
  sigungus: (sidoCode: string): Promise<Region[]> => listRegions({ level: 'SIGUNGU', parentCode: sidoCode }),

  /** `GET /api/v1/admin/regions?level=SIGUNGU` — 모든 시군구(코드 → 이름 표시에 쓴다). */
  allSigungus: (): Promise<Region[]> => listRegions({ level: 'SIGUNGU' }),
};
