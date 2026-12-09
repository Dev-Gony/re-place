import Link from "next/link";

export const metadata = {
  title: "오프라인",
  robots: {
    index: false,
    follow: false,
  },
};

export default function OfflinePage() {
  return (
    <main className="rc-page">
      <div className="rc-screen rc-state">
        <section className="rc-sheet" aria-labelledby="offline-title">
          <span className="rc-stamp">연결 끊김</span>
          <h1 id="offline-title" className="rc-h2">인터넷 연결을 확인해 주세요.</h1>
          <p className="rc-note">
            연결이 돌아오면 다시 쓸 수 있어요. 개인 일정과 정산 정보는 기기에 오프라인 저장하지 않습니다.
          </p>
          <Link href="/" className="rc-btn is-blue">다시 시도</Link>
        </section>
      </div>
    </main>
  );
}
