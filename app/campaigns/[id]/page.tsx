import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { getPublicCampaign } from "../../../lib/store-campaign-data";
import { isOpenForApplications } from "../../../lib/store-campaigns.mjs";
import { kstDateTime, shortDate } from "../../ui/receipt-ui";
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

const STATUS_LABEL: Record<string, string> = {
  recruiting: "모집 중",
  closed: "모집 마감",
  completed: "종료",
};

export default async function CampaignPage({ params }: { params: Params }) {
  const campaign = await load(params);
  if (!campaign) notFound();

  const open = isOpenForApplications({ ...campaign, store_approved: true }, new Date());

  return (
    <main className="rc-page">
      <WebHeader active="explore" />
      <div className="rc-screen">
        <div className="rc-wrap">
          <div className="rc-shead">
            <div>
              <Link href="/" className="rc-back">
                ← 모집 중인 체험단
              </Link>
              <p className="rc-shead-eyebrow">
                {campaign.region} · {campaign.category}
              </p>
              <h1 className="rc-detail-title">{campaign.title}</h1>
              <p className="rc-shead-lead">
                {campaign.store_name} ·{" "}
                <span className="rc-hl">{open ? "모집 중" : STATUS_LABEL[campaign.status] ?? "모집 마감"}</span>
              </p>
            </div>
          </div>

          <div className="rc-detail-grid">
            <article className="rc-sheet rc-mono is-facts" aria-label="체험단 영수증">
              <div className="rc-head">
                <b>{campaign.store_name}</b>체험단 영수증
              </div>
              <div className="rc-row">
                <span>제공</span>
                <span>{campaign.offer}</span>
              </div>
              <div className="rc-row">
                <span>모집</span>
                <span>
                  {campaign.slots}명 · 신청 {campaign.application_count}명
                </span>
              </div>
              <div className="rc-row">
                <span>방문</span>
                <span>
                  {shortDate(campaign.visit_from)} ~ {shortDate(campaign.visit_to)}
                </span>
              </div>
              <div className="rc-row">
                <span>신청 마감</span>
                <span>{kstDateTime(campaign.apply_deadline)}</span>
              </div>
              {campaign.kakao_place_url && (
                <div className="rc-row">
                  <span>위치</span>
                  <a href={campaign.kakao_place_url} target="_blank" rel="noreferrer">
                    카카오맵
                  </a>
                </div>
              )}
              <div className="rc-hr" />
              <div className="rc-row">
                <span>광고비·수수료</span>
                <span>0원</span>
              </div>
              <div className="rc-row rc-total">
                <span>블로거 부담</span>
                <span>0원</span>
              </div>
            </article>

            <div className="is-journey">
              <ApplyPanel campaignId={Number(campaign.id)} open={open} questions={campaign.feedback_questions} />
            </div>

            <div className="is-info">
              <section className="rc-sheet" aria-labelledby="rules-title">
                <div className="rc-sheet-head">
                  <h2 id="rules-title">글 작성 안내</h2>
                  <span>공개 글</span>
                </div>
                <ul className="rc-plain">
                  {campaign.post_rules.map((rule) => (
                    <li key={rule}>{rule}</li>
                  ))}
                </ul>
                <p className="rc-note">
                  공개 글의 내용은 블로거가 자유롭게 씁니다. 사장님과 서비스 모두 긍정적인 글을 요구하지 않습니다.
                </p>
              </section>

              <section className="rc-sheet" aria-labelledby="questions-title">
                <div className="rc-sheet-head">
                  <h2 id="questions-title">사장님이 궁금한 점</h2>
                  <span>사장님만 봄</span>
                </div>
                <ol className="rc-plain">
                  {campaign.feedback_questions.map((question) => (
                    <li key={question}>{question}</li>
                  ))}
                </ol>
                <p className="rc-note">방문 뒤 이 질문에 답한 의견은 공개되지 않고 사장님에게만 전달됩니다.</p>
              </section>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
