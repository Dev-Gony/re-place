import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { getPublicCampaign } from "../../../lib/store-campaign-data";
import { isOpenForApplications } from "../../../lib/store-campaigns.mjs";
import { WebHeader } from "../../web-header";
import { ApplyPanel } from "./apply-panel";

export const dynamic = "force-dynamic";

type Params = Promise<{ id: string }>;

async function load(params: Params) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) return null;
  return getPublicCampaign(id);
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const campaign = await load(params).catch(() => null);
  return {
    title: campaign ? `${campaign.title} · ${campaign.store_name}` : "체험단",
    robots: { index: false, follow: true },
  };
}

function kstDateTime(value: string) {
  return new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

const STATUS_LABEL: Record<string, string> = {
  recruiting: "모집 중",
  closed: "모집 마감",
  completed: "종료",
};

export default async function CampaignPage({ params }: { params: Params }) {
  const campaign = await load(params);
  if (!campaign) notFound();

  const open = isOpenForApplications(
    { ...campaign, store_approved: true },
    new Date(),
  );

  return (
    <main className="site-shell">
      <WebHeader active="explore" />
      <div className="v4-page">
        <Link href="/">← 모집 중인 체험단</Link>
        <section className="v4-card">
          <span className="v4-campaign-meta">
            {campaign.region} · {campaign.category} ·{" "}
            {open ? "모집 중" : STATUS_LABEL[campaign.status] ?? "모집 마감"}
          </span>
          <h1>{campaign.title}</h1>
          <p>{campaign.store_name}</p>
          <dl className="v4-facts">
            <dt>제공 내역</dt>
            <dd>{campaign.offer}</dd>
            <dt>모집 인원</dt>
            <dd>
              {campaign.slots}명 (신청 {campaign.application_count}명)
            </dd>
            <dt>방문 기간</dt>
            <dd>
              {campaign.visit_from} ~ {campaign.visit_to}
            </dd>
            <dt>신청 마감</dt>
            <dd>{kstDateTime(campaign.apply_deadline)}</dd>
            {campaign.kakao_place_url && (
              <>
                <dt>위치</dt>
                <dd>
                  <a href={campaign.kakao_place_url} target="_blank" rel="noreferrer">
                    카카오맵에서 보기
                  </a>
                </dd>
              </>
            )}
          </dl>
        </section>

        <section className="v4-card">
          <h2>글 작성 안내</h2>
          <ul>
            {campaign.post_rules.map((rule) => (
              <li key={rule}>{rule}</li>
            ))}
          </ul>
          <p className="v4-campaign-meta">
            공개 글의 내용은 블로거가 자유롭게 씁니다. 사장님과 서비스 모두 긍정적인 글을
            요구하지 않습니다.
          </p>
        </section>

        <section className="v4-card">
          <h2>사장님이 궁금한 점</h2>
          <p className="v4-campaign-meta">
            방문 후 아래 질문에 답한 의견은 공개되지 않고 사장님에게만 전달됩니다.
          </p>
          <ol>
            {campaign.feedback_questions.map((question) => (
              <li key={question}>{question}</li>
            ))}
          </ol>
        </section>

        <ApplyPanel campaignId={Number(campaign.id)} open={open} questions={campaign.feedback_questions} />
      </div>
    </main>
  );
}
