import axios, { type AxiosError } from 'axios';
import { useAuthStore } from '@/store/useAuthStore';
import { SITE_HEADER, siteOfSession } from '@/lib/auth/site';
import { isLoginRequired, isPasswordChangeRequired } from './result-codes';

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8080';

export const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  withCredentials: true,
});

// 백엔드는 이 헤더로 일반·관리자 중 어느 로그인 쿠키를 쓸지 정한다. 다른 사이트는 붙일 수 없어 CSRF 방어도 겸한다.
// 로그인처럼 사이트가 정해진 요청은 호출하는 쪽에서 먼저 넣으므로 덮어쓰지 않는다.
api.interceptors.request.use((config) => {
  if (!config.headers.has(SITE_HEADER)) {
    config.headers.set(SITE_HEADER, siteOfSession(useAuthStore.getState().sessionSite));
  }
  return config;
});

// 로그인이 끝났을 때만 로그아웃한다. 비밀번호가 틀린 401이나 서버 장애(503)는 로그인 상태와 무관하다.
// 비밀번호를 먼저 바꿔야 하면 표시만 남기고, 화면 이동은 hooks/usePasswordChangeRedirect 가 한다.
api.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    if (isLoginRequired(error)) useAuthStore.getState().logout();
    if (isPasswordChangeRequired(error)) useAuthStore.getState().setPasswordChangeRequired(true);
    return Promise.reject(error);
  },
);
