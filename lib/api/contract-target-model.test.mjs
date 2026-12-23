import assert from 'node:assert/strict';
import test from 'node:test';
import { checkConverter, frozen } from '../../scripts/test/converter-checks.mjs';
import { CONTRACT_TARGET_STATUSES, CONTRACT_TARGET_STATUS_LABEL, toContractTarget } from './contract-target-model.ts';

// 이름, 번호, 주소는 모두 지어낸 값이다.
const uuid = (n) => `00000000-0000-7000-8000-${String(n).padStart(12, '0')}`;

const TARGET = {
  required: { id: uuid(50), name: '테스트병원', status: 'ACTIVE', createdAt: '2030-06-15T10:00:00+09:00' },
  optional: { businessNo: '0000000000', address: '테스트 주소', memo: '테스트 메모' },
};

const all = ({ required, optional = {} }) => ({ ...required, ...optional });

test('계약 대상 상태 이름표', () => {
  assert.deepEqual(CONTRACT_TARGET_STATUS_LABEL, { ACTIVE: '사용 중', INACTIVE: '사용 중지' });
  assert.deepEqual([...CONTRACT_TARGET_STATUSES].sort(), Object.keys(CONTRACT_TARGET_STATUS_LABEL).sort());
});

checkConverter('toContractTarget', toContractTarget, TARGET);

test('toContractTarget: 이름만 있는 대상을 받는다', () => {
  assert.deepEqual(toContractTarget(frozen(TARGET.required)), TARGET.required);
});

test('toContractTarget: 등록한 사람과 고친 일시 같은 칸은 남지 않고, 모르는 상태는 그대로 둔다', () => {
  const raw = { ...all(TARGET), createdBy: uuid(3), updatedBy: uuid(3), updatedAt: '2030-06-16T10:00:00+09:00' };
  assert.deepEqual(toContractTarget(frozen(raw)), all(TARGET));
  assert.equal(toContractTarget({ ...all(TARGET), status: 'NEW_STATUS' }).status, 'NEW_STATUS');
  assert.equal(toContractTarget({ ...all(TARGET), status: 'INACTIVE' }).status, 'INACTIVE');
});
