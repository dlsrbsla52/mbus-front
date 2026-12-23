import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createSalesZoneSchema,
  districtRemoval,
  districtState,
  toRegionCodes,
  toZoneDistrictsInput,
  validateZoneDistrictForm,
  zoneFieldError,
} from './zone-form.ts';

// 지어낸 지역 코드(시도 90·91)와 ID만 쓴다.
const SIDO = '90';
const sigungus = (count, sido = SIDO) => Array.from({ length: count }, (_, i) => `${sido}${String(i + 1).padStart(3, '0')}`);

const zoneForm = (overrides = {}) => ({ name: '테스트 구역', zoneType: 'PARTNER', agencyId: 'agency-1', ...overrides });
const districtForm = (overrides = {}) => ({
  sidoCode: SIDO,
  wholeSido: false,
  sigunguCodes: ['90001'],
  effectiveFrom: '2030-06-15',
  ...overrides,
});

const pathsOf = (result) => [...new Set(result.error?.issues.map((issue) => issue.path.join('.')) ?? [])];
const serverError = (code, message) => ({ response: { status: 409, data: { code, message } } });
const assertMessage = (value, label) => {
  assert.equal(typeof value, 'string', label);
  assert.notEqual(value.trim(), '', label);
};
/** 그 칸에만 비어 있지 않은 문구가 있다. */
const assertOnlyError = (errors, field, label) => {
  assert.deepEqual(Object.keys(errors), [field], label);
  assertMessage(errors[field], label);
};

// ─── 구역 만들기 ─────────────────────────────────────────────────────────────

test('파트너 구역은 회사와 함께 보낸다', () => {
  assert.deepEqual(createSalesZoneSchema().safeParse(zoneForm()).data, {
    name: '테스트 구역',
    zoneType: 'PARTNER',
    agencyId: 'agency-1',
  });
});

test('파트너 구역인데 회사를 고르지 않으면 회사 칸에 오류를 단다', () => {
  const result = createSalesZoneSchema().safeParse(zoneForm({ agencyId: '' }));
  assert.equal(result.success, false);
  assert.deepEqual(pathsOf(result), ['agencyId']);
});

test('직원·공통 구역은 골라 둔 회사가 있어도 회사 칸을 보내지 않는다', () => {
  for (const zoneType of ['STAFF', 'COMMON']) {
    for (const agencyId of ['agency-1', '']) {
      const result = createSalesZoneSchema().safeParse(zoneForm({ zoneType, agencyId }));
      assert.deepEqual(result.data, { name: '테스트 구역', zoneType }, `${zoneType} ${JSON.stringify(agencyId)}`);
    }
  }
});

test('구역 이름은 앞뒤 공백을 뺀 1~50자다', () => {
  const schema = createSalesZoneSchema();
  assert.equal(schema.safeParse(zoneForm({ name: '가' })).data?.name, '가');
  assert.equal(schema.safeParse(zoneForm({ name: '가'.repeat(50) })).data?.name, '가'.repeat(50));
  // 서버도 50자까지만 받으므로 공백을 뺀 값을 보낸다.
  assert.equal(schema.safeParse(zoneForm({ name: ` ${'가'.repeat(50)} ` })).data?.name, '가'.repeat(50));
  for (const name of ['', '   ', '가'.repeat(51)]) {
    assert.deepEqual(pathsOf(schema.safeParse(zoneForm({ name }))), ['name'], `${name.length}자`);
  }
});

// ─── 지역 넣기 ───────────────────────────────────────────────────────────────

test('시도 전체를 켜면 골라 둔 시군구를 무시하고 시도 코드 하나를 보낸다', () => {
  assert.deepEqual(toRegionCodes(districtForm({ wholeSido: true, sigunguCodes: [] })), ['90']);
  assert.deepEqual(toRegionCodes(districtForm({ wholeSido: true, sigunguCodes: ['90001', '90002'] })), ['90']);
});

test('시군구는 고른 순서로, 겹치는 것은 하나로 보낸다', () => {
  const sigunguCodes = ['90003', '90001', '90003', '90002', '90001'];
  assert.deepEqual(toRegionCodes(districtForm({ sigunguCodes })), ['90003', '90001', '90002']);
  assert.deepEqual(sigunguCodes, ['90003', '90001', '90003', '90002', '90001']);
  assert.deepEqual(toRegionCodes(districtForm({ sigunguCodes: [] })), []);
});

test('시도를 바꾸고 남은 다른 시도의 시군구와 5자리가 아닌 값은 보내지 않는다', () => {
  assert.deepEqual(toRegionCodes(districtForm({ sigunguCodes: ['91001', '90001', '9000', '900011', '90', '9000a'] })), ['90001']);
});

test('시도 코드가 숫자 2자리가 아니면 보낼 지역이 없다', () => {
  assert.deepEqual(toRegionCodes(districtForm()), ['90001']);
  for (const sidoCode of ['', '9', '900', 'AB']) {
    assert.deepEqual(toRegionCodes(districtForm({ sidoCode, wholeSido: true })), [], `시도 전체 ${JSON.stringify(sidoCode)}`);
    assert.deepEqual(toRegionCodes(districtForm({ sidoCode })), [], `시군구 ${JSON.stringify(sidoCode)}`);
  }
});

test('지역 넣기 값이 모두 맞으면 오류가 없다', () => {
  assert.deepEqual(validateZoneDistrictForm(districtForm()), {});
  assert.deepEqual(validateZoneDistrictForm(districtForm({ wholeSido: true, sigunguCodes: [] })), {});
});

test('시도를 고르지 않으면 시도 칸에 오류를 단다', () => {
  assertMessage(validateZoneDistrictForm(districtForm({ sidoCode: '', sigunguCodes: [] })).sidoCode);
  assertOnlyError(validateZoneDistrictForm(districtForm({ sidoCode: '', wholeSido: true, sigunguCodes: [] })), 'sidoCode');
});

test('시도 전체가 아니면 시군구를 1~50곳 골라야 한다', () => {
  assertOnlyError(validateZoneDistrictForm(districtForm({ sigunguCodes: [] })), 'sigunguCodes', '0곳');
  assert.deepEqual(validateZoneDistrictForm(districtForm({ sigunguCodes: sigungus(1) })), {}, '1곳');
  assert.deepEqual(validateZoneDistrictForm(districtForm({ sigunguCodes: sigungus(50) })), {}, '50곳');
  assertOnlyError(validateZoneDistrictForm(districtForm({ sigunguCodes: sigungus(51) })), 'sigunguCodes', '51곳');
  assert.deepEqual(validateZoneDistrictForm(districtForm({ wholeSido: true, sigunguCodes: sigungus(51) })), {}, '시도 전체');
});

test('다른 시도의 시군구만 남아 보낼 지역이 없으면 시군구 칸에 오류를 단다', () => {
  assertOnlyError(validateZoneDistrictForm(districtForm({ sigunguCodes: ['91001', '91002'] })), 'sigunguCodes');
});

test('적용 시작일은 달력에 있는 날짜여야 하고 지난 날짜도 받는다', () => {
  for (const effectiveFrom of ['2000-01-01', '2030-06-15', '2032-02-29']) {
    assert.deepEqual(validateZoneDistrictForm(districtForm({ effectiveFrom })), {}, effectiveFrom);
  }
  for (const effectiveFrom of ['', '2030-02-30', '2031-02-29', '2030-13-01', 'abc']) {
    assertOnlyError(validateZoneDistrictForm(districtForm({ effectiveFrom })), 'effectiveFrom', JSON.stringify(effectiveFrom));
  }
});

test('지역 넣기 값을 요청 본문으로 바꾼다', () => {
  assert.deepEqual(toZoneDistrictsInput(districtForm({ sigunguCodes: ['90002', '91001', '90001', '90002'] })), {
    regionCodes: ['90002', '90001'],
    effectiveFrom: '2030-06-15',
  });
  assert.deepEqual(toZoneDistrictsInput(districtForm({ wholeSido: true, sigunguCodes: ['90002'] })), {
    regionCodes: ['90'],
    effectiveFrom: '2030-06-15',
  });
});

// ─── 배정 상태와 빼기 ────────────────────────────────────────────────────────

test('조회 날짜에 시작 전이면 예정, 시작일부터는 적용 중이다', () => {
  const district = { effectiveFrom: '2030-07-01' };
  assert.equal(districtState(district, '2030-06-30'), 'SCHEDULED');
  assert.equal(districtState(district, '2030-07-01'), 'ACTIVE');
  assert.equal(districtState(district, '2030-07-02'), 'ACTIVE');
});

test('마지막 적용일이 시작일보다 앞이면 배정을 지우고, 같거나 뒤면 그날까지 적용한다', () => {
  assert.equal(districtRemoval('2030-07-01', '2030-06-30'), 'DELETE');
  assert.equal(districtRemoval('2030-07-01', '2030-07-01'), 'END');
  assert.equal(districtRemoval('2030-07-01', '2030-07-02'), 'END');
});

// ─── 서버 오류 ───────────────────────────────────────────────────────────────

const FIELD_BY_CODE = { A0061: 'name', A0059: 'agencyId', A0058: 'regionCodes', A0060: 'regionCodes' };

test('구역이 겹치면 지역 칸에 서버 문구를 그대로 보여 준다', () => {
  assert.deepEqual(zoneFieldError(serverError('A0058', '더미 서버 문구')), { field: 'regionCodes', message: '더미 서버 문구' });
});

test('구역 오류 코드마다 정해진 칸에 서버 문구를 단다', () => {
  for (const [code, field] of Object.entries(FIELD_BY_CODE)) {
    assert.deepEqual(zoneFieldError(serverError(code, `서버 문구 ${code}`)), { field, message: `서버 문구 ${code}` });
  }
});

test('서버 문구가 비었으면 기본 문구를 단다', () => {
  for (const [code, field] of Object.entries(FIELD_BY_CODE)) {
    for (const message of ['', undefined]) {
      const result = zoneFieldError(serverError(code, message));
      assert.equal(result?.field, field, code);
      assertMessage(result?.message, code);
    }
  }
});

test('칸이 정해지지 않은 오류는 칸에 달지 않는다', () => {
  assert.notEqual(zoneFieldError(serverError('A0058', '더미 서버 문구')), null);
  const others = [
    serverError('A0056', '더미 서버 문구'),
    serverError('A0062', '더미 서버 문구'),
    serverError('00260', '더미 서버 문구'),
    { response: { status: 502 } },
    new Error('Network Error'),
    null,
    undefined,
  ];
  for (const error of others) assert.equal(zoneFieldError(error), null, JSON.stringify(error));
});
