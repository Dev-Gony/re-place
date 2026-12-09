import assert from "node:assert/strict";
import { afterEach, before, describe, test } from "node:test";

import { JSDOM } from "jsdom";

const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://fixture.local/owner" });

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
let ReportPanel: typeof import("../../app/owner/report-panel").ReportPanel;
let MarkReadButton: typeof import("../../app/my/notifications/notification-list").MarkReadButton;

before(async () => {
  rtl = await import("@testing-library/react");
  ({ ReportPanel } = await import("../../app/owner/report-panel"));
  ({ MarkReadButton } = await import("../../app/my/notifications/notification-list"));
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
      return new Response(JSON.stringify({ error: { code: "NOT_FOUND", message: "찾을 수 없습니다." } }), { status: 404 });
    }
    return new Response(JSON.stringify({ data }), { status: 200 });
  }) as typeof fetch;
  return calls;
}

afterEach(() => rtl.cleanup());

const reportView = {
  report: {
    id: 4,
    summary: {
      items: [
        { kind: "keep", text: "국물이 진하다는 평가입니다.", sourceIds: [11, 12] },
        { kind: "improve", text: "음악 소리를 줄이면 좋겠다는 의견입니다.", sourceIds: [12] },
      ],
      aliases: { "11": "블로거 A", "12": "블로거 B" },
    },
    model: "stub:stub-1",
    prompt_version: "rpl070-v1",
    created_at: "2026-12-09T00:00:00Z",
  },
  actions: [{ id: 5, item: "대기 안내 마련", source_feedback_ids: ["11"], status: "planned", note: null, done_at: null }],
  generated: 1,
  limit: 2,
  configured: true,
};

describe("owner report panel", () => {
  test("shows each sentence with anonymous sources and adds an improvement", async () => {
    const calls = mockApi({
      "GET /api/v1/owner/campaigns/7/report": reportView,
      "POST /api/v1/owner/reports/4/actions": { action: { id: 6 } },
    });
    const view = rtl.render(<ReportPanel campaignId={7} campaignStatus="closed" />);
    await rtl.waitFor(() => assert.ok(view.getByText("국물이 진하다는 평가입니다.")));
    assert.ok(view.getByText("근거: 블로거 A, 블로거 B"));
    assert.ok(view.getByText("남은 횟수 1회"));
    rtl.fireEvent.click(view.getByText("개선 기록에 추가"));
    await rtl.waitFor(() => assert.ok(calls.some((call) => call.method === "POST")));
    assert.deepEqual(calls.find((call) => call.method === "POST")?.body, {
      item: "음악 소리를 줄이면 좋겠다는 의견입니다.",
      sourceFeedbackIds: [12],
    });
  });

  test("marks an improvement done with an optional note", async () => {
    const calls = mockApi({
      "GET /api/v1/owner/campaigns/7/report": reportView,
      "PATCH /api/v1/owner/actions/5": { actionId: 5, status: "done", notified: 1 },
    });
    const view = rtl.render(<ReportPanel campaignId={7} campaignStatus="closed" />);
    await rtl.waitFor(() => assert.equal(view.queryByText("반영 완료") !== null, true));
    // RPL-076: the note is typed in place instead of a browser prompt.
    rtl.fireEvent.click(view.getByText("반영 완료"));
    rtl.fireEvent.change(view.getByLabelText(/어떻게 반영했나요/), { target: { value: "안내판을 달았어요" } });
    rtl.fireEvent.click(view.getByText("반영 완료로 기록"));
    await rtl.waitFor(() => assert.ok(calls.some((call) => call.method === "PATCH")));
    assert.deepEqual(calls.find((call) => call.method === "PATCH")?.body, { status: "done", note: "안내판을 달았어요" });
  });

  test("generation waits for the campaign to close", async () => {
    mockApi({ "GET /api/v1/owner/campaigns/7/report": { ...reportView, report: null, actions: [], generated: 0 } });
    const view = rtl.render(<ReportPanel campaignId={7} campaignStatus="recruiting" />);
    await rtl.waitFor(() => assert.ok(view.getByText(/모집을 마감하면 리포트를 만들 수 있습니다/)));
    assert.equal(view.queryByText("리포트 만들기") === null, true);
  });
});

describe("blogger notifications", () => {
  // RPL-076: the list is drawn on the server (lib/my-application-data listMyNotifications);
  // the read button is the only client part.
  test("marks one notice read in place", async () => {
    const calls = mockApi({ "POST /api/v1/me/notifications/3/read": { read: true } });
    const view = rtl.render(<MarkReadButton id={3} />);
    rtl.fireEvent.click(view.getByText("읽음"));
    // Compare booleans: a failing assert on a DOM node makes node:assert walk all of jsdom.
    await rtl.waitFor(() => assert.equal(view.queryByText("읽었어요") !== null, true));
    assert.ok(calls.some((call) => call.url === "/api/v1/me/notifications/3/read" && call.method === "POST"));
  });

  test("keeps the button and shows the error when marking fails", async () => {
    mockApi({});
    const view = rtl.render(<MarkReadButton id={4} />);
    rtl.fireEvent.click(view.getByText("읽음"));
    await rtl.waitFor(() => assert.equal(view.queryByRole("alert") !== null, true));
    assert.equal(view.queryByText("읽음") !== null, true);
  });
});
