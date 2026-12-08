import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { auth } from "../../../lib/auth/server";
import { hasRole } from "../../../lib/v4-api";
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
    <main className="site-shell">
      <WebHeader active="admin" />
      <div className="v4-page">
        <h1>가게 승인</h1>
        <p className="v4-campaign-meta">
          실제 운영 중인 가게인지, 카카오맵 링크가 가게와 맞는지 확인한 뒤 승인합니다.
        </p>
        <StoreReview />
      </div>
    </main>
  );
}
