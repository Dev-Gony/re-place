"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";

import { authClient } from "../../../lib/auth/client";
import { v4Request } from "../../../lib/v4-client";
import { errorText } from "../../ui/receipt-ui";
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
const STEPS = ["신청", "선정", "글 제출", "의견 전달"] as const;

export function journeyStep(application: Application | null) {
  if (!application || application.status === "canceled") return 0;
  if (application.post_url && application.feedback_submitted) return 4;
  if (application.post_url || application.feedback_submitted) return 3;
  if (WORK_OPEN.includes(application.status)) return 2;
  return 1;
}

/** RPL-076: the blogger's whole path on one campaign, one step on screen at a time. */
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
  const [confirmCancel, setConfirmCancel] = useState(false);

  const load = useCallback(async () => {
    try {
      const [verification, mine] = await Promise.all([
        v4Request<{ verifications: Verification[] }>("/api/v1/me/blogger-verification"),
        v4Request<{ applications: Application[] }>("/api/v1/me/applications"),
      ]);
      const verified = verification.verifications.filter((item) => item.status === "verified").map((item) => item.blogId);
      setBlogs(verified);
      setBlogId((current) => current || verified[0] || "");
      setApplication(mine.applications.find((item) => Number(item.campaign_id) === Number(campaignId)) ?? null);
    } catch (caught) {
      setError(errorText(caught, "불러오지 못했어요."));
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
      setError(errorText(caught, "신청하지 못했어요."));
    } finally {
      setBusy(false);
    }
  }

  async function cancel() {
    if (!application || busy) return;
    if (!confirmCancel) {
      setConfirmCancel(true);
      return;
    }
    setConfirmCancel(false);
    setBusy(true);
    setError(null);
    try {
      await v4Request(`/api/v1/me/applications/${application.id}/cancel`, { method: "POST" });
      await load();
    } catch (caught) {
      setError(errorText(caught, "취소하지 못했어요."));
    } finally {
      setBusy(false);
    }
  }

  const live = application && application.status !== "canceled" ? application : null;
  const step = journeyStep(live);
  let body: React.ReactNode;

  if (session.isPending || (signedIn && !loaded)) {
    body = <p className="rc-note">내 진행 상황을 확인하고 있어요.</p>;
  } else if (!signedIn) {
    body = (
      <>
        <p>신청하려면 로그인하고 내 블로그를 인증해 주세요. 가입과 신청 모두 무료예요.</p>
        <div className="rc-form-actions">
          <Link className="rc-btn is-blue" href={`/auth/sign-in?callbackURL=/campaigns/${campaignId}`}>
            로그인하고 신청하기
          </Link>
          <Link className="rc-btn is-line" href={`/auth/sign-up?callbackURL=/campaigns/${campaignId}`}>
            처음이에요
          </Link>
        </div>
      </>
    );
  } else if (live) {
    const canCancel = ["applied", "selected"].includes(live.status) && !live.post_url && !live.feedback_submitted;
    const working = WORK_OPEN.includes(live.status);
    body = (
      <>
        <div className="rc-row">
          <span>신청한 블로그</span>
          <span>{live.blog_id}</span>
        </div>
        {live.post_url && (
          <div className="rc-row">
            <span>제출한 글</span>
            <a href={live.post_url} target="_blank" rel="noreferrer">
              글 열기
            </a>
          </div>
        )}
        {live.status === "applied" && (
          <p className="rc-card-next">사장님이 블로그를 보고 고르는 중이에요. 선정되면 내 일정에 방문 마감이 들어가요.</p>
        )}
        {step === 4 && (
          <p className="rc-card-next">
            글과 의견을 모두 보냈어요. 사장님이 의견으로 바꾼 점은 <Link href="/my/notifications">반영 소식</Link>으로 알려 드려요.
          </p>
        )}
        {working && !live.post_url && (
          <PostForm applicationId={live.id} blogId={live.blog_id} onDone={() => void load()} />
        )}
        {working && !live.feedback_submitted && (
          <FeedbackForm
            applicationId={live.id}
            questions={questions}
            hasPost={Boolean(live.post_url)}
            onDone={() => void load()}
          />
        )}
        {canCancel && (
          <button
            type="button"
            className={confirmCancel ? "rc-btn is-small rc-btn-danger" : "rc-btn is-line is-small"}
            onClick={cancel}
            onBlur={() => setConfirmCancel(false)}
            disabled={busy}
          >
            {confirmCancel ? "정말 취소하기" : "신청 취소"}
          </button>
        )}
      </>
    );
  } else if (!open) {
    body = <p>모집이 끝난 체험단이에요. 다른 가게를 찾아보세요.</p>;
  } else if (blogs.length === 0) {
    body = (
      <>
        <p>신청 전에 내 블로그임을 한 번만 인증해 주세요.</p>
        <ul className="rc-howto">
          <li>내 블로그 화면에서 인증 코드를 받아요.</li>
          <li>코드를 넣은 글을 공개로 올려요.</li>
          <li>확인을 누르면 끝. 인증 글은 지워도 돼요.</li>
        </ul>
        <Link href="/blog-analysis" className="rc-btn is-blue">
          블로그 인증하러 가기
        </Link>
      </>
    );
  } else {
    body = (
      <form className="rc-form" onSubmit={apply}>
        <label className="rc-field">
          신청할 블로그
          <select value={blogId} onChange={(event) => setBlogId(event.target.value)}>
            {blogs.map((blog) => (
              <option key={blog} value={blog}>
                {blog}
              </option>
            ))}
          </select>
        </label>
        <label className="rc-field">
          사장님께 한마디 (선택, 500자)
          <textarea value={message} maxLength={500} rows={3} onChange={(event) => setMessage(event.target.value)} />
          <small>어떤 글을 쓰는지, 왜 이 가게가 궁금한지 적으면 고르는 데 도움이 돼요.</small>
        </label>
        <button type="submit" className="rc-btn is-blue is-wide" disabled={busy || !blogId}>
          {busy ? "신청 중..." : "신청하기"}
        </button>
      </form>
    );
  }

  return (
    <section id="journey" className="rc-sheet" aria-labelledby="apply-title" aria-live="polite">
      <div className="rc-sheet-head">
        <h2 id="apply-title">내 진행</h2>
        <span>{live ? `${STEPS[Math.min(step, 4) - 1] ?? "신청"}까지 했어요` : "아직 신청 전"}</span>
      </div>
      <ol className="rc-track is-4" aria-label="진행 단계">
        {STEPS.map((label, index) => {
          const done = index < step;
          const current = index === step;
          return (
            <li key={label} className={done ? "is-done" : current ? "is-now" : ""} aria-current={current ? "step" : undefined}>
              {label}
            </li>
          );
        })}
      </ol>
      {body}
      {error && (
        <p className="rc-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
