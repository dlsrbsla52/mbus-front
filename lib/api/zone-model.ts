import { notImplemented } from '../not-implemented';

export const ZONE_TYPES = ['PARTNER', 'STAFF', 'COMMON'] as const;
export type ZoneType = (typeof ZONE_TYPES)[number];

export const ZONE_TYPE_LABEL: Record<ZoneType, string> = {
  PARTNER: '파트너 구역',
  STAFF: '직원 구역',
  COMMON: '공통 구역',
};

export interface SalesZoneDistrict {
  id: string;
  regionCode: string;
  regionName: string;
  effectiveFrom: string;
  effectiveTo?: string;
}

export interface SalesZone {
  id: string;
  name: string;
  zoneType: ZoneType;
  agencyId?: string;
  agencyName?: string;
  districts: SalesZoneDistrict[];
}

export interface SalesZoneCreateInput {
  name: string;
  zoneType: ZoneType;
  agencyId?: string;
}

export interface SalesZoneDistrictsInput {
  regionCodes: string[];
  effectiveFrom: string;
}

/** 규칙은 3.0. `districts`는 필수이고 빈 목록은 정상이다. `effectiveTo`가 없으면 계속 적용된다는 뜻이다. */
export function toSalesZone(raw: unknown): SalesZone {
  return notImplemented(raw);
}
