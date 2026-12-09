import assert from "node:assert/strict";
import { afterEach, before, describe, test } from "node:test";

import { JSDOM } from "jsdom";

const dom = new JSDOM("<!doctype html><html><body></body></html>", {
  url: "http://fixture.local/owner",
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

// React DOM decides at import time whether input events are supported, so it
// must be imported after the DOM globals exist (static imports are hoisted).
let rtl: typeof import("@testing-library/react");
let OwnerConsole: typeof import("../../app/owner/owner-console").OwnerConsole;

before(async () => {
  rtl = await import("@testing-library/react");
  ({ OwnerConsole } = await import("../../app/owner/owner-console"));
});

type Call = { url: string; method: string; body: unknown };

function mockApi(routes: Record<string, unknown>) {
  const calls: Call[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    calls.push({ url, method, body: init?.body ? JSON.parse(String(init.body)) : null });
    const key = `${method} ${url}`;
    const data = key in routes ? routes[key] : routes[url];
    if (data === undefined) {
      return new Response(JSON.stringify({ error: { code: "NOT_FOUND", message: "찾을 수 없습니다." } }), {
        status: 404,
      });
    }
    return new Response(JSON.stringify({ data }), { status: 200 });
  }) as typeof fetch;
  return calls;
}

const baseRoutes = {
  "/api/v1/owner/stores": {
    stores: [
      { id: 1, name: "성수국밥", region: "성수동", category: "한식", kakao_place_url: "https://place.map.kakao.com/7", approved_at: "2026-12-08T00:00:00Z", rejected_at: null, review_note: null },
      { id: 2, name: "망원파스타", region: "망원동", category: "양식", kakao_place_url: null, approved_at: null, rejected_at: null, review_note: null },
    ],
  },
  "/api/v1/owner/campaigns": {
    campaigns: [
      { id: 7, store_id: 1, store_name: "성수국밥", title: "저녁 코스", slots: 2, status: "recruiting", apply_deadline: "2026-12-20T00:00:00Z", visit_from: "2026-12-21", visit_to: "2026-12-28", application_count: 1, selected_count: 0 },
    ],
  },
  "/api/v1/me/blogger-verification": { roles: ["owner"], verifications: [] },
  "/api/v1/owner/campaigns/7/applications": {
    applications: [
      { id: 3, blog_id: "myblog", message: "잘 부탁드립니다", status: "applied", verified: true, snapshot_score: 61, snapshot_coverage: "0.40", posts_last_30_days: "5", days_since_last_post: "1" },
    ],
  },
  "POST /api/v1/owner/applications/3/select": { applicationId: 3, status: "selected" },
};

afterEach(() => rtl.cleanup());

describe("OwnerConsole (RPL-076 tabs)", () => {
  test("today leads with to-dos that jump to the right place", async () => {
    mockApi(baseRoutes);
    const view = rtl.render(<OwnerConsole categories={["한식"]} defaultQuestions={[]} />);
    await rtl.waitFor(() => assert.equal(view.queryByText("오늘 할 일") !== null, true));
    assert.equal(view.queryByText(/저녁 코스: 신청자 1명을 살펴보고 골라 주세요/) !== null, true);
    assert.equal(view.queryByText(/망원파스타: 운영자가 확인하고 있어요/) !== null, true);
    assert.equal(view.queryByText("관리자: 가게 승인 화면"), null);
    rtl.fireEvent.click(view.getAllByRole("button", { name: "하러 가기" })[0]);
    await rtl.waitFor(() => assert.equal(view.queryByText("myblog") !== null, true));
    assert.equal(dom.window.location.search, "?tab=campaigns");
  });

  test("stores tab shows review state; new campaign offers only approved stores step by step", async () => {
    mockApi(baseRoutes);
    const view = rtl.render(<OwnerConsole initialTab="stores" categories={["한식", "양식"]} defaultQuestions={["좋았던 점은?"]} />);
    await rtl.waitFor(() => assert.equal(view.queryByText("성수국밥", { selector: "strong" }) !== null, true));
    assert.equal(view.queryByText("승인됨") !== null, true);
    assert.equal(view.queryByText("승인 대기") !== null, true);

    rtl.fireEvent.click(view.getByRole("tab", { name: "새 체험단" }));
    const storeSelect = view.getByLabelText("가게") as HTMLSelectElement;
    assert.deepEqual([...storeSelect.options].map((option) => option.textContent), ["성수국밥"]);
    const next = view.getByRole("button", { name: "다음" }) as HTMLButtonElement;
    assert.equal(next.disabled, true);
    rtl.fireEvent.change(view.getByLabelText("제목"), { target: { value: "점심 세트" } });
    rtl.fireEvent.change(view.getByLabelText(/제공 내역/), { target: { value: "국밥 2인" } });
    assert.equal(next.disabled, false);
    rtl.fireEvent.click(next);
    rtl.fireEvent.change(view.getByLabelText("방문 시작일"), { target: { value: "2026-12-21" } });
    rtl.fireEvent.change(view.getByLabelText("방문 종료일"), { target: { value: "2026-12-28" } });
    rtl.fireEvent.change(view.getByLabelText(/신청 마감/), { target: { value: "2026-12-19T18:00" } });
    rtl.fireEvent.click(view.getByRole("button", { name: "다음" }));
    assert.equal((view.getByLabelText(/블로거에게 받을 질문/) as HTMLTextAreaElement).value, "좋았던 점은?");
  });

  test("a campaign opens a desk with applicants and selects one", async () => {
    const calls = mockApi(baseRoutes);
    const view = rtl.render(<OwnerConsole initialTab="campaigns" categories={["한식"]} defaultQuestions={[]} />);
    await rtl.waitFor(() => assert.equal(view.queryByText("신청자·의견 보기") !== null, true));
    rtl.fireEvent.click(view.getByText("신청자·의견 보기"));
    await rtl.waitFor(() => assert.equal(view.queryByText("myblog") !== null, true));
    assert.equal(view.queryByText("인증 블로그") !== null, true);
    assert.equal(view.queryByText(/61점/) !== null, true);
    assert.equal(view.container.querySelector('[data-slot="blog-sincerity"]') !== null, true);

    rtl.fireEvent.click(view.getByText("선정하기"));
    await rtl.waitFor(() =>
      assert.ok(calls.some((call) => call.method === "POST" && call.url === "/api/v1/owner/applications/3/select")),
    );
  });

  test("store registration sends only typed fields and the place link", async () => {
    const calls = mockApi({ ...baseRoutes, "POST /api/v1/owner/stores": { store: { id: 3 } } });
    const view = rtl.render(<OwnerConsole initialTab="stores" categories={["한식"]} defaultQuestions={[]} />);
    await rtl.waitFor(() => assert.equal(view.queryByText("가게 등록 요청") !== null, true));

    rtl.fireEvent.change(view.getByLabelText("가게 이름"), { target: { value: "새 가게" } });
    rtl.fireEvent.change(view.getByLabelText(/^지역/), { target: { value: "연남동" } });
    rtl.fireEvent.change(view.getByLabelText(/카카오맵 장소 링크/), {
      target: { value: "https://place.map.kakao.com/42" },
    });
    rtl.fireEvent.click(view.getByRole("button", { name: "가게 등록 요청" }));

    await rtl.waitFor(() => assert.ok(calls.some((call) => call.method === "POST" && call.url === "/api/v1/owner/stores")));
    const sent = calls.find((call) => call.method === "POST" && call.url === "/api/v1/owner/stores");
    assert.deepEqual(sent?.body, {
      name: "새 가게",
      region: "연남동",
      category: "한식",
      kakaoPlace: "https://place.map.kakao.com/42",
    });
  });
});
