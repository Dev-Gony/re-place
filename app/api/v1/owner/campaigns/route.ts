import { queryDb } from "../../../../../lib/db";
import { currentOwnerId } from "../../../../../lib/workspace-api";
import { InputError, validateCampaignInput } from "../../../../../lib/store-campaigns.mjs";
import { apiError, apiOk, readJson } from "../../../../../lib/v4-api";

export const dynamic = "force-dynamic";

export async function GET() {
  const owner = await currentOwnerId();
  if (!owner) return apiError("UNAUTHORIZED");
  const result = await queryDb(
    `select c.id, c.store_id, s.name as store_name, c.title, c.offer, c.slots,
            c.visit_from::text as visit_from, c.visit_to::text as visit_to,
            c.apply_deadline, c.status, c.created_at,
            count(a.id) filter (where a.status <> 'canceled')::int as application_count,
            count(a.id) filter (
              where a.status in ('selected', 'visited', 'posted', 'completed')
            )::int as selected_count
       from store_campaigns c
       join stores s on s.id = c.store_id
       left join applications a on a.campaign_id = c.id
      where s.owner_user_id = $1
      group by c.id, s.name
      order by c.created_at desc`,
    [owner],
  );
  return apiOk({ campaigns: result.rows });
}

export async function POST(request: Request) {
  const owner = await currentOwnerId();
  if (!owner) return apiError("UNAUTHORIZED");

  let input;
  try {
    input = validateCampaignInput(await readJson(request), new Date());
  } catch (error) {
    if (error instanceof InputError) return apiError("INVALID_INPUT", error.field);
    throw error;
  }
  if (!Number.isInteger(input.storeId) || input.storeId <= 0) {
    return apiError("INVALID_INPUT", "store_id");
  }

  // Another owner's store is a 404, never a 403.
  const store = await queryDb<{ id: number; approved_at: string | null }>(
    `select id, approved_at from stores where owner_user_id = $1 and id = $2`,
    [owner, input.storeId],
  );
  if (!store.rows[0]) return apiError("NOT_FOUND");
  if (!store.rows[0].approved_at) return apiError("STORE_NOT_APPROVED");

  const created = await queryDb(
    `insert into store_campaigns (
        store_id, title, offer, slots, visit_from, visit_to, apply_deadline,
        post_rules, feedback_questions
      )
      values ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9::jsonb)
      returning id, store_id, title, status, created_at`,
    [
      input.storeId,
      input.title,
      input.offer,
      input.slots,
      input.visitFrom,
      input.visitTo,
      input.applyDeadline,
      JSON.stringify(input.postRules),
      JSON.stringify(input.feedbackQuestions),
    ],
  );
  return apiOk({ campaign: created.rows[0] }, 201);
}
