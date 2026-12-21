import type { SalesZone, SalesZoneCreateInput, SalesZoneDistrictsInput } from '../zone-model';
import { notImplemented } from '../../not-implemented';

export const AdminSalesZoneService = {
  /** `date`를 생략하면 서버가 오늘로 본다. */
  list: (date?: string): Promise<SalesZone[]> => notImplemented(date),
  create: (input: SalesZoneCreateInput): Promise<SalesZone> => notImplemented(input),
  rename: (zoneId: string, name: string): Promise<SalesZone> => notImplemented(zoneId, name),
  addDistricts: (zoneId: string, input: SalesZoneDistrictsInput): Promise<SalesZone> => notImplemented(zoneId, input),
  /** `effectiveTo`는 쿼리로 보낸다. */
  removeDistrict: (zoneId: string, districtId: string, effectiveTo: string): Promise<SalesZone> =>
    notImplemented(zoneId, districtId, effectiveTo),
};
