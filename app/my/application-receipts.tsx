import Link from "next/link";

import type { MyApplication } from "../../lib/my-application-data";

// RPL-073: each V4 application is a receipt. Lines are the steps, the stamp is the result.
const STEPS = ["신청", "선정", "글 제출", "의견 전달", "반영"] as const;

export function applicationStep(item: Pick<MyApplication, "status" | "post_url" | "feedback_submitted" | "applied_count">) {
  if (item.applied_count > 0) return 5;
  if (item.feedback_submitted) return 4;
  if (item.post_url || item.status === "posted") return 3;
  if (["selected", "visited"].includes(item.status)) return 2;
  return 1;
}

export function nextAction(item: MyApplication) {
  if (item.status === "canceled") return { text: "취소한 신청입니다.", todo: false };
  const step = applicationStep(item);
  if (step === 1) return { text: "사장님이 블로그를 보고 고르는 중이에요.", todo: false };
  if (step === 2) return { text: "방문하고 공개 글 주소를 제출해 주세요.", todo: true };
  if (step === 3) return { text: "사장님께만 보이는 의견을 남겨 주세요.", todo: true };
  if (step === 4) return { text: "의견이 전달됐어요. 반영되면 소식으로 알려 드려요.", todo: false };
  return { text: `내 의견으로 바뀐 점이 ${item.applied_count}건 있어요.`, todo: false };
}

function shortDate(value: string) {
  const [, month, day] = value.slice(0, 10).split("-");
  return `${Number(month)}.${Number(day)}`;
}

export function ApplicationReceipts({ items }: { items: MyApplication[] }) {
  if (items.length === 0) {
    return (
      <div className="rc-empty">
        <strong>아직 신청한 체험단이 없어요.</strong>
        <p>
          <Link href="/">모집 중인 체험단</Link>에서 마음에 드는 가게를 골라 보세요. 신청하려면
          먼저 <Link href="/blog-analysis">블로그 인증</Link>이 필요해요.
        </p>
      </div>
    );
  }

  return (
    <ul className="rc-list rc-app-list">
      {items.map((item, index) => {
        const canceled = item.status === "canceled";
        const step = canceled ? 0 : applicationStep(item);
        const action = nextAction(item);
        return (
          <li key={item.id}>
            <article
              className={"rc-paper rc-mono rc-app " + (index % 2 ? "rc-tilt-2" : "rc-tilt")}
              aria-label={`${item.store_name} 체험단 진행 영수증`}
            >
              <div className="rc-head">
                <b>{item.store_name}</b>
                {item.region} · 방문 {shortDate(item.visit_from)}~{shortDate(item.visit_to)}
              </div>
              <strong className="rc-app-title">{item.title}</strong>
              <div className="rc-row"><span>제공</span><span>{item.offer}</span></div>
              <div className="rc-row"><span>블로그</span><span>{item.blog_id}</span></div>
              <div className="rc-hr" />
              <ol className="rc-steps" aria-label="진행 단계">
                {STEPS.map((label, i) => {
                  const done = i < step;
                  const current = !canceled && i === step;
                  return (
                    <li
                      key={label}
                      className={done ? "is-done" : current ? "is-now" : ""}
                      aria-current={current ? "step" : undefined}
                    >
                      <span>{label}</span>
                      <span>{done ? "✓" : current ? "지금" : "·"}</span>
                    </li>
                  );
                })}
              </ol>
              <div className="rc-hr" />
              <p className={action.todo ? "rc-app-todo" : "rc-note"}>
                {action.todo && <span className="rc-hl">할 일</span>} {action.text}
              </p>
              {canceled ? (
                <span className="rc-stamp">신청 취소</span>
              ) : step >= 5 ? (
                <span className="rc-stamp">반영 완료</span>
              ) : null}
              <Link href={`/campaigns/${item.campaign_id}`} className="rc-btn rc-app-open">
                {action.todo ? "지금 하러 가기" : "체험단 보기"}
              </Link>
            </article>
          </li>
        );
      })}
    </ul>
  );
}
