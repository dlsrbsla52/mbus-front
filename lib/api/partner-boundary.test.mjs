import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { ESLint } from 'eslint';

// 저장소의 lint 설정을 그대로 써서, 파트너 화면과 관리자 화면이 맞는 서비스만 부르게 막는지 본다.
const eslint = new ESLint({ cwd: fileURLToPath(new URL('../../', import.meta.url)) });
const BOUNDARY = 'mbus/ui-api-boundary';

const PARTNER_SCREENS = ['app/(partner)/manager/partner/stops/page.tsx', 'components/partner/PartnerShell.tsx'];
const MANAGER_SCREENS = ['app/(manager)/manager/partner-booking/page.tsx', 'components/manager/partner-booking/BookingList.tsx'];
const ADMIN_SERVICES = [
  ['AdminPartnerBookingService', '@/lib/api/admin/partner-booking'],
  ['AdminPartnerAccountService', '@/lib/api/admin/partner-account'],
  ['AdminSalesZoneService', '@/lib/api/admin/zone'],
  ['AdminStopGradeService', '@/lib/api/admin/stop-grade'],
  ['AdminExistingSaleService', '@/lib/api/admin/existing-sale'],
];

async function brokenRules(filePath, name, source) {
  const [result] = await eslint.lintText(`export { ${name} } from '${source}'`, { filePath });
  return result.messages.map((message) => message.ruleId);
}

test('파트너 화면은 파트너 서비스를 쓰고 관리자 서비스를 쓰지 못한다', async () => {
  for (const filePath of PARTNER_SCREENS) {
    assert.deepEqual(await brokenRules(filePath, 'PartnerService', '@/lib/api/partner'), [], filePath);
    for (const [name, source] of ADMIN_SERVICES) {
      assert.deepEqual(await brokenRules(filePath, name, source), [BOUNDARY], `${filePath} ${name}`);
    }
  }
});

test('관리자 화면은 새 관리자 서비스를 쓴다', async () => {
  for (const filePath of MANAGER_SCREENS) {
    for (const [name, source] of ADMIN_SERVICES) {
      assert.deepEqual(await brokenRules(filePath, name, source), [], `${filePath} ${name}`);
    }
  }
});
