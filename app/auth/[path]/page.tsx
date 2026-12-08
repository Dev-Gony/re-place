import { AuthView } from "@neondatabase/auth-ui";
import { authViewPaths } from "@neondatabase/auth-ui/server";
import Link from "next/link";

import { safeRedirectPath } from "../../../lib/auth/localization-ko";
import { SERVICE_NAME } from "../../../lib/site-config";

export const dynamicParams = false;

export function generateStaticParams() {
  return Object.values(authViewPaths).map((path) => ({ path }));
}

type SearchValue = string | string[] | undefined;

export default async function AuthPage({
  params,
  searchParams,
}: {
  params: Promise<{ path: string }>;
  searchParams: Promise<Record<string, SearchValue>>;
}) {
  const { path } = await params;
  const query = await searchParams;
  // Pages send callbackURL; the auth UI reads redirectTo. Accept both, same-site only.
  const redirectTo = safeRedirectPath(query.redirectTo ?? query.callbackURL);
  const forOwner = redirectTo.startsWith("/owner");

  return (
    <main className="rc-page rc-auth">
      <div className="rc-auth-grid">
        <div>
          <Link href="/" className="rc-back">
            ← {SERVICE_NAME} 처음으로
          </Link>
          <h1 className="rc-auth-title">
            {forOwner ? "사장님, 반가워요." : "다시 찾고 싶은 장소를 함께."}
          </h1>
          <p className="rc-lead">
            {forOwner
              ? "로그인하면 가게를 등록하고 체험단을 열 수 있어요. 광고비도 수수료도 없습니다."
              : "로그인하면 체험단을 신청하고, 일정과 반영 소식을 한곳에서 볼 수 있어요. 모든 기능은 무료입니다."}
          </p>
        </div>
        <section className="rc-auth-card" aria-label="로그인">
          <AuthView path={path} redirectTo={redirectTo} />
        </section>
      </div>
    </main>
  );
}
