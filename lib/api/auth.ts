import { api } from './client';
import { AUTH_PATHS, SITE_HEADER, siteOfSession, type AuthSite } from '@/lib/auth/site';
import { useAuthStore } from '@/store/useAuthStore';
import type { ApiResponse } from './types';

export interface RegisterRequest {
  memberName: string;
  loginId: string;
  password: string;
  email: string;
  phoneNumber: string;
  memberType: 'MEMBER' | 'BUSINESS' | 'ADMIN_USER' | 'ADMIN_MASTER' | 'ADMIN_DEVELOPER';
  businessNumber?: string;
}

export interface LoginRequest {
  loginId: string;
  password: string;
}

export interface PasswordResetRequest {
  email: string;
}

export interface PasswordResetVerifyRequest {
  token: string;
}

export interface PasswordResetConfirmRequest {
  token: string;
  newPassword: string;
}

export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
}

const unwrap = <T>(p: Promise<{ data: ApiResponse<T> }>): Promise<T> =>
  p.then((res) => res.data.data);

/** 화면 위치와 상관없이 지정한 사이트의 로그인으로 요청한다. */
const onSite = (site: AuthSite) => ({ headers: { [SITE_HEADER]: site } });

export const AuthService = {
  register: (data: RegisterRequest) =>
    unwrap<null>(api.post('/api/v1/auth/register', data)),

  login: (data: LoginRequest) =>
    unwrap<null>(api.post(AUTH_PATHS.user.login, data, onSite('user'))),

  /** 관리자 사이트 로그인. 관리자 계정만 가능하다. */
  adminLogin: (data: LoginRequest) =>
    unwrap<null>(api.post(AUTH_PATHS.admin.login, data, onSite('admin'))),

  /**
   * 지금 로그인한 사이트에서 로그아웃한다. 다른 사이트의 로그인은 유지된다.
   * 화면 위치로 고르면, 관리자가 일반 화면에서 로그아웃할 때 일반 로그아웃 API가 불려
   * 관리자 로그인이 남는다.
   */
  logoutCurrent: () => {
    const site = siteOfSession(useAuthStore.getState().sessionSite);
    return unwrap<null>(api.post(AUTH_PATHS[site].logout, undefined, onSite(site)));
  },

  /** 비밀번호로 본인을 다시 확인한다. 계정 비활성화처럼 본인 확인이 필요한 요청을 5분 동안 할 수 있다. */
  verifyIdentity: (password: string) =>
    unwrap<null>(api.post('/api/v1/auth/verify', { password })),

  verifyEmail: (token: string) =>
    unwrap<null>(api.get('/api/v1/auth/verify-email', { params: { token } })),

  passwordReset: {
    request: (data: PasswordResetRequest) =>
      unwrap<null>(api.post('/api/v1/auth/password-reset/request', data)),
    verify: (data: PasswordResetVerifyRequest) =>
      unwrap<null>(api.post('/api/v1/auth/password-reset/verify', data)),
    confirm: (data: PasswordResetConfirmRequest) =>
      unwrap<null>(api.post('/api/v1/auth/password-reset/confirm', data)),
  },

  changePassword: (data: ChangePasswordRequest) =>
    unwrap<null>(api.post('/api/v1/auth/password/change', data)),
};
