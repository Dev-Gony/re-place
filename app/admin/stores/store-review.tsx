"use client";

import { useCallback, useEffect, useState } from "react";

import { v4Request } from "../../../lib/v4-client";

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

export function StoreReview() {
  const [stores, setStores] = useState<Store[] | null>(null);
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setStores((await v4Request<{ stores: Store[] }>("/api/v1/admin/stores")).stores);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "불러오지 못했습니다.");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function review(id: number, decision: "approve" | "reject") {
    setBusy(true);
    setError(null);
    try {
      await v4Request(`/api/v1/admin/stores/${id}/review`, {
        method: "POST",
        body: JSON.stringify({ decision, note: notes[id] ?? "" }),
      });
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "처리하지 못했습니다.");
    } finally {
      setBusy(false);
    }
  }

  if (!stores) return <p className="v4-campaign-meta">{error ?? "불러오는 중입니다."}</p>;

  return (
    <section className="v4-card">
      {stores.length === 0 && <p>등록된 가게가 없습니다.</p>}
      <ul className="v4-table">
        {stores.map((store) => (
          <li key={store.id}>
            <div className="v4-actions">
              <strong>{store.name}</strong>
              <span className={store.approved_at ? "verification-badge" : "verification-badge pending"}>
                {store.approved_at ? "승인됨" : store.rejected_at ? "반려" : "승인 대기"}
              </span>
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
            <div className="v4-actions v4-form">
              <input
                placeholder="사장님께 남길 메모 (선택)"
                maxLength={200}
                value={notes[store.id] ?? store.review_note ?? ""}
                onChange={(e) => setNotes({ ...notes, [store.id]: e.target.value })}
              />
              <button type="button" className="verification-button" disabled={busy} onClick={() => review(store.id, "approve")}>
                승인
              </button>
              <button
                type="button"
                className="verification-button v4-button-secondary"
                disabled={busy}
                onClick={() => review(store.id, "reject")}
              >
                반려
              </button>
            </div>
          </li>
        ))}
      </ul>
      {error && (
        <p className="verification-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
