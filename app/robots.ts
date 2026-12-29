import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/site/metadata';

export const dynamic = 'force-static';

/** 수집은 모두 허용한다. 막으면 로봇이 로그인·관리자 화면의 noindex를 읽지 못한다. */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: '*', allow: '/' }, sitemap: `${SITE_URL}/sitemap.xml` };
}
