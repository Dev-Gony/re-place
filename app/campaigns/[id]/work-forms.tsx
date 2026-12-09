"use client";

import { useState, type FormEvent } from "react";

import {
  FEEDBACK_TEXT_MAX,
  FEEDBACK_TEXT_MIN,
  RATING_ITEMS,
  RATING_MAX,
} from "../../../lib/private-feedback.mjs";
import { v4Request } from "../../../lib/v4-client";
import { errorText } from "../../ui/receipt-ui";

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
      setError(errorText(caught, "글 주소를 제출하지 못했어요."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="rc-form" onSubmit={submit} aria-labelledby="post-form-title">
      <div className="rc-sheet-head">
        <h3 id="post-form-title">공개 글 주소 제출</h3>
        <span>블로그 {blogId}</span>
      </div>
      <label className="rc-field">
        블로그 글 주소
        <input
          type="url"
          inputMode="url"
          required
          placeholder={`https://blog.naver.com/${blogId}/글번호`}
          value={postUrl}
          onChange={(event) => setPostUrl(event.target.value)}
        />
        <small>인증한 블로그 {blogId}의 글만 받을 수 있어요.</small>
      </label>
      <label className="rc-check">
        <input type="checkbox" checked={disclosureOk} onChange={(event) => setDisclosureOk(event.target.checked)} />
        <span>글에 무료로 제공받았다는 사실(경제적 대가)을 표시했습니다.</span>
      </label>
      <button type="submit" className="rc-btn is-blue is-wide" disabled={busy || !disclosureOk || !postUrl}>
        {busy ? "제출 중..." : "글 주소 제출"}
      </button>
      {error && (
        <p className="rc-error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}

function Counter({ value }: { value: string }) {
  const length = value.trim().length;
  const ok = length >= FEEDBACK_TEXT_MIN;
  return (
    <span className={ok ? "rc-count-hint is-ok" : "rc-count-hint"} aria-hidden="true">
      {length}자 {ok ? "· 충분해요" : `· ${FEEDBACK_TEXT_MIN}자부터`}
    </span>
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

  const rated = RATING_ITEMS.filter((item) => ratings[item.key]).length;
  const complete =
    rated === RATING_ITEMS.length &&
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
      setError(errorText(caught, "피드백을 제출하지 못했어요."));
    } finally {
      setBusy(false);
    }
  }

  const scale = Array.from({ length: RATING_MAX }, (_, index) => index + 1);

  return (
    <form className="rc-form" onSubmit={submit} aria-labelledby="feedback-form-title">
      <div className="rc-sheet-head">
        <h3 id="feedback-form-title">비공개 피드백</h3>
        <span>
          점수 {rated}/{RATING_ITEMS.length}
        </span>
      </div>
      <p className="rc-ok">
        이 피드백은 공개 글에 나오지 않고 이 가게 사장님만 봅니다.
        {hasPost ? "" : " 공개 글 주소를 제출한 뒤에 사장님에게 열립니다."} 제출한 뒤에는 고칠 수 없습니다.
      </p>
      {RATING_ITEMS.map((item) => (
        <fieldset key={item.key}>
          <legend>{item.label}</legend>
          <div className="rc-scale">
            {scale.map((value) => (
              <label key={value}>
                <input
                  type="radio"
                  name={`rating-${item.key}`}
                  value={value}
                  checked={ratings[item.key] === value}
                  onChange={() => setRatings((current) => ({ ...current, [item.key]: value }))}
                />
                <span>{value}</span>
              </label>
            ))}
          </div>
          <div className="rc-scale-ends" aria-hidden="true">
            <span>아쉬워요</span>
            <span>아주 좋아요</span>
          </div>
        </fieldset>
      ))}
      <label className="rc-field">
        좋았던 점 ({FEEDBACK_TEXT_MIN}자 이상)
        <textarea rows={3} maxLength={FEEDBACK_TEXT_MAX} value={keepText} onChange={(event) => setKeepText(event.target.value)} />
        <Counter value={keepText} />
      </label>
      <label className="rc-field">
        바뀌었으면 하는 점 ({FEEDBACK_TEXT_MIN}자 이상)
        <textarea
          rows={3}
          maxLength={FEEDBACK_TEXT_MAX}
          value={improveText}
          onChange={(event) => setImproveText(event.target.value)}
        />
        <Counter value={improveText} />
        <small>사장님이 바로 고칠 수 있게 구체적으로 적어 주세요. 예: 대기 공간이 좁아 겉옷 둘 곳이 없었어요.</small>
      </label>
      {questions.map((question, index) => (
        <label key={question} className="rc-field">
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
      <button type="submit" className="rc-btn is-blue is-wide" disabled={busy || !complete}>
        {busy ? "제출 중..." : "피드백 제출"}
      </button>
      {error && (
        <p className="rc-error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
