/**
 * 로그인한 뒤 돌아갈 주소(`?next=`)를 확인한다. 이 사이트 안의 주소가 아니면 `fallback` 을 돌려준다.
 *
 * 누구나 링크에 넣을 수 있는 값이다. 글자만 비교하면 `/\evil.com` 이나 탭이 섞인 주소처럼
 * 브라우저가 다른 사이트로 해석하는 값을 놓치므로, 브라우저와 같은 방식으로 해석해서 비교한다.
 */
export function safeNextPath(raw: string | null, fallback: string, origin: string): string {
  if (!raw?.startsWith('/')) return fallback;
  try {
    const url = new URL(raw, origin);
    const path = `${url.pathname}${url.search}${url.hash}`;
    // `/a/..//evil.com` 은 정리하면 `//evil.com` 이 되므로, 돌려줄 값을 한 번 더 해석해 같은 곳인지 본다.
    return url.origin === origin && new URL(path, origin).href === url.href ? path : fallback;
  } catch {
    return fallback;
  }
}
