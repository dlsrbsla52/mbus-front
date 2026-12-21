import { optionalFields, requireFields, requireListOf, requireText } from './response-values';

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

function toSalesZoneDistrict(raw: unknown): SalesZoneDistrict {
  const fields = requireFields(raw, '구역 지역');
  return {
    id: requireText(fields, 'id'),
    regionCode: requireText(fields, 'regionCode'),
    regionName: requireText(fields, 'regionName'),
    effectiveFrom: requireText(fields, 'effectiveFrom'),
    ...optionalFields(fields, requireText, 'effectiveTo'),
  };
}

/** 규칙은 `response-values.ts`. `districts`는 필수이고 빈 목록은 정상이다. `effectiveTo`가 없으면 계속 적용된다는 뜻이다. */
export function toSalesZone(raw: unknown): SalesZone {
  const fields = requireFields(raw, '판매 구역');
  return {
    id: requireText(fields, 'id'),
    name: requireText(fields, 'name'),
    zoneType: requireText(fields, 'zoneType'),
    districts: requireListOf(fields.districts, '구역 지역', toSalesZoneDistrict),
    ...optionalFields(fields, requireText, 'agencyId', 'agencyName'),
  };
}
