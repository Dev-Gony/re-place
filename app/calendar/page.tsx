import { redirect } from "next/navigation";

import { auth } from "../../lib/auth/server";
import { loadWorkspace } from "../../lib/workspace-data";
import { seoulDateKey } from "../../lib/task-date";
import { WebHeader } from "../web-header";
import { CalendarWorkspace } from "./calendar-workspace";

export const dynamic = "force-dynamic";

export default async function CalendarPage() {
  const { data: session } = await auth.getSession();

  if (!session?.user) {
    redirect("/auth/sign-in?callbackURL=/calendar");
  }

  const workspace = await loadWorkspace(session.user.id);

  return (
    <main className="calendar-page final-web-page rc-page">
      <WebHeader active="calendar" />
      <section className="rc-band rc-ledger-band" aria-labelledby="rc-calendar-title">
        <h1 id="rc-calendar-title" className="rc-h2">일정·정산</h1>
        <p className="rc-sub">방문일과 글 마감을 달력에 적어 두세요. 선정된 체험단은 자동으로 들어옵니다.</p>
        <div className="rc-ledger">
          <CalendarWorkspace
            initialTasks={workspace.tasks}
            records={workspace.records}
            todayKey={seoulDateKey(new Date()) ?? "1970-01-01"}
          />
        </div>
      </section>
    </main>
  );
}
