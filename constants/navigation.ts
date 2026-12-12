import type { MemberType, Permission } from "@/lib/api/member";

export interface SiteMenuChild {
  label: string;
  href: string;
}

export interface SiteMenuItem {
  label: string;
  href: string;
  /** 서브 비주얼 아래 하위 메뉴 탭. 하나뿐이면 탭도 하나만 보인다. */
  children: SiteMenuChild[];
}

/** 공개 사이트 메뉴. 기존 mbus.co.kr 메뉴 구성과 같다. */
export const SITE_MENU: SiteMenuItem[] = [
  {
    label: "회사소개",
    href: "/company",
    children: [
      { label: "인사말", href: "/company" },
      { label: "오시는 길", href: "/company/location" },
    ],
  },
  {
    label: "매체소개",
    href: "/media",
    children: [
      { label: "매체소개", href: "/media" },
      { label: "매체안내", href: "/media/guide" },
    ],
  },
  {
    label: "포트폴리오",
    href: "/portfolio",
    children: [{ label: "포트폴리오", href: "/portfolio" }],
  },
  {
    label: "온라인 문의",
    href: "/inquiry",
    children: [{ label: "온라인 문의", href: "/inquiry" }],
  },
  {
    label: "고객센터",
    href: "/support/notice",
    children: [
      { label: "공지사항", href: "/support/notice" },
      { label: "FAQ", href: "/support/faq" },
    ],
  },
];

/** 공개 사이트 행동 유도 버튼. 헤더(데스크톱·모바일 메뉴)와 홈 첫 화면·문의 영역이 함께 쓴다. */
export const SITE_INQUIRY_LINK = { label: "광고 문의", href: "/inquiry" } as const;

/** 홈 첫 화면 보조 버튼. */
export const SITE_MEDIA_LINK = { label: "매체 소개", href: "/media" } as const;

export interface ManagerNavItem {
  label: string;
  href: string;
  icon: string;
  exact?: boolean;
  requirePermission?: Permission;
  requireMemberType?: MemberType[];
}

export interface ManagerNavGroup {
  title: string;
  items: ManagerNavItem[];
}

export const CONTRACT_MANAGE_NAV = {
  label: "계약 관리",
  href: "/manager/contract",
  icon: "FileSignature",
  exact: true,
  requirePermission: "MANAGE",
  requireMemberType: ["ADMIN_MASTER", "ADMIN_DEVELOPER"],
} satisfies ManagerNavItem;

export const CONTRACT_CREATE_NAV = {
  label: "계약 등록",
  href: "/manager/contract/new",
  icon: "FileSignature",
  requirePermission: "WRITE",
  requireMemberType: ["ADMIN_USER", "ADMIN_MASTER", "ADMIN_DEVELOPER"],
} satisfies ManagerNavItem;

/** 판매 조건 판(할인·보너스·할증·해지 조건). 백엔드가 마스터 관리자에게만 연다. */
export const SALES_PRICING_NAV = {
  label: "판매 조건",
  href: "/manager/sales/pricing",
  icon: "Tags",
  requirePermission: "MANAGE",
  requireMemberType: ["ADMIN_MASTER"],
} satisfies ManagerNavItem;

export const SALES_AGENCY_NAV = {
  label: "대행사",
  href: "/manager/sales/agency",
  icon: "Building2",
  requirePermission: "MANAGE",
  requireMemberType: ["ADMIN_MASTER", "ADMIN_DEVELOPER"],
} satisfies ManagerNavItem;

export const SELLER_TYPE_NAV = {
  label: "판매자 유형",
  href: "/manager/sales/seller-type",
  icon: "UserCog",
  requirePermission: "MANAGE",
  requireMemberType: ["ADMIN_MASTER", "ADMIN_DEVELOPER"],
} satisfies ManagerNavItem;

/**
 * 판매자 유형별 요율표, 할증 자치구, 대행사별 요율. 조회는 마스터·개발자 관리자가 하고,
 * 등록은 마스터 관리자만 한다(`COMMISSION_RATE_EDITORS`). 대행사 목록도 읽으므로 대행사 메뉴와 권한이 같다.
 */
export const COMMISSION_RATE_NAV = {
  label: "수수료 요율",
  href: "/manager/sales/commission-rate",
  icon: "Percent",
  requirePermission: "MANAGE",
  requireMemberType: ["ADMIN_MASTER", "ADMIN_DEVELOPER"],
} satisfies ManagerNavItem;

export const COMMISSION_RATE_EDITORS: MemberType[] = ["ADMIN_MASTER"];

export const MANAGER_NAV: ManagerNavGroup[] = [
  {
    title: "운영",
    items: [
      { label: "대시보드", href: "/manager", icon: "LayoutDashboard" },
      { label: "통계 리포트", href: "/manager/stats", icon: "BarChart3" },
    ],
  },
  {
    title: "정류장",
    items: [
      {
        label: "정류장 관리",
        href: "/manager/stop",
        icon: "MapPin",
        requireMemberType: ["ADMIN_MASTER", "ADMIN_DEVELOPER"],
      },
      {
        label: "단가 관리",
        href: "/manager/stop-price",
        icon: "CircleDollarSign",
        requireMemberType: ["ADMIN_MASTER", "ADMIN_DEVELOPER"],
      },
    ],
  },
  {
    title: "거래",
    items: [
      { label: "예약 관리", href: "/manager/reservation", icon: "CalendarClock" },
      CONTRACT_MANAGE_NAV,
      CONTRACT_CREATE_NAV,
    ],
  },
  {
    title: "판매 정책",
    items: [SALES_PRICING_NAV, SALES_AGENCY_NAV, SELLER_TYPE_NAV, COMMISSION_RATE_NAV],
  },
  {
    title: "회원·알림",
    items: [
      { label: "회원 관리", href: "/manager/member", icon: "Users" },
      { label: "갱신 알림", href: "/manager/notification", icon: "BellRing" },
    ],
  },
  {
    title: "콘텐츠",
    items: [
      {
        label: "포트폴리오",
        href: "/manager/portfolio",
        icon: "Images",
        requireMemberType: ["ADMIN_MASTER", "ADMIN_DEVELOPER"],
      },
      {
        label: "공지사항",
        href: "/manager/notice",
        icon: "Megaphone",
        requireMemberType: ["ADMIN_MASTER", "ADMIN_DEVELOPER"],
      },
      {
        label: "FAQ",
        href: "/manager/faq",
        icon: "CircleHelp",
        requireMemberType: ["ADMIN_MASTER", "ADMIN_DEVELOPER"],
      },
      { label: "온라인 문의", href: "/manager/inquiry", icon: "MessageSquareText" },
    ],
  },
  {
    title: "정산",
    items: [
      {
        label: "정산 관리",
        href: "/manager/commission",
        icon: "CirclePercent",
        requireMemberType: ["ADMIN_MASTER"],
      },
    ],
  },
  {
    title: "권한",
    items: [
      {
        label: "회원 역할 부여",
        href: "/manager/role",
        icon: "ShieldCheck",
        requireMemberType: ["ADMIN_MASTER"],
      },
      {
        label: "역할 권한 템플릿",
        href: "/manager/role-permission",
        icon: "KeyRound",
        requireMemberType: ["ADMIN_MASTER", "ADMIN_DEVELOPER"],
      },
    ],
  },
];
