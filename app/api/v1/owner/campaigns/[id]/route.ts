import { queryDb } from "../../../../../../lib/db";
import { currentOwnerId } from "../../../../../../lib/workspace-api";
import { canChangeCampaignStatus } from "../../../../../../lib/store-campaigns.mjs";
import { apiError, apiOk, readJson, routeId } from "../../../../../../lib/v4-api";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  const owner = await currentOwnerId();
  if (!owner) return apiError("UNAUTHORIZED");
  const id = routeId((await context.params).id);
  if (!id) return apiError("NOT_FOUND");

  const body = await readJson(request);
  const next = typeof body?.status === "string" ? body.status : "";

  const current = await queryDb<{ status: string; apply_deadline: string }>(
    `select c.status, c.apply_deadline
       from store_campaigns c
       join stores s on s.id = c.store_id
      where s.owner_user_id = $1
        and c.id = $2`,
    [owner, id],
  );
  const row = current.rows[0];
  if (!row) return apiError("NOT_FOUND");
  if (!canChangeCampaignStatus(row.status, next)) return apiError("INVALID_INPUT", "status");
  if (next === "recruiting" && new Date(row.apply_deadline).getTime() <= Date.now()) {
    return apiError("NOT_OPEN");
  }

  const updated = await queryDb(
    `update store_campaigns c
        set status = $3, updated_at = now()
       from stores s
      where s.id = c.store_id
        and s.owner_user_id = $1
        and c.id = $2
        and c.status = $4
      returning c.id, c.status`,
    [owner, id, next, row.status],
  );
  if (!updated.rows[0]) return apiError("CONFLICT");
  return apiOk({ campaign: updated.rows[0] });
}
