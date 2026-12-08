import { queryDb } from "./db";
import { privateHeaders } from "./private-data";

export type V4ErrorCode =
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "INVALID_INPUT"
  | "NOT_FOUND"
  | "CONFLICT"
  | "STORE_NOT_APPROVED"
  | "BLOGGER_NOT_VERIFIED"
  | "NOT_OPEN"
  | "SLOTS_FULL"
  | "NOT_CONFIGURED"
  | "UPSTREAM_UNAVAILABLE"
  | "NOT_CLOSED"
  | "LIMIT_REACHED"
  | "NO_FEEDBACK"
  | "REPORT_FAILED";

const STATUS: Record<V4ErrorCode, number> = {
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  INVALID_INPUT: 400,
  NOT_FOUND: 404,
  CONFLICT: 409,
  STORE_NOT_APPROVED: 409,
  BLOGGER_NOT_VERIFIED: 403,
  NOT_OPEN: 409,
  SLOTS_FULL: 409,
  NOT_CONFIGURED: 503,
  UPSTREAM_UNAVAILABLE: 502,
  NOT_CLOSED: 409,
  LIMIT_REACHED: 429,
  NO_FEEDBACK: 409,
  REPORT_FAILED: 502,
};

const MESSAGE: Record<V4ErrorCode, string> = {
  UNAUTHORIZED: "로그인이 필요합니다.",
  FORBIDDEN: "권한이 없습니다.",
  INVALID_INPUT: "입력값을 확인해 주세요.",
  NOT_FOUND: "찾을 수 없습니다.",
  CONFLICT: "이미 처리된 요청입니다.",
  STORE_NOT_APPROVED: "가게 승인이 끝난 뒤 체험단을 열 수 있습니다.",
  BLOGGER_NOT_VERIFIED: "블로그 인증을 먼저 마쳐 주세요.",
  NOT_OPEN: "모집 중인 체험단이 아닙니다.",
  SLOTS_FULL: "모집 인원이 모두 찼습니다.",
  NOT_CONFIGURED: "아직 사용할 수 없는 기능입니다.",
  UPSTREAM_UNAVAILABLE: "외부 서비스에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.",
  NOT_CLOSED: "모집을 마감한 뒤에 리포트를 만들 수 있습니다.",
  LIMIT_REACHED: "이 체험단의 리포트 생성 횟수를 모두 썼습니다.",
  NO_FEEDBACK: "열람할 수 있는 피드백이 아직 없습니다.",
  REPORT_FAILED: "리포트를 만들지 못했습니다. 잠시 후 다시 시도해 주세요.",
};

export function apiError(code: V4ErrorCode, detail?: string) {
  return Response.json(
    { error: { code, message: MESSAGE[code], ...(detail ? { field: detail } : {}) } },
    { status: STATUS[code], headers: privateHeaders() },
  );
}

export function apiOk<T>(data: T, status = 200) {
  return Response.json({ data }, { status, headers: privateHeaders() });
}

export async function readJson(request: Request): Promise<Record<string, unknown> | null> {
  const body = await request.json().catch(() => null);
  return body && typeof body === "object" && !Array.isArray(body)
    ? (body as Record<string, unknown>)
    : null;
}

export async function hasRole(authUserId: string, role: "blogger" | "owner" | "admin") {
  const result = await queryDb<{ ok: number }>(
    `select 1 as ok from user_roles where auth_user_id = $1 and role = $2`,
    [authUserId, role],
  );
  return result.rows.length > 0;
}

export function isUniqueViolation(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    (error as { code?: unknown }).code === "23505"
  );
}

export function routeId(value: string | undefined) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}
