import Link from "next/link";

import { WebHeader } from "./web-header";

export default function NotFound() {
  return (
    <main className="rc-page">
      <WebHeader active="explore" />
      <div className="rc-screen rc-state">
        <section className="rc-sheet" aria-labelledby="nf-title">
          <span className="rc-stamp">없는 주소</span>
          <h1 id="nf-title" className="rc-h2">
            찾는 페이지가 없어요.
          </h1>
          <p className="rc-note">주소가 바뀌었거나 끝난 체험단일 수 있어요.</p>
          <Link href="/" className="rc-btn is-blue">모집 중인 체험단 보기</Link>
        </section>
      </div>
    </main>
  );
}
