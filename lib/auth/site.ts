/**
 * 인증 사이트 판정.
 *
 * 로그인은 사이트별로 따로 유지된다. 로그인 쿠키도 사이트마다 다르다.
 * - 일반 사이트: `/api/v1/auth/*`. 관리자 계정은 로그인할 수 없다.
 * - 관리자 사이트: `/api/v1/auth/admin/*`. 관리자와 파트너 계정만 로그인할 수 있고,
 *   `/api/v1/admin/**` 은 관리자 사이트 로그인으로만 호출된다.
 *
 * 백엔드는 `X-Site` 헤더를 보고 어느 쿠키를 쓸지 정하므로 모든 요청에 사이트를 담아 보낸다.
 */
export type AuthSite = 'user' | 'admin';

/** 로그인한 사이트를 백엔드에 알리는 헤더. */
export const SITE_HEADER = 'X-Site';

const ADMIN_PATH_PREFIX = '/manager';

/** `/manager` 또는 `/manager/...` 경로인지 판정한다. (`/managerX` 같은 경로는 제외) */
export const isAdminPath = (pathname: string | null | undefined): boolean =>
  !!pathname && (pathname === ADMIN_PATH_PREFIX || pathname.startsWith(`${ADMIN_PATH_PREFIX}/`));

/**
 * 현재 브라우저 위치의 인증 사이트.
 *
 * 관리자 호스트(`NEXT_PUBLIC_ADMIN_HOST`)에서는 `proxy.ts` 가 내부적으로 `/manager/*` 로 rewrite 하므로
 * 브라우저 주소에는 `/manager` 가 없을 수 있다. 그래서 호스트를 먼저 보고, 그다음 경로를 본다.
 */
export const currentAuthSite = (): AuthSite => {
  if (typeof window === 'undefined') return 'user';
  const adminHost = process.env.NEXT_PUBLIC_ADMIN_HOST?.toLowerCase();
  if (adminHost && window.location.host.toLowerCase() === adminHost) return 'admin';
  return isAdminPath(window.location.pathname) ? 'admin' : 'user';
};

/** 경로 기준 인증 사이트. 라우트 가드처럼 pathname 을 이미 알고 있을 때 쓴다. */
export const authSiteOfPath = (pathname: string | null | undefined): AuthSite =>
  isAdminPath(pathname) || currentAuthSite() === 'admin' ? 'admin' : 'user';

/**
 * 로그인한 사이트. 로그인하지 않았으면 현재 위치로 판정한다.
 * 저장소(useAuthStore)를 직접 import 하지 않도록 값을 인자로 받는다(순환 참조 방지).
 */
export const siteOfSession = (sessionSite: AuthSite | null): AuthSite => sessionSite ?? currentAuthSite();

/** 사이트별 로그인 페이지 경로. */
export const loginPathFor = (site: AuthSite): string =>
  site === 'admin' ? '/manager/login' : '/login';

/** 사이트별 비밀번호 변경 페이지 경로. 관리자는 새로고침해도 관리자 로그인으로 확인되도록 `/manager` 아래에 둔다. */
export const passwordPathFor = (site: AuthSite): string =>
  site === 'admin' ? '/manager/password' : '/mypage/password';

/** 현재 경로가 그 페이지인지 확인한다. 정적 배포 주소는 `/`로 끝나므로 끝의 `/`는 무시한다. */
export const isSamePath = (pathname: string | null | undefined, path: string): boolean =>
  pathname?.replace(/\/+$/, '') === path;

/** 사이트별 인증 API 경로. */
export const AUTH_PATHS = {
  user: {
    login: '/api/v1/auth/login',
    logout: '/api/v1/auth/logout',
  },
  admin: {
    login: '/api/v1/auth/admin/login',
    logout: '/api/v1/auth/admin/logout',
  },
} as const satisfies Record<AuthSite, { login: string; logout: string }>;
