"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { useCampaignVisibilityAdminEntry } from "./campaign-visibility-admin-entry";

type NavItem = {
  href: string;
  label: string;
  key:
    | "discover"
    | "workspace"
    | "schedule"
    | "analysis"
    | "owner-today"
    | "owner-stores"
    | "owner-campaigns"
    | "blogger"
    | "admin";
};

// RPL-072: four tabs per role. Favorites were removed (Gony, 2026-12-08).
const BLOGGER_ITEMS: NavItem[] = [
  { href: "/", label: "찾기", key: "discover" },
  { href: "/my", label: "내 체험단", key: "workspace" },
  { href: "/calendar", label: "일정", key: "schedule" },
  { href: "/blog-analysis", label: "내 블로그", key: "analysis" },
];

const OWNER_ITEMS: NavItem[] = [
  { href: "/owner", label: "오늘", key: "owner-today" },
  { href: "/owner?tab=stores", label: "내 가게", key: "owner-stores" },
  { href: "/owner?tab=campaigns", label: "체험단", key: "owner-campaigns" },
  { href: "/my", label: "블로거로", key: "blogger" },
];

const ADMIN_ITEM: NavItem = { href: "/admin/campaigns", label: "관리자", key: "admin" };

function Icon({ type }: { type: NavItem["key"] }) {
  if (type === "discover") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="11" cy="11" r="6.5" />
        <path d="m16 16 4 4" />
      </svg>
    );
  }
  if (type === "workspace" || type === "owner-today") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M6 3h12v18l-2-1.5L14 21l-2-1.5L10 21l-2-1.5L6 21Z" />
        <path d="M9 8h6M9 12h6M9 16h3" />
      </svg>
    );
  }
  if (type === "schedule") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="4" y="5" width="16" height="15" rx="2" />
        <path d="M8 3v4M16 3v4M4 10h16M8 14h3M13 14h3" />
      </svg>
    );
  }
  if (type === "owner-stores") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M4 10 5.5 4h13L20 10" />
        <path d="M5 10v10h14V10M4 10h16M10 20v-5h4v5" />
      </svg>
    );
  }
  if (type === "owner-campaigns") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="4" y="5" width="16" height="14" rx="2" />
        <path d="M8 9h8M8 13h5" />
      </svg>
    );
  }
  if (type === "blogger") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M7 7h11l-3-3M17 17H6l3 3" />
      </svg>
    );
  }
  if (type === "admin") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 3 5 6v5c0 4.6 2.9 8.2 7 10 4.1-1.8 7-5.4 7-10V6Z" />
        <path d="M9.5 12.2 11.2 14l3.6-4" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M5 19V10M10 19V5M15 19v-7M20 19V8" />
    </svg>
  );
}

export function MobileBottomNav() {
  const pathname = usePathname();
  const canManageCampaignVisibility = useCampaignVisibilityAdminEntry();
  const ownerMode = pathname.startsWith("/owner");
  const baseItems = ownerMode ? OWNER_ITEMS : BLOGGER_ITEMS;
  const items = canManageCampaignVisibility ? [...baseItems, ADMIN_ITEM] : baseItems;

  if (
    pathname.startsWith("/auth") ||
    pathname.startsWith("/privacy") ||
    pathname.startsWith("/terms") ||
    pathname.startsWith("/support") ||
    pathname === "/offline"
  ) {
    return null;
  }

  function isActive(item: NavItem) {
    if (item.key === "discover") return pathname === "/" || pathname.startsWith("/campaigns/");
    if (item.key === "workspace") return pathname === "/my" || pathname.startsWith("/my/");
    if (item.key === "schedule") return pathname === "/calendar";
    if (item.key === "analysis") return pathname === "/blog-analysis";
    if (item.key === "owner-today") return pathname.startsWith("/owner");
    if (item.key === "admin") return pathname.startsWith("/admin/");
    return false;
  }

  return (
    <nav
      className={
        "mobile-bottom-nav rc-bottom-nav" +
        (pathname === "/" ? "" : " is-app") +
        (canManageCampaignVisibility ? " has-admin" : "")
      }
      data-mode={ownerMode ? "owner" : "blogger"}
      style={
        canManageCampaignVisibility
          ? { gridTemplateColumns: "repeat(5, minmax(0, 1fr))" }
          : undefined
      }
      aria-label="모바일 주요 메뉴"
    >
      {items.map((item) => {
        const active = isActive(item);
        return (
          <Link
            key={item.key}
            href={item.href}
            className={active ? "active" : ""}
            aria-current={active ? "page" : undefined}
          >
            <Icon type={item.key} />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
