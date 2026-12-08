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
    <main className="rc-page">
      <WebHeader active="my" />
      <div className="rc-band rc-detail-body">
        <div>
          <h1 className="rc-h2">반영 소식</h1>
          <p className="rc-sub">
            사장님이 내 비공개 의견을 근거로 바꾼 점과 날짜예요. 알림은 앱 안에서만 보냅니다.
          </p>
        </div>
        <section className="v4-card" aria-label="반영 소식 목록">
          <NotificationList />
        </section>
      </div>
    </main>
  );
}
