"use client";

import Link from "next/link";
import { useEffect } from "react";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[Re:Place] page render failed", {
      digest: error.digest ?? "unknown",
    });
  }, [error]);

  return (
    <main className="rc-page">
      <div className="rc-screen rc-state">
        <section className="rc-sheet" aria-labelledby="err-title" role="alert">
          <span className="rc-stamp">인쇄 실패</span>
          <h1 id="err-title" className="rc-h2">
            화면을 불러오지 못했어요.
          </h1>
          <p className="rc-note">잠시 뒤에 다시 시도해 주세요. 입력하던 내용은 저장되지 않았을 수 있어요.</p>
          <div className="rc-form-actions">
            <button type="button" className="rc-btn is-blue" onClick={reset}>
              다시 시도
            </button>
            <Link href="/" className="rc-btn is-line">처음으로</Link>
          </div>
        </section>
      </div>
    </main>
  );
}
