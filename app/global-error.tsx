"use client";

import Link from "next/link";

import "./globals.css";
import "./receipt.css";
import "./screens.css";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="ko">
      <body>
        <main className="rc-page">
          <div className="rc-screen rc-state">
            <section className="rc-sheet" role="alert">
              <span className="rc-stamp">인쇄 실패</span>
              <h1 className="rc-h2">서비스를 불러오지 못했어요.</h1>
              <p className="rc-note">일시적인 문제일 수 있어요. 잠시 뒤에 다시 시도해 주세요.</p>
              <div className="rc-form-actions">
                <button type="button" className="rc-btn is-blue" onClick={reset}>
                  다시 시도
                </button>
                <Link href="/" className="rc-btn is-line">처음으로</Link>
              </div>
            </section>
          </div>
        </main>
      </body>
    </html>
  );
}
