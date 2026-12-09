import assert from "node:assert/strict";
import { afterEach, before, describe, test } from "node:test";

import { JSDOM } from "jsdom";

const dom = new JSDOM("<!doctype html><html><body></body></html>", {
  url: "http://fixture.local/campaigns/7",
});

Object.defineProperties(globalThis, {
  window: { configurable: true, value: dom.window },
  self: { configurable: true, value: dom.window },
  document: { configurable: true, value: dom.window.document },
  navigator: { configurable: true, value: dom.window.navigator },
  Event: { configurable: true, value: dom.window.Event },
  Element: { configurable: true, value: dom.window.Element },
  HTMLElement: { configurable: true, value: dom.window.HTMLElement },
  IS_REACT_ACT_ENVIRONMENT: { configurable: true, value: true, writable: true },
});

let rtl: typeof import("@testing-library/react");
let forms: typeof import("../../app/campaigns/[id]/work-forms");
let CampaignFeedback: typeof import("../../app/owner/owner-console").CampaignFeedback;

before(async () => {
  rtl = await import("@testing-library/react");
  forms = await import("../../app/campaigns/[id]/work-forms");
  ({ CampaignFeedback } = await import("../../app/owner/owner-console"));
});

type Call = { url: string; method: string; body: unknown };

function mockApi(routes: Record<string, unknown>) {
  const calls: Call[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    calls.push({ url, method, body: init?.body ? JSON.parse(String(init.body)) : null });
    const data = routes[`${method} ${url}`];
    if (data === undefined) {
      return new Response(JSON.stringify({ error: { code: "NOT_FOUND", message: "찾을 수 없습니다." } }), {
        status: 404,
      });
    }
    return new Response(JSON.stringify({ data }), { status: 200 });
  }) as typeof fetch;
  return calls;
}

afterEach(() => rtl.cleanup());

describe("blogger work forms", () => {
  test("post URL can only be sent after confirming the disclosure", async () => {
    const calls = mockApi({ "POST /api/v1/me/applications/3/post": { status: "posted" } });
    let done = false;
    const view = rtl.render(<forms.PostForm applicationId={3} blogId="myblog" onDone={() => (done = true)} />);
    const button = view.getByRole("button", { name: "글 주소 제출" }) as HTMLButtonElement;
    rtl.fireEvent.change(view.getByLabelText(/블로그 글 주소/), {
      target: { value: "https://blog.naver.com/myblog/223456789012" },
    });
    assert.equal(button.disabled, true);
    rtl.fireEvent.click(view.getByLabelText(/경제적 대가/));
    assert.equal(button.disabled, false);
    rtl.fireEvent.click(button);
    await rtl.waitFor(() => assert.ok(done));
    assert.deepEqual(calls[0].body, { postUrl: "https://blog.naver.com/myblog/223456789012", disclosureOk: true });
  });

  test("feedback form says it is private and needs every rating and both texts", async () => {
    const calls = mockApi({ "POST /api/v1/me/applications/3/feedback": { status: "selected" } });
    let done = false;
    const view = rtl.render(
      <forms.FeedbackForm applicationId={3} questions={["양은 충분했나요?"]} hasPost={false} onDone={() => (done = true)} />,
    );
    assert.ok(view.getByText(/이 가게 사장님만 봅니다/));
    assert.ok(view.getByText(/공개 글 주소를 제출한 뒤에 사장님에게 열립니다/));
    const button = view.getByRole("button", { name: "피드백 제출" }) as HTMLButtonElement;
    assert.equal(button.disabled, true);

    for (const legend of ["맛·품질", "서비스", "가격 대비 만족", "분위기·청결"]) {
      const group = view.getByRole("group", { name: legend });
      rtl.fireEvent.click(rtl.within(group).getByLabelText("4"));
    }
    rtl.fireEvent.change(view.getByLabelText(/양은 충분했나요/), { target: { value: "넉넉했어요" } });
    rtl.fireEvent.change(view.getByLabelText(/좋았던 점/), { target: { value: "직원분이 친절하게 안내해 주셨어요." } });
    rtl.fireEvent.change(view.getByLabelText(/바뀌었으면 하는 점/), { target: { value: "대기 공간이 조금 좁았어요." } });
    assert.equal(button.disabled, false);
    rtl.fireEvent.click(button);
    await rtl.waitFor(() => assert.ok(done));
    assert.deepEqual(calls[0].body, {
      ratings: { quality: 4, service: 4, value: 4, ambience: 4 },
      answers: ["넉넉했어요"],
      keepText: "직원분이 친절하게 안내해 주셨어요.",
      improveText: "대기 공간이 조금 좁았어요.",
    });
  });
});

describe("owner feedback view", () => {
  test("shows scores, released feedback, and a lock note before the post", async () => {
    mockApi({
      "GET /api/v1/owner/campaigns/7/report": { report: null, actions: [], generated: 0, limit: 2, configured: false },
      "GET /api/v1/owner/campaigns/7/feedback": {
        questions: ["양은 충분했나요?"],
        ratingItems: [
          { key: "quality", label: "맛·품질" },
          { key: "service", label: "서비스" },
        ],
        scores: [{ item: "quality", average: "4.50", count: 2 }],
        participants: [
          {
            application_id: 3, blog_id: "openblog", status: "completed",
            post_url: "https://blog.naver.com/openblog/223456789012", posted_at: "2026-12-09T00:00:00Z",
            feedback_submitted: true, feedback_locked: false,
            ratings: { quality: 5, service: 4 },
            answers: [{ question: "양은 충분했나요?", answer: "넉넉했어요" }],
            keep_text: "직원분이 친절했어요.", improve_text: "대기 안내가 있으면 좋겠어요.",
          },
          {
            application_id: 4, blog_id: "lockedblog", status: "selected", post_url: null, posted_at: null,
            feedback_submitted: true, feedback_locked: true,
            ratings: null, answers: null, keep_text: null, improve_text: null,
          },
        ],
      },
    });
    const view = rtl.render(<CampaignFeedback campaignId={7} />);
    await rtl.waitFor(() => assert.ok(view.getByText("openblog")));
    assert.ok(view.getByText(/4\.50 \/ 5/));
    assert.ok(view.getByText("직원분이 친절했어요."));
    assert.ok(view.getByText("넉넉했어요"));
    assert.ok(view.getByText(/공개 글 주소가 제출되면 열립니다/));
    assert.ok(view.getByText("글 미제출"));
    // RPL-076: the report has its own tab in the campaign desk, so feedback no longer embeds it.
  });
});
