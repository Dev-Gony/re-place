import { queryDb } from "../../../../../lib/db";
import { currentOwnerId } from "../../../../../lib/workspace-api";
import {
  InputError,
  isOpenForApplications,
  validateApplicationMessage,
} from "../../../../../lib/store-campaigns.mjs";
import {
  apiError,
  apiOk,
  isUniqueViolation,
  readJson,
} from "../../../../../lib/v4-api";

export const dynamic = "force-dynamic";

export async function GET() {
  const me = await currentOwnerId();
  if (!me) return apiError("UNAUTHORIZED");
  const result = await queryDb(
    `select a.id, a.campaign_id, a.blog_id, a.status, a.created_at, a.selected_at,
            c.title, c.offer, c.visit_from::text as visit_from,
            c.visit_to::text as visit_to, c.status as campaign_status,
            s.name as store_name, s.region,
            p.post_url, (f.id is not null) as feedback_submitted
       from applications a
       join store_campaigns c on c.id = a.campaign_id
       join stores s on s.id = c.store_id
       left join published_posts p on p.application_id = a.id
       left join private_feedback f on f.application_id = a.id
      where a.blogger_user_id = $1
      order by a.created_at desc`,
    [me],
  );
  return apiOk({ applications: result.rows });
}

type CampaignRow = {
  id: number;
  status: string;
  apply_deadline: string;
  store_approved: boolean;
  owner_user_id: string;
};

export async function POST(request: Request) {
  const me = await currentOwnerId();
  if (!me) return apiError("UNAUTHORIZED");

  const body = await readJson(request);
  const campaignId = Number(body?.campaignId);
  const blogId = typeof body?.blogId === "string" ? body.blogId.trim().toLowerCase() : "";
  if (!Number.isInteger(campaignId) || campaignId <= 0 || !blogId) {
    return apiError("INVALID_INPUT");
  }
  let message: string | null;
  try {
    message = validateApplicationMessage(body?.message);
  } catch (error) {
    if (error instanceof InputError) return apiError("INVALID_INPUT", error.field);
    throw error;
  }

  const campaign = await queryDb<CampaignRow>(
    `select c.id, c.status, c.apply_deadline,
            (s.approved_at is not null) as store_approved,
            s.owner_user_id
       from store_campaigns c
       join stores s on s.id = c.store_id
      where c.id = $1`,
    [campaignId],
  );
  const row = campaign.rows[0];
  if (!row || !row.store_approved) return apiError("NOT_FOUND");
  if (!isOpenForApplications(row, new Date())) return apiError("NOT_OPEN");
  if (row.owner_user_id === me) return apiError("FORBIDDEN");

  // The blog must be verified by this account (RPL-067).
  const verified = await queryDb(
    `select 1 from blogger_verifications
      where auth_user_id = $1 and blog_id = $2 and status = 'verified'`,
    [me, blogId],
  );
  if (!verified.rows[0]) return apiError("BLOGGER_NOT_VERIFIED");

  try {
    const created = await queryDb(
      `insert into applications (campaign_id, blogger_user_id, blog_id, message)
       values ($1, $2, $3, $4)
       on conflict (campaign_id, blogger_user_id) do update
         set status = 'applied', blog_id = excluded.blog_id, message = excluded.message,
             canceled_at = null, updated_at = now()
         where applications.status = 'canceled'
       returning id, campaign_id, blog_id, status, created_at`,
      [campaignId, me, blogId, message],
    );
    if (!created.rows[0]) return apiError("CONFLICT");
    return apiOk({ application: created.rows[0] }, 201);
  } catch (error) {
    if (isUniqueViolation(error)) return apiError("CONFLICT");
    throw error;
  }
}
