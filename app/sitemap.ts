import type { MetadataRoute } from 'next';
import { PUBLIC_PAGES, SITE_URL } from '@/lib/site/metadata';

export const dynamic = 'force-static';

export default function sitemap(): MetadataRoute.Sitemap {
  return Object.keys(PUBLIC_PAGES).map((path) => ({ url: `${SITE_URL}${path}` }));
}
