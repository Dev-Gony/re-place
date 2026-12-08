import { queryDb, withDbTransaction } from "../../../../../../../lib/db";
import { currentOwnerId, positiveId } from "../../../../../../../lib/workspace-api";
import { fetchNaverBlogRssXml } from "../../../../../../../lib/naver-blog-rss.mjs";
import {
  findVerificationCode,
  snapshotFromRss,
  verificationCheckBlock,
} from "../../../../../../../lib/blogger-verification.mjs";
import {
  VERIFICATION_COLUMNS,
  isUniqueViolation,
  presentVerification,
  verificationError,
  verificationOk,
  type VerificationRow,
} from "../../../../../../../lib/blogger-verification-api";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(_request: Request, context: RouteContext) {
  const owner = await currentOwnerId();
  if (!owner) return verificationError("UNAUTHORIZED");

  const { id: rawId } = await context.params;
  const id = positiveId(rawId);
  if (!id) return verificationError("NOT_FOUND");

  // Ownership comes from the session only; another account's row is a 404.
  const found = await queryDb<VerificationRow>(
    `select ${VERIFICATION_COLUMNS}
       from blogger_verifications
      where auth_user_id = $1
        and id = $2`,
    [owner, id],
  );
  const row = found.rows[0];
  if (!row) return verificationError("NOT_FOUND");
  if (row.status === "verified") {
    return verificationOk({ verified: true, verification: presentVerification(row) });
  }

  const blocked = verificationCheckBlock(row, new Date());
  if (blocked) return verificationError(blocked);

  // Count the attempt before the external read so failures also use up attempts.
  const counted = await queryDb<VerificationRow>(
    `update blogger_verifications
        set attempt_count = attempt_count + 1,
            last_checked_at = now(),
            updated_at = now()
      where auth_user_id = $1
        and id = $2
        and status = 'pending'
      returning ${VERIFICATION_COLUMNS}`,
    [owner, id],
  );
  const pending = counted.rows[0];
  if (!pending) return verificationError("NOT_PENDING");

  let xml: string;
  try {
    ({ xml } = await fetchNaverBlogRssXml(pending.blog_id));
  } catch {
    return verificationError("RSS_UNAVAILABLE");
  }

  const match = findVerificationCode(xml, pending.code);
  if (!match.found) {
    return verificationOk({
      verified: false,
      reason: "CODE_NOT_FOUND",
      verification: presentVerification(pending),
    });
  }

  const snapshot = snapshotFromRss(pending.blog_id, xml, new Date());

  try {
    const verified = await withDbTransaction(async (client) => {
      const updated = await client.query<VerificationRow>(
        `update blogger_verifications
            set status = 'verified',
                verified_at = now(),
                verified_post_url = $3,
                updated_at = now()
          where auth_user_id = $1
            and id = $2
            and status = 'pending'
          returning ${VERIFICATION_COLUMNS}`,
        [owner, id, match.postLink],
      );
      if (!updated.rows[0]) return null;

      await client.query(
        `insert into user_roles (auth_user_id, role)
         values ($1, 'blogger')
         on conflict (auth_user_id, role) do nothing`,
        [owner],
      );

      if (snapshot) {
        await client.query(
          `insert into blog_snapshots (blog_id, score, coverage, signals, observed_at)
           values ($1, $2, $3, $4::jsonb, $5)`,
          [
            pending.blog_id,
            snapshot.score,
            snapshot.coverage,
            JSON.stringify(snapshot.signals),
            snapshot.observedAt,
          ],
        );
      }
      return updated.rows[0];
    });

    if (!verified) return verificationError("NOT_PENDING");
    return verificationOk({ verified: true, verification: presentVerification(verified) });
  } catch (error) {
    // Another account verified the same blog first.
    if (isUniqueViolation(error)) return verificationError("BLOG_ALREADY_LINKED");
    throw error;
  }
}
