import Link from "next/link";
import type { ReactNode } from "react";

import { SERVICE_NAME } from "@/lib/site-config";

// RPL-076: the shared skeleton of every screen except the landing.
// RPL-077: drawn in the app look (screens.css, scoped under .rc-app).

export function ScreenHead({
  eyebrow,
  title,
  lead,
  actions,
  titleId,
}: {
  eyebrow?: string;
  title: ReactNode;
  lead?: ReactNode;
  actions?: ReactNode;
  titleId?: string;
}) {
  return (
    <div className="rc-shead">
      <div>
        {eyebrow && <p className="rc-shead-eyebrow">{eyebrow}</p>}
        <h1 id={titleId}>{title}</h1>
        {lead && <p className="rc-shead-lead">{lead}</p>}
      </div>
      {actions && <div className="rc-shead-actions">{actions}</div>}
    </div>
  );
}

export type Count = { label: string; value: number | string; hot?: boolean; href?: string };

export function Counts({ items, label }: { items: Count[]; label: string }) {
  return (
    <div className="rc-counts" role="list" aria-label={label}>
      {items.map((item) =>
        item.href ? (
          <Link key={item.label} href={item.href} role="listitem" className={item.hot ? "rc-count is-hot" : "rc-count"}>
            <span>{item.label}</span>
            <b>{item.value}</b>
          </Link>
        ) : (
          <div key={item.label} role="listitem" className={item.hot ? "rc-count is-hot" : "rc-count"}>
            <span>{item.label}</span>
            <b>{item.value}</b>
          </div>
        ),
      )}
    </div>
  );
}

export type TabLink = { key: string; label: string; href: string; count?: number };

/** Tabs that live in the address, so a reload or a shared link keeps the view. */
export function LinkTabs({ items, active, label, paper = false }: { items: TabLink[]; active: string; label: string; paper?: boolean }) {
  return (
    <nav className={paper ? "rc-tabs is-paper" : "rc-tabs"} aria-label={label}>
      {items.map((item) => (
        <Link key={item.key} href={item.href} aria-current={item.key === active ? "page" : undefined} scroll={false}>
          {item.label}
          {item.count !== undefined && <small>{item.count}</small>}
        </Link>
      ))}
    </nav>
  );
}

export function Blank({ title, children, cobalt = false }: { title: string; children?: ReactNode; cobalt?: boolean }) {
  return (
    <div className={cobalt ? "rc-blank is-cobalt" : "rc-blank"}>
      <strong>{title}</strong>
      {children && <p>{children}</p>}
    </div>
  );
}

/** Shown while the next page loads: the page's own frame with placeholder cards. */
export function ScreenLoading({ title, note }: { title: string; note: string }) {
  return (
    <div className="rc-app rc-load" role="status" aria-live="polite">
      <div className="rc-load-top" aria-hidden="true">
        {SERVICE_NAME}
      </div>
      <div className="rc-load-body">
        <div className="rc-load-title">
          <b>{title}</b>
          <small>{note}</small>
        </div>
        <div className="rc-load-tiles" aria-hidden="true">
          {[0, 1, 2].map((key) => (
            <div key={key} className="rc-load-card">
              <i />
              <i />
            </div>
          ))}
        </div>
        {[0, 1].map((key) => (
          <div key={key} className="rc-load-card" aria-hidden="true">
            <i />
            <i />
            <i />
          </div>
        ))}
      </div>
    </div>
  );
}

export function shortDate(value: string | null | undefined) {
  if (!value) return "";
  const [, month, day] = value.slice(0, 10).split("-");
  return month && day ? `${Number(month)}.${Number(day)}` : "";
}

export function kstDateTime(value: string) {
  return new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

export function errorText(caught: unknown, fallback = "요청을 처리하지 못했습니다.") {
  return caught instanceof Error && caught.message ? caught.message : fallback;
}
