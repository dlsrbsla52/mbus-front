import assert from 'node:assert/strict';
import test from 'node:test';
import { COMPANY_INFO } from '../../constants/site.ts';
import { siteStructuredData, toJsonLd } from './structured-data.ts';

const organization = (links) => siteStructuredData(links)['@graph'].find((node) => node['@type'] === 'Organization');

test('회사 정보는 화면에 보이는 값과 같고 주소는 모두 www로 시작한다', () => {
  const company = organization([]);
  assert.equal(company.name, COMPANY_INFO.name);
  assert.equal(company.url, 'https://www.mbus.co.kr/');
  assert.match(company.logo, /^https:\/\/www\.mbus\.co\.kr\/images\//);
  assert.equal(company.telephone.replace('+82-', '0'), COMPANY_INFO.tel);
  assert.equal(company.address.postalCode, COMPANY_INFO.postalCode);
  assert.match(company.address.addressRegion, /[시도]$/);
  assert.match(company.address.addressLocality, /[시군구]$/);
  const { addressRegion, addressLocality, streetAddress } = company.address;
  assert.equal(`${addressRegion} ${addressLocality} ${streetAddress}`, `${COMPANY_INFO.address} ${COMPANY_INFO.addressDetail}`);
});

test('사이트는 회사 정보를 발행자로 가리킨다', () => {
  const site = siteStructuredData([])['@graph'].find((node) => node['@type'] === 'WebSite');
  assert.equal(site.publisher['@id'], organization([])['@id']);
});

test('주소가 있는 채널만 sameAs에 넣고 하나도 없으면 칸을 만들지 않는다', () => {
  const blog = 'https://blog.naver.com/example';
  assert.deepEqual(organization([{ href: blog }, { href: null }]).sameAs, [blog]);
  assert.equal('sameAs' in organization([{ href: null }]), false);
});

test('toJsonLd: 값에 script 닫는 태그가 있어도 그대로 나가지 않고 내용은 같다', () => {
  const data = { text: '</script><b>' };
  assert.equal(toJsonLd(data).includes('<'), false);
  assert.deepEqual(JSON.parse(toJsonLd(data)), data);
});
