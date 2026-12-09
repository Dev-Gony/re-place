import type { Metadata } from "next";
import Link from "next/link";

import { auth } from "../../lib/auth/server";
import { DEFAULT_FEEDBACK_QUESTIONS, STORE_CATEGORY_SUGGESTIONS } from "../../lib/store-campaigns.mjs";
import { ScreenHead } from "../ui/receipt-ui";
import { WebHeader } from "../web-header";
import { OwnerConsole, type OwnerTab } from "./owner-console";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "사장님",
  robots: { index: false, follow: false },
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const OWNER_TABS: OwnerTab[] = ["today", "campaigns", "new", "stores"];

export default async function OwnerPage({ searchParams }: { searchParams: SearchParams }) {
  const { data: session } = await auth.getSession();
  if (!session?.user) return <OwnerIntro />;

  const raw = (await searchParams).tab;
  const tab = OWNER_TABS.includes(raw as OwnerTab) ? (raw as OwnerTab) : "today";

  return (
    <main className="rc-page">
      <WebHeader active="owner" />
      <div className="rc-screen">
        <div className="rc-wrap">
          <ScreenHead
            eyebrow="OWNER · 사장님 화면"
            title="사장님 화면"
            lead="손님이 다시 찾는 가게를 위해, 솔직한 의견부터 받아 보세요. 가게 등록부터 의견 정리까지 모두 무료예요."
          />
          <OwnerConsole
            key={tab}
            initialTab={tab}
            categories={[...STORE_CATEGORY_SUGGESTIONS]}
            defaultQuestions={[...DEFAULT_FEEDBACK_QUESTIONS]}
          />
        </div>
      </div>
    </main>
  );
}

const OWNER_STEPS = [
  ["가게 등록", "이름, 지역, 업종을 적으면 운영자가 확인하고 승인해요."],
  ["체험단 열기", "제공할 메뉴와 인원, 방문 기간, 궁금한 점을 적어요."],
  ["블로거 고르기", "신청자의 블로그를 직접 보고 성의 있는 분을 골라요."],
  ["솔직한 의견 받기", "공개 글과 별도로, 사장님께만 보이는 개선 의견이 와요."],
  ["바꾸고 알리기", "의견으로 바꾼 점을 기록하면 의견을 쓴 블로거에게 알려 드려요."],
] as const;

/** Signed-out owners see what this screen is for before being asked to sign in. */
function OwnerIntro() {
  return (
    <main className="rc-page">
      <WebHeader active="owner" />
      <section className="rc-hero">
        <div>
          <h1>
            손님이 다시 찾는
            <br />
            가게로.
          </h1>
          <p className="rc-lead">
            장사가 힘든 요즘, 광고비 없이 솔직한 의견부터 받아 보세요. 가게 등록, 체험단 모집,
            의견 정리까지 모두 무료입니다. 중간 업체도 계약 기간도 없어요.
          </p>
          <div className="rc-stubs">
            <Link className="rc-stub" href="/auth/sign-in?callbackURL=/owner">
              <b>로그인하고 시작</b>
              <span>계정이 있다면</span>
            </Link>
            <Link className="rc-stub is-white" href="/auth/sign-up?callbackURL=/owner">
              <b>처음이에요</b>
              <span>이메일로 1분 가입</span>
            </Link>
          </div>
        </div>
        <article className="rc-paper rc-mono" aria-label="사장님 화면에서 하는 일">
          <div className="rc-head">
            <b>사장님 화면</b>이렇게 진행돼요
          </div>
          {OWNER_STEPS.map(([title, body], index) => (
            <div key={title} className="rc-owner-step">
              <div className="rc-row">
                <span>
                  {index + 1}. {title}
                </span>
                <span>0원</span>
              </div>
              <p className="rc-note">{body}</p>
            </div>
          ))}
          <div className="rc-hr" />
          <div className="rc-row rc-total">
            <span>합계</span>
            <span>0원</span>
          </div>
        </article>
      </section>
    </main>
  );
}
