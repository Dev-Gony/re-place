import Link from "next/link";

import { SERVICE_DESCRIPTION, SERVICE_NAME, SERVICE_TAGLINE } from "@/lib/site-config";
import { listOpenCampaigns, type PublicCampaign } from "@/lib/store-campaign-data";
import { STORE_CATEGORY_SUGGESTIONS } from "@/lib/store-campaigns.mjs";
import { WebHeader } from "./web-header";

const FLOW = [
  "사장님이 가게와 체험단을 등록합니다.",
  "블로그를 인증한 블로거가 신청하고, 사장님이 선정합니다.",
  "블로거는 방문 후 공개 글을 쓰고, 개선 의견은 사장님에게만 따로 남깁니다.",
  "사장님이 의견을 반영하면 의견을 남긴 블로거에게 알려드립니다.",
] as const;

type SearchValue = string | string[] | undefined;

function first(value: SearchValue) {
  return (Array.isArray(value) ? value[0] : value)?.trim().slice(0, 40) ?? "";
}

function formatDate(value: string) {
  const [, month, day] = value.slice(0, 10).split("-");
  return `${Number(month)}.${Number(day)}`;
}

function formatDeadline(value: string) {
  return new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function CampaignList({ campaigns }: { campaigns: PublicCampaign[] }) {
  return (
    <ul className="v4-campaign-list">
      {campaigns.map((campaign) => (
        <li key={campaign.id}>
          <Link href={`/campaigns/${campaign.id}`} className="v4-campaign-card">
            <span className="v4-campaign-meta">
              {campaign.region} · {campaign.category}
            </span>
            <strong>{campaign.title}</strong>
            <span>{campaign.store_name}</span>
            <span className="v4-campaign-offer">{campaign.offer}</span>
            <span className="v4-campaign-meta">
              {campaign.slots}명 모집 · 신청 {campaign.application_count}명 · 방문{" "}
              {formatDate(campaign.visit_from)}~{formatDate(campaign.visit_to)} · 신청 마감{" "}
              {formatDeadline(campaign.apply_deadline)}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** V4 home shown while V1 aggregated discovery is hidden (RPL-066, RPL-068). */
export async function V4Landing({
  searchParams,
}: {
  searchParams?: Promise<Record<string, SearchValue>>;
}) {
  const resolved = (await searchParams) ?? {};
  const region = first(resolved.region);
  const category = STORE_CATEGORY_SUGGESTIONS.includes(first(resolved.category))
    ? first(resolved.category)
    : "";

  let campaigns: PublicCampaign[] = [];
  let failed = false;
  try {
    campaigns = await listOpenCampaigns({ region, category });
  } catch {
    failed = true;
    console.error("[Re:Place] open campaign query failed");
  }
  const filtered = Boolean(region || category);

  return (
    <main className="site-shell editorial-home">
      <WebHeader active="explore" />

      <section className="editorial-main">
        <div className="editorial-heading-row">
          <div>
            <h1>{SERVICE_TAGLINE}</h1>
            <p>{SERVICE_DESCRIPTION}</p>
          </div>
        </div>

        <section className="editorial-results" aria-labelledby="v4-open-title">
          <div className="results-head editorial-results-head">
            <div>
              <h2 id="v4-open-title">모집 중인 체험단</h2>
              <p>사장님과 블로거 모두 무료입니다. 신청하려면 블로그 인증이 필요합니다.</p>
            </div>
          </div>

          <form className="v4-filter" action="/" method="get">
            <label>
              <span>지역</span>
              <input name="region" defaultValue={region} placeholder="예: 성수동" maxLength={40} />
            </label>
            <label>
              <span>업종</span>
              <select name="category" defaultValue={category}>
                <option value="">전체</option>
                {STORE_CATEGORY_SUGGESTIONS.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </label>
            <button type="submit" className="verification-button">
              찾기
            </button>
            {filtered && <Link href="/">초기화</Link>}
          </form>

          {failed ? (
            <div className="state-box state-error">
              <strong>체험단을 불러오지 못했습니다.</strong>
              <p>잠시 후 다시 시도해 주세요.</p>
            </div>
          ) : campaigns.length > 0 ? (
            <CampaignList campaigns={campaigns} />
          ) : (
            <div className="state-box">
              <strong>{filtered ? "조건에 맞는 체험단이 없습니다." : "지금 모집 중인 체험단이 없습니다."}</strong>
              <p>
                가게를 운영하신다면 <Link href="/owner">사장님 화면</Link>에서 체험단을 열 수
                있습니다.
              </p>
            </div>
          )}
        </section>

        <section className="editorial-results" aria-labelledby="v4-flow-title">
          <div className="results-head editorial-results-head">
            <div>
              <h2 id="v4-flow-title">이렇게 진행됩니다</h2>
            </div>
          </div>
          <ol className="v4-flow">
            {FLOW.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          <p className="v4-links">
            <Link href="/blog-analysis">블로그 인증하기</Link>
            <Link href="/owner">사장님: 가게·체험단 등록</Link>
            <Link href="/my">내 체험단</Link>
          </p>
        </section>
      </section>

      <footer className="site-footer editorial-footer">
        <div>
          <strong>{SERVICE_NAME}</strong>
          <p>{SERVICE_TAGLINE}</p>
        </div>
        <nav className="footer-links" aria-label="서비스 정책">
          <Link href="/privacy">개인정보처리방침</Link>
          <Link href="/terms">이용약관</Link>
          <Link href="/support">개발자 후원</Link>
        </nav>
      </footer>
    </main>
  );
}
