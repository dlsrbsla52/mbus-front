import assert from 'node:assert/strict';
import test from 'node:test';
import { versionStatuses } from '../api/sales-model.ts';
import { agencyRateStatuses, summarizeAgencyRates, toTimelineEntries, upcomingVersions, upcomingWithPrevious } from './timeline.ts';
import { changedCount, compareRows, districtChanges, rateTableFields } from './version-compare.ts';

const TODAY = '2030-06-15';

const versions = [
  { id: 'old', effectiveFrom: '2030-01-01', revision: 1 },
  { id: 'cur1', effectiveFrom: '2030-06-01', revision: 1 },
  { id: 'cur2', effectiveFrom: '2030-06-01', revision: 2 },
  { id: 'next1', effectiveFrom: '2030-07-01', revision: 1 },
  { id: 'next2', effectiveFrom: '2030-07-01', revision: 2 },
  { id: 'later', effectiveFrom: '2030-09-01', revision: 1 },
];

test('타임라인은 시작일이 늦은 판이 위이고, 상태를 함께 담는다', () => {
  const entries = toTimelineEntries(versions, versionStatuses(versions, TODAY));
  assert.deepEqual(entries.map((entry) => entry.version.id), ['later', 'next2', 'next1', 'cur2', 'cur1', 'old']);
  assert.deepEqual(
    entries.map((entry) => entry.status),
    ['SCHEDULED', 'SCHEDULED', 'SCHEDULED', 'CURRENT', 'PAST', 'PAST'],
  );
});

test('같은 시작일에 나중 등록이 있는 판은 정정됨이고, 2번째 등록부터 순번을 붙인다', () => {
  const entries = toTimelineEntries(versions, versionStatuses(versions, TODAY));
  const byId = Object.fromEntries(entries.map((entry) => [entry.version.id, entry]));
  assert.equal(byId.cur1.corrected, true);
  assert.equal(byId.cur2.corrected, false);
  // 적용 예정 판끼리도 나중 등록만 적용되므로 앞 등록은 정정됨이다(둘 다 "적용 예정"으로 보이지 않게).
  assert.equal(byId.next1.corrected, true);
  assert.equal(byId.next2.corrected, false);
  assert.equal(byId.next2.revisionLabel, '2번째 등록');
  assert.equal(byId.next1.revisionLabel, null);
  assert.equal(byId.old.corrected, false);
});

test('revision이 없는 판(판매 조건)은 정정 판단 없이 그대로다', () => {
  const entries = toTimelineEntries([{ id: 'p', effectiveFrom: '2030-01-01' }], new Map([['p', 'CURRENT']]));
  assert.deepEqual(entries, [{ version: { id: 'p', effectiveFrom: '2030-01-01' }, status: 'CURRENT', corrected: false, revisionLabel: null }]);
});

test('적용 예정 판은 기준일 뒤 판을 가까운 날부터, 같은 시작일이면 나중 등록만 고른다', () => {
  assert.deepEqual(upcomingVersions(versions, TODAY).map((version) => version.id), ['next2', 'later']);
  assert.deepEqual(upcomingVersions(versions, '2030-09-01'), []);
  // 기준일에 시작하는 판은 적용 예정이 아니라 적용 중이다.
  assert.deepEqual(upcomingVersions(versions, '2030-06-30').map((version) => version.id), ['next2', 'later']);
});

const agency = (id, name, status = 'ACTIVE') => ({ id, name, status, createdAt: null, updatedAt: null });
const rate = (id, agencyId, effectiveFrom, value, revision = 1) => ({
  id,
  agencyId,
  effectiveFrom,
  revision,
  rate: value,
  reason: null,
  createdBy: null,
  createdAt: null,
});

test('대행사 요율 현황: 기준일 요율과 다음 요율, 거래 중인 대행사가 위', () => {
  const agencies = [agency('z', '하대행', 'INACTIVE'), agency('b', '나대행'), agency('a', '가대행')];
  const rates = new Map([
    ['a', [rate('a1', 'a', '2030-01-01', 10), rate('a2', 'a', '2030-07-01', 11)]],
    ['b', [rate('b1', 'b', '2030-07-01', 12)]],
  ]);
  const statuses = agencyRateStatuses(agencies, rates, TODAY);
  assert.deepEqual(
    statuses.map((status) => [status.agency.id, status.current?.id ?? null, status.next?.id ?? null, status.nextPrevious?.id ?? null]),
    [
      ['a', 'a1', 'a2', 'a1'],
      ['b', null, 'b1', null],
      ['z', null, null, null],
    ],
  );
  const summary = summarizeAgencyRates(statuses);
  assert.equal(summary.activeCount, 2);
  assert.equal(summary.activeWithRateCount, 1);
  // 거래 중지 대행사는 요율이 없어도 문제로 세지 않는다.
  assert.deepEqual(summary.activeWithoutRate.map((status) => status.agency.id), ['b']);
  assert.deepEqual(summary.upcoming.map((status) => status.agency.id), ['a', 'b']);
});

test('적용 예정 판은 바로 앞 판과 견준다(첫 예정 판의 앞 판은 적용 중인 판, 같은 시작일이면 정정판)', () => {
  const pairs = upcomingWithPrevious(versions, TODAY);
  assert.deepEqual(
    pairs.map(({ version, previous }) => [version.id, previous?.id ?? null]),
    [
      ['next2', 'cur2'],
      ['later', 'next2'],
    ],
  );
  assert.deepEqual(upcomingWithPrevious([{ id: 'only', effectiveFrom: '2030-07-01' }], TODAY), [
    { version: { id: 'only', effectiveFrom: '2030-07-01' }, previous: null },
  ]);
});

// 브라우저 확인에서 나온 재현: 공개 코드(종로구 11110, 중구 11140)와 더미 요율.
test('재현: 할증 자치구 2027-03-01 판은 2027-01-01 판보다 종로구가 더해진다(적용 중 판과 견주지 않는다)', () => {
  const JONGNO = { sidoCode: '11', sigunguCode: '11110' };
  const JUNG = { sidoCode: '11', sigunguCode: '11140' };
  const districts = [
    { id: 'd1', effectiveFrom: '2026-12-10', revision: 1, districts: [JONGNO, JUNG] },
    { id: 'd2', effectiveFrom: '2027-01-01', revision: 1, districts: [JUNG] },
    { id: 'd3', effectiveFrom: '2027-03-01', revision: 1, districts: [JONGNO, JUNG] },
  ];
  const [january, march] = upcomingWithPrevious(districts, '2026-12-12');
  assert.deepEqual(districtChanges(january.previous.districts, january.version.districts), { added: [], removed: [JONGNO] });
  assert.deepEqual(districtChanges(march.previous.districts, march.version.districts), { added: [JONGNO], removed: [] });
});

test('재현: 요율표 적용 예정 판의 바뀌는 값 수가 등록 전 확인과 같다', () => {
  const table = (id, effectiveFrom, baseRate, premiumRate) => ({
    id, sellerType: 'INCENTIVE', effectiveFrom, revision: 1, baseRate, premiumRate, reason: null, createdBy: null, createdAt: null,
  });
  const tables = [table('t1', '2026-12-01', 1.11, 2.22), table('t2', '2027-01-01', 3.33, 2.22), table('t3', '2027-03-01', 3.33, 4.44)];
  const [, march] = upcomingWithPrevious(tables, '2026-12-12');
  assert.equal(march.previous.id, 't2');
  assert.equal(changedCount(compareRows(rateTableFields(march.previous), rateTableFields(march.version))), 1);
});
