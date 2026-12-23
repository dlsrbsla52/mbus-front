import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { ESLint } from 'eslint';

// 저장소의 lint 설정을 그대로 써서, 계약 대상 서비스는 관리자 화면만 부르고 파트너 화면은 부르지 못하는지 본다.
const eslint = new ESLint({ cwd: fileURLToPath(new URL('../../', import.meta.url)) });
const BOUNDARY = 'mbus/ui-api-boundary';

const PARTNER_SCREENS = [
  'app/(partner)/manager/partner/bookings/page.tsx',
  'components/partner/MyBookings.tsx',
  'hooks/partner/usePartner.ts',
];
const MANAGER_SCREENS = [
  'app/(manager)/manager/contract-target/page.tsx',
  'components/manager/contract-target/ContractTargetList.tsx',
  'components/manager/partner-booking/ApprovalDrawer.tsx',
  'hooks/manager/contract-target/useContractTargets.ts',
];
const SERVICE = ['AdminContractTargetService', '@/lib/api/admin/contract-target'];
const MODEL = ['CONTRACT_TARGET_STATUS_LABEL', '@/lib/api/contract-target-model'];

async function brokenRules(filePath, name, source) {
  const [result] = await eslint.lintText(`export { ${name} } from '${source}'`, { filePath });
  return result.messages.map((message) => message.ruleId);
}

test('파트너 화면은 계약 대상 서비스를 쓰지 못한다', async () => {
  for (const filePath of PARTNER_SCREENS) {
    assert.deepEqual(await brokenRules(filePath, ...SERVICE), [BOUNDARY], filePath);
  }
});

test('관리자 화면은 계약 대상 서비스와 모델을 쓴다', async () => {
  for (const filePath of MANAGER_SCREENS) {
    assert.deepEqual(await brokenRules(filePath, ...SERVICE), [], `${filePath} 서비스`);
    assert.deepEqual(await brokenRules(filePath, ...MODEL), [], `${filePath} 모델`);
  }
});
