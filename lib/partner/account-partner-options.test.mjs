import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { accountPartnerOptions } from './account-form.ts';

const agency = (id, name, status = 'ACTIVE') => ({ id, name, status });

describe('계정을 만들 때 고르는 파트너 목록', () => {
  it('거래 중인 파트너를 이름순으로 먼저, 거래 중지된 파트너를 그 뒤에 둔다', () => {
    const list = [agency('1', '나회사', 'INACTIVE'), agency('2', '다회사'), agency('3', '가회사', 'INACTIVE'), agency('4', '가나회사')];
    assert.deepEqual(accountPartnerOptions(list).map((o) => o.id), ['4', '2', '3', '1']);
  });

  it('거래 중지된 파트너는 이름 뒤에 표시하고 고를 수는 있게 남긴다', () => {
    assert.deepEqual(accountPartnerOptions([agency('1', '가회사', 'INACTIVE'), agency('2', '나회사')]), [
      { id: '2', label: '나회사', inactive: false },
      { id: '1', label: '가회사 (거래 중지)', inactive: true },
    ]);
  });

  it('받은 목록의 순서를 바꾸지 않는다', () => {
    const list = [agency('1', '나회사'), agency('2', '가회사')];
    accountPartnerOptions(list);
    assert.deepEqual(list.map((a) => a.id), ['1', '2']);
  });
});
