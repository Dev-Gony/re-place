import type { Metadata } from "next";
import Link from "next/link";

import { SERVICE_NAME, safeDonationUrl } from "../../lib/site-config";

export const metadata: Metadata = {
  title: "개발자 후원 안내",
  description: `${SERVICE_NAME} 개발자 후원 안내`,
};

// RPL-075: the support page reads like leaving your change on the counter.
export default function SupportPage() {
  const donationUrl = safeDonationUrl();
  return (
    <main className="rc-page">
      <section className="rc-hero rc-support-hero">
        <div>
          <Link href="/" className="rc-back">
            ← {SERVICE_NAME}
          </Link>
          <h1>
            거스름돈은
            <br />
            여기에.
          </h1>
          <p className="rc-lead">
            {SERVICE_NAME}는 사장님과 블로거 모두 무료로 씁니다. 광고비, 수수료, 유료 등급이 없습니다. 서버와 개발에 드는
            비용은 개발자 후원으로 일부 충당합니다.
          </p>
          <div className="rc-coins" aria-hidden="true">
            <span className="rc-coin">500원<small>옛다</small></span>
            <span className="rc-coin is-gold">커피값<small>한 잔</small></span>
            <span className="rc-coin is-bill">운영비 지원<small>마음만큼</small></span>
          </div>
        </div>

        <article className="rc-paper rc-mono" aria-labelledby="rc-support-title">
          <div className="rc-head">
            <b id="rc-support-title">개발자 후원</b>안내 영수증
          </div>
          <h2 className="rc-paper-h">후원은 서비스 이용에 영향을 주지 않습니다</h2>
          <ul className="rc-paper-list">
            <li>후원 여부와 금액은 체험단 선정, 목록 노출 순서, 기능 사용에 영향을 주지 않습니다.</li>
            <li>후원자 명단을 공개하거나 후원 여부를 사장님·블로거에게 알리지 않습니다.</li>
            <li>후원하지 않아도 모든 기능을 똑같이 쓸 수 있습니다.</li>
          </ul>
          <div className="rc-hr" />
          <h2 className="rc-paper-h">알아 두실 점</h2>
          <ul className="rc-paper-list">
            <li>개인 개발자에 대한 후원이며, 공익 목적의 모금이나 기부가 아닙니다.</li>
            <li>기부금 영수증은 발급할 수 없습니다.</li>
            <li>후원은 외부 후원 플랫폼에서 진행되며, 결제 정보는 {SERVICE_NAME}가 받거나 저장하지 않습니다.</li>
          </ul>
          <div className="rc-hr" />
          <div className="rc-row rc-total">
            <span>필수 금액</span>
            <span>0원</span>
          </div>
          {donationUrl ? (
            <a className="rc-btn is-hi rc-support-go" href={donationUrl} target="_blank" rel="noopener noreferrer">
              후원 페이지로 이동
            </a>
          ) : (
            <p className="rc-note">후원 페이지는 준비 중입니다.</p>
          )}
        </article>
      </section>
    </main>
  );
}
