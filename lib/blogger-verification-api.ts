import { privateHeaders } from "./private-data";

export type VerificationErrorCode =
  | "UNAUTHORIZED"
  | "INVALID_INPUT"
  | "INVALID_BLOG"
  | "NOT_FOUND"
  | "NOT_PENDING"
  | "BLOG_ALREADY_LINKED"
  | "TOO_MANY_PENDING"
  | "CODE_EXPIRED"
  | "TOO_MANY_ATTEMPTS"
  | "CHECK_TOO_SOON"
  | "RSS_UNAVAILABLE";

const STATUS: Record<VerificationErrorCode, number> = {
  UNAUTHORIZED: 401,
  INVALID_INPUT: 400,
  INVALID_BLOG: 400,
  NOT_FOUND: 404,
  NOT_PENDING: 409,
  BLOG_ALREADY_LINKED: 409,
  TOO_MANY_PENDING: 429,
  CODE_EXPIRED: 409,
  TOO_MANY_ATTEMPTS: 429,
  CHECK_TOO_SOON: 429,
  RSS_UNAVAILABLE: 502,
};

const MESSAGE: Record<VerificationErrorCode, string> = {
  UNAUTHORIZED: "로그인이 필요합니다.",
  INVALID_INPUT: "요청 형식이 올바르지 않습니다.",
  INVALID_BLOG: "네이버 블로그 주소나 아이디를 확인해 주세요.",
  NOT_FOUND: "인증 요청을 찾을 수 없습니다.",
  NOT_PENDING: "확인할 수 있는 인증 요청이 아닙니다.",
  BLOG_ALREADY_LINKED: "이미 다른 계정에 연결된 블로그입니다.",
  TOO_MANY_PENDING: "진행 중인 인증이 너무 많습니다. 기존 인증을 먼저 마쳐 주세요.",
  CODE_EXPIRED: "인증 코드가 만료되었습니다. 코드를 다시 받아 주세요.",
  TOO_MANY_ATTEMPTS: "확인 횟수를 모두 썼습니다. 코드를 다시 받아 주세요.",
  CHECK_TOO_SOON: "잠시 후 다시 확인해 주세요.",
  RSS_UNAVAILABLE: "블로그 RSS를 읽지 못했습니다. RSS 공개 설정을 확인해 주세요.",
};

export function verificationError(code: VerificationErrorCode) {
  return Response.json(
    { error: { code, message: MESSAGE[code] } },
    { status: STATUS[code], headers: privateHeaders() },
  );
}

export function verificationOk<T>(data: T, status = 200) {
  return Response.json({ data }, { status, headers: privateHeaders() });
}

export function isUniqueViolation(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    (error as { code?: unknown }).code === "23505"
  );
}

export type VerificationRow = {
  id: number | string;
  blog_id: string;
  code: string;
  status: "pending" | "verified" | "revoked";
  attempt_count: number;
  last_checked_at: string | Date | null;
  code_expires_at: string | Date;
  verified_at: string | Date | null;
  verified_post_url: string | null;
  created_at: string | Date;
};

export const VERIFICATION_COLUMNS = `id, blog_id, code, status, attempt_count, last_checked_at,
  code_expires_at, verified_at, verified_post_url, created_at`;

/** Public shape for the owner. The code is only returned while it is usable. */
export function presentVerification(row: VerificationRow) {
  return {
    id: Number(row.id),
    blogId: row.blog_id,
    blogUrl: `https://blog.naver.com/${row.blog_id}`,
    status: row.status,
    code: row.status === "pending" ? row.code : null,
    codeExpiresAt: row.code_expires_at,
    attemptCount: row.attempt_count,
    verifiedAt: row.verified_at,
    verifiedPostUrl: row.verified_post_url,
  };
}
