import { queryDb } from "../../../../../../../lib/db";
import { currentOwnerId } from "../../../../../../../lib/workspace-api";
import { apiError, apiOk, routeId } from "../../../../../../../lib/v4-api";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(_request: Request, context: RouteContext) {
  const me = await currentOwnerId();
  if (!me) return apiError("UNAUTHORIZED");
  const id = routeId((await context.params).id);
  if (!id) return apiError("NOT_FOUND");
  const result = await queryDb(
    `update notifications set read_at = coalesce(read_at, now())
      where auth_user_id = $1 and id = $2
      returning id`,
    [me, id],
  );
  if (!result.rows[0]) return apiError("NOT_FOUND");
  return apiOk({ notificationId: id, read: true });
}
