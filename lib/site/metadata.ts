import type { Metadata } from 'next';

/** 검색·공유에 쓰는 대표 주소. 다른 도메인으로 열려도 canonical은 여기를 가리킨다. */
export const SITE_URL = 'https://www.mbus.co.kr';

export const SITE_DESCRIPTION = '버스 내부 디지털 사이니지를 활용한 옥외광고 전문 플랫폼, 브랜드 홍보에 최적화된 미디어버스';

const OG_IMAGE = { url: '/images/site/og.jpg', width: 1200, height: 630, alt: '미디어버스 서울버스TV 정류장 안내 광고' };

/** 검색에 노출하는 공개 페이지. 경로는 정적 export의 trailingSlash에 맞춰 '/'로 끝난다. `app/sitemap.ts`가 함께 쓴다. */
export const PUBLIC_PAGES = {
  '/': { title: '미디어버스 ｜ 서울버스TV 정류장 안내 광고', description: SITE_DESCRIPTION },
  '/company/': {
    title: '인사말 ｜ 미디어버스',
    description: '미디어버스는 서울 시내버스 TV 내부에 노출되는 정류장 안내 광고 매체를 독점 운영하는 미디어 전문 기업입니다.',
  },
  '/company/location/': {
    title: '오시는 길 ｜ 미디어버스',
    description: '미디어버스 회사 주소와 지도, 지하철역에서 오시는 길, 전화번호를 안내합니다.',
  },
  '/media/': {
    title: '매체소개 ｜ 미디어버스',
    description: '시선을 점유하는 단 하나의 프리미엄 독점 광고, 서울버스TV 정류장 안내 광고를 소개합니다.',
  },
  '/media/guide/': {
    title: '매체안내 ｜ 미디어버스',
    description: '서울버스TV는 위치 정보 기반의 정류장 안내 광고로 1개 정류장 1개 광고주 독점 미디어입니다. 매체 규격과 소재 제작 가이드를 안내합니다.',
  },
  '/portfolio/': {
    title: '포트폴리오 ｜ 미디어버스',
    description: '서울버스TV와 함께한 의료기관의 정류장 안내 광고 포트폴리오입니다.',
  },
  '/inquiry/': {
    title: '온라인 문의 ｜ 미디어버스',
    description: '서울버스TV 정류장 안내 광고에 대해 미디어버스에 온라인으로 문의하세요.',
  },
  '/support/notice/': { title: '공지사항 ｜ 미디어버스', description: '미디어버스 고객센터 공지사항입니다.' },
  '/support/faq/': {
    title: 'FAQ ｜ 미디어버스',
    description: '서울버스TV 정류장 안내 광고에 대해 자주 묻는 질문과 답변입니다.',
  },
  '/privacy/': { title: '개인정보처리방침 ｜ 미디어버스', description: '미디어버스 개인정보처리방침입니다.' },
} as const;

export type PublicPath = keyof typeof PUBLIC_PAGES;

/** 공개 페이지의 제목·설명·대표 주소·공유 미리보기. */
export function publicPageMetadata(path: PublicPath): Metadata {
  const { title, description } = PUBLIC_PAGES[path];

  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { type: 'website', locale: 'ko_KR', siteName: '미디어버스', title, description, url: path, images: [OG_IMAGE] },
  };
}

/** 로그인·관리자처럼 검색에 나오면 안 되는 화면. */
export const NO_INDEX: Metadata = { robots: { index: false, follow: false } };
