import * as Sentry from '@sentry/nextjs';
import { scrubBreadcrumb, scrubSpan } from '@/lib/telemetry/scrub-url';

const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;

if (dsn) {
  Sentry.init({
    dsn,
    environment: process.env.NEXT_PUBLIC_SENTRY_ENV ?? process.env.NODE_ENV,
    tracesSampleRate: 0.1,
    replaysSessionSampleRate: 0,
    replaysOnErrorSampleRate: 0,
    // 요청 주소의 쿼리에는 검색어(사업자등록번호 등)가 들어간다. breadcrumb와 span에는 경로만 남긴다.
    beforeBreadcrumb: (breadcrumb) => scrubBreadcrumb(breadcrumb),
    beforeSendSpan: (span) => scrubSpan(span),
  });
}
