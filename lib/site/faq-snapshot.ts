import type { Faq } from '@/lib/api/content-model';
import { requireFields, requireText } from '@/lib/api/response-values';
import { isSuccess } from '@/lib/api/result-codes';
import { SITE_HEADER } from '@/lib/auth/site';

const TIMEOUT_MS = 10_000;

function toFaq(raw: unknown): Faq {
  const fields = requireFields(raw, 'FAQ');

  return {
    id: requireText(fields, 'id'),
    category: requireText(fields, 'category'),
    question: requireText(fields, 'question'),
    answer: requireText(fields, 'answer'),
  };
}

/**
 * 빌드할 때 HTML에 넣을 FAQ. 검색 로봇이 스크립트를 실행하지 않아도 읽게 한다.
 * 받지 못하면 경고를 남기고 `undefined`를 준다. 이때 화면은 예전처럼 브라우저에서 불러오고, 빌드와 배포는 멈추지 않는다.
 */
export async function loadFaqSnapshot(
  baseUrl: string | undefined = process.env.NEXT_PUBLIC_API_BASE_URL,
  request: typeof fetch = fetch,
): Promise<Faq[] | undefined> {
  if (!baseUrl) {
    console.warn('[faq] NEXT_PUBLIC_API_BASE_URL이 없어 FAQ를 HTML에 넣지 않습니다.');
    return undefined;
  }

  try {
    const response = await request(`${baseUrl}/api/v1/content/faq`, {
      headers: { [SITE_HEADER]: 'user' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const body = requireFields(await response.json(), 'FAQ 목록');
    if (!isSuccess(requireText(body, 'code')) || !Array.isArray(body.data)) throw new Error('응답 형식이 맞지 않습니다.');

    return body.data.map(toFaq);
  } catch (error) {
    console.warn('[faq] FAQ를 받지 못해 HTML에 넣지 않습니다. 화면에서는 브라우저가 불러옵니다.', error);
    return undefined;
  }
}
