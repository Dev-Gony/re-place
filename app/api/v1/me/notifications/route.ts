import { queryDb } from "../../../../../lib/db";
import { currentOwnerId } from "../../../../../lib/workspace-api";
import { apiError, apiOk } from "../../../../../lib/v4-api";

export const dynamic = "force-dynamic";

export async function GET() {
  const me = await currentOwnerId();
  if (!me) return apiError("UNAUTHORIZED");
  const result = await queryDb(
    `select id, kind, title, body, link, read_at, created_at
       from notifications
      where auth_user_id = $1
      order by created_at desc
      limit 50`,
    [me],
  );
  return apiOk({ notifications: result.rows });
}
