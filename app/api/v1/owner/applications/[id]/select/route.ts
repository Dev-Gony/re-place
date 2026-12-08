import { withDbTransaction } from "../../../../../../../lib/db";
import { currentOwnerId } from "../../../../../../../lib/workspace-api";
import { SERVICE_NAME } from "../../../../../../../lib/site-config";
import { SLOT_HOLDING_STATUSES } from "../../../../../../../lib/store-campaigns.mjs";
import { apiError, apiOk, routeId } from "../../../../../../../lib/v4-api";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

type Target = {
  application_id: number;
  application_status: string;
  blogger_user_id: string;
  campaign_id: number;
  campaign_status: string;
  slots: number;
  title: string;
  offer: string;
  visit_to: string;
  store_name: string;
  region: string;
};

export async function POST(_request: Request, context: RouteContext) {
  const owner = await currentOwnerId();
  if (!owner) return apiError("UNAUTHORIZED");
  const id = routeId((await context.params).id);
  if (!id) return apiError("NOT_FOUND");

  const outcome = await withDbTransaction(async (client) => {
    // Lock the campaign row so two selections cannot exceed the slot count.
    const found = await client.query<Target>(
      `select a.id as application_id, a.status as application_status,
              a.blogger_user_id, c.id as campaign_id, c.status as campaign_status,
              c.slots, c.title, c.offer, c.visit_to::text as visit_to,
              s.name as store_name, s.region
         from applications a
         join store_campaigns c on c.id = a.campaign_id
         join stores s on s.id = c.store_id
        where a.id = $2
          and s.owner_user_id = $1
        for update of c, a`,
      [owner, id],
    );
    const target = found.rows[0];
    if (!target) return { error: "NOT_FOUND" as const };
    if (target.application_status !== "applied") return { error: "CONFLICT" as const };
    if (!["recruiting", "closed"].includes(target.campaign_status)) {
      return { error: "NOT_OPEN" as const };
    }

    const held = await client.query<{ count: number }>(
      `select count(*)::int as count
         from applications
        where campaign_id = $1
          and status = any($2::text[])`,
      [target.campaign_id, SLOT_HOLDING_STATUSES],
    );
    if (Number(held.rows[0]?.count ?? 0) >= target.slots) return { error: "SLOTS_FULL" as const };

    await client.query(
      `update applications
          set status = 'selected', selected_at = now(), updated_at = now()
        where id = $1`,
      [target.application_id],
    );

    // V2 link: the selected campaign shows up in the blogger's own workspace.
    await client.query(
      `insert into user_campaign_records (
          auth_user_id, source_type, status, title, platform, link, reward,
          region, deadline_at, store_campaign_id
        )
        values ($1, 'manual', 'selected', $2, $3, $4, $5, $6,
                ($7::date + time '23:59:59') at time zone 'Asia/Seoul', $8)
        on conflict (auth_user_id, store_campaign_id) where store_campaign_id is not null
        do update set status = 'selected', updated_at = now()`,
      [
        target.blogger_user_id,
        `[${target.store_name}] ${target.title}`.slice(0, 200),
        SERVICE_NAME,
        `/campaigns/${target.campaign_id}`,
        target.offer,
        target.region,
        target.visit_to,
        target.campaign_id,
      ],
    );
    return { error: null };
  });

  if (outcome.error) return apiError(outcome.error);
  return apiOk({ applicationId: id, status: "selected" });
}
