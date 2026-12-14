"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";

import { authClient } from "../../lib/auth/client";
import { Blank, errorText } from "../ui/receipt-ui";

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
  const payload = (await response.json().catch(() => null)) as ({ data?: T } & ApiError) | null;
  if (!response.ok) {
    throw new Error(payload?.error?.message ?? "요청을 처리하지 못했습니다.");
  }
  return payload?.data as T;
}

function formatDateTime(value: string | null) {
  if (!value) return "";
  return new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

/** RPL-067/076: verify blog ownership by placing a one-time code in a public post. */
export function BloggerVerificationPanel() {
  const session = authClient.useSession();
  const signedIn = Boolean(session.data?.user);

  const [overview, setOverview] = useState<Overview | null>(null);
  const [blog, setBlog] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      setOverview(await callApi<Overview>(API));
    } catch (caught) {
      setError(errorText(caught, "불러오지 못했어요."));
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
      setError(errorText(caught, "코드를 받지 못했어요."));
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
      const result = await callApi<{ verified: boolean }>(`${API}/${id}/check`, { method: "POST" });
      setMessage(
        result.verified
          ? "인증되었습니다. 이제 인증 글은 지워도 됩니다."
          : "최근 공개 글에서 코드를 찾지 못했습니다. 글을 공개로 발행했는지 확인하고, 1~2분 뒤에 다시 눌러 주세요.",
      );
      await load();
    } catch (caught) {
      setError(errorText(caught, "확인하지 못했어요."));
    } finally {
      setBusy(false);
    }
  }

  async function copy(item: Verification) {
    if (!item.code) return;
    try {
      await navigator.clipboard.writeText(item.code);
      setCopied(item.id);
    } catch {
      setCopied(null);
    }
  }

  if (session.isPending) {
    return (
      <section className="rc-sheet" aria-label="블로그 인증">
        <p className="rc-note">로그인 상태를 확인하고 있어요.</p>
      </section>
    );
  }

  if (!signedIn) {
    return (
      <section className="rc-sheet" aria-labelledby="verification-title">
        <div className="rc-sheet-head">
          <h2 id="verification-title">블로그 인증</h2>
        </div>
        <p>체험단에 신청하려면 내 블로그임을 먼저 인증해야 해요.</p>
        <Link className="rc-btn is-blue" href="/auth/sign-in?callbackURL=/blog-analysis">
          로그인하고 인증하기
        </Link>
      </section>
    );
  }

  const verified = overview?.verifications.filter((item) => item.status === "verified") ?? [];
  const pending = overview?.verifications.filter((item) => item.status === "pending") ?? [];

  return (
    <div className="rc-split" aria-live="polite">
      <div className="rc-stack">
        {pending.map((item) => (
          <section key={item.id} className="rc-sheet" aria-labelledby={`pending-${item.id}`}>
            <div className="rc-sheet-head">
              <h2 id={`pending-${item.id}`}>{item.blogId} 인증 중</h2>
              <span>
                {formatDateTime(item.codeExpiresAt)}까지 · 확인 {item.attemptCount}/10회
              </span>
            </div>
            <div className="rc-code">
              <code>{item.code}</code>
              <button type="button" className="rc-btn is-line is-small" onClick={() => void copy(item)}>
                {copied === item.id ? "복사했어요" : "코드 복사"}
              </button>
            </div>
            <ol className="rc-howto">
              <li>네이버 블로그에 새 글을 쓰고, 제목이나 본문에 위 코드를 넣어요.</li>
              <li>글을 전체 공개로 발행해요.</li>
              <li>
                아래 <b>글에서 확인</b>을 눌러요. 인증이 끝나면 글은 지워도 돼요.
              </li>
            </ol>
            <button type="button" className="rc-btn is-blue is-wide" disabled={busy} onClick={() => void check(item.id)}>
              {busy ? "확인 중..." : "글에서 확인"}
            </button>
          </section>
        ))}

        <section className="rc-sheet" aria-labelledby="verification-title">
          <div className="rc-sheet-head">
            <h2 id="verification-title">{verified.length > 0 ? "다른 블로그 인증" : "블로그 인증"}</h2>
            <span>네이버 블로그</span>
          </div>
          <form className="rc-form" onSubmit={issue}>
            <label className="rc-field" htmlFor="verification-blog">
              인증할 네이버 블로그
              <input
                id="verification-blog"
                value={blog}
                onChange={(event) => setBlog(event.target.value)}
                placeholder="blogId 또는 blog.naver.com/blogId"
                autoComplete="off"
                spellCheck={false}
              />
            </label>
            <button type="submit" className="rc-btn is-blue" disabled={busy || !blog.trim()}>
              {busy ? "처리 중..." : "코드 받기"}
            </button>
          </form>
          {message && <p className="rc-ok">{message}</p>}
          {error && (
            <p className="rc-error" role="alert">
              {error}
            </p>
          )}
        </section>
      </div>

      <section className="rc-sheet rc-mono" aria-labelledby="verified-title">
        <div className="rc-head">
          <b id="verified-title">인증한 블로그</b>
          {verified.length > 0 ? `${verified.length}개 블로그` : "아직 없음"}
        </div>
        {verified.length === 0 ? (
          <Blank title="인증한 블로그가 없어요.">옆에서 코드를 받아 글 하나만 올리면 끝나요.</Blank>
        ) : (
          <ul className="rc-lines">
            {verified.map((item) => (
              <li key={item.id} className="rc-line">
                <span className="rc-line-when">
                  <b>✓</b>
                </span>
                <span className="rc-line-main">
                  <a href={item.blogUrl} target="_blank" rel="noreferrer">
                    <strong>{item.blogId}</strong>
                  </a>
                  <span>{formatDateTime(item.verifiedAt)} 인증</span>
                </span>
                <span className="rc-line-side">
                  <span className="rc-stamp">인증됨</span>
                </span>
              </li>
            ))}
          </ul>
        )}
        {verified.length > 0 && (
          <Link href="/" className="rc-btn is-hi is-wide">
            체험단 찾으러 가기
          </Link>
        )}
      </section>
    </div>
  );
}
