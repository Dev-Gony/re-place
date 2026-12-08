import Link from "next/link";

import { SERVICE_DESCRIPTION, SERVICE_NAME, SERVICE_TAGLINE } from "@/lib/site-config";
import { WebHeader } from "./web-header";

const AVAILABLE_NOW = [
  { href: "/my", label: "내 체험단", detail: "직접 등록한 체험단의 상태와 마감을 관리합니다." },
  { href: "/calendar", label: "일정", detail: "방문일과 글 마감을 달력에서 확인합니다." },
  { href: "/blog-analysis", label: "블로그 분석", detail: "공개 RSS로 내 블로그의 글 구조를 살펴봅니다." },
] as const;

const FLOW = [
  "사장님이 가게와 체험단을 등록합니다.",
  "블로그를 인증한 블로거가 신청하고, 사장님이 선정합니다.",
  "블로거는 방문 후 공개 글을 쓰고, 개선 의견은 사장님에게만 따로 남깁니다.",
  "사장님이 의견을 반영하면 의견을 남긴 블로거에게 알려드립니다.",
] as const;

/** V4 home shown while V1 aggregated discovery is hidden (RPL-066). */
export function V4Landing() {
  return (
    <main className="site-shell editorial-home">
      <WebHeader active="explore" />

      <section className="editorial-main">
        <div className="editorial-heading-row">
          <div>
            <h1>{SERVICE_TAGLINE}</h1>
            <p>{SERVICE_DESCRIPTION}</p>
          </div>
        </div>

        <section className="editorial-results" aria-labelledby="v4-flow-title">
          <div className="results-head editorial-results-head">
            <div>
              <h2 id="v4-flow-title">이렇게 진행됩니다</h2>
              <p>사장님과 블로거 모두 무료입니다.</p>
            </div>
          </div>
          <ol className="v4-flow">
            {FLOW.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </section>

        <section className="editorial-results" aria-labelledby="v4-now-title">
          <div className="state-box">
            <strong id="v4-now-title">새 체험단 기능을 준비하고 있습니다.</strong>
            <p>지금은 아래 기능을 그대로 쓸 수 있습니다.</p>
          </div>
          <ul className="v4-available">
            {AVAILABLE_NOW.map((item) => (
              <li key={item.href}>
                <Link href={item.href}>{item.label}</Link>
                <span>{item.detail}</span>
              </li>
            ))}
          </ul>
        </section>
      </section>

      <footer className="site-footer editorial-footer">
        <div>
          <strong>{SERVICE_NAME}</strong>
          <p>{SERVICE_TAGLINE}</p>
        </div>
        <nav className="footer-links" aria-label="서비스 정책">
          <Link href="/privacy">개인정보처리방침</Link>
          <Link href="/terms">이용약관</Link>
        </nav>
      </footer>
    </main>
  );
}
