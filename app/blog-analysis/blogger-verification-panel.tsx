"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";

import { authClient } from "../../lib/auth/client";

type Verification = {
  id: number;
  blogId: string;
  blogUrl: string;
  status: "pending" | "verified" | "revoked";
  code: string | null;
  codeExpiresAt: string;
  attemptCount: number;
  verifiedAt: string | null;
  verifiedPostUrl: string | null;
};

type Overview = { roles: string[]; verifications: Verification[] };

type ApiError = { error?: { code?: string; message?: string } };

const API = "/api/v1/me/blogger-verification";

async function callApi<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    credentials: "include",
    cache: "no-store",
  });
  const payload = (await response.json().catch(() => null)) as
    | ({ data?: T } & ApiError)
    | null;
  if (!response.ok) {
    throw new Error(payload?.error?.message ?? "요청을 처리하지 못했습니다.");
  }
  return payload?.data as T;
}

function formatDateTime(value: string | null) {
  if (!value) return "";
  return new Intl.DateTimeFormat("ko-KR", {
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

/** RPL-067: verify blog ownership by placing a one-time code in a public post. */
export function BloggerVerificationPanel() {
  const session = authClient.useSession();
  const signedIn = Boolean(session.data?.user);

  const [overview, setOverview] = useState<Overview | null>(null);
  const [blog, setBlog] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setOverview(await callApi<Overview>(API));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "불러오지 못했습니다.");
    }
  }, []);

  useEffect(() => {
    if (signedIn) void load();
  }, [signedIn, load]);

  async function issue(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!blog.trim() || busy) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await callApi(API, { method: "POST", body: JSON.stringify({ blog }) });
      setBlog("");
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "코드를 받지 못했습니다.");
    } finally {
      setBusy(false);
    }
  }

  async function check(id: number) {
    if (busy) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const result = await callApi<{ verified: boolean }>(`${API}/${id}/check`, {
        method: "POST",
      });
      setMessage(
        result.verified
          ? "인증되었습니다. 이제 인증 글은 지워도 됩니다."
          : "최근 공개 글에서 코드를 찾지 못했습니다. 글을 발행했는지, RSS가 공개인지 확인한 뒤 다시 눌러 주세요.",
      );
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "확인하지 못했습니다.");
    } finally {
      setBusy(false);
    }
  }

  if (session.isPending) {
    return (
      <section className="verification-panel" aria-label="블로그 인증">
        <p className="verification-muted">로그인 상태를 확인하고 있습니다.</p>
      </section>
    );
  }

  if (!signedIn) {
    return (
      <section className="verification-panel" aria-labelledby="verification-title">
        <h2 id="verification-title">블로그 인증</h2>
        <p>체험단에 신청하려면 내 블로그임을 먼저 인증해야 합니다.</p>
        <Link className="verification-button" href="/auth/sign-in">
          로그인하고 인증하기
        </Link>
      </section>
    );
  }

  const verified = overview?.verifications.filter((item) => item.status === "verified") ?? [];
  const pending = overview?.verifications.filter((item) => item.status === "pending") ?? [];

  return (
    <section className="verification-panel" aria-labelledby="verification-title" aria-live="polite">
      <h2 id="verification-title">블로그 인증</h2>
      <p>
        코드를 받아 네이버 블로그 새 글의 제목이나 본문에 넣고 공개로 발행한 뒤 확인을
        누르세요. 공개 RSS에서 코드를 찾으면 인증됩니다. 인증 후 글은 지워도 됩니다.
      </p>

      {verified.length > 0 && (
        <ul className="verification-list">
          {verified.map((item) => (
            <li key={item.id}>
              <span className="verification-badge">인증됨</span>
              <a href={item.blogUrl} target="_blank" rel="noreferrer">
                {item.blogId}
              </a>
              <span className="verification-muted">{formatDateTime(item.verifiedAt)}</span>
            </li>
          ))}
        </ul>
      )}

      {pending.length > 0 && (
        <ul className="verification-list">
          {pending.map((item) => (
            <li key={item.id}>
              <span className="verification-badge pending">확인 대기</span>
              <span>{item.blogId}</span>
              <code className="verification-code">{item.code}</code>
              <span className="verification-muted">
                {formatDateTime(item.codeExpiresAt)}까지 · 확인 {item.attemptCount}/10회
              </span>
              <button
                type="button"
                className="verification-button"
                disabled={busy}
                onClick={() => void check(item.id)}
              >
                {busy ? "확인 중..." : "글에서 확인"}
              </button>
            </li>
          ))}
        </ul>
      )}

      <form className="verification-form" onSubmit={issue}>
        <label htmlFor="verification-blog">인증할 네이버 블로그</label>
        <div>
          <input
            id="verification-blog"
            value={blog}
            onChange={(event) => setBlog(event.target.value)}
            placeholder="blogId 또는 blog.naver.com/blogId"
            autoComplete="off"
            spellCheck={false}
          />
          <button type="submit" className="verification-button" disabled={busy || !blog.trim()}>
            {busy ? "처리 중..." : "코드 받기"}
          </button>
        </div>
      </form>

      {message && <p className="verification-message">{message}</p>}
      {error && (
        <p className="verification-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
