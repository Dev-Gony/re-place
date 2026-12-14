"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";

import { v4Request, V4RequestError } from "../../lib/v4-client";
import { Blank, errorText, kstDateTime, shortDate } from "../ui/receipt-ui";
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

export type OwnerTab = "today" | "campaigns" | "new" | "stores";

const TABS: { key: OwnerTab; label: string }[] = [
  { key: "today", label: "오늘" },
  { key: "campaigns", label: "내 체험단" },
  { key: "new", label: "새 체험단" },
  { key: "stores", label: "내 가게" },
];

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
  if (store.approved_at) return { label: "승인됨", stamp: false };
  if (store.rejected_at) return { label: "반려", stamp: true };
  return { label: "승인 대기", stamp: false };
}

/** A quiet blog is a hint, not a verdict: the owner still decides. */
export function lowActivity(item: Pick<Applicant, "posts_last_30_days" | "days_since_last_post">) {
  const recent = item.posts_last_30_days === null ? null : Number(item.posts_last_30_days);
  const since = item.days_since_last_post === null ? null : Number(item.days_since_last_post);
  return recent === 0 || (since !== null && since > 60);
}

type Todo = { key: string; text: string; go?: { tab: OwnerTab; campaignId?: number; view?: CampaignView } };

/** RPL-074/076: what the owner should do today, computed from stores and campaigns. */
export function ownerTodos(stores: Store[], campaigns: Campaign[], now = Date.now()): Todo[] {
  const todos: Todo[] = [];
  if (stores.length === 0) {
    todos.push({ key: "store", text: "가게를 먼저 등록해 주세요.", go: { tab: "stores" } });
  }
  for (const store of stores) {
    if (!store.approved_at && !store.rejected_at) {
      todos.push({ key: `store-${store.id}`, text: `${store.name}: 운영자가 확인하고 있어요.` });
    }
    if (store.rejected_at) {
      todos.push({ key: `store-rejected-${store.id}`, text: `${store.name}: 반려됐어요. 메모를 확인해 주세요.`, go: { tab: "stores" } });
    }
  }
  if (stores.some((store) => store.approved_at) && campaigns.length === 0) {
    todos.push({ key: "open", text: "첫 체험단을 열어 보세요.", go: { tab: "new" } });
  }
  for (const campaign of campaigns) {
    const waiting = campaign.application_count - campaign.selected_count;
    if (campaign.status === "recruiting" && waiting > 0 && campaign.selected_count < campaign.slots) {
      todos.push({
        key: `pick-${campaign.id}`,
        text: `${campaign.title}: 신청자 ${waiting}명을 살펴보고 골라 주세요.`,
        go: { tab: "campaigns", campaignId: campaign.id, view: "applicants" },
      });
    }
    const visitEnded = Date.parse(`${campaign.visit_to}T23:59:59+09:00`) < now;
    if (campaign.selected_count > 0 && visitEnded && campaign.status !== "canceled") {
      todos.push({
        key: `feedback-${campaign.id}`,
        text: `${campaign.title}: 방문이 끝났어요. 받은 의견을 확인해 보세요.`,
        go: { tab: "campaigns", campaignId: campaign.id, view: "feedback" },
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

function kstInputToIso(value: string) {
  return value ? new Date(`${value}:00+09:00`).toISOString() : "";
}

/* ---------------- stores ---------------- */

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
  const [done, setDone] = useState<string | null>(null);

  async function search() {
    setError(null);
    try {
      const result = await v4Request<{ places: Place[] }>(`/api/v1/owner/places?q=${encodeURIComponent(query)}`);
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
    if (busy) return;
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      await v4Request("/api/v1/owner/stores", {
        method: "POST",
        body: JSON.stringify({ name, region, category, kakaoPlace: placeLink || null }),
      });
      setDone(`${name} 등록을 요청했어요. 운영자가 확인하면 체험단을 열 수 있어요.`);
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
    <form className="rc-form" onSubmit={submit} aria-busy={busy}>
      <div className="rc-fields">
        <label className="rc-field">
          가게 이름
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required />
        </label>
        <label className="rc-field">
          지역 (예: 서울 성수동)
          <input value={region} onChange={(e) => setRegion(e.target.value)} maxLength={40} required />
        </label>
        <label className="rc-field">
          업종
          <select value={category} onChange={(e) => setCategory(e.target.value)}>
            {categories.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </label>
      </div>

      {searchAvailable && (
        <div className="rc-fields rc-fields-end">
          <label className="rc-field">
            카카오맵에서 가게 찾기 (선택)
            <input value={query} onChange={(e) => setQuery(e.target.value)} maxLength={50} />
          </label>
          <button type="button" className="rc-btn is-line" onClick={search} disabled={query.trim().length < 2}>
            검색
          </button>
        </div>
      )}
      {places && (
        <ul className="rc-lines">
          {places.length === 0 && <li className="rc-line is-form">검색 결과가 없어요.</li>}
          {places.map((place) => (
            <li key={place.placeId} className="rc-line">
              <span className="rc-line-when">{placeLink === place.placeUrl ? <b>✓</b> : null}</span>
              <span className="rc-line-main">
                <strong>{place.label}</strong>
                <span>{place.address}</span>
              </span>
              <span className="rc-line-side">
                <button type="button" className="rc-btn is-line is-small" onClick={() => setPlaceLink(place.placeUrl)}>
                  이 장소로
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
      <label className="rc-field">
        카카오맵 장소 링크 (선택, 예: https://place.map.kakao.com/12345)
        <input value={placeLink} onChange={(e) => setPlaceLink(e.target.value)} maxLength={200} />
        <small>가게 이름과 지역은 입력하신 값만 저장합니다. 카카오맵에서는 장소 번호와 링크만 저장합니다.</small>
      </label>
      <button type="submit" className="rc-btn is-blue" disabled={busy}>
        {busy ? "등록 중..." : "가게 등록 요청"}
      </button>
      {done && <p className="rc-ok">{done}</p>}
      {error && (
        <p className="rc-error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}

function StoresTab({ stores, categories, onChanged }: { stores: Store[]; categories: string[]; onChanged: () => void }) {
  return (
    <div className="rc-split">
      <section className="rc-sheet rc-mono" aria-labelledby="owner-stores">
        <div className="rc-head">
          <b id="owner-stores">내 가게</b>
          {stores.length > 0 ? `${stores.length}곳` : "아직 없음"}
        </div>
        {stores.length === 0 ? (
          <Blank title="아직 등록한 가게가 없어요.">옆에서 가게를 등록하면 운영자가 실제 가게인지 확인하고 승인해요.</Blank>
        ) : (
          <ul className="rc-lines">
            {stores.map((store) => {
              const state = storeState(store);
              return (
                <li key={store.id} className="rc-line">
                  <span className="rc-line-when">
                    <b>{store.approved_at ? "✓" : "…"}</b>
                  </span>
                  <span className="rc-line-main">
                    <strong>{store.name}</strong>
                    <span>
                      {store.region} · {store.category}
                      {store.review_note ? ` · 메모: ${store.review_note}` : ""}
                    </span>
                    {store.kakao_place_url && (
                      <a href={store.kakao_place_url} target="_blank" rel="noreferrer">
                        카카오맵
                      </a>
                    )}
                  </span>
                  <span className="rc-line-side">
                    {state.stamp ? <span className="rc-stamp">{state.label}</span> : <span className={store.approved_at ? "rc-tag is-blue" : "rc-tag is-hi"}>{state.label}</span>}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>
      <section className="rc-sheet" aria-labelledby="owner-store-form">
        <div className="rc-sheet-head">
          <h2 id="owner-store-form">가게 등록</h2>
          <span>무료 · 계약 없음</span>
        </div>
        <StoreForm categories={categories} onCreated={onChanged} />
      </section>
    </div>
  );
}

/* ---------------- new campaign (step by step) ---------------- */

const WIZARD = ["무엇을", "언제", "무엇을 물을지", "확인"] as const;

function CampaignWizard({
  stores,
  defaultQuestions,
  onCreated,
}: {
  stores: Store[];
  defaultQuestions: string[];
  onCreated: (title: string) => void;
}) {
  const [step, setStep] = useState(0);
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
  const lock = useRef(false);

  const store = stores.find((item) => String(item.id) === storeId);
  const stepOk = [
    Boolean(storeId && title.trim() && offer.trim() && Number(slots) >= 1 && Number(slots) <= 20),
    Boolean(visitFrom && visitTo && deadline && visitFrom <= visitTo),
    lines(questions).length > 0 && lines(questions).length <= 5 && lines(rules).length <= 5,
    true,
  ];

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (step < WIZARD.length - 1) {
      if (stepOk[step]) setStep(step + 1);
      return;
    }
    if (lock.current) return;
    lock.current = true;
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
      onCreated(title);
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return (
    <form className="rc-split" onSubmit={submit} aria-busy={busy}>
      <section className="rc-sheet" aria-labelledby="owner-new-campaign">
        <div className="rc-sheet-head">
          <h2 id="owner-new-campaign">새 체험단 열기</h2>
          <span>
            {step + 1}/{WIZARD.length}
          </span>
        </div>
        <ol className="rc-wizard" aria-label="만드는 단계">
          {WIZARD.map((label, index) => (
            <li key={label} className={index < step ? "is-done" : index === step ? "is-now" : ""} aria-current={index === step ? "step" : undefined}>
              {label}
            </li>
          ))}
        </ol>

        {step === 0 && (
          <fieldset>
            <legend>무엇을 제공하나요</legend>
            <div className="rc-fields">
              <label className="rc-field">
                가게
                <select value={storeId} onChange={(e) => setStoreId(e.target.value)}>
                  {stores.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="rc-field">
                모집 인원 (1~20)
                <input type="number" min={1} max={20} value={slots} onChange={(e) => setSlots(e.target.value)} required />
              </label>
            </div>
            <label className="rc-field">
              제목
              <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} required placeholder="예: 겨울 신메뉴 들깨칼국수 체험" />
            </label>
            <label className="rc-field">
              제공 내역 (예: 2인 코스 식사)
              <textarea value={offer} onChange={(e) => setOffer(e.target.value)} maxLength={300} rows={2} required />
            </label>
          </fieldset>
        )}

        {step === 1 && (
          <fieldset>
            <legend>언제 오면 되나요</legend>
            <div className="rc-fields">
              <label className="rc-field">
                방문 시작일
                <input type="date" value={visitFrom} onChange={(e) => setVisitFrom(e.target.value)} required />
              </label>
              <label className="rc-field">
                방문 종료일
                <input type="date" value={visitTo} min={visitFrom || undefined} onChange={(e) => setVisitTo(e.target.value)} required />
              </label>
            </div>
            <label className="rc-field">
              신청 마감 (한국 시간)
              <input type="datetime-local" value={deadline} onChange={(e) => setDeadline(e.target.value)} required />
              <small>마감 뒤에 신청자를 보고 고를 시간을 넉넉히 두세요.</small>
            </label>
          </fieldset>
        )}

        {step === 2 && (
          <fieldset>
            <legend>블로거에게 무엇을 물을까요</legend>
            <label className="rc-field">
              블로거에게 받을 질문 (한 줄에 하나, 최대 5개)
              <textarea value={questions} onChange={(e) => setQuestions(e.target.value)} rows={4} />
              <small>답은 공개 글이 아니라 사장님께만 전달돼요.</small>
            </label>
            <label className="rc-field">
              글 작성 안내 (한 줄에 하나, 최대 5개, 선택)
              <textarea value={rules} onChange={(e) => setRules(e.target.value)} rows={3} />
              <small>경제적 대가 표시 안내는 자동으로 들어가요. 긍정적인 글을 요구하는 안내는 넣지 말아 주세요.</small>
            </label>
          </fieldset>
        )}

        {step === 3 && <p className="rc-ok">오른쪽 미리보기를 확인하고 체험단을 열어 주세요. 열면 바로 모집 중으로 보여요.</p>}

        <div className="rc-form-actions">
          {step > 0 && (
            <button type="button" className="rc-btn is-line" onClick={() => setStep(step - 1)}>
              이전
            </button>
          )}
          <button type="submit" className="rc-btn is-blue" disabled={busy || !stepOk[step]}>
            {step < WIZARD.length - 1 ? "다음" : busy ? "여는 중..." : "체험단 열기"}
          </button>
        </div>
        {error && (
          <p className="rc-error" role="alert">
            {error}
          </p>
        )}
      </section>

      <aside className="rc-sheet rc-mono" aria-label="체험단 미리보기">
        <div className="rc-head">
          <b>{store?.name ?? "가게"}</b>체험단 미리보기
        </div>
        <strong className="rc-paper-h">{title || "제목"}</strong>
        <div className="rc-row">
          <span>제공</span>
          <span>{offer || "—"}</span>
        </div>
        <div className="rc-row">
          <span>모집</span>
          <span>{slots || "—"}명</span>
        </div>
        <div className="rc-row">
          <span>방문</span>
          <span>{visitFrom ? `${shortDate(visitFrom)} ~ ${shortDate(visitTo)}` : "—"}</span>
        </div>
        <div className="rc-row">
          <span>신청 마감</span>
          <span>{deadline ? kstDateTime(kstInputToIso(deadline)) : "—"}</span>
        </div>
        <div className="rc-row">
          <span>질문</span>
          <span>{lines(questions).length}개</span>
        </div>
        <div className="rc-hr" />
        <div className="rc-row rc-total">
          <span>광고비·수수료</span>
          <span>0원</span>
        </div>
      </aside>
    </form>
  );
}

/* ---------------- one campaign ---------------- */

type CampaignView = "applicants" | "feedback" | "report";

function Applicants({ campaign, onChanged }: { campaign: Campaign; onChanged: () => void }) {
  const [items, setItems] = useState<Applicant[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const result = await v4Request<{ applications: Applicant[] }>(`/api/v1/owner/campaigns/${campaign.id}/applications`);
      setItems(result.applications);
    } catch (caught) {
      setError(errorText(caught));
    }
  }, [campaign.id]);

  useEffect(() => {
    void load();
  }, [load]);

  async function select(id: number) {
    if (busy) return;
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

  if (!items) return <p className="rc-note">{error ?? "신청자를 불러오고 있어요."}</p>;
  const full = campaign.selected_count >= campaign.slots;
  const sorted = [...items].sort((a, b) => Number(b.status === "applied") - Number(a.status === "applied"));

  return (
    <div className="rc-stack">
      <p className="rc-note">
        블로그를 직접 열어 보고, 꾸준히 성의 있게 쓰는 분을 골라 주세요. 선정 {campaign.selected_count}/{campaign.slots}명
        {full ? " · 자리가 다 찼어요." : ""}
      </p>
      {items.length === 0 && <Blank title="아직 신청자가 없어요.">신청이 오면 오늘 할 일에 알려 드려요.</Blank>}
      <ul className="rc-cards">
        {sorted.map((item) => (
          <li key={item.id}>
            <article className={item.status === "applied" ? "rc-card" : "rc-card is-active"} aria-label={`${item.blog_id} 신청`}>
              <div className="rc-card-top">
                <div>
                  <small>{APPLICATION_STATUS[item.status] ?? item.status}</small>
                  <h3>
                    <a href={`https://blog.naver.com/${item.blog_id}`} target="_blank" rel="noreferrer">
                      {item.blog_id}
                    </a>
                  </h3>
                </div>
                {item.verified && <span className="rc-tag is-blue">인증 블로그</span>}
              </div>
              <div className="rc-mono">
                <div className="rc-row">
                  <span>자체 분석</span>
                  <span>
                    {item.snapshot_score ?? "—"}점 · 관측{" "}
                    {item.snapshot_coverage === null ? "—" : `${Math.round(Number(item.snapshot_coverage) * 100)}%`}
                  </span>
                </div>
                <div className="rc-row">
                  <span>최근 30일 글</span>
                  <span>{item.posts_last_30_days ?? "—"}개</span>
                </div>
                <div className="rc-row">
                  <span>마지막 글</span>
                  <span>{item.days_since_last_post ?? "—"}일 전</span>
                </div>
                <div className="rc-row rc-sincerity" data-slot="blog-sincerity">
                  <span>블로그 성실도</span>
                  <span className="rc-note">곧 제공 예정</span>
                </div>
              </div>
              {lowActivity(item) && <span className="rc-warn">최근 글이 거의 없어요. 블로그를 직접 열어 보고 골라 주세요.</span>}
              {item.message && (
                <blockquote className="rc-quote">
                  <b>사장님께 한마디</b>
                  {item.message}
                </blockquote>
              )}
              {item.status === "applied" && (
                <button type="button" className="rc-btn is-blue" disabled={busy || full} onClick={() => select(item.id)}>
                  선정하기
                </button>
              )}
            </article>
          </li>
        ))}
      </ul>
      {error && (
        <p className="rc-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

export function CampaignFeedback({ campaignId }: { campaignId: number; campaignStatus?: string }) {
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

  if (!view) return <p className="rc-note">{error ?? "피드백을 불러오고 있어요."}</p>;
  const label = (key: string) => view.ratingItems.find((item) => item.key === key)?.label ?? key;

  return (
    <div className="rc-stack" aria-label="비공개 피드백">
      <p className="rc-note">비공개 피드백은 사장님만 봅니다. 블로거가 공개 글 주소를 제출한 뒤에 열립니다.</p>
      {view.scores.length > 0 && (
        <div className="rc-avg">
          {view.scores.map((score) => (
            <div key={score.item}>
              <span>{label(score.item)}</span>
              <b>{score.average} / 5</b>
              <span>{score.count}명</span>
            </div>
          ))}
        </div>
      )}
      {view.participants.length === 0 && <Blank title="아직 선정한 블로거가 없어요.">신청자 칸에서 블로거를 골라 주세요.</Blank>}
      <ul className="rc-cards">
        {view.participants.map((item) => (
          <li key={item.application_id}>
            <article className="rc-card" aria-label={`${item.blog_id} 의견`}>
              <div className="rc-card-top">
                <div>
                  <small>{APPLICATION_STATUS[item.status] ?? item.status}</small>
                  <h3>{item.blog_id}</h3>
                </div>
                {item.post_url ? (
                  <a href={item.post_url} target="_blank" rel="noreferrer" className="rc-tag">
                    공개 글
                  </a>
                ) : (
                  <span className="rc-tag is-muted">글 미제출</span>
                )}
              </div>
              {item.feedback_locked && <p className="rc-note">피드백이 제출되었습니다. 공개 글 주소가 제출되면 열립니다.</p>}
              {!item.feedback_submitted && <p className="rc-note">피드백 미제출</p>}
              {item.ratings && (
                <>
                  <p className="rc-note rc-mono">
                    {view.ratingItems.map((rating) => `${rating.label} ${item.ratings?.[rating.key] ?? "—"}`).join(" · ")}
                  </p>
                  <blockquote className="rc-quote">
                    <b>좋았던 점</b>
                    {item.keep_text}
                  </blockquote>
                  <blockquote className="rc-quote is-improve">
                    <b>바뀌었으면 하는 점</b>
                    {item.improve_text}
                  </blockquote>
                  {item.answers
                    ?.filter((answer) => answer.answer)
                    .map((answer) => (
                      <blockquote key={answer.question} className="rc-quote">
                        <b>{answer.question}</b>
                        {answer.answer}
                      </blockquote>
                    ))}
                </>
              )}
            </article>
          </li>
        ))}
      </ul>
    </div>
  );
}

function CampaignDesk({
  campaign,
  initialView,
  onBack,
  onChanged,
}: {
  campaign: Campaign;
  initialView: CampaignView;
  onBack: () => void;
  onChanged: () => void;
}) {
  const [view, setView] = useState<CampaignView>(initialView);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function changeStatus(status: string) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await v4Request(`/api/v1/owner/campaigns/${campaign.id}`, { method: "PATCH", body: JSON.stringify({ status }) });
      onChanged();
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setBusy(false);
    }
  }

  const views: { key: CampaignView; label: string; count?: number }[] = [
    { key: "applicants", label: "신청자", count: campaign.application_count },
    { key: "feedback", label: "진행·의견", count: campaign.selected_count },
    { key: "report", label: "리포트" },
  ];

  return (
    <section className="rc-sheet" aria-labelledby="owner-desk-title">
      <button type="button" className="rc-btn is-line is-small" onClick={onBack}>
        ← 체험단 목록
      </button>
      <div className="rc-sheet-head">
        <div>
          <span>
            {campaign.store_name} · {CAMPAIGN_STATUS[campaign.status] ?? campaign.status}
          </span>
          <h2 id="owner-desk-title">{campaign.title}</h2>
        </div>
        <div className="rc-form-actions">
          <Link href={`/campaigns/${campaign.id}`} className="rc-btn is-line is-small">
            공개 페이지
          </Link>
          {campaign.status === "recruiting" && (
            <button type="button" className="rc-btn is-small" disabled={busy} onClick={() => changeStatus("closed")}>
              모집 마감
            </button>
          )}
          {campaign.status === "closed" && (
            <button type="button" className="rc-btn is-small" disabled={busy} onClick={() => changeStatus("recruiting")}>
              모집 다시 열기
            </button>
          )}
        </div>
      </div>
      <p className="rc-note rc-mono">
        선정 {campaign.selected_count}/{campaign.slots}명 · 신청 {campaign.application_count}명 · 방문 {shortDate(campaign.visit_from)}~
        {shortDate(campaign.visit_to)} · 마감 {kstDateTime(campaign.apply_deadline)}
      </p>
      <div className="rc-tabs is-paper" role="tablist" aria-label="체험단 보기">
        {views.map((item) => (
          <button key={item.key} type="button" role="tab" aria-selected={view === item.key} onClick={() => setView(item.key)}>
            {item.label}
            {item.count !== undefined && <small>{item.count}</small>}
          </button>
        ))}
      </div>
      <div role="tabpanel">
        {view === "applicants" && <Applicants campaign={campaign} onChanged={onChanged} />}
        {view === "feedback" && <CampaignFeedback campaignId={campaign.id} />}
        {view === "report" && <ReportPanel campaignId={campaign.id} campaignStatus={campaign.status} />}
      </div>
      {error && (
        <p className="rc-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}

function CampaignList({ campaigns, onOpen, onNew }: { campaigns: Campaign[]; onOpen: (id: number) => void; onNew: () => void }) {
  if (campaigns.length === 0) {
    return (
      <div className="rc-stack">
        <Blank cobalt title="아직 연 체험단이 없어요.">
          가게 승인이 끝나면 새 체험단에서 몇 분 만에 열 수 있어요.
        </Blank>
        <button type="button" className="rc-btn is-hi" onClick={onNew}>
          새 체험단 열기
        </button>
      </div>
    );
  }
  return (
    <ul className="rc-cards" aria-label="내 체험단 목록">
      {campaigns.map((campaign) => {
        const waiting = campaign.application_count - campaign.selected_count;
        return (
          <li key={campaign.id}>
            <article className="rc-card">
              <div className="rc-card-top">
                <div>
                  <small>{campaign.store_name}</small>
                  <h3>{campaign.title}</h3>
                </div>
                {campaign.status === "recruiting" ? (
                  <span className="rc-tag is-hi">모집 중</span>
                ) : (
                  <span className="rc-stamp">{CAMPAIGN_STATUS[campaign.status] ?? campaign.status}</span>
                )}
              </div>
              <div className="rc-mono">
                <div className="rc-row">
                  <span>선정</span>
                  <span>
                    {campaign.selected_count}/{campaign.slots}명
                  </span>
                </div>
                <div className="rc-row">
                  <span>신청</span>
                  <span>{campaign.application_count}명</span>
                </div>
                <div className="rc-row">
                  <span>신청 마감</span>
                  <span>{kstDateTime(campaign.apply_deadline)}</span>
                </div>
              </div>
              {campaign.status === "recruiting" && waiting > 0 && campaign.selected_count < campaign.slots && (
                <p className="rc-card-next is-todo">고를 신청자 {waiting}명</p>
              )}
              <button type="button" className="rc-btn is-blue" onClick={() => onOpen(campaign.id)}>
                신청자·의견 보기
              </button>
            </article>
          </li>
        );
      })}
    </ul>
  );
}

/* ---------------- console ---------------- */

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
  initialTab = "today",
}: {
  categories: string[];
  defaultQuestions: string[];
  initialTab?: OwnerTab;
}) {
  const [tab, setTab] = useState<OwnerTab>(initialTab);
  const [stores, setStores] = useState<Store[] | null>(null);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [open, setOpen] = useState<{ id: number; view: CampaignView } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const apply = useCallback(([storeResult, campaignResult, roleResult]: Awaited<ReturnType<typeof fetchOwnerData>>) => {
    setStores(storeResult.stores);
    setCampaigns(campaignResult.campaigns);
    setIsAdmin(roleResult.roles.includes("admin"));
  }, []);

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

  function go(next: OwnerTab, campaignId?: number, view: CampaignView = "applicants") {
    setTab(next);
    setNotice(null);
    setOpen(campaignId ? { id: campaignId, view } : null);
    if (typeof window !== "undefined") {
      window.history.replaceState(null, "", next === "today" ? "/owner" : `/owner?tab=${next}`);
    }
  }

  if (!stores) {
    return (
      <section className="rc-sheet" aria-live="polite">
        <p className="rc-note">{error ?? "가게와 체험단을 불러오고 있어요."}</p>
      </section>
    );
  }

  const approved = stores.filter((store) => store.approved_at);
  const todos = ownerTodos(stores, campaigns);
  const recruiting = campaigns.filter((campaign) => campaign.status === "recruiting").length;
  const waiting = campaigns.reduce(
    (sum, campaign) => sum + (campaign.status === "recruiting" ? Math.max(campaign.application_count - campaign.selected_count, 0) : 0),
    0,
  );
  const opened = open ? campaigns.find((campaign) => campaign.id === open.id) : null;

  return (
    <div className="rc-stack">
      <div className="rc-tabs" role="tablist" aria-label="사장님 화면">
        {TABS.map((item) => (
          <button key={item.key} type="button" role="tab" aria-selected={tab === item.key} onClick={() => go(item.key)}>
            {item.label}
            {item.key === "campaigns" && campaigns.length > 0 && <small>{campaigns.length}</small>}
            {item.key === "stores" && stores.length > 0 && <small>{stores.length}</small>}
          </button>
        ))}
      </div>

      {error && (
        <p className="rc-error" role="alert">
          {error}
        </p>
      )}
      {notice && <p className="rc-ok">{notice}</p>}

      {tab === "today" && (
        <>
          <div className="rc-counts" role="list" aria-label="가게 요약">
            {[
              { label: "모집 중", value: recruiting },
              { label: "고를 신청자", value: waiting, hot: waiting > 0 },
              { label: "승인된 가게", value: approved.length },
              { label: "할 일", value: todos.length, hot: todos.length > 0 },
            ].map((item) => (
              <div key={item.label} role="listitem" className={item.hot ? "rc-count is-hot" : "rc-count"}>
                <span>{item.label}</span>
                <b>{item.value}</b>
              </div>
            ))}
          </div>
          <div className="rc-split">
            <section className="rc-sheet rc-mono rc-today" aria-labelledby="owner-today">
              <div className="rc-head">
                <b id="owner-today">오늘 할 일</b>
                {todos.length > 0 ? `${todos.length}건` : "밀린 일 없음"}
              </div>
              {todos.length > 0 ? (
                <ul className="rc-lines">
                  {todos.map((todo, index) => (
                    <li key={todo.key} className={index === 0 ? "rc-line is-hot" : "rc-line"}>
                      <span className="rc-line-when" aria-hidden="true">
                        <b>{index + 1}</b>
                      </span>
                      <span className="rc-line-main">
                        <strong>{todo.text}</strong>
                      </span>
                      <span className="rc-line-side">
                        {todo.go && (
                          <button
                            type="button"
                            className="rc-btn is-blue is-small"
                            onClick={() => go(todo.go!.tab, todo.go!.campaignId, todo.go!.view)}
                          >
                            하러 가기
                          </button>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="rc-note">새 신청이나 의견이 오면 여기에 적어 드릴게요.</p>
              )}
            </section>
            <section className="rc-sheet" aria-labelledby="owner-how">
              <div className="rc-sheet-head">
                <h2 id="owner-how">이렇게 진행돼요</h2>
                <span>모두 0원</span>
              </div>
              <ol className="rc-howto">
                <li>가게를 등록하면 운영자가 실제 가게인지 확인해요.</li>
                <li>제공할 메뉴와 방문 기간, 궁금한 점을 적어 체험단을 열어요.</li>
                <li>신청자의 블로그를 직접 보고 성의 있는 분을 골라요.</li>
                <li>공개 글과 따로, 사장님께만 보이는 의견을 받아요.</li>
                <li>의견으로 바꾼 점을 기록하면 블로거에게 알려 드려요.</li>
              </ol>
              {isAdmin && (
                <Link href="/admin/stores" className="rc-btn is-line">
                  관리자: 가게 승인 화면
                </Link>
              )}
            </section>
          </div>
        </>
      )}

      {tab === "campaigns" &&
        (opened ? (
          <CampaignDesk
            key={opened.id}
            campaign={opened}
            initialView={open?.view ?? "applicants"}
            onBack={() => setOpen(null)}
            onChanged={() => void load()}
          />
        ) : (
          <CampaignList campaigns={campaigns} onOpen={(id) => setOpen({ id, view: "applicants" })} onNew={() => go("new")} />
        ))}

      {tab === "new" &&
        (approved.length > 0 ? (
          <CampaignWizard
            stores={approved}
            defaultQuestions={defaultQuestions}
            onCreated={(title) => {
              void load();
              go("campaigns");
              setNotice(`${title} 체험단을 열었어요. 신청이 오면 오늘 할 일에 알려 드려요.`);
            }}
          />
        ) : (
          <section className="rc-sheet">
            <Blank title="가게 승인이 끝나면 체험단을 열 수 있어요.">
              {stores.length === 0 ? "먼저 내 가게에서 가게를 등록해 주세요." : "운영자가 가게를 확인하고 있어요."}
            </Blank>
            {stores.length === 0 && (
              <button type="button" className="rc-btn is-blue" onClick={() => go("stores")}>
                가게 등록하러 가기
              </button>
            )}
          </section>
        ))}

      {tab === "stores" && <StoresTab stores={stores} categories={categories} onChanged={() => void load()} />}
    </div>
  );
}
