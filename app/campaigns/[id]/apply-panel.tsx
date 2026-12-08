"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";

import { authClient } from "../../../lib/auth/client";
import { v4Request } from "../../../lib/v4-client";
import { FeedbackForm, PostForm } from "./work-forms";

type Verification = { blogId: string; status: string };
type Application = {
  id: number;
  campaign_id: number;
  status: string;
  blog_id: string;
  post_url: string | null;
  feedback_submitted: boolean;
};

const WORK_OPEN = ["selected", "visited", "posted"];

const STATUS_LABEL: Record<string, string> = {
  applied: "신청 완료 · 선정 대기",
  selected: "선정됨 · 내 체험단에 일정이 추가되었습니다",
  visited: "방문 완료",
  posted: "글 제출 완료 · 피드백을 남겨 주세요",
  completed: "글과 피드백 제출 완료",
  canceled: "신청 취소됨",
};

export function ApplyPanel({
  campaignId,
  open,
  questions = [],
}: {
  campaignId: number;
  open: boolean;
  questions?: string[];
}) {
  const session = authClient.useSession();
  const signedIn = Boolean(session.data?.user);
  const [blogs, setBlogs] = useState<string[]>([]);
  const [application, setApplication] = useState<Application | null>(null);
  const [blogId, setBlogId] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  const load = useCallback(async () => {
    try {
      const [verification, mine] = await Promise.all([
        v4Request<{ verifications: Verification[] }>(
          "/api/v1/me/blogger-verification",
        ),
        v4Request<{ applications: Application[] }>("/api/v1/me/applications"),
      ]);
      const verified = verification.verifications
        .filter((item) => item.status === "verified")
        .map((item) => item.blogId);
      setBlogs(verified);
      setBlogId((current) => current || verified[0] || "");
      setApplication(
        mine.applications.find(
          (item) => Number(item.campaign_id) === Number(campaignId),
        ) ?? null,
      );
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "불러오지 못했습니다.",
      );
    } finally {
      setLoaded(true);
    }
  }, [campaignId]);

  useEffect(() => {
    if (signedIn) void load();
  }, [signedIn, load]);

  async function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !blogId) return;
    setBusy(true);
    setError(null);
    try {
      await v4Request("/api/v1/me/applications", {
        method: "POST",
        body: JSON.stringify({ campaignId, blogId, message }),
      });
      await load();
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "신청하지 못했습니다.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function cancel() {
    if (!application || busy) return;
    if (!window.confirm("신청을 취소할까요?")) return;
    setBusy(true);
    setError(null);
    try {
      await v4Request(`/api/v1/me/applications/${application.id}/cancel`, {
        method: "POST",
      });
      await load();
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "취소하지 못했습니다.",
      );
    } finally {
      setBusy(false);
    }
  }

  let body: React.ReactNode;
  if (session.isPending) {
    body = <p className="v4-campaign-meta">로그인 상태를 확인하고 있습니다.</p>;
  } else if (!signedIn) {
    body = (
      <Link
        className="verification-button"
        href={`/auth/sign-in?callbackURL=/campaigns/${campaignId}`}
      >
        로그인하고 신청하기
      </Link>
    );
  } else if (!loaded) {
    body = <p className="v4-campaign-meta">불러오는 중입니다.</p>;
  } else if (application && application.status !== "canceled") {
    body = (
      <>
        <div className="v4-actions">
          <span className="verification-badge">
            {STATUS_LABEL[application.status]}
          </span>
          <span className="v4-campaign-meta">블로그 {application.blog_id}</span>
          {application.post_url && (
            <a
              className="v4-campaign-meta"
              href={application.post_url}
              target="_blank"
              rel="noreferrer"
            >
              제출한 글 보기
            </a>
          )}
          {application.feedback_submitted && (
            <span className="v4-campaign-meta">비공개 피드백 제출함</span>
          )}
          {["applied", "selected"].includes(application.status) &&
            !application.post_url &&
            !application.feedback_submitted && (
              <button
                type="button"
                className="verification-button v4-button-secondary"
                onClick={cancel}
                disabled={busy}
              >
                신청 취소
              </button>
            )}
        </div>
        {WORK_OPEN.includes(application.status) && !application.post_url && (
          <PostForm
            applicationId={application.id}
            blogId={application.blog_id}
            onDone={() => void load()}
          />
        )}
        {WORK_OPEN.includes(application.status) &&
          !application.feedback_submitted && (
            <FeedbackForm
              applicationId={application.id}
              questions={questions}
              hasPost={Boolean(application.post_url)}
              onDone={() => void load()}
            />
          )}
      </>
    );
  } else if (!open) {
    body = <p>모집이 끝난 체험단입니다.</p>;
  } else if (blogs.length === 0) {
    body = (
      <p>
        신청하려면 먼저 <Link href="/blog-analysis">블로그 인증</Link>을 마쳐
        주세요.
      </p>
    );
  } else {
    body = (
      <form className="v4-form" onSubmit={apply}>
        <label>
          신청할 블로그
          <select
            value={blogId}
            onChange={(event) => setBlogId(event.target.value)}
          >
            {blogs.map((blog) => (
              <option key={blog} value={blog}>
                {blog}
              </option>
            ))}
          </select>
        </label>
        <label>
          사장님께 한마디 (선택, 500자)
          <textarea
            value={message}
            maxLength={500}
            rows={3}
            onChange={(event) => setMessage(event.target.value)}
          />
        </label>
        <button
          type="submit"
          className="verification-button"
          disabled={busy || !blogId}
        >
          {busy ? "신청 중..." : "신청하기"}
        </button>
      </form>
    );
  }

  return (
    <section
      className="v4-card"
      aria-labelledby="apply-title"
      aria-live="polite"
    >
      <h2 id="apply-title">신청</h2>
      {body}
      {error && (
        <p className="verification-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
