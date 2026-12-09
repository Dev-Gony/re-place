"use client";

import { useState } from "react";

import { v4Request } from "../../../lib/v4-client";
import { errorText } from "../../ui/receipt-ui";

/** Marks one notice as read in place; the list is drawn on the server. */
export function MarkReadButton({ id }: { id: number }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function markRead() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await v4Request(`/api/v1/me/notifications/${id}/read`, { method: "POST" });
      setDone(true);
    } catch (caught) {
      setError(errorText(caught, "처리하지 못했어요."));
      setBusy(false);
    }
  }

  if (done) return <span className="rc-tag is-muted">읽었어요</span>;

  return (
    <>
      <button type="button" className="rc-btn is-line is-small" onClick={markRead} disabled={busy}>
        {busy ? "..." : "읽음"}
      </button>
      {error && (
        <span className="rc-error" role="alert">
          {error}
        </span>
      )}
    </>
  );
}
