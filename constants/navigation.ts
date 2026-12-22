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

/**
 * 판매 정책 개요. 기준일에 적용되는 판매 조건·요율표·할증 자치구·대행사 요율을 한 화면에 모은다.
 * 판매 조건 영역은 `SALES_PRICING_NAV` 를 만족할 때만 보인다(마스터 관리자).
 */
export const SALES_OVERVIEW_NAV = {
  label: "현황",
  href: "/manager/sales",
  icon: "LayoutGrid",
  exact: true,
  requirePermission: "MANAGE",
  requireMemberType: ["ADMIN_MASTER", "ADMIN_DEVELOPER"],
} satisfies ManagerNavItem;

/** 판매 조건 판(할인·보너스·할증·해지 조건). 백엔드가 마스터 관리자에게만 연다. */
export const SALES_PRICING_NAV = {
  label: "할인·계약 조건",
  href: "/manager/sales/pricing",
  icon: "Tags",
  requirePermission: "MANAGE",
  requireMemberType: ["ADMIN_MASTER"],
} satisfies ManagerNavItem;

export const SALES_AGENCY_NAV = {
  label: "파트너",
  href: "/manager/sales/agency",
  icon: "Building2",
  requirePermission: "MANAGE",
  requireMemberType: ["ADMIN_MASTER", "ADMIN_DEVELOPER"],
} satisfies ManagerNavItem;

export const SELLER_TYPE_NAV = {
  label: "영업사원 유형",
  href: "/manager/sales/seller-type",
  icon: "UserCog",
  requirePermission: "MANAGE",
  requireMemberType: ["ADMIN_MASTER", "ADMIN_DEVELOPER"],
} satisfies ManagerNavItem;

/**
 * 판매자 유형별 요율표와 할증 자치구. 조회는 마스터·개발자 관리자가 하고, 등록은 마스터 관리자만 한다
 * (`COMMISSION_RATE_EDIT`). 대행사별 요율은 대행사 화면의 대행사 상세에서 다룬다.
 */
export const COMMISSION_RATE_NAV = {
  label: "수수료율",
  href: "/manager/sales/commission-rate",
  icon: "Percent",
  requirePermission: "MANAGE",
  requireMemberType: ["ADMIN_MASTER", "ADMIN_DEVELOPER"],
} satisfies ManagerNavItem;

export const COMMISSION_RATE_EDITORS: MemberType[] = ["ADMIN_MASTER"];

/** 요율표·할증 자치구·대행사 요율 등록 조건. 화면은 `canAccessNavItem` 으로 판단한다. */
export const COMMISSION_RATE_EDIT = {
  requirePermission: "MANAGE",
  requireMemberType: COMMISSION_RATE_EDITORS,
} satisfies Pick<ManagerNavItem, "requirePermission" | "requireMemberType">;

/** 판매 정책 화면의 등록 드로어를 주소로 여는 값(`?register=`). 개요의 "새 판 등록" 링크가 쓴다. */
export const SALES_REGISTER_TARGETS = ["pricing", "incentive", "salaried", "premium-district"] as const;

export type SalesRegisterTarget = (typeof SALES_REGISTER_TARGETS)[number];

export const SALES_REGISTER_PARAM = "register";

/** 대행사 화면에서 대행사 상세 드로어를 주소로 여는 값(`?agency=<id>`). */
export const SALES_AGENCY_PARAM = "agency";

/** 등록 드로어를 연 채로 여는 판매 정책 화면 주소. */
export function salesRegisterHref(target: SalesRegisterTarget): string {
  const base = target === "pricing" ? SALES_PRICING_NAV.href : COMMISSION_RATE_NAV.href;
  return `${base}?${SALES_REGISTER_PARAM}=${target}`;
}

/** 대행사 상세 드로어를 연 채로 여는 대행사 화면 주소. */
export const salesAgencyHref = (agencyId: string): string =>
  `${SALES_AGENCY_NAV.href}?${SALES_AGENCY_PARAM}=${encodeURIComponent(agencyId)}`;

/** 파트너 메뉴. 파트너 화면은 `/manager/partner/` 아래에 둔다(주소로 관리자 쿠키를 고른다). */
export const PARTNER_NAV: ManagerNavItem[] = [
  { label: "정류장 찾기", href: "/manager/partner/stops", icon: "MapPin", requireMemberType: ["PARTNER"] },
  { label: "부킹 현황판", href: "/manager/partner/board", icon: "ClipboardList", requireMemberType: ["PARTNER"] },
  { label: "내 부킹", href: "/manager/partner/bookings", icon: "CalendarClock", requireMemberType: ["PARTNER"] },
];

export const RESERVATION_NAV = {
  label: "예약 관리",
  href: "/manager/reservation",
  icon: "CalendarClock",
  requirePermission: "MANAGE",
  requireMemberType: ["ADMIN_MASTER", "ADMIN_DEVELOPER"],
} satisfies ManagerNavItem;

export const PARTNER_BOOKING_NAV = {
  label: "부킹 관리",
  href: "/manager/partner-booking",
  icon: "ClipboardCheck",
  requirePermission: "MANAGE",
  requireMemberType: ["ADMIN_MASTER", "ADMIN_DEVELOPER"],
} satisfies ManagerNavItem;

/**
 * 판매 구역. 설계 변경 2(판매 정책 개정)로 파트너는 전 지역을 팔 수 있어 구역은 막는 기준이 아니라 요율을 가르는 기준이다.
 * 메뉴에 "요율 기준"을 적는다.
 */
export const SALES_ZONE_NAV = {
  label: "판매 구역(요율 기준)",
  href: "/manager/sales/zone",
  icon: "Map",
  requirePermission: "MANAGE",
  requireMemberType: ["ADMIN_MASTER", "ADMIN_DEVELOPER"],
} satisfies ManagerNavItem;

export const STOP_GRADE_NAV = {
  label: "정류장 등급",
  href: "/manager/stop-grade",
  icon: "Medal",
  requirePermission: "MANAGE",
  requireMemberType: ["ADMIN_MASTER", "ADMIN_DEVELOPER"],
} satisfies ManagerNavItem;

/**
 * 등급별 월 단가 목록·등록·시작 전 줄 지우기(설계 변경 2). 확정할 때 정류장 예외 단가가 없으면 이 단가를 쓴다.
 * 메뉴(정류장 묶음, `STOP_GRADE_NAV` 바로 뒤)에는 화면을 만들 때 넣는다.
 */
export const GRADE_PRICE_NAV = {
  label: "등급별 단가",
  href: "/manager/grade-price",
  icon: "Tags",
  requirePermission: "MANAGE",
  requireMemberType: ["ADMIN_MASTER", "ADMIN_DEVELOPER"],
} satisfies ManagerNavItem;

/** 계약 대상(병원 등) 등록·검색·조회. 확정 때 고르는 대상이다. */
export const CONTRACT_TARGET_NAV = {
  label: "계약 대상",
  href: "/manager/contract-target",
  icon: "Building2",
  requirePermission: "MANAGE",
  requireMemberType: ["ADMIN_MASTER", "ADMIN_DEVELOPER"],
} satisfies ManagerNavItem;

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
      STOP_GRADE_NAV,
    ],
  },
  {
    title: "예약·계약",
    items: [
      PARTNER_BOOKING_NAV,
      CONTRACT_TARGET_NAV,
      RESERVATION_NAV,
      CONTRACT_MANAGE_NAV,
      CONTRACT_CREATE_NAV,
    ],
  },
  {
    title: "판매 정책",
    items: [SALES_OVERVIEW_NAV, SALES_PRICING_NAV, COMMISSION_RATE_NAV, SALES_AGENCY_NAV, SALES_ZONE_NAV, SELLER_TYPE_NAV],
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
        label: "영업사원 수수료율",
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
        label: "회원 역할 설정",
        href: "/manager/role",
        icon: "ShieldCheck",
        requireMemberType: ["ADMIN_MASTER"],
      },
      {
        label: "역할별 권한",
        href: "/manager/role-permission",
        icon: "KeyRound",
        requireMemberType: ["ADMIN_MASTER", "ADMIN_DEVELOPER"],
      },
    ],
  },
];
