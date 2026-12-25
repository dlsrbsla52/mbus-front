/**
 * 백엔드 ApiResponse.code 카탈로그.
 *
 * 단일 진실 원천은 백엔드 `Result` enum / 각 서비스 Swagger 응답이며,
 * 본 파일은 프론트에서 자주 분기하는 코드만 상수화해 둔다.
 * 누락된 코드를 발견하면 백엔드와 합의 후 본 파일에 보강한다.
 */

export const RESULT_CODES = {
  SUCCESS: '00000',

  // 서버에서 예상 밖 오류가 났다. 정류장별 결과의 errorCode 로도 온다.
  SERVER_ERROR: '00100',
  // 본인 확인에서 비밀번호가 틀렸다(401). 로그아웃시키지 않는다.
  AUTHENTICATION_FAILED: '00220',

  // 로그인하지 않았거나 로그인이 끝났다. 비밀번호가 틀린 401 등과 구분하는 유일한 기준이다.
  AUTH_LOGIN_REQUIRED: 'A0031',

  // 로그인·가입·비밀번호 재설정을 너무 많이 시도했다(429). 로그아웃시키지 않는다.
  AUTH_RATE_LIMITED: 'A0033',
  // 비밀번호를 바꾸기 전까지 다른 API를 쓸 수 없다(403). 로그아웃시키지 않고 비밀번호 변경 화면으로 보낸다.
  AUTH_PASSWORD_CHANGE_REQUIRED: 'A0034',

  AUTH_INVALID_CREDENTIALS: '00301',
  AUTH_TOKEN_EXPIRED: '00302',
  AUTH_TOKEN_INVALID: '00303',
  AUTH_EMAIL_NOT_VERIFIED: '00304',
  AUTH_ACCOUNT_LOCKED: '00305',
  AUTH_ACCOUNT_DEACTIVATED: '00306',

  VALIDATION_FAIL: '00400',
  VALIDATION_FAIL_FIELD: '00260',
  // 서버가 처리할 수 있는 요청이 꽉 찼다(429).
  SERVER_BUSY: '00270',
  // 요청 본문이 1MB를 넘었다(413).
  REQUEST_TOO_LARGE: '00283',
  // 서버가 DB에 연결하지 못했다(503).
  SERVICE_UNAVAILABLE: '00290',
  FORBIDDEN: '00403',
  NOT_FOUND: '00404',

  AUTH_EMAIL_NOT_REGISTERED: '00310',

  RESERVATION_CONFLICT: '20001',
  RESERVATION_NOT_CANCELABLE: '20002',
  CONTRACT_NOT_FOUND: '30001',
  CONTRACT_NOT_SIGNABLE: '30002',
  CONTRACT_NOT_PAYABLE: '30003',
  CONTRACT_RENEWAL_DENIED: '30004',
  STOP_NOT_FOUND: '40001',
  STOP_DELETE_LOCKED: '40002',
  STOP_PRICE_LOCKED: '40010',

  // 정류소 선점(hold) — 메시지는 백엔드 응답을 그대로 쓴다.
  STOP_ALREADY_HELD: 'R0007',
  STOP_UNDER_CONTRACT: 'R0008',
  RESERVATION_LIMIT_EXCEEDED: 'R0009',
  RESERVATION_HOLD_NOT_EXTENDABLE: 'R0010',
  RESERVATION_HOLD_INVALID_EXPIRY: 'R0011',
  // 같은 회원의 다른 예약을 처리하고 있다. 예약 결과 목록의 errorCode 로 온다.
  RESERVATION_IN_PROGRESS: 'R0014',
  CONTRACT_PERIOD_OVERLAP: 'C0004',
  // 판매 조건: 할증 월액이 있는데 할증 상한 개월이 혜택 최소 개월 이상이다(400). 폼의 할증 적용 개월 칸에 단다.
  PRICING_SURCHARGE_OVERLAPS_BENEFIT: 'C0027',

  // 수수료 요율 판(요율표·할증 자치구) 등록. 모두 400이고 폼의 칸이나 영역에 단다.
  COMMISSION_EFFECTIVE_FROM_CLOSED: 'A0040',
  COMMISSION_TIER_FIELDS_REQUIRED: 'A0041',
  COMMISSION_TIER_FIELDS_NOT_ALLOWED: 'A0042',
  PREMIUM_DISTRICT_DUPLICATED: 'A0043',
  COMMISSION_POLICY_VERSIONS_EMPTY: 'A0047',
  PREMIUM_DISTRICT_REGION_INVALID: 'A0048',

  // 계정 만들기: 아이디·이메일이 이미 있다.
  LOGIN_ID_DUPLICATED: '00250',
  EMAIL_DUPLICATED: '00251',

  // 파트너 계정. 거래가 중지됐거나 회사에 연결되지 않은 파트너(로그인·API 403).
  PARTNER_NOT_ALLOWED: 'A0049',
  PARTNER_ROLE_NOT_ASSIGNABLE: 'A0050',
  PARTNER_ACCOUNT_NOT_FOUND: 'A0051',

  // 판매 구역. 설계 변경 2: 구역은 막는 기준이 아니라 요율을 가르는 기준이라 구역 밖(A0057)이 없어졌다.
  SALES_ZONE_NOT_FOUND: 'A0056',
  SALES_ZONE_DISTRICT_OVERLAP: 'A0058',
  SALES_ZONE_AGENCY_MISMATCH: 'A0059',
  SALES_ZONE_REGION_INVALID: 'A0060',
  SALES_ZONE_NAME_DUPLICATED: 'A0061',
  SALES_ZONE_DISTRICT_NOT_FOUND: 'A0062',

  // 부킹. 신청·승인·확정 결과의 errorCode 로도 온다.
  BOOKING_ALREADY_OURS: 'R0003',
  BOOKING_NOT_CANCELLABLE: 'R0004',
  BOOKING_INVALID_STATE: 'R0006',
  STOP_NOT_BOOKABLE: 'R0015',
  STOP_ALREADY_BOOKED: 'R0016',
  BOOKING_NOT_FOUND: 'R0017',
  // 확정·미리 확인·확정 정보 수정의 요청 전체를 거절한다(건별 결과가 아니다).
  // 계약 대상이 없다(404), 사용 중지된 계약 대상이다(409), 회사가 다른 부킹이 섞였다(400).
  CONTRACT_TARGET_NOT_FOUND: 'R0018',
  CONTRACT_TARGET_INACTIVE: 'R0019',
  // 확정의 건별 실패: 정류장 예외 단가도 등급별 단가도 없고 요청에도 단가가 없다.
  BOOKING_UNIT_PRICE_MISSING: 'R0020',
  BOOKING_AGENCY_MIXED: 'R0021',

  // 정류장 등급표.
  GRADE_TABLE_NOT_FOUND: 'S0023',
  GRADE_TABLE_NOT_DRAFT: 'S0024',
  GRADE_TABLE_NOT_ACTIVATABLE: 'S0025',
  IMPORT_ROW_COUNT_INVALID: 'S0026',

  // 등급별 단가. 같은 등급과 적용 시작일이 있다(409), 이미 적용을 시작한 단가는 지울 수 없다(409), 없다(404).
  GRADE_PRICE_DUPLICATED: 'S0028',
  GRADE_PRICE_ALREADY_STARTED: 'S0029',
  GRADE_PRICE_NOT_FOUND: 'S0030',

  INTERNAL_ERROR: '99999',
} as const;

export type ResultCode = (typeof RESULT_CODES)[keyof typeof RESULT_CODES];

export const RESULT_CODE_MESSAGES: Record<string, string> = {
  [RESULT_CODES.AUTH_INVALID_CREDENTIALS]: '아이디 또는 비밀번호가 일치하지 않습니다.',
  [RESULT_CODES.AUTH_TOKEN_EXPIRED]: '로그인 시간이 지났습니다. 다시 로그인해 주세요.',
  [RESULT_CODES.AUTH_EMAIL_NOT_VERIFIED]: '이메일 인증이 필요합니다.',
  [RESULT_CODES.AUTH_ACCOUNT_LOCKED]: '계정이 잠겼습니다. 관리자에게 문의해주세요.',
  [RESULT_CODES.AUTH_ACCOUNT_DEACTIVATED]: '비활성화된 계정입니다. 관리자에게 계정 복구를 요청해 주세요.',
  [RESULT_CODES.FORBIDDEN]: '이 작업을 수행할 권한이 없습니다.',
  [RESULT_CODES.NOT_FOUND]: '요청한 정보를 찾을 수 없습니다.',
  [RESULT_CODES.SERVER_BUSY]: '지금은 이용자가 많습니다. 잠시 후 다시 시도해 주세요.',
  [RESULT_CODES.REQUEST_TOO_LARGE]: '보내는 내용이 너무 큽니다. 내용을 줄여서 다시 시도해 주세요.',
  [RESULT_CODES.RESERVATION_CONFLICT]: '해당 시간대에 이미 예약이 존재합니다.',
  [RESULT_CODES.RESERVATION_NOT_CANCELABLE]: '대기 중인 예약만 취소할 수 있습니다.',
  [RESULT_CODES.CONTRACT_NOT_SIGNABLE]: '이미 서명된 계약입니다.',
  [RESULT_CODES.CONTRACT_NOT_PAYABLE]: '결제 가능한 상태가 아닙니다.',
  [RESULT_CODES.CONTRACT_RENEWAL_DENIED]: '갱신할 수 없는 계약입니다.',
  [RESULT_CODES.STOP_DELETE_LOCKED]: '활성 계약이 있는 정류장은 삭제할 수 없습니다.',
  [RESULT_CODES.STOP_PRICE_LOCKED]: '적용 중이거나 적용 완료된 단가는 수정/삭제할 수 없습니다.',
};

export const messageForCode = (code: string, fallback: string): string =>
  RESULT_CODE_MESSAGES[code] ?? fallback;

export const isSuccess = (code: string): boolean => code === RESULT_CODES.SUCCESS;

export interface FieldError {
  field: string;
  message: string;
}

type AxiosLikeError = {
  message?: string;
  response?: {
    status?: number;
    data?: {
      code?: string;
      message?: string;
      data?: unknown;
      errors?: unknown;
    };
  };
};

const codeOf = (e: unknown): string | undefined => (e as AxiosLikeError | null | undefined)?.response?.data?.code;

/** 에러 응답의 결과 코드. 서버 응답이 없으면(네트워크 오류·브라우저 단계 오류) `undefined`. 서버 오류를 폼 칸에 연결할 때 쓴다. */
export const resultCodeOf = (e: unknown): string | undefined => codeOf(e);

/**
 * 400 `00260` 의 칸별 오류(`errors: [{ field, message }]`). `field` 는 백엔드 요청 본문 경로다
 * (예: `incentive.baseRate`, `premiumDistricts[0].sigunguCode`). 없으면 빈 목록.
 */
export function fieldErrorsOf(e: unknown): FieldError[] {
  const errors = (e as AxiosLikeError | null | undefined)?.response?.data?.errors;
  if (!Array.isArray(errors)) return [];
  return errors.filter(
    (item): item is FieldError => typeof item?.field === 'string' && typeof item?.message === 'string' && item.message !== '',
  );
}

/** 로그인이 필요하거나 로그인이 끝나서 난 에러인지 확인한다. */
export const isLoginRequired = (e: unknown): boolean => codeOf(e) === RESULT_CODES.AUTH_LOGIN_REQUIRED;

/** 비밀번호를 먼저 바꿔야 해서 난 에러인지 확인한다. 로그인은 유지된다. */
export const isPasswordChangeRequired = (e: unknown): boolean =>
  codeOf(e) === RESULT_CODES.AUTH_PASSWORD_CHANGE_REQUIRED;

/** 요청이 몰렸거나 서버가 DB에 연결하지 못해서 난 에러인지 확인한다. 값이 잘못된 것이 아니라 잠시 후 다시 하면 된다. */
export const isRetryLater = (e: unknown): boolean => {
  const code = codeOf(e);
  return (
    code === RESULT_CODES.AUTH_RATE_LIMITED ||
    code === RESULT_CODES.SERVER_BUSY ||
    code === RESULT_CODES.SERVICE_UNAVAILABLE
  );
};

/** 원인을 찾을 때 볼 수 있게 상태·코드·메시지를 한 줄로 만든다. */
export const describeApiError = (e: unknown): string => {
  const { message, response } = e as AxiosLikeError;
  if (!response) return message ?? 'unknown';
  const code = response.data?.code;
  return `[${response.status ?? '?'}${code ? ` ${code}` : ''}] ${response.data?.message || message || 'unknown'}`;
};

/**
 * axios 에러에서 사용자에게 보여줄 메시지를 추출한다.
 * 서버가 `errors` 또는 `data` 필드에 FieldErrorDetail[] 를 담아 보내는 경우(code 00260 등)
 * 필드별 메시지를 줄 구분하여 반환하고, 없으면 code → message → fallback 순으로 반환한다.
 */
export const extractApiError = (e: unknown, fallback: string): string => {
  const res = (e as AxiosLikeError).response?.data;
  if (!res) return fallback;

  const fieldErrors = Array.isArray(res.errors)
    ? (res.errors as FieldError[])
    : Array.isArray(res.data)
      ? (res.data as FieldError[])
      : [];

  if (fieldErrors.length > 0) {
    const messages = fieldErrors.map((fe) => fe.message).filter(Boolean);
    if (messages.length > 0) return messages.join('\n');
  }

  return messageForCode(res.code ?? '', res.message ?? fallback);
};
