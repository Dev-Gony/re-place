import Link from "next/link";
import { redirect } from "next/navigation";

import { auth } from "../../../lib/auth/server";
import { listMyNotifications, type MyNotification } from "../../../lib/my-application-data";
import { Blank, ScreenHead, shortDate } from "../../ui/receipt-ui";
import { WebHeader } from "../../web-header";
import { MarkReadButton } from "./notification-list";

export const dynamic = "force-dynamic";

export const metadata = { title: "반영 소식" };

export default async function NotificationsPage() {
  const { data: session } = await auth.getSession();
  if (!session?.user) redirect("/auth/sign-in?callbackURL=/my/notifications");

  let items: MyNotification[] = [];
  let failed = false;
  try {
    items = await listMyNotifications(session.user.id);
  } catch {
    failed = true;
    console.error("[V4] notifications query failed");
  }
  const unread = items.filter((item) => !item.read_at).length;

  return (
    <main className="rc-page">
      <WebHeader active="my" />
      <div className="rc-screen">
        <div className="rc-wrap is-narrow">
          <ScreenHead
            eyebrow="BLOGGER · 반영 소식"
            title="반영 소식"
            lead="사장님이 내 비공개 의견을 보고 바꾼 점이에요. 알림은 앱 안에서만 보내요."
            actions={
              <Link href="/my" className="rc-btn is-white">
                내 체험단
              </Link>
            }
          />
          <section className="rc-sheet rc-mono" aria-label="반영 소식 목록">
            <div className="rc-sheet-head">
              <h2>소식 {items.length}건</h2>
              <span>{unread > 0 ? `안 읽음 ${unread}` : "모두 읽음"}</span>
            </div>
            {failed ? (
              <p className="rc-error" role="alert">
                소식을 불러오지 못했어요. 잠시 뒤에 다시 열어 주세요.
              </p>
            ) : items.length === 0 ? (
              <Blank title="아직 반영 소식이 없어요.">
                체험단에서 비공개 의견을 남기면, 사장님이 그 의견으로 무언가를 바꿨을 때 여기에 알려 드려요.
              </Blank>
            ) : (
              <ul className="rc-lines">
                {items.map((item) => (
                  <li key={item.id} className={item.read_at ? "rc-line" : "rc-line is-hot"}>
                    <span className="rc-line-when">
                      <b>{shortDate(item.created_at)}</b>
                      {item.read_at ? "읽음" : "새 소식"}
                    </span>
                    <span className="rc-line-main">
                      <strong>{item.title}</strong>
                      {item.body && <span>{item.body}</span>}
                    </span>
                    <span className="rc-line-side">
                      {item.link && (
                        <Link href={item.link} className="rc-btn is-line is-small">
                          체험단 보기
                        </Link>
                      )}
                      {!item.read_at && <MarkReadButton id={item.id} />}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
