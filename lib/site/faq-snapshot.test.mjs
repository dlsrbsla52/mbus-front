import assert from 'node:assert/strict';
import test from 'node:test';
import { loadFaqSnapshot } from './faq-snapshot.ts';

const BASE = 'https://api.example.com';
const FAQ = { id: '1', category: 'MEDIA', question: '질문', answer: '답변' };
const reply = (body, status = 200) => async () => new Response(JSON.stringify(body), { status });

test('공개 FAQ를 일반 사이트 헤더로 읽어 화면에 쓰는 칸만 남긴다', async () => {
  let called;
  const faqs = await loadFaqSnapshot(BASE, async (url, init) => {
    called = { url, site: init.headers['X-Site'] };
    return reply({ code: '00000', data: [{ ...FAQ, extra: 1 }] })();
  });
  assert.deepEqual(called, { url: `${BASE}/api/v1/content/faq`, site: 'user' });
  assert.deepEqual(faqs, [FAQ]);
});

test('받지 못하거나 응답이 이상하면 빌드를 멈추지 않고 undefined와 경고를 남긴다', async (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const failures = [
    async () => {
      throw new TypeError('fetch failed');
    },
    reply({}, 503),
    reply({ code: '99999', data: [FAQ] }),
    reply({ code: '00000', data: null }),
    reply({ code: '00000', data: [{ ...FAQ, answer: null }] }),
  ];
  for (const request of failures) assert.equal(await loadFaqSnapshot(BASE, request), undefined);
  assert.equal(warn.mock.callCount(), failures.length);
});

test('API 주소가 없으면 요청하지 않는다', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const request = t.mock.fn();
  assert.equal(await loadFaqSnapshot('', request), undefined);
  assert.equal(request.mock.callCount(), 0);
});
