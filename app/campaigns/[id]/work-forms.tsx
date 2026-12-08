"use client";

import { useState, type FormEvent } from "react";

import {
  FEEDBACK_TEXT_MAX,
  FEEDBACK_TEXT_MIN,
  RATING_ITEMS,
  RATING_MAX,
} from "../../../lib/private-feedback.mjs";
import { v4Request } from "../../../lib/v4-client";

function errorText(caught: unknown, fallback: string) {
  return caught instanceof Error ? caught.message : fallback;
}

export function PostForm({
  applicationId,
  blogId,
  onDone,
}: {
  applicationId: number;
  blogId: string;
  onDone: () => void;
}) {
  const [postUrl, setPostUrl] = useState("");
  const [disclosureOk, setDisclosureOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await v4Request(`/api/v1/me/applications/${applicationId}/post`, {
        method: "POST",
        body: JSON.stringify({ postUrl, disclosureOk }),
      });
      onDone();
    } catch (caught) {
      setError(errorText(caught, "글 주소를 제출하지 못했습니다."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="v4-form" onSubmit={submit} aria-labelledby="post-form-title">
      <h3 id="post-form-title">공개 글 주소 제출</h3>
      <label>
        블로그 글 주소 (블로그 {blogId})
        <input
          type="url"
          inputMode="url"
          required
          placeholder={`https://blog.naver.com/${blogId}/글번호`}
          value={postUrl}
          onChange={(event) => setPostUrl(event.target.value)}
        />
      </label>
      <label className="v4-check">
        <input
          type="checkbox"
          checked={disclosureOk}
          onChange={(event) => setDisclosureOk(event.target.checked)}
        />
        글에 무료로 제공받았다는 사실(경제적 대가)을 표시했습니다.
      </label>
      <button type="submit" className="verification-button" disabled={busy || !disclosureOk || !postUrl}>
        {busy ? "제출 중..." : "글 주소 제출"}
      </button>
      {error && (
        <p className="verification-error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}

export function FeedbackForm({
  applicationId,
  questions,
  hasPost,
  onDone,
}: {
  applicationId: number;
  questions: string[];
  hasPost: boolean;
  onDone: () => void;
}) {
  const [ratings, setRatings] = useState<Record<string, number>>({});
  const [answers, setAnswers] = useState<string[]>(() => questions.map(() => ""));
  const [keepText, setKeepText] = useState("");
  const [improveText, setImproveText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const complete =
    RATING_ITEMS.every((item) => ratings[item.key]) &&
    keepText.trim().length >= FEEDBACK_TEXT_MIN &&
    improveText.trim().length >= FEEDBACK_TEXT_MIN;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !complete) return;
    setBusy(true);
    setError(null);
    try {
      await v4Request(`/api/v1/me/applications/${applicationId}/feedback`, {
        method: "POST",
        body: JSON.stringify({ ratings, answers, keepText, improveText }),
      });
      onDone();
    } catch (caught) {
      setError(errorText(caught, "피드백을 제출하지 못했습니다."));
    } finally {
      setBusy(false);
    }
  }

  const scale = Array.from({ length: RATING_MAX }, (_, index) => index + 1);

  return (
    <form className="v4-form" onSubmit={submit} aria-labelledby="feedback-form-title">
      <h3 id="feedback-form-title">비공개 피드백</h3>
      <p className="v4-campaign-meta">
        이 피드백은 공개 글에 나오지 않고 이 가게 사장님만 봅니다.
        {hasPost ? "" : " 공개 글 주소를 제출한 뒤에 사장님에게 열립니다."} 제출한 뒤에는 고칠 수 없습니다.
      </p>
      {RATING_ITEMS.map((item) => (
        <fieldset key={item.key} className="v4-rating">
          <legend>{item.label}</legend>
          {scale.map((value) => (
            <label key={value}>
              <input
                type="radio"
                name={`rating-${item.key}`}
                value={value}
                checked={ratings[item.key] === value}
                onChange={() => setRatings((current) => ({ ...current, [item.key]: value }))}
              />
              {value}
            </label>
          ))}
        </fieldset>
      ))}
      {questions.map((question, index) => (
        <label key={question}>
          {question} (선택)
          <textarea
            rows={2}
            maxLength={FEEDBACK_TEXT_MAX}
            value={answers[index] ?? ""}
            onChange={(event) =>
              setAnswers((current) => current.map((value, i) => (i === index ? event.target.value : value)))
            }
          />
        </label>
      ))}
      <label>
        좋았던 점 ({FEEDBACK_TEXT_MIN}자 이상)
        <textarea rows={3} maxLength={FEEDBACK_TEXT_MAX} value={keepText} onChange={(event) => setKeepText(event.target.value)} />
      </label>
      <label>
        바뀌었으면 하는 점 ({FEEDBACK_TEXT_MIN}자 이상)
        <textarea
          rows={3}
          maxLength={FEEDBACK_TEXT_MAX}
          value={improveText}
          onChange={(event) => setImproveText(event.target.value)}
        />
      </label>
      <button type="submit" className="verification-button" disabled={busy || !complete}>
        {busy ? "제출 중..." : "피드백 제출"}
      </button>
      {error && (
        <p className="verification-error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
