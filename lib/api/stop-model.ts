import type { ApiSchema } from './schema';

/** 서울 열린데이터광장 STOPS_TYPE 에 대응하는 정류소 유형 (백엔드 StopType enum). */
export type StopType =
  | 'VILLAGE_BUS'
  | 'ROADSIDE_ALL_DAY'
  | 'ROADSIDE_TIMED'
  | 'CENTER_LANE'
  | 'GENERAL_LANE'
  | 'HANGANG_DOCK'
  | 'UNCLASSIFIED';

export const STOP_TYPE_LABEL: Record<StopType, string> = {
  VILLAGE_BUS: '마을버스',
  ROADSIDE_ALL_DAY: '가로변전일',
  ROADSIDE_TIMED: '가로변시간',
  CENTER_LANE: '중앙차로',
  GENERAL_LANE: '일반차로',
  HANGANG_DOCK: '한강선착장',
  UNCLASSIFIED: '미분류',
};

export const STOP_TYPE_OPTIONS = Object.entries(STOP_TYPE_LABEL) as [StopType, string][];

/** 표준 정류소 ID. 서울시가 정류장마다 붙인 9자리 숫자이고 정류장 하나를 가리킨다. */
export const STANDARD_STOP_ID_PATTERN = /^\d{9}$/;
/** 정류장 번호(ARS). 표지판의 5자리 숫자다. 서울·경기 정류장끼리 겹칠 수 있어 식별에 쓰지 않는다. */
export const ARS_NO_PATTERN = /^\d{5}$/;

export const STANDARD_STOP_ID_MESSAGE = '표준 정류소 ID는 9자리 숫자로 입력하세요.';
export const ARS_NO_MESSAGE = '정류장 번호는 5자리 숫자로 입력하세요.';

export const isStandardStopId = (value: string): boolean => STANDARD_STOP_ID_PATTERN.test(value);

/** 비워 둔 정류장 번호는 통과한다(선택 입력). */
export const isOptionalArsNo = (value: string): boolean => value.trim() === '' || ARS_NO_PATTERN.test(value.trim());

/** 빈 문자열과 공백뿐인 정류장 번호는 "번호 없음"(`null`)으로 맞춘다. */
export const normalizeArsNo = (value: string | null | undefined): string | null => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
};

export interface Stop {
  /** 정류소 PK(UUID). 예약·계약·단가가 정류장을 가리킬 때 쓴다. */
  id: string;
  /** 9자리 표준 정류소 ID. 화면에서는 보조 정보로 보여 준다. */
  stopId: string;
  /** 5자리 정류장 번호(ARS). 사람이 찾고 부르는 번호이고, 없는 정류장도 있다. */
  arsNo: string | null;
  name: string;
  latitude: number;
  longitude: number;
  stopsType: StopType;
  createdAt: string;
  updatedAt: string;
  /**
   * 정류소 현재 단가. 어드민 목록(`GET /api/v1/admin/stop`)에서만 내려온다.
   * 미등록은 `null`(0원과 구분). 공개 목록(`GET /api/v1/stop`)에는 없어 `null`.
   */
  unitPrice: number | null;
}

export interface StopListParams {
  page?: number;
  size?: number;
  keyword?: string;
  /** 정류소 유형 필터. 생략하면 전체 유형. keyword 와 AND 로 결합된다. */
  stopsType?: StopType;
}

/** 회원용 정류장 목록 조건. 관리자 목록 API에는 `bookableOnly`가 없어 타입을 나눈다. */
export interface PublicStopListParams extends StopListParams {
  bookableOnly?: boolean;
}

/**
 * 공개 정류소 응답 원형(`GET /api/v1/stop` 항목, stop `BusStopResponse`).
 * 서버가 null 칸을 빼고 보내므로(`NON_NULL`) 번호 없는 정류소는 `arsNo` 키가 없다. 좌표는 문자열(`xCrd` 경도, `yCrd` 위도)이다.
 */
export type BusStopResponseRaw = ApiSchema<'BusStopResponse'>;

/** 관리자 정류소 응답 원형(`GET /api/v1/admin/stop` 항목, iam `StopResponse`). 공개 응답에 현재 단가 `unitPrice` 가 더 온다. */
export type AdminStopResponseRaw = ApiSchema<'StopResponse'>;

/**
 * 스펙은 정류소 유형을 `string` 으로 적지만 백엔드는 `StopType` enum 이름(`stopsType.name`)을 보낸다.
 * 화면은 라벨이 없으면 원래 값을 보여 주므로(`STOP_TYPE_LABEL[...] ?? 값`) 모르는 값도 거르지 않고 넘긴다.
 */
export const toStopType = (value: string): StopType => value as StopType;

export const toStop = (raw: BusStopResponseRaw | AdminStopResponseRaw): Stop => ({
  id: raw.id,
  stopId: raw.stopId,
  arsNo: normalizeArsNo(raw.arsNo),
  name: raw.stopName,
  latitude: Number(raw.yCrd),
  longitude: Number(raw.xCrd),
  stopsType: toStopType(raw.stopsType),
  createdAt: raw.createdAt,
  updatedAt: raw.updatedAt,
  // 관리자 응답에만 있다. BigDecimal 이라 숫자 대신 문자열(`'1500.00'`)로 와도 받는다. 미등록이면 null 또는 칸이 빠진다.
  unitPrice: raw.unitPrice == null ? null : Number(raw.unitPrice),
});

/** 정류장 번호가 없을 때 보여 줄 문구. */
export const ARS_NO_EMPTY_LABEL = '번호 없음';

/** `arsNo` 가 `undefined` 면 응답에 번호가 없어 모르는 것이고, `null` 이면 번호가 없는 정류장이다. */
type StopNumberSource = { stopId: string; arsNo?: string | null };

/** 사람이 보는 정류장 번호. 정류장 번호(ARS)가 없으면 그 사실을 알리는 문구를 돌려준다. */
export const stopNumberLabel = (stop: Pick<StopNumberSource, 'arsNo'>): string =>
  stop.arsNo ?? ARS_NO_EMPTY_LABEL;

/**
 * 한 줄로 정류장을 가리키는 문구(검색 결과, 지도 마커 제목).
 * 정류장 번호가 있으면 `이름 (12345)`, 없으면 대신 표준 정류소 ID로 `이름 (ID 123456789)`.
 */
export const stopOptionLabel = (stop: StopNumberSource & { name: string }): string =>
  stop.arsNo ? `${stop.name} (${stop.arsNo})` : `${stop.name} (ID ${stop.stopId})`;

/** 지도 영역 목록의 클라이언트 검색. 이름, 정류장 번호, 표준 정류소 ID 중 하나에 맞으면 남긴다. */
export const matchesStopKeyword = (stop: StopNumberSource & { name: string }, keyword: string): boolean => {
  const kw = keyword.trim().toLowerCase();
  if (!kw) return true;
  return stop.name.toLowerCase().includes(kw) || (stop.arsNo?.includes(kw) ?? false) || stop.stopId.includes(kw);
};
