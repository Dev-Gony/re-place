const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const report = require("../lib/feedback-report.mjs");
const providers = require("../lib/report-provider.mjs");
const { root, createRouteHarness, json, post, ctx } = require("./helpers/v4-route-harness.cjs");

const OWNER = "11111111-1111-1111-1111-111111111111";
const BLOGGER = "22222222-2222-2222-2222-222222222222";
const STRANGER = "33333333-3333-3333-3333-333333333333";

const REPORT_ROUTE = "app/api/v1/owner/campaigns/[id]/report/route.ts";
const ACTIONS_ROUTE = "app/api/v1/owner/reports/[id]/actions/route.ts";
const ACTION_ROUTE = "app/api/v1/owner/actions/[id]/route.ts";
const NOTIFY_ROUTE = "app/api/v1/me/notifications/route.ts";
const READ_ROUTE = "app/api/v1/me/notifications/[id]/read/route.ts";

const rows = [
  {
    id: 11,
    keep_text: "국물이 진하고 깔끔했어요. 연락은 010-1234-5678로 주세요.",
    improve_text: "주말 저녁에는 대기 안내가 없어서 오래 서 있었어요.",
    answers: [{ question: "바뀌었으면 하는 점?", answer: "메일 me@example.com 으로 답 주세요" }],
  },
  {
    id: 12,
    keep_text: "서빙해 주신 민수씨가 친절했고 사장님도 반갑게 맞아 주셨어요.",
    improve_text: "음악 소리가 커서 대화하기 조금 힘들었어요.",
    answers: [],
  },
];

function stubProvider(output) {
  const calls = [];
  return {
    calls,
    provider: {
      id: "stub",
      model: "stub-1",
      complete: async (prompt) => {
        calls.push(prompt);
        return typeof output === "string" ? output : JSON.stringify(output);
      },
    },
  };
}

// ---------- masking and prompt ----------

test("personal data is masked before the model input is built", () => {
  assert.equal(report.maskPersonalData("010-1234-5678로 연락"), "[전화번호]로 연락");
  assert.equal(report.maskPersonalData("+82 10 1234 5678"), "[전화번호]");
  assert.equal(report.maskPersonalData("me@example.com 으로"), "[이메일] 으로");
  assert.equal(report.maskPersonalData("https://blog.naver.com/x/1 참고"), "[링크] 참고");
  assert.equal(report.maskPersonalData("900101-1234567"), "[주민번호]");
  assert.equal(report.maskPersonalData("계좌 123-456789-01234"), "계좌 [번호]");
  assert.equal(report.maskPersonalData("민수씨가 친절"), "[이름]님가 친절");
  assert.equal(report.maskPersonalData("사장님이 친절"), "사장님이 친절");
  assert.equal(report.maskPersonalData("선생님께"), "선생님께");

  const input = report.buildReportInput(rows);
  assert.deepEqual(input.map((entry) => entry.who), ["블로거 A", "블로거 B"]);
  const { user, system } = report.buildPrompt(input);
  assert.doesNotMatch(user, /010-1234|me@example|민수/);
  assert.doesNotMatch(user, /blog_id|auth_user|blogger_user/);
  assert.match(system, /sourceIds/);
});

test("scores are not part of the model input", () => {
  const input = report.buildReportInput([{ ...rows[0], ratings: { quality: 5 } }]);
  assert.equal("ratings" in input[0], false);
  assert.doesNotMatch(report.buildPrompt(input).user, /quality/);
});

// ---------- guard ----------

test("the guard keeps only cited, grounded, clean items", () => {
  const input = report.buildReportInput(rows);
  const { items, dropped } = report.guardReport(
    {
      items: [
        { kind: "keep", text: "국물이 진하고 깔끔하다는 평가입니다.", sourceIds: [11] },
        { kind: "improve", text: "음악 소리를 줄이면 좋겠다는 의견입니다.", sourceIds: [12] },
        { kind: "keep", text: "재방문 의사가 높습니다.", sourceIds: [] },
        { kind: "keep", text: "국물이 진하다는 의견입니다.", sourceIds: [11, 999] },
        { kind: "improve", text: "와인 리스트를 늘리면 좋겠습니다.", sourceIds: [11] },
        { kind: "keep", text: "국물 덕분에 상위 노출이 보장됩니다.", sourceIds: [11] },
        { kind: "keep", text: "국물 문의는 010-1111-2222로.", sourceIds: [11] },
        { kind: "other", text: "국물", sourceIds: [11] },
      ],
    },
    input,
  );
  assert.deepEqual(items.map((item) => item.sourceIds), [[11], [12]]);
  assert.deepEqual(dropped, { uncited: 2, ungrounded: 1, personal: 1, banned: 1, malformed: 1 });
});

test("generateReport stores model, prompt version and anonymous aliases", async () => {
  const { provider, calls } = stubProvider({
    items: [{ kind: "improve", text: "주말 저녁 대기 안내가 필요하다는 의견입니다.", sourceIds: [11] }],
  });
  const result = await report.generateReport(rows, provider);
  assert.equal(result.model, "stub:stub-1");
  assert.equal(result.promptVersion, report.PROMPT_VERSION);
  assert.deepEqual(result.sourceFeedbackIds, [11]);
  assert.deepEqual(result.aliases, { 11: "블로거 A", 12: "블로거 B" });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].maxTokens, report.MAX_OUTPUT_TOKENS);

  await assert.rejects(report.generateReport(rows, null), { code: "NOT_CONFIGURED" });
  await assert.rejects(report.generateReport([], provider), { code: "NO_FEEDBACK" });
  await assert.rejects(report.generateReport(rows, stubProvider("not json").provider), { code: "BAD_OUTPUT" });
  await assert.rejects(
    report.generateReport(rows, stubProvider({ items: [{ kind: "keep", text: "근거 없음 문장입니다", sourceIds: [] }] }).provider),
    { code: "BAD_OUTPUT" },
  );
});

test("no provider is registered until the provider decision is made", () => {
  assert.deepEqual(Object.keys(providers.PROVIDERS), []);
  assert.equal(providers.resolveReportProvider({}), null);
  assert.equal(providers.resolveReportProvider({ REPORT_LLM_PROVIDER: "anything" }), null);
  assert.equal(providers.resolveReportProvider({ REPORT_LLM_PROVIDER: "toString" }), null);
  const fake = { fake: () => ({ id: "fake", model: "m", complete: async () => "" }) };
  assert.equal(providers.resolveReportProvider({ REPORT_LLM_PROVIDER: "fake" }, fake).id, "fake");
});

// ---------- eval: 30 fixed samples ----------

test("eval: 30 samples, zero ungrounded or personal sentences, every planted fault dropped", async () => {
  const { runEval, loadSamples } = await import("../scripts/eval-feedback-report.mjs");
  const samples = loadSamples();
  assert.equal(samples.length, 30);
  const { totals, perSample } = await runEval(samples);
  assert.equal(totals.uncitedKept, 0);
  assert.equal(totals.ungroundedKept, 0);
  assert.equal(totals.personalKept, 0);
  assert.equal(totals.promptPersonal, 0);
  assert.equal(totals.emptyReports, 0);
  assert.equal(totals.unparsable, 0);
  assert.ok(totals.plantedFaults >= 20, "eval must exercise the guard");
  for (const sample of perSample) {
    const droppedCount = Object.values(sample.dropped).reduce((sum, value) => sum + value, 0);
    assert.equal(droppedCount, sample.planted.length, sample.id);
  }
});

// ---------- routes ----------

const harness = createRouteHarness({
  "/feedback-report.mjs": report,
  "/report-provider.mjs": { resolveReportProvider: () => currentProvider },
});
let currentProvider = null;

test("anonymous requests are rejected before any query", async () => {
  for (const [file, method, args] of [
    [REPORT_ROUTE, "GET", [new Request("http://x"), ctx(1)]],
    [REPORT_ROUTE, "POST", [post({}), ctx(1)]],
    [ACTIONS_ROUTE, "POST", [post({}), ctx(1)]],
    [ACTION_ROUTE, "PATCH", [post({ status: "done" }), ctx(1)]],
    [NOTIFY_ROUTE, "GET", []],
    [READ_ROUTE, "POST", [post({}), ctx(1)]],
  ]) {
    const h = harness(file, [], null);
    assert.equal((await json(await h.route[method](...args))).status, 401, file);
    assert.equal(h.log.length, 0, file);
  }
});

const ownedCampaign = /^select c\.id, c\.status from store_campaigns c join stores s .* where s\.owner_user_id = \$1 and c\.id = \$2/;

test("another owner's report is a 404 and runs nothing else", async () => {
  for (const method of ["GET", "POST"]) {
    const h = harness(REPORT_ROUTE, [[ownedCampaign, () => []]], STRANGER);
    const result = await json(await h.route[method](post({}), ctx(7)));
    assert.equal(result.status, 404, method);
    assert.deepEqual(h.log[0].values, [STRANGER, 7]);
    assert.equal(h.log.length, 1);
  }
});

test("report generation needs a closed campaign, a provider and the cap", async () => {
  currentProvider = null;
  const open = harness(REPORT_ROUTE, [[ownedCampaign, () => [{ id: 7, status: "recruiting" }]]], OWNER);
  assert.equal((await json(await open.route.POST(post({}), ctx(7)))).body.error.code, "NOT_CLOSED");

  const unconfigured = harness(REPORT_ROUTE, [[ownedCampaign, () => [{ id: 7, status: "closed" }]]], OWNER);
  const result = await json(await unconfigured.route.POST(post({}), ctx(7)));
  assert.equal(result.status, 503);
  assert.equal(result.body.error.code, "NOT_CONFIGURED");
  assert.equal(unconfigured.log.length, 1, "no feedback is read when no provider is configured");

  const stub = stubProvider({ items: [] });
  currentProvider = stub.provider;
  const capped = harness(
    REPORT_ROUTE,
    [
      [ownedCampaign, () => [{ id: 7, status: "closed" }]],
      [/^select count\(\*\)::int as count from feedback_reports/, () => [{ count: report.MAX_REPORTS_PER_CAMPAIGN }]],
    ],
    OWNER,
  );
  assert.equal((await json(await capped.route.POST(post({}), ctx(7)))).body.error.code, "LIMIT_REACHED");
  assert.equal(stub.calls.length, 0);
  currentProvider = null;
});

test("a report uses released feedback only and stores model and prompt version", async () => {
  const stub = stubProvider({
    items: [{ kind: "improve", text: "음악 소리를 줄이면 좋겠다는 의견입니다.", sourceIds: [12] }],
  });
  currentProvider = stub.provider;
  let inserted;
  const h = harness(
    REPORT_ROUTE,
    [
      [ownedCampaign, () => [{ id: 7, status: "closed" }]],
      [/^select count\(\*\)::int as count from feedback_reports/, () => [{ count: 0 }]],
      [/^select f\.id, f\.keep_text, f\.improve_text, f\.answers from private_feedback f join applications a .* join published_posts p/, () => rows],
      [/^insert into feedback_reports/, (values) => ((inserted = values), [{ id: 1 }])],
    ],
    OWNER,
  );
  const result = await json(await h.route.POST(post({}), ctx(7)));
  currentProvider = null;
  assert.equal(result.status, 201);
  assert.equal(inserted[0], 7);
  const summary = JSON.parse(inserted[1]);
  assert.equal(summary.items.length, 1);
  assert.deepEqual(inserted[2], [12]);
  assert.equal(inserted[3], "stub:stub-1");
  assert.equal(inserted[4], report.PROMPT_VERSION);
  assert.doesNotMatch(inserted[1], /010-1234|me@example|국물이 진하고 깔끔했어요/);
});

test("improvement actions must cite the report's own feedback IDs", async () => {
  const reportRow = /^select r\.id, r\.source_feedback_ids from feedback_reports r .* where s\.owner_user_id = \$1 and r\.id = \$2/;
  const foreign = harness(ACTIONS_ROUTE, [[reportRow, () => []]], STRANGER);
  assert.equal((await json(await foreign.route.POST(post({ item: "x", sourceFeedbackIds: [1] }), ctx(4)))).status, 404);
  assert.deepEqual(foreign.log[0].values, [STRANGER, 4]);

  const bad = harness(ACTIONS_ROUTE, [[reportRow, () => [{ id: 4, source_feedback_ids: ["11", "12"] }]]], OWNER);
  const refused = await json(await bad.route.POST(post({ item: "음악 줄이기", sourceFeedbackIds: [99] }), ctx(4)));
  assert.equal(refused.body.error.field, "source_feedback_ids");

  const ok = harness(
    ACTIONS_ROUTE,
    [
      [reportRow, () => [{ id: 4, source_feedback_ids: ["11", "12"] }]],
      [/^insert into improvement_actions/, () => [{ id: 5 }]],
    ],
    OWNER,
  );
  assert.equal((await json(await ok.route.POST(post({ item: "음악 줄이기", sourceFeedbackIds: [12] }), ctx(4)))).status, 201);
  assert.deepEqual(ok.log[1].values, [4, "음악 줄이기", [12]]);
});

test("marking an action done notifies only the cited bloggers of that campaign, in-app", async () => {
  const actionRow = /^select i\.id, i\.item, i\.status, i\.source_feedback_ids, c\.id as campaign_id, s\.name as store_name from improvement_actions i .* where s\.owner_user_id = \$1 and i\.id = \$2 for update of i/;
  const foreign = harness(ACTION_ROUTE, [[actionRow, () => []]], STRANGER);
  assert.equal((await json(await foreign.route.PATCH(post({ status: "done" }), ctx(5)))).status, 404);
  assert.deepEqual(foreign.log[0].values, [STRANGER, 5]);

  const h = harness(
    ACTION_ROUTE,
    [
      [actionRow, () => [{ id: 5, item: "음악 줄이기", status: "planned", source_feedback_ids: ["12"], campaign_id: 7, store_name: "국밥집" }]],
      [/^update improvement_actions set status = 'done'/, () => []],
      [/^insert into notifications .* where f\.id = any\(\$5::bigint\[\]\) and a\.campaign_id = \$6/, () => [{ id: 1 }]],
    ],
    OWNER,
  );
  const result = await json(await h.route.PATCH(post({ status: "done", note: "볼륨을 낮췄어요" }), ctx(5)));
  assert.equal(result.status, 200);
  assert.equal(result.body.data.notified, 1);
  const notify = h.log.find((entry) => /^insert into notifications/.test(entry.sql));
  assert.deepEqual(notify.values.slice(3), ["/campaigns/7", [12], 7]);
  assert.equal(notify.values[1], report.APPLIED_NOTIFICATION_TITLE);

  const again = harness(ACTION_ROUTE, [[actionRow, () => [{ id: 5, status: "done", source_feedback_ids: [], campaign_id: 7 }]]], OWNER);
  assert.equal((await json(await again.route.PATCH(post({ status: "done" }), ctx(5)))).status, 409);
});

test("notifications are read and marked only by their owner", async () => {
  const list = harness(NOTIFY_ROUTE, [[/^select id, kind, title, body, link, read_at, created_at from notifications where auth_user_id = \$1/, () => []]], BLOGGER);
  assert.equal((await json(await list.route.GET())).status, 200);
  assert.deepEqual(list.log[0].values, [BLOGGER]);

  const read = harness(READ_ROUTE, [[/^update notifications set read_at = .* where auth_user_id = \$1 and id = \$2/, () => []]], STRANGER);
  assert.equal((await json(await read.route.POST(post({}), ctx(3)))).status, 404);
  assert.deepEqual(read.log[0].values, [STRANGER, 3]);
});

test("migration is additive, in-app only, and stores model and prompt version", () => {
  const sql = fs.readFileSync(path.join(root, "db/migrations/20261208_v4_reports_notifications.sql"), "utf8");
  assert.doesNotMatch(sql, /drop |alter table/i);
  assert.match(sql, /model text not null/);
  assert.match(sql, /prompt_version text not null/);
  assert.match(sql, /cardinality\(source_feedback_ids\) > 0/);
  assert.doesNotMatch(sql, /^\s+\w*(phone|sms|email)\w*\s+\w+/im);
});

test("report code never logs inputs or outputs", () => {
  for (const file of ["lib/feedback-report.mjs", "lib/report-provider.mjs", REPORT_ROUTE, ACTION_ROUTE]) {
    assert.doesNotMatch(fs.readFileSync(path.join(root, file), "utf8"), /console\./, file);
  }
});
