import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Nanum_Gothic_Coding, Noto_Sans_KR } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import "./globals.css";
import "./receipt.css";
import "./screens.css";
import { Providers } from "./providers";
import { PwaRegister } from "./pwa-register";
import { MobileBottomNav } from "./mobile-bottom-nav";
import { SERVICE_DESCRIPTION, SERVICE_NAME, SERVICE_TAGLINE } from "@/lib/site-config";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// RPL-072 receipt look: heavy Korean sans for headings, coding mono for receipt lines.
const rcSans = Noto_Sans_KR({
  variable: "--font-rc-sans",
  weight: ["400", "700", "900"],
  subsets: ["latin"],
  display: "swap",
});

const rcMono = Nanum_Gothic_Coding({
  variable: "--font-rc-mono",
  weight: ["400", "700"],
  subsets: ["latin"],
  display: "swap",
});

export const viewport: Viewport = {
  themeColor: "#1b3bff",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  metadataBase: new URL("https://re-place.devgony.com"),
  title: {
    default: `${SERVICE_NAME} | ${SERVICE_TAGLINE}`,
    template: `%s | ${SERVICE_NAME}`,
  },
  description: SERVICE_DESCRIPTION,
  applicationName: SERVICE_NAME,
  keywords: ["체험단", "블로그 체험단", "가게 피드백", "무료 체험단", "블로거"],
  category: "lifestyle",
  creator: SERVICE_NAME,
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: SERVICE_NAME,
    statusBarStyle: "default",
  },
  icons: {
    apple: "/apple-touch-icon.svg",
  },
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    locale: "ko_KR",
    url: "/",
    siteName: SERVICE_NAME,
    title: `${SERVICE_NAME} | ${SERVICE_TAGLINE}`,
    description: SERVICE_DESCRIPTION,
  },
  robots: {
    index: true,
    follow: true,
  },
  twitter: {
    card: "summary_large_image",
    title: `${SERVICE_NAME} | ${SERVICE_TAGLINE}`,
    description: SERVICE_DESCRIPTION,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko">
      <body className={`${geistSans.variable} ${geistMono.variable} ${rcSans.variable} ${rcMono.variable} antialiased`}>
        <Providers>
          {children}
          <MobileBottomNav />
        </Providers>
        <PwaRegister />
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
