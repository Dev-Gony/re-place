import Link from "next/link";
import { redirect } from "next/navigation";

import { auth } from "../../lib/auth/server";
import { listMyApplications, type MyApplication } from "../../lib/my-application-data";
import { seoulDateKey } from "../../lib/task-date";
import { loadWorkspace } from "../../lib/workspace-data";
import { LinkTabs, ScreenHead } from "../ui/receipt-ui";
import { WebHeader } from "../web-header";
import { ScheduleBook } from "./schedule-book";

export const dynamic = "force-dynamic";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function CalendarPage({ searchParams }: { searchParams: SearchParams }) {
  const { data: session } = await auth.getSession();

  if (!session?.user) {
    redirect("/auth/sign-in?callbackURL=/calendar");
  }

  const tab = (await searchParams).tab === "money" ? "money" : "schedule";
  const workspace = await loadWorkspace(session.user.id);
  let applications: MyApplication[] = [];
  try {
    applications = await listMyApplications(session.user.id);
  } catch {
    console.error("[V4] calendar applications query failed");
  }

  return (
    <main className="calendar-page rc-page">
      <WebHeader active="calendar" />
      <div className="rc-screen">
        <div className="rc-wrap">
          <ScreenHead
            eyebrow="BLOGGER · 일정·정산"
            title="일정·정산"
            titleId="rc-calendar-title"
            lead="선정된 체험단의 방문 마감은 자동으로 들어와요. 글 마감 같은 내 일정은 직접 적어 두세요."
            actions={
              <Link href="/my" className="rc-btn is-white">
                내 체험단
              </Link>
            }
          />
          <LinkTabs
            label="일정·정산 보기"
            active={tab}
            items={[
              { key: "schedule", label: "일정", href: "/calendar" },
              { key: "money", label: "받은 것 기록", href: "/calendar?tab=money" },
            ]}
          />
          <ScheduleBook
            key={tab}
            tab={tab}
            initialTasks={workspace.tasks}
            records={workspace.records}
            initialSettlements={workspace.settlements}
            applications={applications}
            todayKey={seoulDateKey(new Date()) ?? "1970-01-01"}
          />
        </div>
      </div>
    </main>
  );
}
