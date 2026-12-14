import Link from "next/link";
import { redirect } from "next/navigation";

import { auth } from "../../lib/auth/server";
import { agendaBuckets, agendaEntries, dayLabel } from "../../lib/blogger-agenda";
import {
  listMyApplications,
  listMyNotifications,
  type MyApplication,
  type MyNotification,
} from "../../lib/my-application-data";
import { seoulDateKey } from "../../lib/task-date";
import { loadWorkspace } from "../../lib/workspace-data";
import { Blank, Counts, LinkTabs, ScreenHead, shortDate } from "../ui/receipt-ui";
import { WebHeader } from "../web-header";
import { ApplicationCards, isActiveApplication, nextAction } from "./application-cards";

export const dynamic = "force-dynamic";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const VIEWS = ["active", "done", "all"] as const;
type View = (typeof VIEWS)[number];

export default async function MyPage({ searchParams }: { searchParams: SearchParams }) {
  const { data: session } = await auth.getSession();

  if (!session?.user) {
    redirect("/auth/sign-in?callbackURL=/my");
  }

  const rawView = (await searchParams).view;
  const view: View = VIEWS.includes(rawView as View) ? (rawView as View) : "active";
  const todayKey = seoulDateKey(new Date()) ?? "1970-01-01";

  let applications: MyApplication[] = [];
  let notifications: MyNotification[] = [];
  let failed = false;
  const [apps, notes, workspace] = await Promise.allSettled([
    listMyApplications(session.user.id),
    listMyNotifications(session.user.id, 3),
    loadWorkspace(session.user.id),
  ]);
  if (apps.status === "fulfilled") applications = apps.value;
  else {
    failed = true;
    console.error("[V4] my applications query failed");
  }
  if (notes.status === "fulfilled") notifications = notes.value;
  const tasks = workspace.status === "fulfilled" ? workspace.value.tasks : [];

  const todos = applications.filter((item) => nextAction(item).todo);
  const active = applications.filter(isActiveApplication);
  const done = applications.filter((item) => !isActiveApplication(item));
  const shown = view === "active" ? active : view === "done" ? done : applications;
  const applied = applications.filter((item) => item.applied_count > 0).length;

  // 지금 할 일: every application waiting on me (whatever its date), then my own tasks due within a week.
  const soonTasks = agendaBuckets(agendaEntries(tasks, []), todayKey)
    .filter((bucket) => ["late", "today", "tomorrow", "week"].includes(bucket.key))
    .flatMap((bucket) => bucket.entries.map((entry) => ({ ...entry, late: bucket.key === "late" })))
    .filter((entry) => !entry.done);
  const todoLines = [
    ...todos.map((item) => ({
      key: `app-${item.id}`,
      dateKey: item.visit_to.slice(0, 10),
      late: item.visit_to.slice(0, 10) < todayKey,
      title: `${item.store_name}: ${nextAction(item).text}`,
      sub: `${item.title} · 방문 ${shortDate(item.visit_from)}~${shortDate(item.visit_to)}`,
      href: `/campaigns/${item.campaign_id}#journey`,
      cta: "지금 하기",
    })),
    ...soonTasks.map((entry) => ({
      key: entry.key,
      dateKey: entry.dateKey,
      late: entry.late,
      title: entry.title,
      sub: `${entry.label} · ${entry.sub}`,
      href: "/calendar",
      cta: "일정 보기",
    })),
  ].slice(0, 8);
  // The first to-do gets the blue card; the list holds the rest.
  const [focus, ...restLines] = todoLines;
  const unread = notifications.filter((item) => !item.read_at).length;

  return (
    <main className="rc-app">
      <WebHeader active="my" />
      <div className="rc-screen">
        <div className="rc-wrap">
          <ScreenHead
            eyebrow="블로거"
            title="내 체험단"
            titleId="rc-my-title"
            lead={
              <>
                {session.user.name || "블로거"} 님,{" "}
                {todos.length > 0 ? (
                  <>
                    지금 할 일이 <span className="rc-hl">{todos.length}건</span> 있어요.
                  </>
                ) : (
                  "밀린 일은 없어요."
                )}
              </>
            }
            actions={
              <Link href="/" className="rc-btn is-line">
                새 체험단 찾기
              </Link>
            }
          />

          {focus && (
            <section className="rc-focus" aria-labelledby="my-focus">
              <small>
                지금 할 일 · {focus.late ? "기한 지남" : `${dayLabel(focus.dateKey).md}까지`}
              </small>
              <strong id="my-focus">{focus.title}</strong>
              <p>{focus.sub}</p>
              <Link href={focus.href} className="rc-btn is-small">
                {focus.cta}
              </Link>
            </section>
          )}

          <Counts
            label="내 체험단 요약"
            items={[
              { label: "진행 중", value: active.length },
              { label: "지금 할 일", value: todos.length, hot: todos.length > 0 },
              { label: "7일 안 일정", value: soonTasks.length, href: "/calendar" },
              { label: "반영된 의견", value: applied, href: "/my/notifications" },
            ]}
          />

          <div className="rc-split">
            <section className="rc-sheet" aria-labelledby="my-soon">
              <div className="rc-sheet-head">
                <h2 id="my-soon">{focus ? "그다음 할 일" : "지금 할 일"}</h2>
                <Link href="/calendar">일정 전체</Link>
              </div>
              {restLines.length === 0 ? (
                focus ? (
                  <Blank title="위의 일 하나만 하면 돼요.">다른 마감은 아직 없어요.</Blank>
                ) : (
                  <Blank title="밀린 일이 없어요.">선정되면 방문하고 글을 올릴 차례가 여기에 올라와요.</Blank>
                )
              ) : (
                <ul className="rc-lines">
                  {restLines.map((line) => {
                    const day = dayLabel(line.dateKey);
                    return (
                      <li key={line.key} className={line.late || line.dateKey === todayKey ? "rc-line is-hot" : "rc-line"}>
                        <span className="rc-line-when">
                          <b>{day.md}</b>
                          {line.late ? "지남" : "까지"}
                        </span>
                        <span className="rc-line-main">
                          <strong>{line.title}</strong>
                          <span>{line.sub}</span>
                        </span>
                        <span className="rc-line-side">
                          <Link href={line.href} className="rc-btn is-blue is-small">
                            {line.cta}
                          </Link>
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            <section className="rc-sheet" aria-labelledby="my-news">
              <div className="rc-sheet-head">
                <h2 id="my-news">반영 소식</h2>
                <Link href="/my/notifications">{unread > 0 ? `새 소식 ${unread}` : "모두 보기"}</Link>
              </div>
              {notifications.length === 0 ? (
                <Blank title="아직 소식이 없어요.">사장님이 내 의견으로 가게를 바꾸면 여기에 알려 드려요.</Blank>
              ) : (
                <ul className="rc-lines">
                  {notifications.map((item) => (
                    <li key={item.id} className="rc-line">
                      <span className="rc-line-when">
                        <b>{shortDate(item.created_at)}</b>
                        {item.read_at ? "" : "새 소식"}
                      </span>
                      <span className="rc-line-main">
                        <strong>{item.title}</strong>
                        {item.body && <span>{item.body}</span>}
                      </span>
                      <span className="rc-line-side" />
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <section aria-labelledby="my-apps" className="rc-stack">
            <h2 id="my-apps" className="rc-h2">
              신청한 체험단
            </h2>
            <LinkTabs
              label="신청 목록 보기"
              active={view}
              items={[
                { key: "active", label: "진행 중", href: "/my", count: active.length },
                { key: "done", label: "끝난 것", href: "/my?view=done", count: done.length },
                { key: "all", label: "전체", href: "/my?view=all", count: applications.length },
              ]}
            />
            {failed ? (
              <div role="alert">
                <Blank cobalt title="신청 내역을 불러오지 못했어요.">
                  잠시 뒤에 다시 열어 주세요.
                </Blank>
              </div>
            ) : shown.length === 0 ? (
              <Blank cobalt title={applications.length === 0 ? "아직 신청한 체험단이 없어요." : "이 칸에는 아직 없어요."}>
                {applications.length === 0 ? (
                  <>
                    <Link href="/">모집 중인 체험단</Link>에서 가게를 골라 보세요. 신청 전에{" "}
                    <Link href="/blog-analysis">블로그 인증</Link>이 필요해요.
                  </>
                ) : (
                  "다른 칸을 눌러 보세요."
                )}
              </Blank>
            ) : (
              <ApplicationCards items={shown} />
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
