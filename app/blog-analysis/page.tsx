import type { Metadata } from "next";

import { LinkTabs, ScreenHead } from "../ui/receipt-ui";
import { WebHeader } from "../web-header";
import { BlogAnalysisClient } from "./blog-analysis-client";
import { BloggerVerificationPanel } from "./blogger-verification-panel";

export const metadata: Metadata = {
  title: "블로그 분석",
  description: "내 네이버 블로그를 인증하고, 공개 RSS로 활동성과 글 구조를 점검하세요.",
  alternates: {
    canonical: "/blog-analysis",
  },
  robots: {
    index: true,
    follow: true,
  },
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function BlogAnalysisPage({ searchParams }: { searchParams: SearchParams }) {
  const tab = (await searchParams).tab === "check" ? "check" : "verify";

  return (
    <main className="blog-analysis-page rc-page">
      <WebHeader active="analysis" />
      <div className="rc-screen">
        <div className="rc-wrap">
          <ScreenHead
            eyebrow="BLOGGER · 내 블로그"
            title="내 블로그"
            titleId="rc-blog-title"
            lead="체험단은 인증한 블로그로만 신청할 수 있어요. 꾸준히 쓰는 블로그일수록 사장님이 믿고 고를 수 있어요."
          />
          <LinkTabs
            label="내 블로그 보기"
            active={tab}
            items={[
              { key: "verify", label: "블로그 인증", href: "/blog-analysis" },
              { key: "check", label: "블로그 점검", href: "/blog-analysis?tab=check" },
            ]}
          />
          {tab === "verify" ? <BloggerVerificationPanel /> : <BlogAnalysisClient />}
        </div>
      </div>
    </main>
  );
}
