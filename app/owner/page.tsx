import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { auth } from "../../lib/auth/server";
import { DEFAULT_FEEDBACK_QUESTIONS, STORE_CATEGORY_SUGGESTIONS } from "../../lib/store-campaigns.mjs";
import { WebHeader } from "../web-header";
import { OwnerConsole } from "./owner-console";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "사장님",
  robots: { index: false, follow: false },
};

export default async function OwnerPage() {
  const { data: session } = await auth.getSession();
  if (!session?.user) redirect("/auth/sign-in?callbackURL=/owner");

  return (
    <main className="site-shell">
      <WebHeader active="owner" />
      <div className="v4-page">
        <h1>사장님</h1>
        <p className="v4-campaign-meta">
          가게를 등록하고 승인되면 체험단을 열 수 있습니다. 모든 기능은 무료입니다.
        </p>
        <OwnerConsole
          categories={[...STORE_CATEGORY_SUGGESTIONS]}
          defaultQuestions={[...DEFAULT_FEEDBACK_QUESTIONS]}
        />
      </div>
    </main>
  );
}
