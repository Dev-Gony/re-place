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

  if (!view) return <p className="v4-campaign-meta">{error ?? "리포트를 불러오는 중입니다."}</p>;

  const closed = ["closed", "completed"].includes(campaignStatus);
  const remaining = view.limit - view.generated;
  const aliases = view.report?.summary.aliases ?? {};
  const who = (ids: Array<number | string>) => ids.map((id) => aliases[String(id)] ?? `피드백 ${id}`).join(", ");
  const planned = new Set(view.actions.map((action) => action.item));

  return (
    <section className="v4-report" aria-label="피드백 리포트">
      <h3>피드백 리포트</h3>
      {!view.configured ? (
        <p className="v4-campaign-meta">리포트 자동 정리는 준비 중입니다. 위의 피드백 원문과 평균 점수로 먼저 확인해 주세요.</p>
      ) : !closed ? (
        <p className="v4-campaign-meta">모집을 마감하면 리포트를 만들 수 있습니다 (체험단당 {view.limit}회).</p>
      ) : (
        <div className="v4-actions">
          <button
            type="button"
            className="verification-button"
            disabled={busy || remaining <= 0}
            onClick={() => run(() => v4Request(`/api/v1/owner/campaigns/${campaignId}/report`, { method: "POST" }))}
          >
            {view.report ? "리포트 다시 만들기" : "리포트 만들기"}
          </button>
          <span className="v4-campaign-meta">남은 횟수 {Math.max(remaining, 0)}회</span>
        </div>
      )}

      {view.report && (
        <>
          <p className="v4-campaign-meta">
            {kstDate(view.report.created_at)} 생성 · 모든 문장에 근거 피드백 표시 · 블로거는 익명으로 표시
          </p>
          <ul className="v4-table">
            {view.report.summary.items.map((item) => (
              <li key={`${item.kind}-${item.text}`}>
                <span className="verification-badge">{item.kind === "keep" ? "유지할 점" : "개선할 점"}</span>
                <p>{item.text}</p>
                <span className="v4-campaign-meta">근거: {who(item.sourceIds)}</span>
                {item.kind === "improve" && !planned.has(item.text) && (
                  <button
                    type="button"
                    className="verification-button v4-button-secondary"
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
              </li>
            ))}
          </ul>
        </>
      )}

      {view.actions.length > 0 && (
        <>
          <h3>개선 기록</h3>
          <ul className="v4-table">
            {view.actions.map((action) => (
              <li key={action.id}>
                <p>{action.item}</p>
                <span className="v4-campaign-meta">
                  {action.status === "done" && action.done_at
                    ? `반영 완료 ${kstDate(action.done_at)} · 근거 블로거에게 알림을 보냈습니다`
                    : "계획"}
                  {action.note ? ` · ${action.note}` : ""}
                </span>
                {action.status === "planned" && (
                  <button
                    type="button"
                    className="verification-button v4-button-secondary"
                    disabled={busy}
                    onClick={() => {
                      const note = window.prompt("어떻게 반영했는지 짧게 남겨 주세요 (선택, 300자)") ?? "";
                      void run(() =>
                        v4Request(`/api/v1/owner/actions/${action.id}`, {
                          method: "PATCH",
                          body: JSON.stringify({ status: "done", note }),
                        }),
                      );
                    }}
                  >
                    반영 완료
                  </button>
                )}
              </li>
            ))}
          </ul>
        </>
      )}

      {error && (
        <p className="verification-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
