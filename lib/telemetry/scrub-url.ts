/**
 * Sentry에 남는 요청 주소에서 쿼리를 뺀다. 계약 대상 검색어(사업자등록번호)처럼 쿼리에 개인·거래 정보가 들어가기 때문이다.
 * 경로는 남겨 어느 API였는지는 알 수 있게 한다.
 */

/** 글자 안의 주소에서 쿼리와 조각(`?…`, `#…`)을 뺀다. `GET /path?x=1`처럼 앞에 다른 글자가 있어도 되고, 쿼리가 없으면 그대로다. */
export function stripUrlQuery(value: string): string {
  return value.replace(/[?#]\S*/, '');
}

/** 주소로 보이는 글자(`http://…`, `/…`). span 속성 가운데 이것만 고친다. */
const looksLikeUrl = (value: string) => value.includes('://') || value.startsWith('/');

/** 주소를 담는 breadcrumb 종류와 칸. */
const URL_BREADCRUMBS: Readonly<Record<string, readonly string[]>> = {
  xhr: ['url'],
  fetch: ['url'],
  navigation: ['from', 'to'],
};

/** breadcrumb 가운데 이 함수가 보는 칸. */
export interface BreadcrumbLike {
  category?: string;
  data?: { [key: string]: unknown };
}

/**
 * 요청(`xhr`, `fetch`)과 이동(`navigation`) breadcrumb의 `data.url`·`data.from`·`data.to`에서 쿼리를 뺀다.
 * 글자가 아닌 값과 다른 칸, 다른 종류의 breadcrumb는 그대로 둔다. 받은 값은 바꾸지 않는다.
 */
export function scrubBreadcrumb<T extends BreadcrumbLike>(breadcrumb: T): T {
  const keys = URL_BREADCRUMBS[breadcrumb.category ?? ''];
  if (!keys || !breadcrumb.data) return breadcrumb;
  const data = { ...breadcrumb.data };
  for (const key of keys) {
    const value = data[key];
    if (typeof value === 'string') data[key] = stripUrlQuery(value);
  }
  return { ...breadcrumb, data };
}

/** span 가운데 이 함수가 보는 칸. */
export interface SpanLike {
  name: string;
  attributes?: { [key: string]: unknown };
}

/** 쿼리만 담는 span 속성. 통째로 지운다. */
export const QUERY_ATTRIBUTES = ['http.query', 'url.query'] as const;

/**
 * span 이름과 주소로 보이는 글자 속성에서 쿼리를 빼고, 쿼리만 담는 속성(`QUERY_ATTRIBUTES`)은 지운다.
 * 다른 속성은 그대로 둔다. 받은 값은 바꾸지 않는다.
 */
export function scrubSpan<T extends SpanLike>(span: T): T {
  const scrubbed = { ...span, name: stripUrlQuery(span.name) };
  if (!span.attributes) return scrubbed;
  const dropped: readonly string[] = QUERY_ATTRIBUTES;
  scrubbed.attributes = Object.fromEntries(
    Object.entries(span.attributes)
      .filter(([key]) => !dropped.includes(key))
      .map(([key, value]) => [key, typeof value === 'string' && looksLikeUrl(value) ? stripUrlQuery(value) : value]),
  );
  return scrubbed;
}
