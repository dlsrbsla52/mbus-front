import { COMPANY_INFO, SNS_LINKS } from '@/constants/site';
import { SITE_DESCRIPTION, SITE_URL } from './metadata';

const HOME_URL = `${SITE_URL}/`;
const ORGANIZATION_ID = `${HOME_URL}#organization`;

/**
 * 홈에 넣는 회사·사이트 정보(schema.org). 화면에 보이는 회사 정보(`COMPANY_INFO`)만 쓴다.
 * 공식 채널(`sameAs`)은 `SNS_LINKS`에 주소를 넣은 것만 나간다. 네이버의 사이트 연관채널은 이 값이 있어야 쓰인다.
 */
export function siteStructuredData(snsLinks: readonly { href: string | null }[] = SNS_LINKS) {
  const [addressRegion, addressLocality, ...street] = COMPANY_INFO.address.split(' ');
  const channels = snsLinks.flatMap(({ href }) => (href ? [href] : []));

  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': ORGANIZATION_ID,
        name: COMPANY_INFO.name,
        alternateName: ['미디어 버스', 'MEDIABUS'],
        url: HOME_URL,
        logo: `${SITE_URL}/images/site/logo.webp`,
        description: SITE_DESCRIPTION,
        telephone: `+82-${COMPANY_INFO.tel.replace(/^0/, '')}`,
        email: COMPANY_INFO.email,
        address: {
          '@type': 'PostalAddress',
          addressCountry: 'KR',
          postalCode: COMPANY_INFO.postalCode,
          addressRegion,
          addressLocality,
          streetAddress: `${street.join(' ')} ${COMPANY_INFO.addressDetail}`,
        },
        ...(channels.length > 0 ? { sameAs: channels } : {}),
      },
      {
        '@type': 'WebSite',
        '@id': `${HOME_URL}#website`,
        name: COMPANY_INFO.name,
        url: HOME_URL,
        inLanguage: 'ko-KR',
        publisher: { '@id': ORGANIZATION_ID },
      },
    ],
  };
}

/** `<script>` 안에 넣을 JSON. 값에 `</script>`가 있어도 태그가 닫히지 않게 `<`를 바꾼다. */
export const toJsonLd = (data: object): string => JSON.stringify(data).replace(/</g, '\\u003c');
