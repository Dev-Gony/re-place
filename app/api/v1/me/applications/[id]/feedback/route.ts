import { withDbTransaction } from "../../../../../../../lib/db";
import { currentOwnerId } from "../../../../../../../lib/workspace-api";
import { InputError } from "../../../../../../../lib/store-campaigns.mjs";
import {
  WORK_OPEN_STATUSES,
  statusAfterSubmission,
  validateFeedbackInput,
} from "../../../../../../../lib/private-feedback.mjs";
import { apiError, apiOk, readJson, routeId } from "../../../../../../../lib/v4-api";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

type Row = {
  status: string;
  campaign_id: number;
  feedback_questions: unknown;
  has_post: boolean;
  has_feedback: boolean;
};

// Feedback text is private: it is stored and returned to the store owner only,
// and never written to logs or error messages.
export async function POST(request: Request, context: RouteContext) {
  const me = await currentOwnerId();
  if (!me) return apiError("UNAUTHORIZED");
  const id = routeId((await context.params).id);
  if (!id) return apiError("NOT_FOUND");
  const body = await readJson(request);

  const outcome = await withDbTransaction(async (client) => {
    const found = await client.query<Row>(
      `select a.status, a.campaign_id, c.feedback_questions,
              exists (select 1 from published_posts p where p.application_id = a.id) as has_post,
              exists (select 1 from private_feedback f where f.application_id = a.id) as has_feedback
         from applications a
         join store_campaigns c on c.id = a.campaign_id
        where a.blogger_user_id = $1 and a.id = $2
        for update of a`,
      [me, id],
    );
    const row = found.rows[0];
    if (!row) return { error: "NOT_FOUND" as const };
    if (!WORK_OPEN_STATUSES.includes(row.status) || row.has_feedback) {
      return { error: "CONFLICT" as const };
    }

    const questions = Array.isArray(row.feedback_questions)
      ? row.feedback_questions.filter((item): item is string => typeof item === "string")
      : [];
    let feedback: ReturnType<typeof validateFeedbackInput>;
    try {
      feedback = validateFeedbackInput(body, questions);
    } catch (error) {
      if (error instanceof InputError) return { error: "INVALID_INPUT" as const, field: error.field };
      throw error;
    }

    await client.query(
      `insert into private_feedback (application_id, ratings, answers, keep_text, improve_text)
       values ($1, $2::jsonb, $3::jsonb, $4, $5)`,
      [
        id,
        JSON.stringify(feedback.ratings),
        JSON.stringify(feedback.answers),
        feedback.keepText,
        feedback.improveText,
      ],
    );
    const status = statusAfterSubmission({
      hasPost: row.has_post,
      hasFeedback: true,
      current: row.status,
    });
    if (status !== row.status) {
      await client.query(
        `update applications set status = $3, updated_at = now()
          where blogger_user_id = $1 and id = $2`,
        [me, id, status],
      );
    }
    if (status === "completed") {
      await client.query(
        `update user_campaign_records set status = 'completed', updated_at = now()
          where auth_user_id = $1 and store_campaign_id = $2`,
        [me, row.campaign_id],
      );
    }
    return { error: null, status };
  });

  if (outcome.error) return apiError(outcome.error, "field" in outcome ? outcome.field : undefined);
  return apiOk({ applicationId: id, status: outcome.status, feedbackSubmitted: true }, 201);
}
