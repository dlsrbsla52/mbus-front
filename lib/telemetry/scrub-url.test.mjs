import assert from 'node:assert/strict';
import test from 'node:test';
import { QUERY_ATTRIBUTES, scrubBreadcrumb, scrubSpan, stripUrlQuery } from './scrub-url.ts';

// 2차 프런트 리뷰: Sentry에 남는 요청 주소에서 쿼리(사업자등록번호 검색어 등)를 뺀다. 지어낸 값만 쓴다.
const API = 'http://localhost:8080/api/v1/admin/reservation/contract-targets';

test('주소의 쿼리와 조각을 뺀다', () => {
  assert.equal(stripUrlQuery(`${API}?keyword=0000000000&status=ACTIVE`), API);
  assert.equal(stripUrlQuery(`${API}#part`), API);
  assert.equal(stripUrlQuery('/api/v1/admin/x?keyword=a#b'), '/api/v1/admin/x');
});

test('앞에 다른 글자가 있어도 주소의 쿼리를 뺀다', () => {
  assert.equal(stripUrlQuery(`GET ${API}?keyword=000-00-00000`), `GET ${API}`);
});

test('쿼리가 없으면 그대로다', () => {
  for (const value of [API, '', 'GET /api/v1/admin/x', 'pageload']) assert.equal(stripUrlQuery(value), value);
});

test('요청과 이동 breadcrumb의 주소에서 쿼리를 빼고 다른 칸은 그대로 둔다', () => {
  const xhr = { category: 'xhr', data: { method: 'GET', url: `${API}?keyword=0000000000`, status_code: 200 } };
  assert.deepEqual(scrubBreadcrumb(xhr), { category: 'xhr', data: { method: 'GET', url: API, status_code: 200 } });
  const fetch = { category: 'fetch', data: { url: `${API}?keyword=a` } };
  assert.deepEqual(scrubBreadcrumb(fetch), { category: 'fetch', data: { url: API } });
  const navigation = { category: 'navigation', data: { from: '/manager/x?keyword=a', to: '/manager/y?b=c' } };
  assert.deepEqual(scrubBreadcrumb(navigation), { category: 'navigation', data: { from: '/manager/x', to: '/manager/y' } });
});

test('다른 종류의 breadcrumb와 data가 없는 breadcrumb는 그대로 둔다', () => {
  const console = { category: 'console', message: '테스트 ?keyword=a', data: { url: 'x?y=1' } };
  assert.deepEqual(scrubBreadcrumb(console), console);
  assert.deepEqual(scrubBreadcrumb({ category: 'xhr' }), { category: 'xhr' });
  assert.deepEqual(scrubBreadcrumb({ category: 'xhr', data: { url: 123 } }), { category: 'xhr', data: { url: 123 } });
});

test('breadcrumb를 고쳐도 받은 값은 바뀌지 않는다', () => {
  const xhr = Object.freeze({ category: 'xhr', data: Object.freeze({ url: `${API}?keyword=a` }) });
  scrubBreadcrumb(xhr);
  assert.equal(xhr.data.url, `${API}?keyword=a`);
});

test('span 이름과 글자 속성에서 쿼리를 빼고 쿼리만 담는 속성은 지운다', () => {
  assert.deepEqual([...QUERY_ATTRIBUTES].sort(), ['http.query', 'url.query']);
  const span = {
    name: `GET ${API}?keyword=0000000000`,
    span_id: 's1',
    attributes: {
      'url.full': `${API}?keyword=0000000000`,
      'http.url': `${API}?keyword=0000000000`,
      'http.query': '?keyword=0000000000',
      'url.query': 'keyword=0000000000',
      'http.method': 'GET',
      'http.response.status_code': 200,
    },
  };
  assert.deepEqual(scrubSpan(span), {
    name: `GET ${API}`,
    span_id: 's1',
    attributes: { 'url.full': API, 'http.url': API, 'http.method': 'GET', 'http.response.status_code': 200 },
  });
});

test('속성이 없는 span도 받고, 받은 값은 바뀌지 않는다', () => {
  assert.deepEqual(scrubSpan({ name: 'pageload' }), { name: 'pageload' });
  const span = Object.freeze({ name: `GET ${API}?a=1`, attributes: Object.freeze({ 'url.query': 'a=1' }) });
  assert.deepEqual(scrubSpan(span), { name: `GET ${API}`, attributes: {} });
  assert.equal(span.attributes['url.query'], 'a=1');
});
