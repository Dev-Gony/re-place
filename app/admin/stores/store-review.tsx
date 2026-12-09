"use client";

import { useCallback, useEffect, useState } from "react";

import { v4Request } from "../../../lib/v4-client";
import { Blank, errorText, kstDateTime } from "../../ui/receipt-ui";

type Store = {
  id: number;
  name: string;
  region: string;
  category: string;
  kakao_place_url: string | null;
  approved_at: string | null;
  rejected_at: string | null;
  review_note: string | null;
  created_at: string;
};

type Filter = "pending" | "approved" | "rejected";

export function storeReviewState(store: Pick<Store, "approved_at" | "rejected_at">): Filter {
  if (store.approved_at) return "approved";
  if (store.rejected_at) return "rejected";
  return "pending";
}

const FILTERS: { key: Filter; label: string }[] = [
  { key: "pending", label: "승인 대기" },
  { key: "approved", label: "승인됨" },
  { key: "rejected", label: "반려" },
];

/** RPL-076: one store per card, waiting stores first, reject confirms in place. */
export function StoreReview() {
  const [stores, setStores] = useState<Store[] | null>(null);
  const [filter, setFilter] = useState<Filter>("pending");
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [confirmReject, setConfirmReject] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setStores((await v4Request<{ stores: Store[] }>("/api/v1/admin/stores")).stores);
    } catch (caught) {
      setError(errorText(caught, "불러오지 못했어요."));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function review(id: number, decision: "approve" | "reject") {
    if (busy) return;
    if (decision === "reject" && confirmReject !== id) {
      setConfirmReject(id);
      return;
    }
    setConfirmReject(null);
    setBusy(true);
    setError(null);
    try {
      await v4Request(`/api/v1/admin/stores/${id}/review`, {
        method: "POST",
        body: JSON.stringify({ decision, note: notes[id] ?? "" }),
      });
      await load();
    } catch (caught) {
      setError(errorText(caught, "처리하지 못했어요."));
    } finally {
      setBusy(false);
    }
  }

  if (!stores) {
    return (
      <section className="rc-sheet">
        <p className="rc-note">{error ?? "가게를 불러오고 있어요."}</p>
      </section>
    );
  }

  const counts = Object.fromEntries(FILTERS.map((item) => [item.key, stores.filter((store) => storeReviewState(store) === item.key).length]));
  const shown = stores.filter((store) => storeReviewState(store) === filter);

  return (
    <div className="rc-stack">
      <div className="rc-tabs" role="tablist" aria-label="가게 승인 상태">
        {FILTERS.map((item) => (
          <button key={item.key} type="button" role="tab" aria-selected={filter === item.key} onClick={() => setFilter(item.key)}>
            {item.label}
            <small>{counts[item.key]}</small>
          </button>
        ))}
      </div>
      {error && (
        <p className="rc-error" role="alert">
          {error}
        </p>
      )}
      {shown.length === 0 ? (
        <Blank cobalt title={filter === "pending" ? "확인할 가게가 없어요." : "이 칸에는 아직 없어요."} />
      ) : (
        <ul className="rc-cards">
          {shown.map((store) => (
            <li key={store.id}>
              <article className="rc-card" aria-label={`${store.name} 승인`}>
                <div className="rc-card-top">
                  <div>
                    <small>
                      {store.region} · {store.category} · {kstDateTime(store.created_at)} 요청
                    </small>
                    <h3>{store.name}</h3>
                  </div>
                  {filter === "rejected" ? (
                    <span className="rc-stamp">반려</span>
                  ) : (
                    <span className={filter === "approved" ? "rc-tag is-blue" : "rc-tag is-hi"}>
                      {filter === "approved" ? "승인됨" : "승인 대기"}
                    </span>
                  )}
                </div>
                <ul className="rc-howto">
                  <li>실제로 운영 중인 가게인가요?</li>
                  <li>
                    {store.kakao_place_url ? (
                      <>
                        <a href={store.kakao_place_url} target="_blank" rel="noreferrer">
                          카카오맵 장소
                        </a>
                        가 가게 이름·지역과 맞나요?
                      </>
                    ) : (
                      "카카오맵 링크가 없어요. 이름과 지역으로 직접 찾아 확인해 주세요."
                    )}
                  </li>
                </ul>
                <label className="rc-field">
                  사장님께 남길 메모 (선택)
                  <input
                    maxLength={200}
                    value={notes[store.id] ?? store.review_note ?? ""}
                    onChange={(event) => setNotes({ ...notes, [store.id]: event.target.value })}
                  />
                </label>
                <div className="rc-card-foot">
                  {filter !== "approved" && (
                    <button type="button" className="rc-btn is-blue" disabled={busy} onClick={() => review(store.id, "approve")}>
                      승인
                    </button>
                  )}
                  {filter !== "rejected" && (
                    <button
                      type="button"
                      className={confirmReject === store.id ? "rc-btn rc-btn-danger" : "rc-btn is-line"}
                      disabled={busy}
                      onBlur={() => setConfirmReject((current) => (current === store.id ? null : current))}
                      onClick={() => review(store.id, "reject")}
                    >
                      {confirmReject === store.id ? "정말 반려하기" : "반려"}
                    </button>
                  )}
                </div>
              </article>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
