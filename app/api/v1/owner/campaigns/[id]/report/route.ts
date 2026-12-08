import { queryDb } from "../../../../../../../lib/db";
import { currentOwnerId } from "../../../../../../../lib/workspace-api";
import {
  MAX_REPORTS_PER_CAMPAIGN,
  ReportError,
  generateReport,
} from "../../../../../../../lib/feedback-report.mjs";
import { resolveReportProvider } from "../../../../../../../lib/report-provider.mjs";
import { apiError, apiOk, routeId } from "../../../../../../../lib/v4-api";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

async function ownedCampaign(owner: string, id: number) {
  const result = await queryDb<{ id: number; status: string }>(
    `select c.id, c.status
       from store_campaigns c
       join stores s on s.id = c.store_id
      where s.owner_user_id = $1
        and c.id = $2`,
    [owner, id],
  );
  return result.rows[0] ?? null;
}

export async function GET(_request: Request, context: RouteContext) {
  const owner = await currentOwnerId();
  if (!owner) return apiError("UNAUTHORIZED");
  const id = routeId((await context.params).id);
  if (!id) return apiError("NOT_FOUND");
  if (!(await ownedCampaign(owner, id))) return apiError("NOT_FOUND");

  const reports = await queryDb<{ id: number }>(
    `select id, summary, source_feedback_ids, model, prompt_version, dropped_items, created_at
       from feedback_reports
      where campaign_id = $1
      order by created_at desc`,
    [id],
  );
  const latest = reports.rows[0] ?? null;
  const actions = latest
    ? await queryDb(
        `select id, item, source_feedback_ids, status, note, done_at, created_at
           from improvement_actions
          where report_id = $1
          order by created_at asc`,
        [latest.id],
      )
    : { rows: [] };

  return apiOk({
    report: latest,
    actions: actions.rows,
    generated: reports.rows.length,
    limit: MAX_REPORTS_PER_CAMPAIGN,
    configured: resolveReportProvider() !== null,
  });
}

type FeedbackRow = { id: number; keep_text: string; improve_text: string; answers: unknown };

export async function POST(_request: Request, context: RouteContext) {
  const owner = await currentOwnerId();
  if (!owner) return apiError("UNAUTHORIZED");
  const id = routeId((await context.params).id);
  if (!id) return apiError("NOT_FOUND");
  const campaign = await ownedCampaign(owner, id);
  if (!campaign) return apiError("NOT_FOUND");

  // One report at close: only closed or completed campaigns, with a hard cap.
  if (!["closed", "completed"].includes(campaign.status)) return apiError("NOT_CLOSED");
  const provider = resolveReportProvider();
  if (!provider) return apiError("NOT_CONFIGURED");

  const count = await queryDb<{ count: number }>(
    `select count(*)::int as count from feedback_reports where campaign_id = $1`,
    [id],
  );
  if ((count.rows[0]?.count ?? 0) >= MAX_REPORTS_PER_CAMPAIGN) return apiError("LIMIT_REACHED");

  // Only feedback already released to the owner (post URL submitted).
  const feedback = await queryDb<FeedbackRow>(
    `select f.id, f.keep_text, f.improve_text, f.answers
       from private_feedback f
       join applications a on a.id = f.application_id
       join published_posts p on p.application_id = a.id
      where a.campaign_id = $1
      order by f.id asc`,
    [id],
  );
  if (feedback.rows.length === 0) return apiError("NO_FEEDBACK");

  let report: Awaited<ReturnType<typeof generateReport>>;
  try {
    report = await generateReport(feedback.rows, provider);
  } catch (error) {
    if (error instanceof ReportError) {
      return apiError(error.code === "NOT_CONFIGURED" ? "NOT_CONFIGURED" : "REPORT_FAILED");
    }
    return apiError("UPSTREAM_UNAVAILABLE");
  }

  const created = await queryDb(
    `insert into feedback_reports
       (campaign_id, summary, source_feedback_ids, model, prompt_version, dropped_items)
     values ($1, $2::jsonb, $3::bigint[], $4, $5, $6)
     returning id, summary, source_feedback_ids, model, prompt_version, dropped_items, created_at`,
    [
      id,
      JSON.stringify({ items: report.items, aliases: report.aliases }),
      report.sourceFeedbackIds,
      report.model,
      report.promptVersion,
      report.droppedCount,
    ],
  );
  return apiOk({ report: created.rows[0] }, 201);
}
