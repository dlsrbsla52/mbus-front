import type { Metadata } from "next";
import { Noto_Sans_KR } from "next/font/google";
import "./globals.css";
import SiteChrome from "@/components/layout/SiteChrome";
import AuthGate from "@/components/auth/AuthGate";
import { SITE_DESCRIPTION, SITE_URL } from "@/lib/site/metadata";

const notoHighlight = Noto_Sans_KR({
  variable: "--font-noto-sans-kr",
  subsets: ["latin"],
  weight: ["100", "300", "400", "500", "700", "900"],
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "미디어버스 ｜ 서울버스TV 정류장 안내 광고",
  description: SITE_DESCRIPTION,
  keywords: ["미디어버스", "서울버스TV", "정류장 안내 광고", "버스 내부TV 광고", "디지털사이니지"],
  verification: {
    google: "pVFPCFQPuLnwkkLY-di1cJDYBiasMrN4lXN5cjiyH0U",
    other: { "naver-site-verification": "1ba469e0a7ff2d104ae3ef417f7f1632bb0557a2" },
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="ko"
      className={`${notoHighlight.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col font-noto">
        <AuthGate>
          <SiteChrome>{children}</SiteChrome>
        </AuthGate>
      </body>
    </html>
  );
}

