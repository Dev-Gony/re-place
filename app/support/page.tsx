import type { Metadata } from "next";
import Link from "next/link";

import { SERVICE_NAME, safeDonationUrl } from "../../lib/site-config";

export const metadata: Metadata = {
  title: "개발자 후원 안내",
  description: `${SERVICE_NAME} 개발자 후원 안내`,
};

export default function SupportPage() {
  const donationUrl = safeDonationUrl();
  return (
    <main className="legal-page">
      <div className="legal-shell">
        <Link href="/" className="legal-back">
          ← {SERVICE_NAME}
        </Link>
        <h1>개발자 후원 안내</h1>

        <section>
          <h2>무료 서비스입니다</h2>
          <p>
            {SERVICE_NAME}는 사장님과 블로거 모두 무료로 씁니다. 광고비, 수수료, 유료 등급이 없습니다. 서버와 개발에 드는
            비용은 개발자 개인 후원으로 일부 충당합니다.
          </p>
        </section>

        <section>
          <h2>후원은 서비스 이용에 영향을 주지 않습니다</h2>
          <ul>
            <li>후원 여부와 금액은 체험단 선정, 목록 노출 순서, 기능 사용에 영향을 주지 않습니다.</li>
            <li>후원자 명단을 공개하거나 후원 여부를 사장님·블로거에게 알리지 않습니다.</li>
            <li>후원하지 않아도 모든 기능을 똑같이 쓸 수 있습니다.</li>
          </ul>
        </section>

        <section>
          <h2>알아 두실 점</h2>
          <ul>
            <li>개인 개발자에 대한 후원이며, 공익 목적의 모금이나 기부가 아닙니다.</li>
            <li>기부금 영수증은 발급할 수 없습니다.</li>
            <li>후원은 외부 후원 플랫폼에서 진행되며, 결제 정보는 {SERVICE_NAME}가 받거나 저장하지 않습니다.</li>
          </ul>
        </section>

        <section>
          <h2>후원하기</h2>
          {donationUrl ? (
            <p>
              <a className="verification-button" href={donationUrl} target="_blank" rel="noopener noreferrer">
                후원 페이지로 이동
              </a>
            </p>
          ) : (
            <p>후원 페이지는 준비 중입니다.</p>
          )}
        </section>
      </div>
    </main>
  );
}
