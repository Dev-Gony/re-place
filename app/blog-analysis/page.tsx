import type { Metadata } from "next";
import { WebHeader } from "../web-header";
import { BlogAnalysisClient } from "./blog-analysis-client";
import { BloggerVerificationPanel } from "./blogger-verification-panel";

export const metadata: Metadata = {
  title: "블로그 분석",
  description:
    "네이버 블로그 공개 RSS를 바탕으로 활동성·주제 일관성과 분석 커버리지를 확인하세요.",
  alternates: {
    canonical: "/blog-analysis",
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function BlogAnalysisPage() {
  return (
    <main className="blog-analysis-page rc-page">
      <WebHeader active="analysis" />

      <section className="rc-band rc-ledger-band" aria-labelledby="rc-blog-title">
        <h1 id="rc-blog-title" className="rc-h2">내 블로그</h1>
        <p className="rc-sub">
          체험단을 신청하려면 먼저 블로그를 인증해 주세요. 꾸준히 쓰는 블로그일수록 사장님이 믿고
          고를 수 있어요.
        </p>
        <div className="rc-ledger site-shell">
          <section className="blog-analysis-page-head">
            <div>
              <h2>블로그 분석</h2>
              <p>네이버 공개 데이터로 활동성·콘텐츠 구조·검색 관측 근거를 확인합니다.</p>
            </div>
            <div className="blog-analysis-page-meta">
              <span>분석 결과 저장 안 함</span>
              <span>·</span>
              <span>미관측은 0점 처리 안 함</span>
            </div>
          </section>

          <BloggerVerificationPanel />

          <BlogAnalysisClient />
        </div>
      </section>
    </main>
  );
}
