"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";

import { v4Request, V4RequestError } from "../../lib/v4-client";
import { ReportPanel } from "./report-panel";

type Store = {
  id: number;
  name: string;
  region: string;
  category: string;
  kakao_place_url: string | null;
  approved_at: string | null;
  rejected_at: string | null;
  review_note: string | null;
};

type Campaign = {
  id: number;
  store_id: number;
  store_name: string;
  title: string;
  slots: number;
  status: string;
  apply_deadline: string;
  visit_from: string;
  visit_to: string;
  application_count: number;
  selected_count: number;
};

type Applicant = {
  id: number;
  blog_id: string;
  message: string | null;
  status: string;
  verified: boolean;
  snapshot_score: number | null;
  snapshot_coverage: string | number | null;
  posts_last_30_days: string | null;
  days_since_last_post: string | null;
};

type Participant = {
  application_id: number;
  blog_id: string;
  status: string;
  post_url: string | null;
  posted_at: string | null;
  feedback_submitted: boolean;
  feedback_locked: boolean;
  ratings: Record<string, number> | null;
  answers: { question: string; answer: string }[] | null;
  keep_text: string | null;
  improve_text: string | null;
};

type FeedbackView = {
  ratingItems: { key: string; label: string }[];
  scores: { item: string; average: string; count: number }[];
  participants: Participant[];
};

type Place = { placeId: string; placeUrl: string; label: string; address: string };

const CAMPAIGN_STATUS: Record<string, string> = {
  recruiting: "모집 중",
  closed: "모집 마감",
  completed: "종료",
  canceled: "취소",
};

const APPLICATION_STATUS: Record<string, string> = {
  applied: "신청",
  selected: "선정",
  visited: "방문",
  posted: "글 제출",
  completed: "완료",
};

function storeState(store: Store) {
  if (store.approved_at) return { label: "승인됨", className: "verification-badge" };
  if (store.rejected_at) return { label: "반려", className: "verification-badge pending" };
  return { label: "승인 대기", className: "verification-badge pending" };
}

/** A quiet blog is a hint, not a verdict: the owner still decides. */
export function lowActivity(item: Pick<Applicant, "posts_last_30_days" | "days_since_last_post">) {
  const recent = item.posts_last_30_days === null ? null : Number(item.posts_last_30_days);
  const since = item.days_since_last_post === null ? null : Number(item.days_since_last_post);
  return recent === 0 || (since !== null && since > 60);
}

type Todo = { key: string; text: string; href?: string };

/** RPL-074: what the owner should do today, computed from stores and campaigns. */
export function ownerTodos(stores: Store[], campaigns: Campaign[], now = Date.now()): Todo[] {
  const todos: Todo[] = [];
  if (stores.length === 0) {
    todos.push({ key: "store", text: "가게를 먼저 등록해 주세요.", href: "#owner-stores" });
  }
  for (const store of stores) {
    if (!store.approved_at && !store.rejected_at) {
      todos.push({ key: `store-${store.id}`, text: `${store.name}: 운영자가 확인하고 있어요.` });
    }
  }
  if (stores.some((store) => store.approved_at) && campaigns.length === 0) {
    todos.push({ key: "open", text: "첫 체험단을 열어 보세요.", href: "#owner-new-campaign" });
  }
  for (const campaign of campaigns) {
    const waiting = campaign.application_count - campaign.selected_count;
    if (campaign.status === "recruiting" && waiting > 0 && campaign.selected_count < campaign.slots) {
      todos.push({
        key: `pick-${campaign.id}`,
        text: `${campaign.title}: 신청자 ${waiting}명을 살펴보고 골라 주세요.`,
        href: "#owner-campaigns",
      });
    }
    const visitEnded = Date.parse(`${campaign.visit_to}T23:59:59+09:00`) < now;
    if (campaign.selected_count > 0 && visitEnded && campaign.status !== "canceled") {
      todos.push({
        key: `feedback-${campaign.id}`,
        text: `${campaign.title}: 방문이 끝났어요. 받은 의견을 확인해 보세요.`,
        href: "#owner-campaigns",
      });
    }
  }
  return todos;
}

function lines(value: string) {
  return value
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

function kst(value: string) {
  return new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function errorText(caught: unknown) {
  return caught instanceof Error ? caught.message : "요청을 처리하지 못했습니다.";
}

function StoreForm({ categories, onCreated }: { categories: string[]; onCreated: () => void }) {
  const [name, setName] = useState("");
  const [region, setRegion] = useState("");
  const [category, setCategory] = useState(categories[0] ?? "");
  const [placeLink, setPlaceLink] = useState("");
  const [query, setQuery] = useState("");
  const [places, setPlaces] = useState<Place[] | null>(null);
  const [searchAvailable, setSearchAvailable] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function search() {
    setError(null);
    try {
      const result = await v4Request<{ places: Place[] }>(
        `/api/v1/owner/places?q=${encodeURIComponent(query)}`,
      );
      setPlaces(result.places);
    } catch (caught) {
      if (caught instanceof V4RequestError && caught.code === "NOT_CONFIGURED") {
        setSearchAvailable(false);
        return;
      }
      setError(errorText(caught));
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await v4Request("/api/v1/owner/stores", {
        method: "POST",
        body: JSON.stringify({ name, region, category, kakaoPlace: placeLink || null }),
      });
      setName("");
      setRegion("");
      setPlaceLink("");
      setPlaces(null);
      onCreated();
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="v4-form" onSubmit={submit}>
      <div className="v4-row">
        <label>
          가게 이름
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required />
        </label>
        <label>
          지역 (예: 서울 성수동)
          <input value={region} onChange={(e) => setRegion(e.target.value)} maxLength={40} required />
        </label>
        <label>
          업종
          <select value={category} onChange={(e) => setCategory(e.target.value)}>
            {categories.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </label>
      </div>

      {searchAvailable && (
        <div className="v4-row">
          <label>
            카카오맵에서 가게 찾기 (선택)
            <input value={query} onChange={(e) => setQuery(e.target.value)} maxLength={50} />
          </label>
          <button
            type="button"
            className="verification-button v4-button-secondary"
            onClick={search}
            disabled={query.trim().length < 2}
          >
            검색
          </button>
        </div>
      )}
      {places && (
        <ul className="v4-table">
          {places.length === 0 && <li>검색 결과가 없습니다.</li>}
          {places.map((place) => (
            <li key={place.placeId}>
              <strong>{place.label}</strong>
              <span className="v4-campaign-meta">{place.address}</span>
              <button
                type="button"
                className="verification-button v4-button-secondary"
                onClick={() => setPlaceLink(place.placeUrl)}
              >
                이 장소로 선택
              </button>
            </li>
          ))}
        </ul>
      )}
      <label>
        카카오맵 장소 링크 (선택, 예: https://place.map.kakao.com/12345)
        <input value={placeLink} onChange={(e) => setPlaceLink(e.target.value)} maxLength={200} />
      </label>
      <p className="v4-campaign-meta">
        가게 이름과 지역은 입력하신 값만 저장합니다. 카카오맵에서는 장소 번호와 링크만 저장합니다.
      </p>
      <button type="submit" className="verification-button" disabled={busy}>
        {busy ? "등록 중..." : "가게 등록 요청"}
      </button>
      {error && (
        <p className="verification-error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}

function kstInputToIso(value: string) {
  return value ? new Date(`${value}:00+09:00`).toISOString() : "";
}

function CampaignForm({
  stores,
  defaultQuestions,
  onCreated,
}: {
  stores: Store[];
  defaultQuestions: string[];
  onCreated: () => void;
}) {
  const [storeId, setStoreId] = useState(String(stores[0]?.id ?? ""));
  const [title, setTitle] = useState("");
  const [offer, setOffer] = useState("");
  const [slots, setSlots] = useState("3");
  const [visitFrom, setVisitFrom] = useState("");
  const [visitTo, setVisitTo] = useState("");
  const [deadline, setDeadline] = useState("");
  const [rules, setRules] = useState("");
  const [questions, setQuestions] = useState(defaultQuestions.join("\n"));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await v4Request("/api/v1/owner/campaigns", {
        method: "POST",
        body: JSON.stringify({
          storeId: Number(storeId),
          title,
          offer,
          slots: Number(slots),
          visitFrom,
          visitTo,
          applyDeadline: kstInputToIso(deadline),
          postRules: lines(rules),
          feedbackQuestions: lines(questions),
        }),
      });
      setTitle("");
      setOffer("");
      onCreated();
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="v4-form" onSubmit={submit}>
      <div className="v4-row">
        <label>
          가게
          <select value={storeId} onChange={(e) => setStoreId(e.target.value)}>
            {stores.map((store) => (
              <option key={store.id} value={store.id}>
                {store.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          모집 인원 (1~20)
          <input type="number" min={1} max={20} value={slots} onChange={(e) => setSlots(e.target.value)} required />
        </label>
      </div>
      <label>
        제목
        <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} required />
      </label>
      <label>
        제공 내역 (예: 2인 코스 식사)
        <textarea value={offer} onChange={(e) => setOffer(e.target.value)} maxLength={300} rows={2} required />
      </label>
      <div className="v4-row">
        <label>
          방문 시작일
          <input type="date" value={visitFrom} onChange={(e) => setVisitFrom(e.target.value)} required />
        </label>
        <label>
          방문 종료일
          <input type="date" value={visitTo} onChange={(e) => setVisitTo(e.target.value)} required />
        </label>
        <label>
          신청 마감 (한국 시간)
          <input
            type="datetime-local"
            value={deadline}
            onChange={(e) => setDeadline(e.target.value)}
            required
          />
        </label>
      </div>
      <label>
        글 작성 안내 (한 줄에 하나, 최대 5개, 선택)
        <textarea value={rules} onChange={(e) => setRules(e.target.value)} rows={3} />
      </label>
      <p className="v4-campaign-meta">
        경제적 대가 표시 안내는 자동으로 들어갑니다. 긍정적인 글을 요구하는 안내는 넣지 말아 주세요.
      </p>
      <label>
        블로거에게 받을 질문 (한 줄에 하나, 최대 5개)
        <textarea value={questions} onChange={(e) => setQuestions(e.target.value)} rows={4} />
      </label>
      <button type="submit" className="verification-button" disabled={busy || !storeId}>
        {busy ? "여는 중..." : "체험단 열기"}
      </button>
      {error && (
        <p className="verification-error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}

function Applicants({ campaign, onChanged }: { campaign: Campaign; onChanged: () => void }) {
  const [items, setItems] = useState<Applicant[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const result = await v4Request<{ applications: Applicant[] }>(
        `/api/v1/owner/campaigns/${campaign.id}/applications`,
      );
      setItems(result.applications);
    } catch (caught) {
      setError(errorText(caught));
    }
  }, [campaign.id]);

  useEffect(() => {
    void load();
  }, [load]);

  async function select(id: number) {
    setBusy(true);
    setError(null);
    try {
      await v4Request(`/api/v1/owner/applications/${id}/select`, { method: "POST" });
      await load();
      onChanged();
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setBusy(false);
    }
  }

  if (!items) return <p className="v4-campaign-meta">{error ?? "신청자를 불러오는 중입니다."}</p>;
  return (
    <div>
      {items.length === 0 && <p className="v4-campaign-meta">아직 신청자가 없습니다.</p>}
      <ul className="v4-table">
        {items.map((item) => (
          <li key={item.id}>
            <div className="v4-actions">
              <a href={`https://blog.naver.com/${item.blog_id}`} target="_blank" rel="noreferrer">
                {item.blog_id}
              </a>
              {item.verified && <span className="verification-badge">인증 블로그</span>}
              <span className="v4-campaign-meta">{APPLICATION_STATUS[item.status] ?? item.status}</span>
            </div>
            <span className="v4-campaign-meta">
              자체 분석 {item.snapshot_score ?? "—"}점 (관측 범위{" "}
              {item.snapshot_coverage === null ? "—" : `${Math.round(Number(item.snapshot_coverage) * 100)}%`}) · 최근
              30일 글 {item.posts_last_30_days ?? "—"}개 · 마지막 글 {item.days_since_last_post ?? "—"}일 전
            </span>
            <div className="rc-row rc-sincerity" data-slot="blog-sincerity">
              <span>블로그 성실도</span>
              <span className="v4-campaign-meta">곧 제공 예정</span>
            </div>
            {lowActivity(item) && (
              <span className="rc-warn">최근 글이 거의 없어요. 블로그를 직접 열어 보고 골라 주세요.</span>
            )}
            {item.message && <p>{item.message}</p>}
            {item.status === "applied" && (
              <button
                type="button"
                className="verification-button"
                disabled={busy || campaign.selected_count >= campaign.slots}
                onClick={() => select(item.id)}
              >
                선정하기
              </button>
            )}
          </li>
        ))}
      </ul>
      {error && (
        <p className="verification-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

export function CampaignFeedback({
  campaignId,
  campaignStatus = "recruiting",
}: {
  campaignId: number;
  campaignStatus?: string;
}) {
  const [view, setView] = useState<FeedbackView | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    v4Request<FeedbackView>(`/api/v1/owner/campaigns/${campaignId}/feedback`)
      .then((result) => {
        if (!cancelled) setView(result);
      })
      .catch((caught) => {
        if (!cancelled) setError(errorText(caught));
      });
    return () => {
      cancelled = true;
    };
  }, [campaignId]);

  if (!view) return <p className="v4-campaign-meta">{error ?? "피드백을 불러오는 중입니다."}</p>;
  const label = (key: string) => view.ratingItems.find((item) => item.key === key)?.label ?? key;

  return (
    <div className="v4-feedback" aria-label="비공개 피드백">
      <p className="v4-campaign-meta">
        비공개 피드백은 사장님만 봅니다. 블로거가 공개 글 주소를 제출한 뒤에 열립니다.
      </p>
      {view.scores.length > 0 && (
        <dl className="v4-scores">
          {view.scores.map((score) => (
            <div key={score.item}>
              <dt>{label(score.item)}</dt>
              <dd>
                {score.average} / 5 <span className="v4-campaign-meta">({score.count}명)</span>
              </dd>
            </div>
          ))}
        </dl>
      )}
      {view.participants.length === 0 && <p className="v4-campaign-meta">아직 선정한 블로거가 없습니다.</p>}
      <ul className="v4-table">
        {view.participants.map((item) => (
          <li key={item.application_id}>
            <div className="v4-actions">
              <strong>{item.blog_id}</strong>
              <span className="v4-campaign-meta">{APPLICATION_STATUS[item.status] ?? item.status}</span>
              {item.post_url ? (
                <a href={item.post_url} target="_blank" rel="noreferrer">
                  공개 글
                </a>
              ) : (
                <span className="v4-campaign-meta">글 미제출</span>
              )}
            </div>
            {item.feedback_locked && (
              <p className="v4-campaign-meta">피드백이 제출되었습니다. 공개 글 주소가 제출되면 열립니다.</p>
            )}
            {!item.feedback_submitted && <p className="v4-campaign-meta">피드백 미제출</p>}
            {item.ratings && (
              <>
                <p className="v4-campaign-meta">
                  {view.ratingItems.map((rating) => `${rating.label} ${item.ratings?.[rating.key] ?? "—"}`).join(" · ")}
                </p>
                <p>
                  <strong>좋았던 점</strong> {item.keep_text}
                </p>
                <p>
                  <strong>바뀌었으면 하는 점</strong> {item.improve_text}
                </p>
                {item.answers
                  ?.filter((answer) => answer.answer)
                  .map((answer) => (
                    <p key={answer.question}>
                      <strong>{answer.question}</strong> {answer.answer}
                    </p>
                  ))}
              </>
            )}
          </li>
        ))}
      </ul>
      <ReportPanel campaignId={campaignId} campaignStatus={campaignStatus} />
      {error && (
        <p className="verification-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

function fetchOwnerData() {
  return Promise.all([
    v4Request<{ stores: Store[] }>("/api/v1/owner/stores"),
    v4Request<{ campaigns: Campaign[] }>("/api/v1/owner/campaigns"),
    v4Request<{ roles: string[] }>("/api/v1/me/blogger-verification"),
  ]);
}

export function OwnerConsole({
  categories,
  defaultQuestions,
}: {
  categories: string[];
  defaultQuestions: string[];
}) {
  const [stores, setStores] = useState<Store[] | null>(null);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [openApplicants, setOpenApplicants] = useState<number | null>(null);
  const [openFeedback, setOpenFeedback] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const apply = useCallback(
    ([storeResult, campaignResult, roleResult]: Awaited<ReturnType<typeof fetchOwnerData>>) => {
      setStores(storeResult.stores);
      setCampaigns(campaignResult.campaigns);
      setIsAdmin(roleResult.roles.includes("admin"));
    },
    [],
  );

  const load = useCallback(async () => {
    try {
      apply(await fetchOwnerData());
    } catch (caught) {
      setError(errorText(caught));
    }
  }, [apply]);

  useEffect(() => {
    let cancelled = false;
    fetchOwnerData()
      .then((result) => {
        if (!cancelled) apply(result);
      })
      .catch((caught) => {
        if (!cancelled) setError(errorText(caught));
      });
    return () => {
      cancelled = true;
    };
  }, [apply]);

  async function changeStatus(id: number, status: string) {
    setError(null);
    try {
      await v4Request(`/api/v1/owner/campaigns/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      await load();
    } catch (caught) {
      setError(errorText(caught));
    }
  }

  if (!stores) {
    return <p className="v4-campaign-meta">{error ?? "불러오는 중입니다."}</p>;
  }
  const approved = stores.filter((store) => store.approved_at);
  const todos = ownerTodos(stores, campaigns);

  return (
    <>
      <section className="rc-paper rc-mono rc-today" aria-labelledby="owner-today">
        <div className="rc-head">
          <b id="owner-today">오늘 할 일</b>
          {todos.length > 0 ? `${todos.length}건` : "밀린 일 없음"}
        </div>
        {todos.length > 0 ? (
          <ol className="rc-todo-list">
            {todos.map((todo) => (
              <li key={todo.key}>
                <span aria-hidden="true">□</span>
                {todo.href ? <a href={todo.href}>{todo.text}</a> : <span>{todo.text}</span>}
              </li>
            ))}
          </ol>
        ) : (
          <p className="rc-note">새 신청이나 의견이 오면 여기에 적어 드릴게요.</p>
        )}
      </section>

      {isAdmin && (
        <p>
          <Link href="/admin/stores">관리자: 가게 승인 화면</Link>
        </p>
      )}
      {error && (
        <p className="verification-error" role="alert">
          {error}
        </p>
      )}

      <section className="v4-card" aria-labelledby="owner-stores">
        <h2 id="owner-stores">내 가게</h2>
        {stores.length > 0 ? (
          <ul className="v4-table">
            {stores.map((store) => {
              const state = storeState(store);
              return (
                <li key={store.id}>
                  <div className="v4-actions">
                    <strong>{store.name}</strong>
                    <span className={state.className}>{state.label}</span>
                  </div>
                  <span className="v4-campaign-meta">
                    {store.region} · {store.category}
                    {store.kakao_place_url && (
                      <>
                        {" · "}
                        <a href={store.kakao_place_url} target="_blank" rel="noreferrer">
                          카카오맵
                        </a>
                      </>
                    )}
                  </span>
                  {store.review_note && <span className="v4-campaign-meta">메모: {store.review_note}</span>}
                </li>
              );
            })}
          </ul>
        ) : (
          <p>아직 등록한 가게가 없습니다.</p>
        )}
        <StoreForm categories={categories} onCreated={load} />
      </section>

      <section className="v4-card" aria-labelledby="owner-campaigns">
        <h2 id="owner-campaigns">내 체험단</h2>
        {campaigns.length === 0 && <p>아직 연 체험단이 없습니다.</p>}
        <ul className="v4-table">
          {campaigns.map((campaign) => (
            <li key={campaign.id}>
              <div className="v4-actions">
                <Link href={`/campaigns/${campaign.id}`}>
                  <strong>{campaign.title}</strong>
                </Link>
                <span className="verification-badge pending">{CAMPAIGN_STATUS[campaign.status]}</span>
              </div>
              <span className="v4-campaign-meta">
                {campaign.store_name} · 선정 {campaign.selected_count}/{campaign.slots}명 · 신청{" "}
                {campaign.application_count}명 · 마감 {kst(campaign.apply_deadline)}
              </span>
              <div className="v4-actions">
                <button
                  type="button"
                  className="verification-button v4-button-secondary"
                  onClick={() => setOpenApplicants(openApplicants === campaign.id ? null : campaign.id)}
                >
                  {openApplicants === campaign.id ? "신청자 닫기" : "신청자 보기"}
                </button>
                {campaign.selected_count > 0 && (
                  <button
                    type="button"
                    className="verification-button v4-button-secondary"
                    onClick={() => setOpenFeedback(openFeedback === campaign.id ? null : campaign.id)}
                  >
                    {openFeedback === campaign.id ? "피드백 닫기" : "글·피드백 보기"}
                  </button>
                )}
                {campaign.status === "recruiting" && (
                  <button
                    type="button"
                    className="verification-button v4-button-secondary"
                    onClick={() => changeStatus(campaign.id, "closed")}
                  >
                    모집 마감
                  </button>
                )}
                {campaign.status === "closed" && (
                  <button
                    type="button"
                    className="verification-button v4-button-secondary"
                    onClick={() => changeStatus(campaign.id, "recruiting")}
                  >
                    모집 다시 열기
                  </button>
                )}
              </div>
              {openApplicants === campaign.id && <Applicants campaign={campaign} onChanged={load} />}
              {openFeedback === campaign.id && <CampaignFeedback campaignId={campaign.id} campaignStatus={campaign.status} />}
            </li>
          ))}
        </ul>

        <h2 id="owner-new-campaign">새 체험단 열기</h2>
        {approved.length > 0 ? (
          <CampaignForm stores={approved} defaultQuestions={defaultQuestions} onCreated={load} />
        ) : (
          <p className="v4-campaign-meta">가게 승인이 끝나면 체험단을 열 수 있습니다.</p>
        )}
      </section>
    </>
  );
}
