import { randomBytes } from "node:crypto";

import { queryDb } from "../../../../../lib/db";
import { currentOwnerId } from "../../../../../lib/workspace-api";
import {
  MAX_CHECK_ATTEMPTS,
  MAX_PENDING_VERIFICATIONS,
  VERIFICATION_CODE_TTL_MS,
  generateVerificationCode,
  verificationBlogId,
} from "../../../../../lib/blogger-verification.mjs";
import {
  VERIFICATION_COLUMNS,
  isUniqueViolation,
  presentVerification,
  verificationError,
  verificationOk,
  type VerificationRow,
} from "../../../../../lib/blogger-verification-api";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  const owner = await currentOwnerId();
  if (!owner) return verificationError("UNAUTHORIZED");

  const [verifications, roles] = await Promise.all([
    queryDb<VerificationRow>(
      `select ${VERIFICATION_COLUMNS}
         from blogger_verifications
        where auth_user_id = $1
          and status in ('pending', 'verified')
        order by created_at desc
        limit 20`,
      [owner],
    ),
    queryDb<{ role: string }>(
      `select role from user_roles where auth_user_id = $1 order by role`,
      [owner],
    ),
  ]);

  return verificationOk({
    roles: roles.rows.map((row) => row.role),
    verifications: verifications.rows.map(presentVerification),
  });
}

export async function POST(request: Request) {
  const owner = await currentOwnerId();
  if (!owner) return verificationError("UNAUTHORIZED");

  const body = await request.json().catch(() => null);
  if (!body || typeof body.blog !== "string" || !body.blog.trim()) {
    return verificationError("INVALID_INPUT");
  }

  let blogId: string;
  try {
    blogId = verificationBlogId(body.blog);
  } catch {
    return verificationError("INVALID_BLOG");
  }

  const linked = await queryDb<{ auth_user_id: string }>(
    `select auth_user_id
       from blogger_verifications
      where blog_id = $1
        and status = 'verified'
      limit 1`,
    [blogId],
  );
  if (linked.rows[0] && linked.rows[0].auth_user_id !== owner) {
    return verificationError("BLOG_ALREADY_LINKED");
  }

  const existing = await queryDb<VerificationRow>(
    `select ${VERIFICATION_COLUMNS}
       from blogger_verifications
      where auth_user_id = $1
        and blog_id = $2
        and status in ('pending', 'verified')
      limit 1`,
    [owner, blogId],
  );
  const current = existing.rows[0];
  const expiresAt = new Date(Date.now() + VERIFICATION_CODE_TTL_MS).toISOString();

  if (current?.status === "verified") {
    return verificationOk({ verification: presentVerification(current) });
  }

  if (current) {
    const stillValid = new Date(current.code_expires_at).getTime() > Date.now();
    if (stillValid && current.attempt_count < MAX_CHECK_ATTEMPTS) {
      return verificationOk({ verification: presentVerification(current) });
    }
    const renewed = await queryDb<VerificationRow>(
      `update blogger_verifications
          set code = $3,
              code_expires_at = $4,
              attempt_count = 0,
              last_checked_at = null,
              updated_at = now()
        where auth_user_id = $1
          and id = $2
          and status = 'pending'
        returning ${VERIFICATION_COLUMNS}`,
      [owner, current.id, generateVerificationCode(randomBytes), expiresAt],
    );
    if (!renewed.rows[0]) return verificationError("NOT_PENDING");
    return verificationOk({ verification: presentVerification(renewed.rows[0]) });
  }

  const pending = await queryDb<{ count: number }>(
    `select count(*)::int as count
       from blogger_verifications
      where auth_user_id = $1
        and status = 'pending'
        and code_expires_at > now()`,
    [owner],
  );
  if (Number(pending.rows[0]?.count ?? 0) >= MAX_PENDING_VERIFICATIONS) {
    return verificationError("TOO_MANY_PENDING");
  }

  try {
    const created = await queryDb<VerificationRow>(
      `insert into blogger_verifications (auth_user_id, blog_id, code, code_expires_at)
       values ($1, $2, $3, $4)
       returning ${VERIFICATION_COLUMNS}`,
      [owner, blogId, generateVerificationCode(randomBytes), expiresAt],
    );
    return verificationOk({ verification: presentVerification(created.rows[0]) }, 201);
  } catch (error) {
    if (isUniqueViolation(error)) return verificationError("NOT_PENDING");
    throw error;
  }
}
