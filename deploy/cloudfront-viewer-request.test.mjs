// CloudFront 함수 로컬 시험: node deploy/cloudfront-viewer-request.test.mjs
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const src = readFileSync(new URL('./cloudfront-viewer-request.js', import.meta.url), 'utf8');
const handler = new Function(src + '\nreturn handler;')();
const req = (uri, host = 'www.mbus.co.kr', querystring = {}) => ({ request: { uri, querystring, headers: { host: { value: host } } } });
const loc = (r) => (r.statusCode === 301 ? `301 ${r.headers.location.value}` : `pass ${r.uri}`);
const cases = [
  [req('/'), 'pass /index.html'],
  [req('/company/'), 'pass /company/index.html'],
  [req('/company'), '301 https://www.mbus.co.kr/company/'],
  [req('/manager/stop/detail', 'www.mbus.co.kr', { id: { value: '7' } }), '301 https://www.mbus.co.kr/manager/stop/detail/?id=7'],
  [req('/manager/stop/detail/', 'www.mbus.co.kr', { id: { value: '7' } }), 'pass /manager/stop/detail/index.html'],
  [req('/_next/static/chunks/a1b2.js'), 'pass /_next/static/chunks/a1b2.js'],
  [req('/company/index.txt'), 'pass /company/index.txt'],
  [req('/images/logo.png'), 'pass /images/logo.png'],
  [req('/404.html'), 'pass /404.html'],
  [req('/default/main/home.php', 'www.mbus.co.kr', { mode: { value: 'x' } }), '301 https://www.mbus.co.kr/'],
  [req('/default/customer/faq.php', 'mbus.co.kr'), '301 https://www.mbus.co.kr/support/faq/'],
  [req('/default/board/unknown.php'), '301 https://www.mbus.co.kr/'],
  [req('/support/notice/', 'mbus.co.kr', { id: { value: '3' } }), '301 https://www.mbus.co.kr/support/notice/?id=3'],
  [req('/', 'MBUS.CO.KR'), '301 https://www.mbus.co.kr/'],
  [req('/company/', 'd111.cloudfront.net'), 'pass /company/index.html'],
  [req('/company', 'd111.cloudfront.net'), '301 https://d111.cloudfront.net/company/'],
  [req('/x', 'www.mbus.co.kr', { a: { value: '1', multiValue: [{ value: '1' }, { value: '2' }] }, b: { value: '' } }), '301 https://www.mbus.co.kr/x/?a=1&a=2&b'],
];
for (const [event, want] of cases) assert.equal(loc(handler(event)), want, JSON.stringify(event.request));
console.log(`CloudFront 함수 시험 ${cases.length}건 통과`);
