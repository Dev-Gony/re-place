import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import "./globals.css";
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

export const viewport: Viewport = {
  themeColor: "#171717",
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
      <body className={`${geistSans.variable} ${geistMono.variable} antialiased`}>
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
