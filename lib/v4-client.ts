"use client";

type Envelope<T> = { data?: T; error?: { code?: string; message?: string; field?: string } };

const FIELD_LABEL: Record<string, string> = {
  name: "가게 이름",
  region: "지역",
  category: "업종",
  kakao_place: "카카오맵 장소 링크",
  title: "제목",
  offer: "제공 내역",
  slots: "모집 인원",
  visit_from: "방문 시작일",
  visit_to: "방문 종료일",
  apply_deadline: "신청 마감",
  post_rules: "글 작성 안내",
  feedback_questions: "피드백 질문",
  message: "한마디",
  store_limit: "가게 수(최대 5곳)",
};

export class V4RequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string,
  ) {
    super(message);
  }
}

/** Same-origin JSON request for V4 APIs. Errors carry the server's Korean message. */
export async function v4Request<T = unknown>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    credentials: "include",
    cache: "no-store",
  });
  const payload = (await response.json().catch(() => null)) as Envelope<T> | null;
  if (!response.ok) {
    const field = payload?.error?.field ? FIELD_LABEL[payload.error.field] : null;
    const base = payload?.error?.message ?? "요청을 처리하지 못했습니다.";
    throw new V4RequestError(
      field ? `${base} (${field})` : base,
      response.status,
      payload?.error?.code ?? "REQUEST_FAILED",
    );
  }
  return payload?.data as T;
}
