/** 회원 검색(`AdminMemberService.search`)이 한 번에 주는 최대 인원. 서버가 정하고 다음 페이지는 없다. */
export const MEMBER_SEARCH_LIMIT = 100;

/** 결과가 최대 인원만큼 왔으면 더 있을 수 있다는 안내, 아니면 `null`. */
export const memberSearchNotice = (count: number): string | null =>
  count >= MEMBER_SEARCH_LIMIT
    ? `최근 가입한 ${MEMBER_SEARCH_LIMIT}명까지만 보입니다. 찾는 회원이 없으면 검색어를 더 길게 입력하세요.`
    : null;

export interface LatestGate {
  /** 새 요청을 시작한다. 돌려준 함수는 그 뒤로 `begin`이나 `cancel`이 불리지 않은 동안만 `true`다. */
  begin(): () => boolean;
  /** 앞서 시작한 요청의 응답을 모두 버리게 한다. */
  cancel(): void;
}

/** 늦게 온 이전 응답이 지금 화면을 덮지 않게 한다. */
export function createLatestGate(): LatestGate {
  let current = 0;
  return {
    begin() {
      current += 1;
      const mine = current;
      return () => mine === current;
    },
    cancel() {
      current += 1;
    },
  };
}
