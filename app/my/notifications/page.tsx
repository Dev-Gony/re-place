import { redirect } from "next/navigation";

import { auth } from "../../../lib/auth/server";
import { WebHeader } from "../../web-header";
import { NotificationList } from "./notification-list";

export const dynamic = "force-dynamic";

export const metadata = { title: "내 피드백 반영 알림" };

export default async function NotificationsPage() {
  const { data: session } = await auth.getSession();
  if (!session?.user) redirect("/auth/sign-in?callbackURL=/my/notifications");

  return (
    <main className="site-shell">
      <WebHeader active="my" />
      <div className="v4-page">
        <section className="v4-card">
          <h1>내 피드백 반영</h1>
          <p className="v4-campaign-meta">
            사장님이 내 비공개 피드백을 근거로 개선한 항목과 날짜입니다. 알림은
            앱 안에서만 보냅니다.
          </p>
          <NotificationList />
        </section>
      </div>
    </main>
  );
}
