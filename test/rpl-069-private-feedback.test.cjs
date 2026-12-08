const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const rules = require("../lib/store-campaigns.mjs");
const feedback = require("../lib/private-feedback.mjs");
const { root, createRouteHarness, json, post, ctx } = require("./helpers/v4-route-harness.cjs");

const OWNER = "11111111-1111-1111-1111-111111111111";
const BLOGGER = "22222222-2222-2222-2222-222222222222";
const STRANGER = "33333333-3333-3333-3333-333333333333";

const harness = createRouteHarness({
  "/store-campaigns.mjs": rules,
  "/private-feedback.mjs": feedback,
});

const POST_ROUTE = "app/api/v1/me/applications/[id]/post/route.ts";
const FEEDBACK_ROUTE = "app/api/v1/me/applications/[id]/feedback/route.ts";
const OWNER_ROUTE = "app/api/v1/owner/campaigns/[id]/feedback/route.ts";

const goodFeedback = {
  ratings: { quality: 5, service: 4, value: 3, ambience: 4 },
  answers: ["면이 쫄깃했어요", ""],
  keepText: "직원분이 메뉴 설명을 잘 해 주셨어요.",
  improveText: "주말 저녁에는 대기 안내가 있으면 좋겠어요.",
};

// ---------- pure rules ----------

test("post URL keeps only blog ID and post number in canonical form", () => {
  const expected = { blogId: "myblog", logNo: "223456789012", postUrl: "https://blog.naver.com/myblog/223456789012" };
  for (const input of [
    "https://blog.naver.com/myblog/223456789012",
    "blog.naver.com/MyBlog/223456789012",
    "https://m.blog.naver.com/myblog/223456789012?referrerCode=1",
    "https://blog.naver.com/PostView.naver?blogId=myblog&logNo=223456789012",
    "https://m.blog.naver.com/PostView.nhn?blogId=myblog&logNo=223456789012",
  ]) {
    assert.deepEqual(feedback.parseNaverPostUrl(input), expected, input);
  }
  for (const bad of [
    "",
    "https://blog.naver.com/myblog",
    "https://evil.example/myblog/223456789012",
    "https://blog.naver.com.evil.example/myblog/223456789012",
    "https://in.naver.com/myblog/223456789012",
    "javascript:alert(1)",
  ]) {
    assert.throws(() => feedback.parseNaverPostUrl(bad), rules.InputError, bad);
  }
});

test("post must be on the applied blog and confirm the economic-benefit disclosure", () => {
  const url = "https://blog.naver.com/myblog/223456789012";
  assert.equal(feedback.validatePostSubmission({ postUrl: url, disclosureOk: true }, "myblog").logNo, "223456789012");
  const field = (body, blog = "myblog") => {
    try {
      feedback.validatePostSubmission(body, blog);
      return null;
    } catch (error) {
      return error.field;
    }
  };
  assert.equal(field({ postUrl: url, disclosureOk: true }, "otherblog"), "post_url_blog");
  assert.equal(field({ postUrl: url }), "disclosure");
  assert.equal(field({ postUrl: url, disclosureOk: "true" }), "disclosure");
});

test("feedback needs every rating, both texts, and answers only to the campaign's questions", () => {
  const questions = ["면 익힘은 어땠나요?", "양은 충분했나요?"];
  const ok = feedback.validateFeedbackInput(goodFeedback, questions);
  assert.deepEqual(ok.ratings, goodFeedback.ratings);
  assert.deepEqual(ok.answers, [
    { question: questions[0], answer: "면이 쫄깃했어요" },
    { question: questions[1], answer: "" },
  ]);
  const field = (body) => {
    try {
      feedback.validateFeedbackInput(body, questions);
      return null;
    } catch (error) {
      return error.field;
    }
  };
  assert.equal(field({ ...goodFeedback, ratings: { quality: 5 } }), "ratings");
  assert.equal(field({ ...goodFeedback, ratings: { ...goodFeedback.ratings, value: 6 } }), "ratings");
  assert.equal(field({ ...goodFeedback, ratings: { ...goodFeedback.ratings, value: 2.5 } }), "ratings");
  assert.equal(field({ ...goodFeedback, answers: ["a", "b", "c"] }), "answers");
  assert.equal(field({ ...goodFeedback, keepText: "짧음" }), "keep_text");
  assert.equal(field({ ...goodFeedback, improveText: "x".repeat(1001) }), "improve_text");
});

test("status moves to posted, and to completed once both parts are in", () => {
  assert.equal(feedback.statusAfterSubmission({ hasPost: true, hasFeedback: false, current: "selected" }), "posted");
  assert.equal(feedback.statusAfterSubmission({ hasPost: false, hasFeedback: true, current: "selected" }), "selected");
  assert.equal(feedback.statusAfterSubmission({ hasPost: true, hasFeedback: true, current: "posted" }), "completed");
});

// ---------- routes ----------

test("anonymous requests are rejected before any query", async () => {
  for (const [file, method, args] of [
    [POST_ROUTE, "POST", [post({}), ctx(1)]],
    [FEEDBACK_ROUTE, "POST", [post({}), ctx(1)]],
    [OWNER_ROUTE, "GET", [new Request("http://x"), ctx(1)]],
  ]) {
    const h = harness(file, [], null);
    assert.equal((await json(await h.route[method](...args))).status, 401, file);
    assert.equal(h.log.length, 0, file);
  }
});

function workRow(overrides = {}) {
  return {
    status: "selected",
    blog_id: "myblog",
    campaign_id: 7,
    feedback_questions: ["면 익힘은 어땠나요?", "양은 충분했나요?"],
    has_post: false,
    has_feedback: false,
    ...overrides,
  };
}

function workHandlers(row) {
  return [
    [/^select a\.status, .* from applications a .*where a\.blogger_user_id = \$1 and a\.id = \$2 for update/, () => (row ? [row] : [])],
    [/^insert into published_posts/, () => []],
    [/^insert into private_feedback/, () => []],
    [/^update applications set status = \$3/, () => []],
    [/^update user_campaign_records set status = 'completed'/, () => []],
  ];
}

const validPost = { postUrl: "https://m.blog.naver.com/myblog/223456789012", disclosureOk: true };

test("only the applying blogger can submit a post or feedback; others get 404", async () => {
  for (const [file, body] of [
    [POST_ROUTE, validPost],
    [FEEDBACK_ROUTE, goodFeedback],
  ]) {
    const h = harness(file, workHandlers(null), STRANGER);
    const result = await json(await h.route.POST(post(body), ctx(3)));
    assert.equal(result.status, 404, file);
    assert.deepEqual(h.log[0].values, [STRANGER, 3]);
    assert.equal(h.log.some((entry) => /^insert/.test(entry.sql)), false, file);
  }
});

test("post submission stores the canonical URL and moves the application to posted", async () => {
  const h = harness(POST_ROUTE, workHandlers(workRow()), BLOGGER);
  const result = await json(await h.route.POST(post(validPost), ctx(3)));
  assert.equal(result.status, 201);
  assert.equal(result.body.data.status, "posted");
  const insert = h.log.find((entry) => /^insert into published_posts/.test(entry.sql));
  assert.deepEqual(insert.values, [3, "myblog", "223456789012", "https://blog.naver.com/myblog/223456789012"]);
  assert.equal(h.log.some((entry) => /user_campaign_records/.test(entry.sql)), false);

  const other = harness(POST_ROUTE, workHandlers(workRow()), BLOGGER);
  const wrongBlog = await json(
    await other.route.POST(post({ ...validPost, postUrl: "https://blog.naver.com/someoneelse/223456789012" }), ctx(3)),
  );
  assert.equal(wrongBlog.status, 400);
  assert.equal(wrongBlog.body.error.field, "post_url_blog");

  const noDisclosure = harness(POST_ROUTE, workHandlers(workRow()), BLOGGER);
  const refused = await json(await noDisclosure.route.POST(post({ ...validPost, disclosureOk: false }), ctx(3)));
  assert.equal(refused.body.error.field, "disclosure");
  assert.equal(noDisclosure.log.some((entry) => /^insert/.test(entry.sql)), false);
});

test("post and feedback are refused when not selected or already submitted", async () => {
  for (const row of [workRow({ status: "applied" }), workRow({ status: "canceled" }), workRow({ has_post: true, status: "posted" })]) {
    const h = harness(POST_ROUTE, workHandlers(row), BLOGGER);
    assert.equal((await json(await h.route.POST(post(validPost), ctx(3)))).status, 409);
  }
  for (const row of [workRow({ status: "applied" }), workRow({ has_feedback: true })]) {
    const h = harness(FEEDBACK_ROUTE, workHandlers(row), BLOGGER);
    assert.equal((await json(await h.route.POST(post(goodFeedback), ctx(3)))).status, 409);
  }
});

test("feedback after the post completes the application and the V2 record", async () => {
  const h = harness(FEEDBACK_ROUTE, workHandlers(workRow({ status: "posted", has_post: true })), BLOGGER);
  const result = await json(await h.route.POST(post(goodFeedback), ctx(3)));
  assert.equal(result.status, 201);
  assert.equal(result.body.data.status, "completed");
  const insert = h.log.find((entry) => /^insert into private_feedback/.test(entry.sql));
  assert.equal(insert.values[0], 3);
  assert.deepEqual(JSON.parse(insert.values[1]), goodFeedback.ratings);
  const record = h.log.find((entry) => /user_campaign_records/.test(entry.sql));
  assert.deepEqual(record.values, [BLOGGER, 7]);
  // The response never echoes the private text.
  assert.doesNotMatch(JSON.stringify(result.body), /직원분이|대기 안내/);
});

test("feedback before the post keeps the application selected", async () => {
  const h = harness(FEEDBACK_ROUTE, workHandlers(workRow()), BLOGGER);
  const result = await json(await h.route.POST(post(goodFeedback), ctx(3)));
  assert.equal(result.body.data.status, "selected");
  assert.equal(h.log.some((entry) => /^update/.test(entry.sql)), false);
});

test("another owner's feedback view is a 404 and runs no feedback query", async () => {
  const h = harness(
    OWNER_ROUTE,
    [[/^select c\.id, c\.feedback_questions from store_campaigns c join stores s .* where s\.owner_user_id = \$1 and c\.id = \$2/, () => []]],
    STRANGER,
  );
  const result = await json(await h.route.GET(new Request("http://x"), ctx(7)));
  assert.equal(result.status, 404);
  assert.deepEqual(h.log[0].values, [STRANGER, 7]);
  assert.equal(h.log.length, 1);
});

test("the owner's view returns participants and SQL-aggregated scores", async () => {
  const h = harness(
    OWNER_ROUTE,
    [
      [/^select c\.id, c\.feedback_questions/, () => [{ id: 7, feedback_questions: ["q"] }]],
      [/^select a\.id as application_id/, () => [{ application_id: 3, blog_id: "myblog", feedback_locked: true, keep_text: null }]],
      [/^select r\.key as item, round\(avg/, () => [{ item: "quality", average: "5.00", count: 1 }]],
    ],
    OWNER,
  );
  const result = await json(await h.route.GET(new Request("http://x"), ctx(7)));
  assert.equal(result.status, 200);
  assert.equal(result.body.data.scores[0].average, "5.00");
  assert.deepEqual(result.body.data.ratingItems, feedback.RATING_ITEMS);
  for (const entry of h.log.slice(1)) assert.deepEqual(entry.values, [7]);
});

test("feedback columns are gated on a submitted post, in SQL", () => {
  const source = fs.readFileSync(path.join(root, OWNER_ROUTE), "utf8");
  const select = source.slice(source.indexOf("select a.id as application_id"), source.indexOf("from applications a"));
  for (const column of ["f.ratings", "f.answers", "f.keep_text", "f.improve_text", "f.id end"]) {
    assert.match(select, new RegExp(`case when p\\.id is not null then ${column.replace(".", "\\.")}`), column);
  }
  assert.doesNotMatch(select, /blogger_user_id|email/);
  // Scores only count feedback whose post is in (inner join on published_posts).
  const scores = source.slice(source.indexOf("select r.key"));
  assert.match(scores, /join published_posts p on p\.application_id = a\.id/);
});

test("a blogger cannot cancel after submitting feedback", async () => {
  const h = harness(
    "app/api/v1/me/applications/[id]/cancel/route.ts",
    [[/^select status, campaign_id, exists/, () => [{ status: "selected", campaign_id: 7, has_feedback: true }]]],
    BLOGGER,
  );
  assert.equal((await json(await h.route.POST(new Request("http://x"), ctx(3)))).status, 409);
  assert.equal(h.log.length, 1);
});

test("migration is additive and enforces canonical URL and disclosure", () => {
  const sql = fs.readFileSync(path.join(root, "db/migrations/20261208_v4_posts_feedback.sql"), "utf8");
  assert.doesNotMatch(sql, /drop |alter table/i);
  assert.match(sql, /post_url = 'https:\/\/blog\.naver\.com\/' \|\| blog_id \|\| '\/' \|\| log_no/);
  assert.match(sql, /check \(disclosure_ok = true\)/);
  assert.equal((sql.match(/application_id bigint not null unique/g) || []).length, 2);
});

test("feedback routes never log request bodies or feedback text", () => {
  for (const file of [POST_ROUTE, FEEDBACK_ROUTE, OWNER_ROUTE]) {
    const source = fs.readFileSync(path.join(root, file), "utf8");
    assert.doesNotMatch(source, /console\./, file);
  }
});
