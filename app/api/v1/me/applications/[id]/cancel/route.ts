import { withDbTransaction } from "../../../../../../../lib/db";
import { currentOwnerId } from "../../../../../../../lib/workspace-api";
import { apiError, apiOk, routeId } from "../../../../../../../lib/v4-api";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(_request: Request, context: RouteContext) {
  const me = await currentOwnerId();
  if (!me) return apiError("UNAUTHORIZED");
  const id = routeId((await context.params).id);
  if (!id) return apiError("NOT_FOUND");

  const outcome = await withDbTransaction(async (client) => {
    const found = await client.query<{ status: string; campaign_id: number }>(
      `select status, campaign_id from applications
        where blogger_user_id = $1 and id = $2
        for update`,
      [me, id],
    );
    const row = found.rows[0];
    if (!row) return "NOT_FOUND" as const;
    if (!["applied", "selected"].includes(row.status)) return "CONFLICT" as const;

    await client.query(
      `update applications
          set status = 'canceled', canceled_at = now(), updated_at = now()
        where blogger_user_id = $1 and id = $2`,
      [me, id],
    );
    await client.query(
      `update user_campaign_records
          set status = 'cancelled', updated_at = now()
        where auth_user_id = $1 and store_campaign_id = $2`,
      [me, row.campaign_id],
    );
    return "OK" as const;
  });

  if (outcome !== "OK") return apiError(outcome);
  return apiOk({ applicationId: id, status: "canceled" });
}
