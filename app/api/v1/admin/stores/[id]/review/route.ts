import { queryDb } from "../../../../../../../lib/db";
import { currentOwnerId } from "../../../../../../../lib/workspace-api";
import { apiError, apiOk, hasRole, readJson, routeId } from "../../../../../../../lib/v4-api";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  const me = await currentOwnerId();
  if (!me) return apiError("UNAUTHORIZED");
  if (!(await hasRole(me, "admin"))) return apiError("NOT_FOUND");
  const id = routeId((await context.params).id);
  if (!id) return apiError("NOT_FOUND");

  const body = await readJson(request);
  const decision = body?.decision;
  const note =
    typeof body?.note === "string" && body.note.trim() ? body.note.trim().slice(0, 200) : null;
  if (decision !== "approve" && decision !== "reject") {
    return apiError("INVALID_INPUT", "decision");
  }

  const updated = await queryDb(
    decision === "approve"
      ? `update stores
            set approved_at = now(), approved_by = $2, rejected_at = null,
                review_note = $3, updated_at = now()
          where id = $1
          returning id, approved_at, rejected_at`
      : `update stores
            set rejected_at = now(), approved_at = null, approved_by = $2,
                review_note = $3, updated_at = now()
          where id = $1
          returning id, approved_at, rejected_at`,
    [id, me, note],
  );
  if (!updated.rows[0]) return apiError("NOT_FOUND");
  return apiOk({ store: updated.rows[0] });
}
