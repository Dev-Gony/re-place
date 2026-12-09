"use client";

import Link from "next/link";
import { useMemo, useRef, useState, type FormEvent } from "react";

import {
  agendaBuckets,
  agendaEntries,
  dayLabel,
  TASK_TYPE_LABEL,
  type AgendaApplication,
} from "../../lib/blogger-agenda";
import { createPendingActionRegistry } from "../../lib/pending-actions";
import { removeTaskMutation, upsertTaskMutation } from "../../lib/task-mutation-state";
import { summarizeSettlements } from "../../lib/settlement-mutation-state";
import { createTask, deleteTask, saveSettlement, updateTask } from "../../lib/workspace-client";
import type { RecordItem, SettlementItem, TaskItem } from "../../lib/workspace-contract";
import { Blank, errorText } from "../ui/receipt-ui";

type Props = {
  tab: "schedule" | "money";
  initialTasks: TaskItem[];
  records: RecordItem[];
  initialSettlements: SettlementItem[];
  applications: AgendaApplication[];
  todayKey: string;
};

export function ScheduleBook(props: Props) {
  return props.tab === "money" ? (
    <MoneyBook initialSettlements={props.initialSettlements} />
  ) : (
    <Agenda {...props} />
  );
}

function Agenda({ initialTasks, records, applications, todayKey }: Props) {
  const [tasks, setTasks] = useState(initialTasks);
  const [showPast, setShowPast] = useState(false);
  const [confirmId, setConfirmId] = useState<number | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const pending = useRef(createPendingActionRegistry<"toggle" | "delete">()).current;

  const buckets = useMemo(
    () => agendaBuckets(agendaEntries(tasks, applications), todayKey, showPast),
    [tasks, applications, todayKey, showPast],
  );
  const openRecords = records.filter((record) => !["completed", "cancelled"].includes(record.status));

  async function run(id: number, kind: "toggle" | "delete", action: () => Promise<void>) {
    if (!pending.begin(id, kind)) return;
    setBusy(`task-${id}`);
    setError(null);
    try {
      await action();
    } catch (caught) {
      setError(errorText(caught, "저장하지 못했어요. 다시 시도해 주세요."));
    } finally {
      pending.end(id);
      setBusy(null);
    }
  }

  function toggle(id: number, completed: boolean) {
    void run(id, "toggle", async () => {
      const result = await updateTask(id, { completed });
      setTasks((current) => {
        const before = current.find((task) => task.id === id);
        return before ? upsertTaskMutation(current, result.data.item, before) : current;
      });
    });
  }

  function remove(id: number) {
    // Two taps in place instead of a browser dialog: the first arms, the second deletes.
    if (confirmId !== id) {
      setConfirmId(id);
      return;
    }
    setConfirmId(null);
    void run(id, "delete", async () => {
      await deleteTask(id);
      setTasks((current) => removeTaskMutation(current, id));
    });
  }

  return (
    <div className="rc-split">
      <section className="rc-sheet" aria-labelledby="agenda-title" aria-busy={busy !== null}>
        <div className="rc-sheet-head">
          <h2 id="agenda-title">다가오는 일정</h2>
          <button type="button" className="rc-btn is-line is-small" onClick={() => setShowPast((value) => !value)}>
            {showPast ? "끝낸 일 숨기기" : "끝낸 일 보기"}
          </button>
        </div>
        {error && (
          <p className="rc-error" role="alert">
            {error}
          </p>
        )}
        {buckets.length === 0 ? (
          <Blank title="잡힌 일정이 없어요.">체험단에 선정되면 방문 마감이 자동으로 올라오고, 옆에서 내 일정을 더할 수 있어요.</Blank>
        ) : (
          buckets.map((bucket) => (
            <div key={bucket.key}>
              <h3 className="rc-paper-h">
                {bucket.label} <span className="rc-note">{bucket.entries.length}건</span>
              </h3>
              <ul className="rc-lines">
                {bucket.entries.map((entry) => {
                  const day = dayLabel(entry.dateKey);
                  const hot = bucket.key === "late" || bucket.key === "today";
                  return (
                    <li key={entry.key} className={`rc-line${entry.done ? " is-done" : ""}${hot ? " is-hot" : ""}`}>
                      <span className="rc-line-when">
                        <b>{day.md}</b>
                        {day.weekday}
                      </span>
                      <span className="rc-line-main">
                        <strong>{entry.title}</strong>
                        <span>
                          {entry.label} · {entry.sub}
                        </span>
                      </span>
                      <span className="rc-line-side">
                        {entry.kind === "visit" && entry.href ? (
                          <Link href={entry.href} className="rc-btn is-blue is-small">
                            하러 가기
                          </Link>
                        ) : entry.taskId ? (
                          <>
                            <button
                              type="button"
                              className={entry.done ? "rc-btn is-line is-small" : "rc-btn is-small"}
                              disabled={busy === entry.key}
                              onClick={() => toggle(entry.taskId as number, !entry.done)}
                            >
                              {entry.done ? "되돌리기" : "끝냄"}
                            </button>
                            <button
                              type="button"
                              className={confirmId === entry.taskId ? "rc-btn is-small rc-btn-danger" : "rc-btn is-line is-small"}
                              disabled={busy === entry.key}
                              aria-label={confirmId === entry.taskId ? `${entry.title} 정말 지우기` : `${entry.title} 지우기`}
                              onClick={() => remove(entry.taskId as number)}
                              onBlur={() => setConfirmId((current) => (current === entry.taskId ? null : current))}
                            >
                              {confirmId === entry.taskId ? "정말 지우기" : "지우기"}
                            </button>
                          </>
                        ) : null}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))
        )}
      </section>

      <AddTask
        records={openRecords}
        todayKey={todayKey}
        onAdded={(task) => setTasks((current) => [...current.filter((item) => item.id !== task.id), task])}
      />
    </div>
  );
}

function AddTask({
  records,
  todayKey,
  onAdded,
}: {
  records: RecordItem[];
  todayKey: string;
  onAdded: (task: TaskItem) => void;
}) {
  const [recordId, setRecordId] = useState(String(records[0]?.id ?? ""));
  const [taskType, setTaskType] = useState<TaskItem["task_type"]>("content");
  const [dueDate, setDueDate] = useState(todayKey);
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const createLock = useRef(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const record = records.find((item) => String(item.id) === recordId);
    if (!record || createLock.current || !dueDate) return;
    createLock.current = true;
    const finalTitle = title.trim() || `${TASK_TYPE_LABEL[taskType]} 마감`;
    setBusy(true);
    setError(null);
    setSaved(null);
    try {
      const result = await createTask({ recordId: record.id, taskType, title: finalTitle, dueAt: dueDate });
      onAdded({ ...result.data.item, record_title: record.title, record_platform: record.platform });
      setTitle("");
      setSaved(`${dayLabel(dueDate).md}에 적어 두었어요.`);
    } catch (caught) {
      setError(errorText(caught, "일정을 적지 못했어요."));
    } finally {
      createLock.current = false;
      setBusy(false);
    }
  }

  return (
    <section className="rc-sheet" aria-labelledby="add-task-title">
      <div className="rc-sheet-head">
        <h2 id="add-task-title">일정 적기</h2>
      </div>
      {records.length === 0 ? (
        <Blank title="먼저 체험단에 선정되어야 해요.">선정된 체험단마다 글 마감, 제출 같은 일정을 적을 수 있어요.</Blank>
      ) : (
        <form className="rc-form" onSubmit={submit} aria-busy={busy}>
          <label className="rc-field">
            어느 체험단인가요
            <select value={recordId} onChange={(event) => setRecordId(event.target.value)}>
              {records.map((record) => (
                <option key={record.id} value={record.id}>
                  {record.title}
                </option>
              ))}
            </select>
          </label>
          <div className="rc-fields">
            <label className="rc-field">
              할 일
              <select value={taskType} onChange={(event) => setTaskType(event.target.value as TaskItem["task_type"])}>
                {Object.entries(TASK_TYPE_LABEL).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label className="rc-field">
              날짜
              <input type="date" value={dueDate} required onChange={(event) => setDueDate(event.target.value)} />
            </label>
          </div>
          <label className="rc-field">
            메모 <small>비우면 &ldquo;{TASK_TYPE_LABEL[taskType]} 마감&rdquo;으로 적어요.</small>
            <input value={title} maxLength={120} onChange={(event) => setTitle(event.target.value)} />
          </label>
          <button type="submit" className="rc-btn is-blue is-wide" disabled={busy || !recordId}>
            {busy ? "적는 중..." : "일정에 적기"}
          </button>
          {saved && <p className="rc-ok">{saved}</p>}
          {error && (
            <p className="rc-error" role="alert">
              {error}
            </p>
          )}
        </form>
      )}
    </section>
  );
}

function won(value: number | null | undefined) {
  return `${(value ?? 0).toLocaleString("ko-KR")}원`;
}

/** What I wrote down myself. Public source amounts stay a reference, never an automatic value. */
function providedValue(item: SettlementItem) {
  return item.expected_provided_value_amount;
}

function providedLabel(item: SettlementItem) {
  if (item.expected_provided_value_amount !== null) return won(item.expected_provided_value_amount);
  if (item.source_provided_value_amount !== null) return `안 적음 (참고 ${won(item.source_provided_value_amount)})`;
  return "안 적음";
}

/** 정산 kept light: what each campaign gave, in money terms, and the total. */
function MoneyBook({ initialSettlements }: { initialSettlements: SettlementItem[] }) {
  const [items, setItems] = useState(initialSettlements);
  const [editing, setEditing] = useState<number | null>(null);
  const total = items.reduce(
    (sum, item) =>
      sum + (providedValue(item) ?? 0) + (item.actual_cash_received_amount ?? 0) + (item.actual_reimbursement_received_amount ?? 0),
    0,
  );
  // Pending money counts only cash and reimbursement; provided value and points are not owed money.
  const pending = summarizeSettlements(items);
  const unpaid = pending.cashPending + pending.reimbursementPending;

  return (
    <div className="rc-split">
      <section className="rc-sheet rc-mono" aria-labelledby="money-title">
        <div className="rc-sheet-head">
          <h2 id="money-title">받은 것 영수증</h2>
          <span>{items.length}건</span>
        </div>
        {items.length === 0 ? (
          <Blank title="아직 적을 것이 없어요.">선정된 체험단이 생기면 여기에서 받은 메뉴 값과 현금을 적어 둘 수 있어요.</Blank>
        ) : (
          <ul className="rc-lines">
            {items.map((item) =>
              editing === item.record_id ? (
                <li key={item.record_id} className="rc-line is-form">
                  <MoneyForm
                    item={item}
                    onCancel={() => setEditing(null)}
                    onSaved={(next) => {
                      setItems((current) => current.map((row) => (row.record_id === next.record_id ? next : row)));
                      setEditing(null);
                    }}
                  />
                </li>
              ) : (
                <li key={item.record_id} className="rc-line">
                  <span className="rc-line-when">
                    <b>{item.record_status === "completed" ? "끝" : "진행"}</b>
                  </span>
                  <span className="rc-line-main">
                    <strong>{item.record_title}</strong>
                    <span>
                      제공 {providedLabel(item)} · 현금 {won(item.actual_cash_received_amount)}
                      {item.note ? ` · ${item.note}` : ""}
                    </span>
                  </span>
                  <span className="rc-line-side">
                    <button type="button" className="rc-btn is-line is-small" onClick={() => setEditing(item.record_id)}>
                      적기
                    </button>
                  </span>
                </li>
              ),
            )}
          </ul>
        )}
        <div className="rc-hr" />
        <div className="rc-row rc-total">
          <span>받은 것 합계</span>
          <span>{won(total)}</span>
        </div>
      </section>
      <section className="rc-sheet" aria-labelledby="money-how">
        <div className="rc-sheet-head">
          <h2 id="money-how">가볍게 적는 법</h2>
        </div>
        <ul className="rc-howto">
          <li>받은 메뉴나 서비스가 얼마쯤인지 &ldquo;제공 가치&rdquo;에 적어요.</li>
          <li>현금을 받았다면 받은 금액과 날짜를 적어요.</li>
          <li>합계는 내가 체험단으로 받은 것을 한눈에 보는 용도예요. 세금 신고 자료는 아니에요.</li>
        </ul>
        {unpaid > 0 && (
          <p className="rc-ok">
            아직 다 받지 못한 돈이 {unpaid}건, {won(pending.cash + pending.reimbursement)} 남았어요.
          </p>
        )}
      </section>
    </div>
  );
}

function amountOrNull(value: string) {
  if (value.trim() === "") return null;
  const amount = Number(value.replace(/[^0-9]/g, ""));
  return Number.isFinite(amount) ? amount : null;
}

function MoneyForm({
  item,
  onSaved,
  onCancel,
}: {
  item: SettlementItem;
  onSaved: (item: SettlementItem) => void;
  onCancel: () => void;
}) {
  const [provided, setProvided] = useState(providedValue(item)?.toString() ?? "");
  const [cash, setCash] = useState(item.actual_cash_received_amount?.toString() ?? "");
  const [cashAt, setCashAt] = useState(item.cash_received_at?.slice(0, 10) ?? "");
  const [note, setNote] = useState(item.note ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const saveLock = useRef(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saveLock.current) return;
    saveLock.current = true;
    setBusy(true);
    setError(null);
    try {
      const result = await saveSettlement(item.record_id, {
        expectedCashAmount: item.expected_cash_amount,
        expectedProvidedValueAmount: amountOrNull(provided),
        expectedPointsAmount: item.expected_points_amount,
        expectedReimbursementAmount: item.expected_reimbursement_amount,
        actualCashReceivedAmount: amountOrNull(cash),
        actualReimbursementReceivedAmount: item.actual_reimbursement_received_amount,
        cashReceivedAt: cashAt || null,
        reimbursementReceivedAt: item.reimbursement_received_at,
        note: note.trim() || null,
      });
      onSaved({ ...item, ...result.data.item });
    } catch (caught) {
      setError(errorText(caught, "저장하지 못했어요."));
    } finally {
      saveLock.current = false;
      setBusy(false);
    }
  }

  return (
    <form className="rc-form" onSubmit={submit} aria-busy={busy} aria-label={`${item.record_title} 받은 것 적기`}>
      <strong>{item.record_title}</strong>
      <div className="rc-fields">
        <label className="rc-field">
          제공 가치 (원)
          <input
            inputMode="numeric"
            value={provided}
            placeholder={item.source_provided_value_amount !== null ? `참고 ${won(item.source_provided_value_amount)}` : undefined}
            onChange={(event) => setProvided(event.target.value)}
          />
        </label>
        <label className="rc-field">
          받은 현금 (원)
          <input inputMode="numeric" value={cash} onChange={(event) => setCash(event.target.value)} />
        </label>
        <label className="rc-field">
          받은 날
          <input type="date" value={cashAt} onChange={(event) => setCashAt(event.target.value)} />
        </label>
      </div>
      <label className="rc-field">
        메모
        <input value={note} maxLength={200} onChange={(event) => setNote(event.target.value)} />
      </label>
      <div className="rc-form-actions">
        <button type="submit" className="rc-btn is-blue" disabled={busy}>
          {busy ? "저장 중..." : "저장"}
        </button>
        <button type="button" className="rc-btn is-line" onClick={onCancel}>
          취소
        </button>
      </div>
      {error && (
        <p className="rc-error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
