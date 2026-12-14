import Link from "next/link";

import { SERVICE_MOTTO, SERVICE_NAME } from "@/lib/site-config";
import { listOpenCampaigns, type PublicCampaign } from "@/lib/store-campaign-data";
import { STORE_CATEGORY_SUGGESTIONS } from "@/lib/store-campaigns.mjs";
import { SealedNote } from "./sealed-note";
import { WebHeader } from "./web-header";

type SearchValue = string | string[] | undefined;

function first(value: SearchValue) {
  return (Array.isArray(value) ? value[0] : value)?.trim().slice(0, 40) ?? "";
}

function formatDate(value: string) {
  const [, month, day] = value.slice(0, 10).split("-");
  return `${Number(month)}.${Number(day)}`;
}

function daysLeft(value: string) {
  const days = Math.ceil((new Date(value).getTime() - Date.now()) / 86400000);
  if (!Number.isFinite(days)) return "";
  if (days <= 0) return "오늘 마감";
  return `D-${days}`;
}

function CampaignList({ campaigns }: { campaigns: PublicCampaign[] }) {
  return (
    <ul className="rc-list">
      {campaigns.map((campaign, index) => (
        <li key={campaign.id}>
          <Link
            href={`/campaigns/${campaign.id}`}
            className={"rc-paper rc-mini rc-mono " + (index % 2 ? "rc-tilt-2" : "rc-tilt")}
          >
            <span>
              {campaign.region} · {campaign.category} · 마감{" "}
              <span className="rc-hl">{daysLeft(campaign.apply_deadline)}</span>
            </span>
            <strong>{campaign.title}</strong>
            <span>{campaign.store_name}</span>
            <span>{campaign.offer}</span>
            <span className="rc-note">
              {campaign.slots}명 모집 · 신청 {campaign.application_count} · 방문{" "}
              {formatDate(campaign.visit_from)}~{formatDate(campaign.visit_to)}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** V4 home in the receipt look (RPL-066, RPL-068, RPL-072). */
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
    console.error("[V4] open campaign query failed");
  }
  const filtered = Boolean(region || category);

  return (
    <div className="rc-page">
      <WebHeader active="explore" look="receipt" />

      <main>
        <section className="rc-hero">
          <div>
            <p className="rc-motto">
              {SERVICE_NAME} · <span className="rc-hl">{SERVICE_MOTTO}</span>
            </p>
            <h1>
              결제는 0원.
              <br />
              대신 솔직한 한마디.
            </h1>
            <p className="rc-lead">
              장사가 힘든 요즘, 손님이 다시 찾고 싶은 가게를 함께 만듭니다. 사장님과 블로거를
              중간 업체 없이 바로 잇고, 광고비도 수수료도 받지 않아요. 사장님은 가게를 더 낫게
              만들 솔직한 의견을 받고, 블로거는 좋은 한 끼와 글감을 얻습니다.
            </p>
            <div className="rc-stubs">
              <Link className="rc-stub" href="/blog-analysis">
                <b>블로거로 시작</b>
                <span>네이버 블로그 인증부터</span>
              </Link>
              <Link className="rc-stub is-white" href="/owner">
                <b>사장님으로 시작</b>
                <span>가게 등록 후 바로 모집</span>
              </Link>
            </div>
          </div>

          <article className="rc-paper rc-mono" aria-label="체험단 한 번의 영수증 예시">
            <div className="rc-head">
              <b>{SERVICE_NAME.toUpperCase()}</b>체험단 영수증 · 예시
            </div>
            <div className="rc-row"><span>가게</span><span>골목 국숫집</span></div>
            <div className="rc-row"><span>체험</span><span>칼국수 2인분 + 감자전</span></div>
            <div className="rc-row"><span>방문</span><span>토요일 12:30</span></div>
            <div className="rc-hr" />
            <div className="rc-row"><span>광고비</span><span>0원</span></div>
            <div className="rc-row"><span>중개 수수료</span><span>0원</span></div>
            <div className="rc-row"><span>블로거 부담</span><span>0원</span></div>
            <div className="rc-row rc-total"><span>합계</span><span>0원</span></div>
            <div className="rc-hr" />
            <div className="rc-row"><span>공개 글</span><span>내 블로그 글 주소</span></div>
            <div className="rc-row"><span>경제적 대가 표시</span><span>확인</span></div>
            <div className="rc-hr" />
            <div>사장님께만 남긴 의견</div>
            <SealedNote text="국물이 진하고 면이 쫄깃해요. 다만 점심 피크에 대기 순서 안내가 없어서 헷갈렸어요." />
            <div className="rc-hr" />
            <div className="rc-row"><span>개선 기록</span><span>대기 명단 보드 설치</span></div>
            <span className="rc-stamp">반영 완료</span>
            <p className="rc-note">반영되면 의견을 쓴 블로거에게 알림이 갑니다.</p>
          </article>
        </section>

        <section className="rc-band rc-direct" aria-labelledby="rc-direct-title">
          <div>
            <h2 id="rc-direct-title" className="rc-h2">사이에 아무도 없습니다</h2>
            <p className="rc-sub">
              {SERVICE_NAME}는 연결만 합니다. 블로거를 대신 골라 주거나 결과를 약속하지 않아요.
              사장님이 신청자의 블로그를 직접 보고 고릅니다.
            </p>
            <p className="rc-sub">
              혜택만 받고 성의 없이 쓰는 신청은 받지 않아요. 블로그 인증을 거친 블로거만 신청할
              수 있고, 글과 의견을 다 낸 기록이 쌓입니다.
            </p>
            <p className="rc-sub">계약 기간도, 위약금도 없습니다. 필요할 때 열고, 끝나면 닫으면 됩니다.</p>
          </div>
          <div className="rc-chain" aria-label="사장님과 블로거가 바로 연결되는 구조">
            <div>사장님</div>
            <div className="rc-chain-gap">연결만 하는 {SERVICE_NAME}</div>
            <div style={{ textAlign: "right" }}>블로거</div>
          </div>
        </section>

        <section className="rc-band" aria-labelledby="rc-open-title" style={{ paddingTop: 0 }}>
          <h2 id="rc-open-title" className="rc-h2">지금 모집 중</h2>
          <p className="rc-sub">사장님과 블로거 모두 무료입니다. 신청하려면 블로그 인증이 필요해요.</p>

          <form className="rc-filter" action="/" method="get">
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
            <button type="submit" className="rc-btn is-hi">
              찾기
            </button>
            {filtered && <Link href="/">초기화</Link>}
          </form>

          {failed ? (
            <div className="rc-empty" role="alert">
              <strong>체험단을 불러오지 못했습니다.</strong>
              <p>잠시 후 다시 시도해 주세요.</p>
            </div>
          ) : campaigns.length > 0 ? (
            <CampaignList campaigns={campaigns} />
          ) : (
            <div className="rc-empty">
              <strong>{filtered ? "조건에 맞는 체험단이 없습니다." : "지금 모집 중인 체험단이 없습니다."}</strong>
              <p>
                가게를 운영하신다면 <Link href="/owner">사장님 화면</Link>에서 체험단을 열 수
                있습니다.
              </p>
            </div>
          )}
        </section>

        <section className="rc-band rc-change" aria-labelledby="rc-change-title">
          <div>
            <h2 id="rc-change-title" className="rc-h2">거스름돈으로 운영합니다</h2>
            <p className="rc-sub">
              광고비와 수수료가 없어서, 서버비는 쓰는 분들이 남겨 주시는 거스름돈으로 냅니다.
              남기지 않아도 모든 기능을 똑같이 쓸 수 있어요.
            </p>
            <Link className="rc-btn is-hi" href="/support">
              거스름돈 남기기
            </Link>
          </div>
          <div className="rc-coins" aria-hidden="true">
            <span className="rc-coin">500원<small>옛다</small></span>
            <span className="rc-coin is-gold">커피값<small>한 잔</small></span>
            <span className="rc-coin is-bill">운영비 지원<small>마음만큼</small></span>
          </div>
        </section>
      </main>

      <footer className="rc-footer">
        <span>{SERVICE_NAME} · 사장님과 블로거 모두 무료</span>
        <nav aria-label="서비스 정책">
          <Link href="/privacy">개인정보처리방침</Link>
          <Link href="/terms">이용약관</Link>
          <Link href="/support">개발자 후원</Link>
        </nav>
      </footer>
    </div>
  );
}
