import type { Metadata } from "next";
import Link from "next/link";

import { SERVICE_NAME } from "../../lib/site-config";

export const metadata: Metadata = {
  title: "개인정보처리방침",
  description: `${SERVICE_NAME} 개인정보처리방침`,
};

export default function PrivacyPage() {
  return (
    <main className="rc-page">
      <div className="rc-screen rc-wrap is-narrow">
        <div className="rc-shead">
          <div>
            <Link href="/" className="rc-back">
              ← {SERVICE_NAME}
            </Link>
            <h1>개인정보처리방침</h1>
            <p className="rc-shead-lead">시행일: 2026년 12월 8일</p>
          </div>
        </div>
        <article className="rc-sheet rc-doc">

        <section>
          <h2>1. 처리하는 정보</h2>
          <ul>
            <li>계정: 이메일, 계정 식별자, 로그인 세션 정보</li>
            <li>
              블로거: 인증한 블로그 ID, 인증 코드와 확인 기록, 공개 RSS에서 계산한 블로그 활동 요약(최근 글 수 등),
              신청 메시지, 제출한 공개 글 주소, 비공개 피드백(항목별 평가와 서술)
            </li>
            <li>
              사장님: 직접 입력한 가게 이름·지역·업종, 카카오맵 장소 ID와 장소 주소, 체험단 내용, 개선 기록
            </li>
            <li>공통: 찜, 체험단 진행 기록, 일정, 정산 메모, 앱 안 알림</li>
          </ul>
        </section>

        <section>
          <h2>2. 이용 목적</h2>
          <p>
            계정 인증, 블로그 소유 확인, 체험단 신청·선정·진행 관리, 사장님에게 피드백 전달, 피드백 반영 알림, 서비스
            안정성 확인과 개선에 필요한 범위에서만 씁니다.
          </p>
        </section>

        <section>
          <h2>3. 비공개 피드백</h2>
          <ul>
            <li>비공개 피드백은 해당 가게 사장님에게만 보이며, 공개 글 주소가 제출된 뒤에 열립니다.</li>
            <li>
              피드백 요약 리포트를 만들 때는 전화번호, 이메일, 링크, 이름 등을 가린 서술 내용만 쓰고 블로거는 익명으로
              표시합니다. 현재 리포트 자동 정리는 운영하지 않으며, 외부 AI 서비스를 쓰게 되면 그 업체와 보내는 항목을
              이 문서에 먼저 밝힙니다.
            </li>
          </ul>
        </section>

        <section>
          <h2>4. 보관과 삭제</h2>
          <p>
            서비스 제공 기간 동안 보관합니다. 계정 삭제 기능이 생기기 전까지는 운영 문의로 삭제를 요청할 수 있으며,
            요청을 받으면 해당 계정의 기록을 지웁니다. 법령상 보관 의무가 있는 경우에는 그 기간 동안 따로 보관합니다.
          </p>
        </section>

        <section>
          <h2>5. 외부 서비스</h2>
          <ul>
            <li>인증과 데이터 저장: Neon</li>
            <li>웹 서비스 제공, 이용 현황과 성능 측정: Vercel (Analytics, Speed Insights)</li>
            <li>가게 장소 검색: 카카오 로컬 API (사장님이 검색할 때 입력한 검색어만 전달)</li>
            <li>블로그 인증: 네이버 블로그의 공개 RSS를 서버에서 읽습니다. 로그인 정보는 쓰지 않습니다.</li>
          </ul>
        </section>

        <section>
          <h2>6. 문의</h2>
          <p>
            개인정보 관련 요청은 서비스 운영 채널로 접수합니다. 정식 공개 운영 전에 연락처와 운영자 정보가 확정되면 이
            문서를 갱신합니다.
          </p>
        </section>
        </article>
      </div>
    </main>
  );
}
