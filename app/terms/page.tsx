import type { Metadata } from "next";
import Link from "next/link";

import { SERVICE_NAME } from "../../lib/site-config";

export const metadata: Metadata = {
  title: "이용약관",
  description: `${SERVICE_NAME} 이용약관`,
};

export default function TermsPage() {
  return (
    <main className="rc-page">
      <div className="rc-screen rc-wrap is-narrow">
        <div className="rc-shead">
          <div>
            <Link href="/" className="rc-back">
              ← {SERVICE_NAME}
            </Link>
            <h1>이용약관</h1>
            <p className="rc-shead-lead">시행일: 2026년 12월 8일</p>
          </div>
        </div>
        <article className="rc-sheet rc-doc">

        <section>
          <h2>1. 서비스</h2>
          <p>
            {SERVICE_NAME}는 피드백을 원하는 가게 사장님과 블로그를 인증한 블로거를 무료로 연결하는 체험단 서비스입니다.
            사장님은 가게와 체험단을 등록하고, 블로거는 체험단에 신청해 방문한 뒤 공개 블로그 글과 비공개 피드백을
            남깁니다.
          </p>
        </section>

        <section>
          <h2>2. 무료 이용</h2>
          <p>
            사장님과 블로거 모두 무료입니다. 광고비, 수수료, 유료 등급은 없습니다. 개발자 후원 안내가 있지만 후원
            여부는 선정, 노출, 기능에 영향을 주지 않습니다.
          </p>
        </section>

        <section>
          <h2>3. 계정과 역할</h2>
          <ul>
            <li>블로거 역할은 블로그 소유 확인(인증 코드를 공개 글에 올리는 방식)을 마친 계정에 부여됩니다.</li>
            <li>사장님 역할은 가게를 등록한 계정에 부여되며, 가게는 운영자 확인 뒤에 체험단을 열 수 있습니다.</li>
            <li>한 블로그는 한 계정에만 연결됩니다. 다른 사람의 블로그나 가게를 등록해서는 안 됩니다.</li>
          </ul>
        </section>

        <section>
          <h2>4. 공개 글</h2>
          <ul>
            <li>공개 글의 내용은 블로거가 자유롭게 정합니다. 서비스와 사장님은 긍정적인 글을 요구하지 않습니다.</li>
            <li>
              블로거는 공개 글에 무료로 제공받았다는 사실(경제적 대가)을 표시해야 하며, 글 주소를 제출할 때 이를
              확인합니다.
            </li>
            <li>서비스는 방문자 수, 검색 순위, 매출 같은 성과를 약속하지 않습니다.</li>
          </ul>
        </section>

        <section>
          <h2>5. 비공개 피드백</h2>
          <ul>
            <li>비공개 피드백은 해당 가게 사장님만 볼 수 있고, 블로거가 공개 글 주소를 제출한 뒤에 열립니다.</li>
            <li>피드백을 정리한 리포트에는 블로거를 &quot;블로거 A&quot;처럼 익명으로 표시합니다.</li>
            <li>사장님은 피드백을 가게 개선 목적으로만 쓰고, 외부에 공개하거나 블로거를 특정해 불이익을 주어서는 안 됩니다.</li>
          </ul>
        </section>

        <section>
          <h2>6. 금지 사항</h2>
          <ul>
            <li>허위 신청, 방문하지 않은 체험의 글이나 피드백 작성</li>
            <li>피드백이나 메시지에서의 인신공격, 욕설, 다른 사람의 개인정보 기재</li>
            <li>글 내용을 조건으로 한 추가 대가 요구나 제공</li>
            <li>다른 사람의 계정, 블로그, 가게, 개인 기록에 접근하려는 행위와 비정상적인 자동 요청</li>
          </ul>
          <p>
            부적절한 피드백이나 이용은 운영 문의로 알려 주시면 운영자가 확인해 숨기거나 이용을 제한할 수 있습니다.
          </p>
        </section>

        <section>
          <h2>7. 서비스 변경과 중단</h2>
          <p>
            무료로 운영되는 서비스로, 기능이 바뀌거나 일시 중단될 수 있습니다. 중요한 변경은 서비스 안에서 미리
            알립니다.
          </p>
        </section>

        <section>
          <h2>8. 약관 변경</h2>
          <p>약관을 바꿀 때는 시행일과 함께 서비스 안에 게시합니다.</p>
        </section>
        </article>
      </div>
    </main>
  );
}
