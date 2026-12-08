import Link from "next/link";
import { redirect } from "next/navigation";

import { auth } from "../../lib/auth/server";
import { listMyApplications, type MyApplication } from "../../lib/my-application-data";
import { loadWorkspace } from "../../lib/workspace-data";
import { seoulDateKey } from "../../lib/task-date";
import { WebHeader } from "../web-header";
import { ApplicationReceipts, nextAction } from "./application-receipts";
import { MyWorkspace } from "./my-workspace";

export const dynamic = "force-dynamic";

export default async function MyPage() {
  const { data: session } = await auth.getSession();

  if (!session?.user) {
    redirect("/auth/sign-in?callbackURL=/my");
  }

  const workspace = await loadWorkspace(session.user.id);
  let applications: MyApplication[] = [];
  let applicationsFailed = false;
  try {
    applications = await listMyApplications(session.user.id);
  } catch {
    applicationsFailed = true;
    console.error("[V4] my applications query failed");
  }
  const todoCount = applications.filter((item) => nextAction(item).todo).length;

  return (
    <main className="my-page rc-page">
      <WebHeader active="my" />

      <section className="rc-band rc-my-top" aria-labelledby="rc-my-title">
        <div className="rc-my-heading">
          <div>
            <h1 id="rc-my-title">내 체험단</h1>
            <p className="rc-sub">
              {session.user.name || session.user.email} 님의 영수증이에요.{" "}
              {todoCount > 0 ? (
                <>
                  지금 할 일이 <span className="rc-hl">{todoCount}건</span> 있어요.
                </>
              ) : (
                "지금 밀린 할 일은 없어요."
              )}
            </p>
          </div>
          <div className="rc-my-actions">
            <Link href="/my/notifications" className="rc-btn is-white">반영 소식</Link>
            <Link href="/" className="rc-btn is-hi">새 체험단 찾기</Link>
          </div>
        </div>

        {applicationsFailed ? (
          <div className="rc-empty" role="alert">
            <strong>신청 내역을 불러오지 못했습니다.</strong>
            <p>잠시 후 다시 시도해 주세요.</p>
          </div>
        ) : (
          <ApplicationReceipts items={applications} />
        )}
      </section>

      <section className="rc-band rc-ledger-band" aria-labelledby="rc-ledger-title">
        <h2 id="rc-ledger-title" className="rc-h2">일정·정산 장부</h2>
        <p className="rc-sub">방문일과 글 마감을 달력에 적고, 받은 것을 가볍게 기록해 두는 곳이에요.</p>
        <div className="rc-ledger my-shell my-shell-final">
          <MyWorkspace
            initialFavorites={workspace.favorites}
            initialRecords={workspace.records}
            initialTasks={workspace.tasks}
            initialSettlements={workspace.settlements}
            todayKey={seoulDateKey(new Date()) ?? "1970-01-01"}
          />
        </div>
      </section>
    </main>
  );
}
