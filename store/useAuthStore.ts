import { create } from 'zustand';
import type { Member, MemberType, Permission } from '@/lib/api/member';
import type { AuthSite } from '@/lib/auth/site';

interface AuthState {
  /**
   * 로그인한 사이트. null 이면 로그인하지 않은 상태다.
   * 로그인 쿠키는 HttpOnly 라 스크립트가 읽을 수 없으므로 로그인 여부를 이 값으로 기억한다.
   * API 호출과 로그아웃은 현재 경로가 아니라 이 값을 따른다. 관리자가 같은 탭에서
   * 일반 화면으로 이동해도 관리자 로그인을 써야 하기 때문이다.
   */
  sessionSite: AuthSite | null;
  user: Member | null;
  isBootstrapped: boolean;
  userFetchError: string | null;

  startSession: (site: AuthSite) => void;
  setUser: (user: Member) => void;
  setBootstrapped: (value: boolean) => void;
  setUserFetchError: (message: string | null) => void;
  logout: () => void;
  hasPermission: (permission: Permission) => boolean;
  hasMemberType: (types: MemberType | MemberType[]) => boolean;
}

export const useAuthStore = create<AuthState>()((set, get) => ({
  sessionSite: null,
  user: null,
  isBootstrapped: false,
  userFetchError: null,

  startSession: (sessionSite) => set({ sessionSite, user: null, userFetchError: null }),
  setUser: (user) => set({ user, userFetchError: null }),
  setBootstrapped: (value) => set({ isBootstrapped: value }),
  setUserFetchError: (message) => set({ userFetchError: message }),
  logout: () => set({ sessionSite: null, user: null, userFetchError: null }),

  hasPermission: (permission) =>
    get().user?.permissions?.includes(permission) ?? false,

  hasMemberType: (types) => {
    const memberType = get().user?.memberType;
    if (!memberType) return false;
    const allowed = Array.isArray(types) ? types : [types];
    return allowed.includes(memberType);
  },
}));
