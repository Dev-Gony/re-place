import Link from "next/link";

import type { MyApplication } from "../../lib/my-application-data";
import { shortDate } from "../ui/receipt-ui";

// RPL-076: one card per application. The bar shows where it is, the yellow line says what to do next.
export const STEPS = ["신청", "선정", "글 제출", "의견 전달", "반영"] as const;

export function applicationStep(item: Pick<MyApplication, "status" | "post_url" | "feedback_submitted" | "applied_count">) {
  if (item.applied_count > 0) return 5;
  if (item.feedback_submitted) return 4;
  if (item.post_url || item.status === "posted") return 3;
  if (["selected", "visited"].includes(item.status)) return 2;
  return 1;
}

export function nextAction(item: MyApplication) {
  if (item.status === "canceled") return { text: "취소한 신청이에요.", todo: false };
  const step = applicationStep(item);
  if (step === 1) return { text: "사장님이 블로그를 보고 고르는 중이에요.", todo: false };
  if (step === 2) return { text: "방문하고 공개 글 주소를 제출해 주세요.", todo: true };
  if (step === 3) return { text: "사장님께만 보이는 의견을 남겨 주세요.", todo: true };
  if (step === 4) return { text: "의견이 전달됐어요. 반영되면 알려 드려요.", todo: false };
  return { text: `내 의견으로 바뀐 점이 ${item.applied_count}건 있어요.`, todo: false };
}

export function isActiveApplication(item: MyApplication) {
  return item.status !== "canceled" && applicationStep(item) <= 3;
}

export function ApplicationCards({ items }: { items: MyApplication[] }) {
  return (
    <ul className="rc-cards" aria-label="신청한 체험단">
      {items.map((item) => {
        const canceled = item.status === "canceled";
        const step = canceled ? 0 : applicationStep(item);
        const action = nextAction(item);
        return (
          <li key={item.id}>
            <article className="rc-card" aria-label={`${item.store_name} 체험단`}>
              <div className="rc-card-top">
                <div>
                  <small>
                    {item.store_name} · {item.region}
                  </small>
                  <h3>
                    <Link href={`/campaigns/${item.campaign_id}`}>{item.title}</Link>
                  </h3>
                </div>
                {canceled ? (
                  <span className="rc-stamp">취소</span>
                ) : step >= 5 ? (
                  <span className="rc-stamp">반영 완료</span>
                ) : null}
              </div>
              <ol className="rc-track" aria-label="진행 단계">
                {STEPS.map((label, index) => {
                  const done = index < step;
                  const current = !canceled && index === step;
                  return (
                    <li key={label} className={done ? "is-done" : current ? "is-now" : ""} aria-current={current ? "step" : undefined}>
                      {label}
                    </li>
                  );
                })}
              </ol>
              <p className={action.todo ? "rc-card-next is-todo" : "rc-card-next"}>{action.text}</p>
              <div className="rc-card-foot">
                <span className="rc-note">
                  방문 {shortDate(item.visit_from)}~{shortDate(item.visit_to)} · {item.blog_id}
                </span>
                {action.todo && (
                  <Link href={`/campaigns/${item.campaign_id}#journey`} className="rc-btn is-blue is-small">
                    지금 하기
                  </Link>
                )}
              </div>
            </article>
          </li>
        );
      })}
    </ul>
  );
}
