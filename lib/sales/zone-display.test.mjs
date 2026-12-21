import assert from 'node:assert/strict';
import test from 'node:test';
import { createZoneRenameSchema, zoneRegionLabel } from './zone-form.ts';

// 지어낸 지역만 쓴다.
const SIDOS = [
  { code: '90', name: '가람도', level: 'SIDO', parentCode: null },
  { code: '91', name: '라온시', level: 'SIDO', parentCode: null },
];

test('시도 배정은 시도 전체로, 시군구 배정은 시도 이름을 붙여 보여 준다', () => {
  assert.equal(zoneRegionLabel({ regionCode: '90', regionName: '가람도' }, SIDOS), '가람도 전체');
  assert.equal(zoneRegionLabel({ regionCode: '91001', regionName: '중구' }, SIDOS), '라온시 중구');
});

test('시도 목록을 못 읽었거나 없는 시도면 시군구 이름만 보여 준다', () => {
  assert.equal(zoneRegionLabel({ regionCode: '91001', regionName: '중구' }, undefined), '중구');
  assert.equal(zoneRegionLabel({ regionCode: '92001', regionName: '중구' }, SIDOS), '중구');
});

test('구역 이름을 바꿀 때도 앞뒤 공백을 뺀 1~50자만 받는다', () => {
  const schema = createZoneRenameSchema();
  assert.deepEqual(schema.parse({ name: ` ${'가'.repeat(50)} ` }), { name: '가'.repeat(50) });
  for (const name of ['', '   ', '가'.repeat(51)]) assert.equal(schema.safeParse({ name }).success, false, `${name.length}자`);
});
