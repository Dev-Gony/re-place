import { analyzeBlog, normalizeNaverBlogIdentity } from "./blog-analysis-score.mjs";
import { buildRssSignals, parseNaverBlogRss } from "./naver-blog-rss.mjs";

// RPL-067 blogger verification by RSS code. See docs/specs/RPL-067-blogger-verification.md.

export const VERIFICATION_CODE_PREFIX = "RP-";
export const VERIFICATION_CODE_LENGTH = 6;
// No 0/O, 1/I/L so the code survives being retyped into a post.
export const VERIFICATION_CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
export const VERIFICATION_CODE_TTL_MS = 24 * 60 * 60 * 1000;
export const MAX_CHECK_ATTEMPTS = 10;
export const MIN_CHECK_INTERVAL_MS = 30 * 1000;
export const MAX_PENDING_VERIFICATIONS = 3;

/** Normalized, lowercase blog id so one blog maps to one account regardless of case. */
export function verificationBlogId(input) {
  return normalizeNaverBlogIdentity(input).blogId.toLowerCase();
}

export function generateVerificationCode(randomBytes) {
  const bytes = randomBytes(VERIFICATION_CODE_LENGTH);
  let code = "";
  for (let index = 0; index < VERIFICATION_CODE_LENGTH; index += 1) {
    code += VERIFICATION_CODE_ALPHABET[bytes[index] % VERIFICATION_CODE_ALPHABET.length];
  }
  return `${VERIFICATION_CODE_PREFIX}${code}`;
}

export function isVerificationCode(value) {
  return (
    typeof value === "string" &&
    new RegExp(`^RP-[${VERIFICATION_CODE_ALPHABET}]{${VERIFICATION_CODE_LENGTH}}$`).test(value)
  );
}

function decodeEntities(value) {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&");
}

function tagText(block, tag) {
  const match = block.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, "i"));
  if (!match) return "";
  return decodeEntities(match[1]).replace(/<[^>]*>/g, " ");
}

/**
 * Look for the code in RSS item titles and descriptions only (the blog's own posts).
 * Channel-level fields are ignored. Matching is case-insensitive and ignores spaces
 * inside the code, which editors sometimes insert.
 */
export function findVerificationCode(xml, code) {
  if (typeof xml !== "string" || !isVerificationCode(code)) {
    return { found: false, postLink: null };
  }
  const needle = code.replace(/\s+/g, "").toUpperCase();
  const items = [...xml.matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi)];
  for (const item of items) {
    const block = item[1];
    const haystack = `${tagText(block, "title")} ${tagText(block, "description")}`
      .replace(/\s+/g, "")
      .toUpperCase();
    if (haystack.includes(needle)) {
      const link = tagText(block, "link").trim();
      return { found: true, postLink: link || null };
    }
  }
  return { found: false, postLink: null };
}

/**
 * Decide whether a pending verification may be checked now.
 * Returns null when allowed, otherwise an error code.
 */
export function verificationCheckBlock(row, now = new Date()) {
  if (!row) return "NOT_FOUND";
  if (row.status !== "pending") return "NOT_PENDING";
  if (new Date(row.code_expires_at).getTime() <= now.getTime()) return "CODE_EXPIRED";
  if (Number(row.attempt_count) >= MAX_CHECK_ATTEMPTS) return "TOO_MANY_ATTEMPTS";
  if (
    row.last_checked_at &&
    now.getTime() - new Date(row.last_checked_at).getTime() < MIN_CHECK_INTERVAL_MS
  ) {
    return "CHECK_TOO_SOON";
  }
  return null;
}

/** Applicant profile snapshot from the same RSS response (no extra requests). */
export function snapshotFromRss(blogId, xml, observedAt = new Date()) {
  try {
    const built = buildRssSignals(parseNaverBlogRss(xml), observedAt);
    const analysis = analyzeBlog(blogId, built.signals);
    return {
      score: analysis.score,
      coverage: analysis.coverage,
      signals: built.signals,
      observedAt: observedAt.toISOString(),
    };
  } catch {
    return null;
  }
}
