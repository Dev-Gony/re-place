import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { auth } from "../../../lib/auth/server";
import { hasRole } from "../../../lib/v4-api";
import { ScreenHead } from "../../ui/receipt-ui";
import { WebHeader } from "../../web-header";
import { StoreReview } from "./store-review";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "가게 승인",
  robots: { index: false, follow: false, noarchive: true },
};

export default async function AdminStoresPage() {
  const { data: session } = await auth.getSession();
  if (!session?.user) redirect("/auth/sign-in?callbackURL=/admin/stores");
  if (!(await hasRole(session.user.id, "admin"))) notFound();

  return (
    <main className="rc-page">
      <WebHeader active="admin" />
      <div className="rc-screen">
        <div className="rc-wrap">
          <ScreenHead
            eyebrow="ADMIN · 가게 승인"
            title="가게 승인"
            lead="실제 운영 중인 가게인지, 카카오맵 장소가 가게와 맞는지 확인한 뒤 승인해요. 승인돼야 체험단을 열 수 있어요."
          />
          <StoreReview />
        </div>
      </div>
    </main>
  );
}
