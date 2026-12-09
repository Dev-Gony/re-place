import assert from "node:assert/strict";
import { afterEach, before, describe, test } from "node:test";

import { JSDOM } from "jsdom";

const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://fixture.local/calendar" });
Object.defineProperties(globalThis, {
  window: { configurable: true, value: dom.window },
  self: { configurable: true, value: dom.window },
  document: { configurable: true, value: dom.window.document },
  navigator: { configurable: true, value: dom.window.navigator },
  Event: { configurable: true, value: dom.window.Event },
  Element: { configurable: true, value: dom.window.Element },
  HTMLElement: { configurable: true, value: dom.window.HTMLElement },
  FormData: { configurable: true, value: dom.window.FormData },
  IS_REACT_ACT_ENVIRONMENT: { configurable: true, value: true, writable: true },
});

import type { RecordItem, SettlementItem, TaskItem } from "../../lib/workspace-contract";

let rtl: typeof import("@testing-library/react");
let ScheduleBook: typeof import("../../app/calendar/schedule-book").ScheduleBook;

before(async () => {
  rtl = await import("@testing-library/react");
  ({ ScheduleBook } = await import("../../app/calendar/schedule-book"));
});

type Call = { url: string; method: string; body: unknown };

function mockFetch(handler: (call: Call) => { status?: number; body: unknown } | Promise<{ status?: number; body: unknown }>) {
  const calls: Call[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const call = { url: String(input), method: init?.method ?? "GET", body: init?.body ? JSON.parse(String(init.body)) : null };
    calls.push(call);
    const result = await handler(call);
    return new Response(JSON.stringify(result.body), { status: result.status ?? 200 });
  }) as typeof fetch;
  return calls;
}

afterEach(() => rtl.cleanup());

const record: RecordItem = {
  id: 3,
  campaign_id: null,
  source_type: "manual",
  status: "selected",
  title: "[국밥집] 저녁 체험",
  platform: "Re:Place",
  link: "/campaigns/9",
  reward: "국밥 2인",
  region: "서울",
  deadline_at: "2026-12-20T14:59:59.000Z",
  note: null,
};

const task: TaskItem = {
  id: 7,
  record_id: 3,
  task_type: "content",
  title: "글 쓰기 마감",
  due_at: "2026-12-10T00:00:00.000Z",
  completed_at: null,
  record_title: record.title,
  record_platform: record.platform,
};

const settlement: SettlementItem = {
  record_id: 3,
  record_title: record.title,
  record_platform: record.platform,
  record_status: "selected",
  expected_cash_amount: null,
  expected_provided_value_amount: null,
  expected_points_amount: null,
  expected_reimbursement_amount: null,
  actual_cash_received_amount: null,
  actual_reimbursement_received_amount: null,
  cash_received_at: null,
  reimbursement_received_at: null,
  note: null,
  source_cash_amount: null,
  source_provided_value_amount: null,
  source_points_amount: null,
  source_reimbursement_amount: null,
};

const application = {
  id: 1,
  campaign_id: 9,
  status: "selected",
  title: "저녁 체험",
  store_name: "국밥집",
  visit_from: "2026-12-09",
  visit_to: "2026-12-12",
  post_url: null,
};

function renderBook(tab: "schedule" | "money" = "schedule", tasks: TaskItem[] = [task]) {
  return rtl.render(
    <ScheduleBook
      tab={tab}
      initialTasks={tasks}
      records={[record]}
      initialSettlements={[settlement]}
      applications={[application]}
      todayKey="2026-12-09"
    />,
  );
}

describe("schedule book (RPL-076)", () => {
  test("agenda groups my tasks and the selected visit window by day", () => {
    mockFetch(() => ({ body: {} }));
    const view = renderBook();
    assert.ok(view.getByText("내일"));
    assert.ok(view.getByText("글 쓰기 마감"));
    assert.ok(view.getByText("국밥집 방문하고 글 주소 제출"));
    assert.equal(view.getByRole("link", { name: "하러 가기" }).getAttribute("href"), "/campaigns/9#journey");
  });

  test("finishing a task uses the typed response and blocks a double click", async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    const calls = mockFetch(async () => {
      await gate;
      return { body: { schemaVersion: 1, mutatedAt: "x", data: { item: { ...task, completed_at: "2026-12-09T03:00:00Z" } } } };
    });
    const view = renderBook();
    const button = view.getByRole("button", { name: "끝냄" });
    rtl.fireEvent.click(button);
    rtl.fireEvent.click(button);
    release();
    await rtl.waitFor(() => assert.ok(view.getByRole("button", { name: "되돌리기" })));
    assert.equal(calls.length, 1);
    assert.deepEqual(calls[0], { url: "/api/v1/me/tasks/7", method: "PATCH", body: { completed: true } });
  });

  test("a failed save keeps the task and shows the error", async () => {
    mockFetch(() => ({ status: 500, body: { error: { code: "X", message: "서버가 바빠요" } } }));
    const view = renderBook();
    rtl.fireEvent.click(view.getByRole("button", { name: "끝냄" }));
    await rtl.waitFor(() => assert.ok(view.getByRole("alert")));
    assert.ok(view.getByText("글 쓰기 마감"));
  });

  test("adding a schedule posts to the owner-scoped task API and shows it", async () => {
    const calls = mockFetch((call) => ({
      body: {
        schemaVersion: 1,
        mutatedAt: "x",
        data: { created: true, item: { id: 8, record_id: 3, task_type: "submit", title: "제출 마감", due_at: "2026-12-11T00:00:00.000Z", completed_at: null, ...(call.body as object) } },
      },
    }));
    const view = renderBook("schedule", []);
    rtl.fireEvent.change(view.getByLabelText("할 일"), { target: { value: "submit" } });
    rtl.fireEvent.change(view.getByLabelText("날짜"), { target: { value: "2026-12-11" } });
    rtl.fireEvent.click(view.getByRole("button", { name: "일정에 적기" }));
    await rtl.waitFor(() => assert.ok(view.getByText(/12\.11에 적어 두었어요/)));
    assert.deepEqual(calls[0].body, { recordId: 3, taskType: "submit", title: "제출 마감", dueAt: "2026-12-11" });
    assert.equal(calls[0].url, "/api/v1/me/tasks");
  });

  test("money tab saves what I received through the shared settlement client", async () => {
    const calls = mockFetch((call) => ({
      body: { schemaVersion: 1, mutatedAt: "x", data: { item: { ...settlement, expected_provided_value_amount: 30000, actual_cash_received_amount: 0, note: "메뉴 2개" } } },
    }));
    const view = renderBook("money");
    assert.ok(view.getByText("받은 것 영수증"));
    rtl.fireEvent.click(view.getByRole("button", { name: "적기" }));
    rtl.fireEvent.change(view.getByLabelText("제공 가치 (원)"), { target: { value: "30,000" } });
    rtl.fireEvent.change(view.getByLabelText("받은 현금 (원)"), { target: { value: "0" } });
    rtl.fireEvent.change(view.getByLabelText("메모"), { target: { value: "메뉴 2개" } });
    rtl.fireEvent.click(view.getByRole("button", { name: "저장" }));
    await rtl.waitFor(() => assert.ok(view.getByText(/제공 30,000원/)));
    assert.equal(calls[0].url, "/api/v1/me/settlements/3");
    assert.equal(calls[0].method, "PUT");
    const body = calls[0].body as Record<string, unknown>;
    assert.equal(body.expectedProvidedValueAmount, 30000);
    assert.equal(body.actualCashReceivedAmount, 0);
    assert.equal(body.note, "메뉴 2개");
    assert.ok(view.getAllByText("30,000원").length >= 1);
  });
});
