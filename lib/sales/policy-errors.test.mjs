import assert from 'node:assert/strict';
import test from 'node:test';
import { DISTRICT_TABLE_PATH, policyFormPath, policyVersionErrors } from './policy-errors.ts';

const serverError = (code, message, errors) => ({ response: { status: 400, data: { code, message, errors } } });

test('백엔드 칸 경로를 폼 칸 경로로 바꾼다', () => {
  assert.equal(policyFormPath('incentive.baseRate'), 'incentive.baseRate');
  assert.equal(policyFormPath('salaried.lowTierCount'), 'salaried.lowTierCount');
  assert.equal(policyFormPath('premiumDistricts[0].sigunguCode'), 'premiumDistricts.districts.0.sigunguCode');
  assert.equal(policyFormPath('premiumDistricts[12].sidoCode'), 'premiumDistricts.districts.12.sidoCode');
  assert.equal(policyFormPath('premiumDistricts'), DISTRICT_TABLE_PATH);
  assert.equal(policyFormPath('effectiveFrom'), 'effectiveFrom');
  // 인센티브형에는 구간 칸이 없고, 모르는 칸은 칸에 달지 않는다.
  assert.equal(policyFormPath('incentive.lowTierCount'), null);
  assert.equal(policyFormPath('somethingElse'), null);
});

test('결과 코드가 칸을 정하는 거절은 그 칸에 서버 문구를 단다', () => {
  const cases = [
    ['A0040', 'effectiveFrom'],
    ['A0041', 'salaried.lowTierCount'],
    ['A0042', 'incentive.baseRate'],
    ['A0043', DISTRICT_TABLE_PATH],
    ['A0048', DISTRICT_TABLE_PATH],
  ];
  for (const [code, path] of cases) {
    assert.deepEqual(policyVersionErrors(serverError(code, `서버 문구 ${code}`), '실패'), {
      fields: [{ path, message: `서버 문구 ${code}` }],
      general: null,
    });
  }
});

test('00260 칸별 오류는 칸마다 달고, 칸을 모르는 것은 위 문구로 모은다', () => {
  const error = serverError('00260', '입력값 검증 실패', [
    { field: 'incentive.baseRate', message: '0 이상 100 이하' },
    { field: 'premiumDistricts[1].sigunguCode', message: '50자 이하' },
    { field: 'unknown', message: '알 수 없는 칸' },
  ]);
  assert.deepEqual(policyVersionErrors(error, '실패'), {
    fields: [
      { path: 'incentive.baseRate', message: '0 이상 100 이하' },
      { path: 'premiumDistricts.districts.1.sigunguCode', message: '50자 이하' },
    ],
    general: '알 수 없는 칸',
  });
});

test('칸에 달 수 없는 오류는 위 문구 하나다', () => {
  assert.deepEqual(policyVersionErrors(serverError('A0047', '하나 이상 보내주세요.'), '실패'), {
    fields: [],
    general: '하나 이상 보내주세요.',
  });
  assert.deepEqual(policyVersionErrors(new Error('네트워크'), '수수료율을 등록하지 못했습니다.'), {
    fields: [],
    general: '수수료율을 등록하지 못했습니다.',
  });
});
