"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { v4Request } from "../../../lib/v4-client";

type Notification = {
  id: number;
  title: string;
  body: string | null;
  link: string | null;
  read_at: string | null;
  created_at: string;
};

function kstDate(value: string) {
  return new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", dateStyle: "medium" }).format(new Date(value));
}

export function NotificationList() {
  const [items, setItems] = useState<Notification[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    v4Request<{ notifications: Notification[] }>("/api/v1/me/notifications")
      .then((result) => {
        if (!cancelled) setItems(result.notifications);
      })
      .catch((caught) => {
        if (!cancelled) setError(caught instanceof Error ? caught.message : "불러오지 못했습니다.");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function markRead(id: number) {
    try {
      await v4Request(`/api/v1/me/notifications/${id}/read`, { method: "POST" });
      setItems((current) =>
        current?.map((item) => (item.id === id ? { ...item, read_at: new Date().toISOString() } : item)) ?? null,
      );
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "처리하지 못했습니다.");
    }
  }

  if (!items) return <p className="v4-campaign-meta">{error ?? "불러오는 중입니다."}</p>;
  if (items.length === 0) return <p>아직 반영 알림이 없습니다. 피드백을 남기면 사장님이 반영했을 때 여기에 표시됩니다.</p>;

  return (
    <ul className="v4-table">
      {items.map((item) => (
        <li key={item.id}>
          <div className="v4-actions">
            <strong>{item.title}</strong>
            {!item.read_at && <span className="verification-badge">새 알림</span>}
          </div>
          {item.body && <p>{item.body}</p>}
          <div className="v4-actions">
            <span className="v4-campaign-meta">{kstDate(item.created_at)}</span>
            {item.link && <Link href={item.link}>체험단 보기</Link>}
            {!item.read_at && (
              <button type="button" className="verification-button v4-button-secondary" onClick={() => markRead(item.id)}>
                읽음
              </button>
            )}
          </div>
        </li>
      ))}
      {error && (
        <p className="verification-error" role="alert">
          {error}
        </p>
      )}
    </ul>
  );
}
