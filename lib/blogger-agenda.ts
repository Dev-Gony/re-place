import { seoulDateKey } from "./task-date";

// RPL-076: one agenda for the blogger, made of their own tasks and the visit
// windows of V4 campaigns they were selected for.

export type AgendaTask = {
  id: number;
  record_id: number;
  task_type: "visit" | "content" | "submit" | "other";
  title: string;
  due_at: string;
  completed_at: string | null;
  record_title: string;
};

export type AgendaApplication = {
  id: number;
  campaign_id: number;
  status: string;
  title: string;
  store_name: string;
  visit_from: string;
  visit_to: string;
  post_url: string | null;
};

export type AgendaEntry = {
  key: string;
  dateKey: string;
  kind: "task" | "visit";
  label: string;
  title: string;
  sub: string;
  done: boolean;
  taskId?: number;
  href?: string;
};

export type AgendaBucket = { key: "late" | "today" | "tomorrow" | "week" | "later" | "past"; label: string; entries: AgendaEntry[] };

export const TASK_TYPE_LABEL: Record<AgendaTask["task_type"], string> = {
  visit: "방문",
  content: "글 쓰기",
  submit: "제출",
  other: "기타",
};

export function addDays(dateKey: string, days: number) {
  const date = new Date(`${dateKey}T12:00:00+09:00`);
  date.setUTCDate(date.getUTCDate() + days);
  return seoulDateKey(date) ?? dateKey;
}

export function agendaEntries(tasks: AgendaTask[], applications: AgendaApplication[]): AgendaEntry[] {
  const entries: AgendaEntry[] = [];
  for (const task of tasks) {
    const dateKey = seoulDateKey(task.due_at);
    if (!dateKey) continue;
    entries.push({
      key: `task-${task.id}`,
      dateKey,
      kind: "task",
      label: TASK_TYPE_LABEL[task.task_type] ?? "기타",
      title: task.title,
      sub: task.record_title,
      done: Boolean(task.completed_at),
      taskId: task.id,
    });
  }
  for (const item of applications) {
    if (!["selected", "visited"].includes(item.status) || item.post_url) continue;
    entries.push({
      key: `visit-${item.id}`,
      dateKey: item.visit_to.slice(0, 10),
      kind: "visit",
      label: "방문 마감",
      title: `${item.store_name} 방문하고 글 주소 제출`,
      sub: `방문 기간 ${item.visit_from.slice(5, 10).replace("-", ".")}~${item.visit_to.slice(5, 10).replace("-", ".")}`,
      done: false,
      href: `/campaigns/${item.campaign_id}#journey`,
    });
  }
  return entries.sort((a, b) => a.dateKey.localeCompare(b.dateKey) || a.key.localeCompare(b.key));
}

/** Groups entries the way a person thinks about them: late, today, tomorrow, this week, later. */
export function agendaBuckets(entries: AgendaEntry[], todayKey: string, includePast = false): AgendaBucket[] {
  const tomorrow = addDays(todayKey, 1);
  const weekEnd = addDays(todayKey, 7);
  const buckets: AgendaBucket[] = [
    { key: "late", label: "밀린 일", entries: [] },
    { key: "today", label: "오늘", entries: [] },
    { key: "tomorrow", label: "내일", entries: [] },
    { key: "week", label: "이번 주", entries: [] },
    { key: "later", label: "그 뒤", entries: [] },
    { key: "past", label: "끝낸 일", entries: [] },
  ];
  const by = Object.fromEntries(buckets.map((bucket) => [bucket.key, bucket])) as Record<AgendaBucket["key"], AgendaBucket>;
  for (const entry of entries) {
    if (entry.dateKey < todayKey) {
      if (!entry.done) by.late.entries.push(entry);
      else if (includePast) by.past.entries.push(entry);
    } else if (entry.dateKey === todayKey) by.today.entries.push(entry);
    else if (entry.dateKey === tomorrow) by.tomorrow.entries.push(entry);
    else if (entry.dateKey <= weekEnd) by.week.entries.push(entry);
    else by.later.entries.push(entry);
  }
  if (includePast) by.past.entries.reverse();
  return buckets.filter((bucket) => bucket.entries.length > 0);
}

export function dayLabel(dateKey: string) {
  const date = new Date(`${dateKey}T12:00:00+09:00`);
  const weekday = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", weekday: "short" }).format(date);
  const [, month, day] = dateKey.split("-");
  return { md: `${Number(month)}.${Number(day)}`, weekday };
}
