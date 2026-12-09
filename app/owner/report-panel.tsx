"use client";

import { useCallback, useEffect, useState } from "react";

import { v4Request } from "../../lib/v4-client";

type ReportItem = { kind: "keep" | "improve"; text: string; sourceIds: number[] };

type Report = {
  id: number;
  summary: { items: ReportItem[]; aliases?: Record<string, string> };
  model: string;
  prompt_version: string;
  created_at: string;
};

type Action = {
  id: number;
  item: string;
  source_feedback_ids: Array<number | string>;
  status: "planned" | "done";
  note: string | null;
  done_at: string | null;
};

type ReportView = {
  report: Report | null;
  actions: Action[];
  generated: number;
  limit: number;
  configured: boolean;
};

function errorText(caught: unknown) {
  return caught instanceof Error ? caught.message : "요청을 처리하지 못했습니다.";
}

function kstDate(value: string) {
  return new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", dateStyle: "medium" }).format(new Date(value));
}

export function ReportPanel({ campaignId, campaignStatus }: { campaignId: number; campaignStatus: string }) {
  const [view, setView] = useState<ReportView | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [noteFor, setNoteFor] = useState<number | null>(null);
  const [note, setNote] = useState("");

  const fetchView = useCallback(
    () => v4Request<ReportView>(`/api/v1/owner/campaigns/${campaignId}/report`),
    [campaignId],
  );

  useEffect(() => {
    let cancelled = false;
    fetchView()
      .then((result) => {
        if (!cancelled) setView(result);
      })
      .catch((caught) => {
        if (!cancelled) setError(errorText(caught));
      });
    return () => {
      cancelled = true;
    };
  }, [fetchView]);

  async function run(request: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await request();
      setView(await fetchView());
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setBusy(false);
    }
  }

  if (!view) return <p className="rc-note">{error ?? "리포트를 불러오고 있어요."}</p>;

  const closed = ["closed", "completed"].includes(campaignStatus);
  const remaining = view.limit - view.generated;
  const aliases = view.report?.summary.aliases ?? {};
  const who = (ids: Array<number | string>) => ids.map((id) => aliases[String(id)] ?? `피드백 ${id}`).join(", ");
  const planned = new Set(view.actions.map((action) => action.item));

  return (
    <div className="rc-stack" aria-label="피드백 리포트">
      <div className="rc-sheet is-flat rc-report-box">
        <div className="rc-sheet-head">
          <h3>피드백 리포트</h3>
          {view.configured && closed && <span>남은 횟수 {Math.max(remaining, 0)}회</span>}
        </div>
        {!view.configured ? (
          <p className="rc-note">리포트 자동 정리는 준비 중입니다. 진행·의견 칸의 피드백 원문과 평균 점수로 먼저 확인해 주세요.</p>
        ) : !closed ? (
          <p className="rc-note">모집을 마감하면 리포트를 만들 수 있습니다 (체험단당 {view.limit}회).</p>
        ) : (
          <button
            type="button"
            className="rc-btn is-blue"
            disabled={busy || remaining <= 0}
            onClick={() => run(() => v4Request(`/api/v1/owner/campaigns/${campaignId}/report`, { method: "POST" }))}
          >
            {view.report ? "리포트 다시 만들기" : "리포트 만들기"}
          </button>
        )}

        {view.report && (
          <>
            <p className="rc-note">
              {kstDate(view.report.created_at)} 생성 · 모든 문장에 근거 피드백 표시 · 블로거는 익명으로 표시
            </p>
            <ul className="rc-lines">
              {view.report.summary.items.map((item) => (
                <li key={`${item.kind}-${item.text}`} className="rc-line">
                  <span className="rc-line-when">
                    <span className={item.kind === "keep" ? "rc-tag" : "rc-tag is-red"}>{item.kind === "keep" ? "유지할 점" : "개선할 점"}</span>
                  </span>
                  <span className="rc-line-main">
                    <strong>{item.text}</strong>
                    <span>근거: {who(item.sourceIds)}</span>
                  </span>
                  <span className="rc-line-side">
                    {item.kind === "improve" && !planned.has(item.text) && (
                      <button
                        type="button"
                        className="rc-btn is-line is-small"
                        disabled={busy}
                        onClick={() =>
                          run(() =>
                            v4Request(`/api/v1/owner/reports/${view.report?.id}/actions`, {
                              method: "POST",
                              body: JSON.stringify({ item: item.text, sourceFeedbackIds: item.sourceIds }),
                            }),
                          )
                        }
                      >
                        개선 기록에 추가
                      </button>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      {view.actions.length > 0 && (
        <div className="rc-sheet is-flat rc-report-box">
          <div className="rc-sheet-head">
            <h3>개선 기록</h3>
            <span>반영하면 근거 블로거에게 알려 드려요</span>
          </div>
          <ul className="rc-lines">
            {view.actions.map((action) => (
              <li key={action.id} className={action.status === "done" ? "rc-line" : "rc-line is-hot"}>
                <span className="rc-line-when">
                  {action.status === "done" ? <span className="rc-stamp">반영</span> : <b>계획</b>}
                </span>
                <span className="rc-line-main">
                  <strong>{action.item}</strong>
                  <span>
                    {action.status === "done" && action.done_at
                      ? `반영 완료 ${kstDate(action.done_at)} · 근거 블로거에게 알림을 보냈습니다`
                      : "아직 계획"}
                    {action.note ? ` · ${action.note}` : ""}
                  </span>
                </span>
                <span className="rc-line-side">
                  {action.status === "planned" &&
                    (noteFor === action.id ? (
                      <form
                        className="rc-inline-form"
                        onSubmit={(event) => {
                          event.preventDefault();
                          setNoteFor(null);
                          void run(() =>
                            v4Request(`/api/v1/owner/actions/${action.id}`, {
                              method: "PATCH",
                              body: JSON.stringify({ status: "done", note }),
                            }),
                          );
                        }}
                      >
                        <label className="rc-field">
                          어떻게 반영했나요 (선택, 300자)
                          <input value={note} maxLength={300} onChange={(event) => setNote(event.target.value)} />
                        </label>
                        <button type="submit" className="rc-btn is-blue is-small" disabled={busy}>
                          반영 완료로 기록
                        </button>
                      </form>
                    ) : (
                      <button
                        type="button"
                        className="rc-btn is-small"
                        disabled={busy}
                        onClick={() => {
                          setNote("");
                          setNoteFor(action.id);
                        }}
                      >
                        반영 완료
                      </button>
                    ))}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {error && (
        <p className="rc-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
