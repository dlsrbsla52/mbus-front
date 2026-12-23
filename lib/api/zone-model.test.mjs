import assert from 'node:assert/strict';
import test from 'node:test';
import { checkConverter, frozen } from '../../scripts/test/converter-checks.mjs';
import { ZONE_TYPE_LABEL, ZONE_TYPES, toSalesZone } from './zone-model.ts';

const uuid = (n) => `00000000-0000-7000-8000-${String(n).padStart(12, '0')}`;

const DISTRICT = {
  required: { id: uuid(40), regionCode: '99001', regionName: '테스트시 테스트구', effectiveFrom: '2030-07-01' },
  optional: { effectiveTo: '2030-12-31' },
};

const ZONE = {
  required: {
    id: uuid(41),
    name: '테스트 구역 1',
    zoneType: 'PARTNER',
    districts: [{ ...DISTRICT.required, ...DISTRICT.optional }],
  },
  optional: { agencyId: uuid(2), agencyName: '테스트파트너' },
};

test('구역 종류 이름표', () => {
  assert.deepEqual(ZONE_TYPE_LABEL, { PARTNER: '파트너 구역', STAFF: '직원 구역', COMMON: '공통 구역' });
  assert.deepEqual([...ZONE_TYPES].sort(), Object.keys(ZONE_TYPE_LABEL).sort());
});

checkConverter('toSalesZone', toSalesZone, ZONE);

checkConverter('toSalesZone.districts', (raw) => toSalesZone({ ...ZONE.required, districts: [raw] }).districts[0], DISTRICT);

test('toSalesZone: 지역이 없는 구역을 받고, 지역 순서를 지킨다', () => {
  const empty = { ...ZONE.required, zoneType: 'COMMON', districts: [] };
  assert.deepEqual(toSalesZone(frozen(empty)), empty);

  const districts = ['99003', '99001', '99002'].map((regionCode) => ({ ...DISTRICT.required, regionCode }));
  assert.deepEqual(toSalesZone(frozen({ ...ZONE.required, districts })).districts, districts);
});

test('toSalesZone: 모르는 구역 종류는 그대로 둔다', () => {
  assert.equal(toSalesZone({ ...ZONE.required, zoneType: 'NEW_TYPE' }).zoneType, 'NEW_TYPE');
});
