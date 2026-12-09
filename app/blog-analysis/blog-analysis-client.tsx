"use client";

import { FormEvent, useState } from "react";

import { SERVICE_NAME } from "@/lib/site-config";

import { Blank } from "../ui/receipt-ui";

type Dimension = {
  key: string;
  label: string;
  weight: number;
  available: boolean;
  score: number | null;
  reasons: string[];
  sources: string[];
};

type EvidencePost = {
  title: string;
  link: string | null;
  publishedAt: string | null;
  categories: string[];
  contentObserved?: boolean;
  textLength?: number;
  paragraphCount?: number;
  imageCount?: number;
  tagCount?: number;
  structureScore?: number;
};

type AnalysisResponse = {
  schemaVersion: number;
  analyzedAt: string;
  source: {
    kind: string;
    url: string;
  };
  analysis: {
    blog: {
      blogId: string;
      canonicalUrl: string;
    };
    score: number | null;
    band: string | null;
    coverage: number;
    confidence: "LOW" | "MEDIUM" | "HIGH";
    dimensions: Dimension[];
    disclaimer: string;
  };
  capabilities?: {
    searchVisibilityConfigured: boolean;
  };
  evidence: {
    totalItems: number;
    categoryCoverage: number;
    posts: EvidencePost[];
    searchVisibility?: {
      querySource: "auto" | "user" | "none";
      queries: string[];
      status:
        | "not_requested"
        | "not_configured"
        | "auth_required"
        | "insufficient"
        | "observed";
      requestedCount: number;
      observedCount: number;
      visibleCount: number | null;
      observations: Array<{
        query: string;
        status: string;
        visible: boolean | null;
        matchedLink: string | null;
      }>;
    };
  };
};

type ApiError = {
  error?: {
    code?: string;
    message?: string;
  };
};

const BAND_LABEL: Record<string, string> = {
  START: "시작 단계",
  GROW: "성장 단계",
  STABLE: "안정 단계",
  STRONG: "강한 활동",
};

const CONFIDENCE_LABEL = {
  LOW: "낮음",
  MEDIUM: "보통",
  HIGH: "높음",
};

function errorMessage(code?: string) {
  switch (code) {
    case "INVALID_INPUT":
    case "INVALID_BLOG":
      return "네이버 블로그 ID 또는 URL을 확인해 주세요.";
    case "RSS_TIMEOUT":
      return "네이버 블로그 응답이 늦습니다. 잠시 후 다시 시도해 주세요.";
    case "RSS_TOO_LARGE":
      return "블로그 피드가 너무 커서 분석하지 못했습니다.";
    case "INVALID_RSS":
      return "공개 RSS를 읽지 못했습니다. 블로그 RSS 공개 상태를 확인해 주세요.";
    case "RSS_UPSTREAM_ERROR":
      return "네이버 공개 RSS를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.";
    default:
      return "분석 중 문제가 발생했습니다. 다시 시도해 주세요.";
  }
}

function formatDate(value: string | null) {
  if (!value) return "날짜 미확인";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "날짜 미확인";

  return new Intl.DateTimeFormat("ko-KR", {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "Asia/Seoul",
  }).format(date);
}

export function BlogAnalysisClient() {
  const [blog, setBlog] = useState("");
  const [result, setResult] = useState<AnalysisResponse | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const value = blog.trim();
    if (!value || loading) return;

    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/v1/blog-analysis/preview", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({ blog: value }),
        cache: "no-store",
      });

      const payload = (await response.json().catch(() => null)) as
        | AnalysisResponse
        | ApiError
        | null;

      if (!response.ok) {
        const apiError = payload as ApiError | null;
        setResult(null);
        setError(errorMessage(apiError?.error?.code));
        return;
      }

      setResult(payload as AnalysisResponse);
    } catch {
      setResult(null);
      setError("네트워크 연결을 확인한 뒤 다시 시도해 주세요.");
    } finally {
      setLoading(false);
    }
  }

  const visibility = result?.evidence.searchVisibility;

  return (
    <div className="rc-split" aria-live="polite">
      <div className="rc-stack">
        <section className="rc-sheet" aria-labelledby="check-title">
          <div className="rc-sheet-head">
            <h2 id="check-title">블로그 점검</h2>
            <span>저장하지 않음</span>
          </div>
          <form className="rc-form" onSubmit={submit}>
            <label className="rc-field" htmlFor="blog-analysis-input">
              네이버 블로그
              <input
                id="blog-analysis-input"
                name="blog"
                value={blog}
                onChange={(event) => setBlog(event.target.value)}
                placeholder="blogId 또는 blog.naver.com/blogId"
                autoComplete="off"
                spellCheck={false}
              />
            </label>
            <button type="submit" className="rc-btn is-blue" disabled={loading || !blog.trim()}>
              {loading ? "분석 중..." : "분석하기"}
            </button>
          </form>
          <p className="rc-note">
            <b>검색 후보도 자동으로 확인합니다.</b> 최근 공개 글의 제목과 카테고리로 최대 5개 후보를 만들고, 연결된
            환경에서는 네이버 블로그 검색 결과에 포함되는지 관측합니다. 자동 후보는 실제 유입 검색어가 아니에요.
          </p>
        </section>

        {error && (
          <section className="rc-sheet blog-analysis-error" role="alert">
            <strong>분석하지 못했습니다.</strong>
            <p className="rc-error">{error}</p>
          </section>
        )}

        {result && (
          <section className="rc-sheet" aria-labelledby="evidence-title">
            <div className="rc-sheet-head">
              <h2 id="evidence-title">최근 글 근거</h2>
              <span>카테고리 관측률 {Math.round(result.evidence.categoryCoverage * 100)}%</span>
            </div>
            <ul className="rc-lines">
              {result.evidence.posts.map((post, index) => (
                <li key={post.link ?? `${post.title}-${index}`} className="rc-line">
                  <span className="rc-line-when">{formatDate(post.publishedAt)}</span>
                  <span className="rc-line-main">
                    <strong>{post.title}</strong>
                    <span>
                      {post.categories[0] ?? "카테고리 없음"}
                      {post.contentObserved &&
                        ` · 본문 ${post.textLength ?? 0}자 · 문단 ${post.paragraphCount ?? 0} · 이미지 ${post.imageCount ?? 0} · 태그 ${post.tagCount ?? 0}`}
                    </span>
                  </span>
                  <span className="rc-line-side">
                    {post.link && (
                      <a href={post.link} target="_blank" rel="noreferrer">
                        원문
                      </a>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      {!result ? (
        <section className="rc-sheet rc-mono blog-analysis-empty" aria-label="점검 결과">
          <div className="rc-head">
            <b>점검 영수증</b>아직 뽑기 전
          </div>
          <Blank title="블로그 ID 또는 주소를 넣어 주세요.">점수만이 아니라 어떤 근거를 실제로 봤는지 같이 보여 드려요.</Blank>
        </section>
      ) : (
        <section className="rc-sheet rc-mono" aria-labelledby="score-title">
          <div className="rc-head">
            <b id="score-title">{result.analysis.blog.blogId}</b>
            {SERVICE_NAME} 자체 분석
          </div>
          <div className="rc-row">
            <div className="rc-score" aria-label="분석 점수">
              <b>{result.analysis.score === null ? "—" : result.analysis.score}</b>
              <span>/ 100</span>
            </div>
            <span className="rc-tag is-hi">
              {result.analysis.band ? BAND_LABEL[result.analysis.band] ?? result.analysis.band : "판단 보류"}
            </span>
          </div>
          <div className="rc-row">
            <span>분석 커버리지</span>
            <span>{Math.round(result.analysis.coverage * 100)}%</span>
          </div>
          <div className="rc-row">
            <span>신뢰도</span>
            <span>{CONFIDENCE_LABEL[result.analysis.confidence]}</span>
          </div>
          <div className="rc-row">
            <span>RSS 글 수</span>
            <span>{result.evidence.totalItems}건</span>
          </div>
          <div className="rc-hr" />
          <h3 className="rc-paper-h">분석 근거</h3>
          <p className="rc-note">확인할 수 없는 항목은 0점이 아니라 미관측입니다.</p>
          {result.analysis.dimensions.map((dimension) => (
            <div key={dimension.key} className="rc-dim">
              <div className="rc-row">
                <strong>{dimension.label}</strong>
                <span>{dimension.available && dimension.score !== null ? `${dimension.score}점` : "미관측"}</span>
              </div>
              {dimension.available ? (
                <>
                  <div className="rc-meter" aria-hidden="true">
                    <i style={{ width: `${dimension.score ?? 0}%` }} />
                  </div>
                  <ul className="rc-paper-list">
                    {dimension.reasons.map((reason) => (
                      <li key={reason}>{reason}</li>
                    ))}
                  </ul>
                </>
              ) : (
                <p className="rc-note">
                  {dimension.key === "visibility"
                    ? visibility?.status === "not_configured"
                      ? "검색 관측 API HUB가 아직 연결되지 않아 미관측으로 유지합니다."
                      : visibility?.status === "auth_required"
                        ? "검색 관측은 외부 API 쿼터 보호를 위해 로그인 사용자에게만 실행합니다."
                        : visibility?.status === "insufficient"
                          ? "성공한 검색 관측이 2개 미만이라 점수에 반영하지 않습니다."
                          : visibility?.status === "not_requested"
                            ? "최근 글에서 신뢰할 검색 후보를 충분히 만들지 못했습니다."
                            : "현재 검색 결과 포함 여부를 신뢰성 있게 계산하지 않습니다."
                    : "현재 공개 데이터만으로는 이 항목을 신뢰성 있게 계산하지 않습니다."}
                </p>
              )}
            </div>
          ))}
          {visibility && visibility.queries.length > 0 && (
            <>
              <div className="rc-hr" />
              <h3 className="rc-paper-h">자동 검색 후보</h3>
              <p className="rc-note">
                {visibility.observedCount > 0 ? `관측 ${visibility.observedCount}개` : "후보 생성 완료"}
                {visibility.visibleCount !== null ? ` · 검색 결과 포함 ${visibility.visibleCount}개` : ""}
              </p>
              <div className="rc-form-actions">
                {visibility.queries.map((query) => (
                  <span key={query} className="rc-tag">
                    {query}
                  </span>
                ))}
              </div>
              <p className="rc-note">
                최근 공개 글에서 자동으로 뽑은 관측용 후보입니다. 실제 유입 검색어나 검색 순위를 뜻하지 않습니다.
              </p>
            </>
          )}
          <div className="rc-hr" />
          <p className="rc-note">{result.analysis.disclaimer}</p>
          <p className="rc-note">
            관측 {formatDate(result.analyzedAt)} · 데이터 출처: 네이버 블로그 공개 RSS
            {visibility?.status === "observed" ? " · 검색 출처: NAVER API HUB Blog Search" : ""} · 분석 결과는 저장되지
            않음
          </p>
        </section>
      )}
    </div>
  );
}
