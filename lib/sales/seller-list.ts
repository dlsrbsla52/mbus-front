import { isValidLocalDate } from '../api/date-serializer';
import { SELLER_TYPE_FILTERS, type SellerListParams, type SellerTypeFilter } from '../api/sales-model';

/**
 * 판매자 목록 조건을 주소 검색 값으로 둔다(뒤로가기·새로고침·링크 공유에서 조건이 유지된다).
 * 기본값(오늘, 전체 유형, 빈 검색어, 첫 페이지, 기본 행 수)은 주소에서 뺀다.
 */
export const SELLER_QUERY_PARAMS = {
  date: 'date',
  sellerType: 'type',
  keyword: 'q',
  page: 'page',
  size: 'size',
} as const satisfies Record<keyof SellerListParams, string>;

const MAX_PAGE = 1_000_000;

const isSellerTypeFilter = (value: string | null): value is SellerTypeFilter =>
  value != null && (SELLER_TYPE_FILTERS as readonly string[]).includes(value);

/** 주소 검색 값 → 목록 조건. 형식이 틀린 값은 기본값으로 둔다. */
export function parseSellerListQuery(
  params: { get(name: string): string | null },
  today: string,
  sizes: readonly number[],
  defaultSize: number,
): SellerListParams {
  const date = params.get(SELLER_QUERY_PARAMS.date);
  const type = params.get(SELLER_QUERY_PARAMS.sellerType);
  const rawPage = Math.floor(Number(params.get(SELLER_QUERY_PARAMS.page) ?? '0'));
  const rawSize = Number(params.get(SELLER_QUERY_PARAMS.size));
  return {
    date: date && isValidLocalDate(date) ? date : today,
    sellerType: isSellerTypeFilter(type) ? type : undefined,
    keyword: params.get(SELLER_QUERY_PARAMS.keyword)?.trim() ?? '',
    page: Number.isFinite(rawPage) ? Math.min(MAX_PAGE, Math.max(0, rawPage)) : 0,
    size: sizes.includes(rawSize) ? rawSize : defaultSize,
  };
}

/**
 * 조건 → 주소 검색 값(기본값은 뺀다). 조건이 바뀌면 호출하는 쪽이 페이지를 0으로 넘긴다.
 * 다른 검색 값(예: 드로어용)은 건드리지 않도록 이 목록의 이름만 돌려준다(`undefined` = 지움).
 */
export function sellerListQueryValues(
  query: SellerListParams,
  today: string,
  defaultSize: number,
): Record<string, string | undefined> {
  return {
    [SELLER_QUERY_PARAMS.date]: query.date === today ? undefined : query.date,
    [SELLER_QUERY_PARAMS.sellerType]: query.sellerType,
    [SELLER_QUERY_PARAMS.keyword]: query.keyword?.trim() || undefined,
    [SELLER_QUERY_PARAMS.page]: query.page > 0 ? String(query.page) : undefined,
    [SELLER_QUERY_PARAMS.size]: query.size === defaultSize ? undefined : String(query.size),
  };
}
