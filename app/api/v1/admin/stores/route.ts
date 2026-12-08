import { queryDb } from "../../../../../lib/db";
import { currentOwnerId } from "../../../../../lib/workspace-api";
import { apiError, apiOk, hasRole } from "../../../../../lib/v4-api";

export const dynamic = "force-dynamic";

export async function GET() {
  const me = await currentOwnerId();
  if (!me) return apiError("UNAUTHORIZED");
  // Non-admins do not learn that this endpoint exists.
  if (!(await hasRole(me, "admin"))) return apiError("NOT_FOUND");

  const result = await queryDb(
    `select id, name, region, category, kakao_place_url, approved_at, rejected_at,
            review_note, created_at
       from stores
      order by (approved_at is null and rejected_at is null) desc, created_at desc
      limit 100`,
  );
  return apiOk({ stores: result.rows });
}
