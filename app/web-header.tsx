import Link from "next/link";

import { SERVICE_NAME } from "@/lib/site-config";

import { AuthStatus } from "./auth-status";
import { CampaignVisibilityAdminLink } from "./campaign-visibility-admin-entry";

type HeaderActive = "explore" | "my" | "calendar" | "analysis" | "owner" | "admin";

type WebHeaderProps = {
  active: HeaderActive;
};

// RPL-072: the header follows the receipt look and splits into two modes.
// Blogger mode shows the blogger menu; owner mode shows the owner menu.
const BLOGGER_NAV = [
  { key: "explore", href: "/", label: "체험단 찾기" },
  { key: "my", href: "/my", label: "내 체험단" },
  { key: "calendar", href: "/calendar", label: "일정·정산" },
  { key: "analysis", href: "/blog-analysis", label: "내 블로그" },
] as const;

const OWNER_NAV = [
  { key: "owner", href: "/owner", label: "오늘 할 일" },
  { key: "owner-stores", href: "/owner#owner-stores", label: "내 가게" },
  { key: "owner-campaigns", href: "/owner#owner-campaigns", label: "체험단" },
] as const;

export function headerMode(active: HeaderActive) {
  return active === "owner" ? "owner" : "blogger";
}

export function WebHeader({ active }: WebHeaderProps) {
  const mode = headerMode(active);
  const items = mode === "owner" ? OWNER_NAV : BLOGGER_NAV;

  return (
    <header className="rc-header" data-mode={mode}>
      <div className="rc-header-inner">
        <div className="rc-brand-row">
          <Link href="/" className="rc-logo" aria-label={`${SERVICE_NAME} 홈`}>
            {SERVICE_NAME}
          </Link>

          <nav className="rc-nav" aria-label="주요 메뉴">
            {items.map((item) => (
              <Link
                key={item.key}
                href={item.href}
                aria-current={active === item.key ? "page" : undefined}
              >
                {item.label}
              </Link>
            ))}
            <CampaignVisibilityAdminLink surface="header" active={active === "admin"} />
          </nav>
        </div>

        <div className="rc-header-actions">
          <nav className="rc-role" aria-label="역할 전환">
            <Link href="/my" aria-current={mode === "blogger" ? "page" : undefined}>
              블로거
            </Link>
            <Link href="/owner" aria-current={mode === "owner" ? "page" : undefined}>
              사장님
            </Link>
          </nav>
          <AuthStatus />
        </div>
      </div>
    </header>
  );
}
