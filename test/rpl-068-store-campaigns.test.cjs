const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");

const root = path.join(__dirname, "..");
const rules = require("../lib/store-campaigns.mjs");
const kakao = require("../lib/kakao-local.mjs");

const OWNER = "11111111-1111-1111-1111-111111111111";
const BLOGGER = "22222222-2222-2222-2222-222222222222";
const STRANGER = "33333333-3333-3333-3333-333333333333";
const NOW = new Date("2026-12-08T06:00:00Z");

// ---------- pure rules ----------

test("Kakao place input keeps only the numeric place ID and canonical URL", () => {
  const expected = { placeId: "12345678", placeUrl: "https://place.map.kakao.com/12345678" };
  for (const input of [
    "12345678",
    "https://place.map.kakao.com/12345678",
    "place.map.kakao.com/12345678",
    "https://m.place.map.kakao.com/12345678",
    "https://map.kakao.com/link/map/12345678",
    "https://map.kakao.com/?itemId=12345678",
  ]) {
    assert.deepEqual(rules.parseKakaoPlace(input), expected, input);
  }
  assert.equal(rules.parseKakaoPlace(""), null);
  for (const bad of ["https://kko.to/abc", "https://evil.example/12345678", "https://place.map.kakao.com/abc"]) {
    assert.throws(() => rules.parseKakaoPlace(bad), rules.InputError, bad);
  }
});

test("store input uses only owner-typed name and region", () => {
  const store = rules.validateStoreInput({
    name: "  성수  국밥 ",
    region: "서울 성수동",
    category: "한식",
    kakaoPlace: "https://place.map.kakao.com/1",
  });
  assert.equal(store.name, "성수 국밥");
  assert.equal(store.place.placeId, "1");
  assert.throws(() => rules.validateStoreInput({ name: "", region: "x", category: "y" }));
  assert.throws(() => rules.validateStoreInput({ name: "a".repeat(61), region: "x", category: "y" }));
});

function campaign(overrides = {}) {
  return {
    storeId: 1,
    title: "저녁 코스 체험",
    offer: "2인 코스",
    slots: 3,
    visitFrom: "2026-12-15",
    visitTo: "2026-12-20",
    applyDeadline: "2026-12-12T09:00:00Z",
    ...overrides,
  };
}

test("campaign input requires a future deadline no later than the last visit day", () => {
  const ok = rules.validateCampaignInput(campaign(), NOW);
  assert.equal(ok.slots, 3);
  assert.equal(ok.postRules[0], rules.DISCLOSURE_RULE);
  assert.deepEqual(ok.feedbackQuestions, rules.DEFAULT_FEEDBACK_QUESTIONS);

  const field = (input) => {
    try {
      rules.validateCampaignInput(input, NOW);
      return null;
    } catch (error) {
      return error.field;
    }
  };
  assert.equal(field(campaign({ applyDeadline: "2026-12-08T05:00:00Z" })), "apply_deadline");
  assert.equal(field(campaign({ applyDeadline: "2026-12-21T00:00:00Z" })), "apply_deadline");
  assert.equal(field(campaign({ visitTo: "2026-12-14" })), "visit_to");
  assert.equal(field(campaign({ visitFrom: "2026-02-30" })), "visit_from");
  assert.equal(field(campaign({ slots: 0 })), "slots");
  assert.equal(field(campaign({ slots: 21 })), "slots");
  assert.equal(field(campaign({ feedbackQuestions: ["a", "b", "c", "d", "e", "f"] })), "feedback_questions");
});

test("disclosure rule is always first and never duplicated", () => {
  const input = rules.validateCampaignInput(
    campaign({ postRules: [rules.DISCLOSURE_RULE, "사진 5장 이상"] }),
    NOW,
  );
  assert.deepEqual(input.postRules, [rules.DISCLOSURE_RULE, "사진 5장 이상"]);
});

test("campaign status transitions and open check", () => {
  assert.ok(rules.canChangeCampaignStatus("recruiting", "closed"));
  assert.ok(rules.canChangeCampaignStatus("closed", "recruiting"));
  assert.ok(rules.canChangeCampaignStatus("closed", "completed"));
  assert.equal(rules.canChangeCampaignStatus("completed", "recruiting"), false);
  assert.equal(rules.canChangeCampaignStatus("recruiting", "completed"), false);

  const open = { status: "recruiting", store_approved: true, apply_deadline: "2026-12-09T00:00:00Z" };
  assert.ok(rules.isOpenForApplications(open, NOW));
  assert.equal(rules.isOpenForApplications({ ...open, store_approved: false }, NOW), false);
  assert.equal(rules.isOpenForApplications({ ...open, status: "closed" }, NOW), false);
  assert.equal(rules.isOpenForApplications({ ...open, apply_deadline: "2026-12-08T05:00:00Z" }, NOW), false);
});

test("Kakao search calls only the keyword endpoint and returns display-only fields", async () => {
  await assert.rejects(kakao.searchKakaoPlaces("국밥", { apiKey: "" }), /KAKAO_NOT_CONFIGURED/);
  const calls = [];
  const places = await kakao.searchKakaoPlaces("성수 국밥", {
    apiKey: "test-key",
    fetchImpl: async (url, init) => {
      calls.push({ url, init });
      return new Response(
        JSON.stringify({
          documents: [
            { id: "123", place_name: "성수국밥", road_address_name: "서울 성동구", x: "127", y: "37", phone: "02" },
            { id: "not-a-number", place_name: "bad" },
          ],
        }),
      );
    },
  });
  assert.equal(new URL(calls[0].url).origin + new URL(calls[0].url).pathname, "https://dapi.kakao.com/v2/local/search/keyword.json");
  assert.equal(calls[0].init.headers.Authorization, "KakaoAK test-key");
  assert.equal(calls[0].init.redirect, "error");
  assert.deepEqual(places, [
    { placeId: "123", placeUrl: "https://place.map.kakao.com/123", label: "성수국밥", address: "서울 성동구" },
  ]);
  await assert.rejects(kakao.searchKakaoPlaces("a", { apiKey: "k" }), /INVALID_QUERY/);
});

// ---------- routes with a scripted database ----------

function transpile(file) {
  const source = fs.readFileSync(path.join(root, file), "utf8");
  return ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText;
}

function load(file, dependencies) {
  const exports = {};
  vm.runInNewContext(
    transpile(file),
    {
      exports,
      require(name) {
        const key = Object.keys(dependencies).find((dep) => name.endsWith(dep));
        if (!key) throw new Error(`Unexpected dependency in ${file}: ${name}`);
        return dependencies[key];
      },
      Response,
      Request,
      URL,
      Date,
      JSON,
      Number,
      Promise,
      Error,
      Object,
      Array,
    },
    { filename: file },
  );
  return exports;
}

/**
 * Each handler is [pattern, (values) => rows]. Unmatched SQL fails the test.
 * Every query is logged so tests can assert the session user is bound first.
 */
function scriptedDb(handlers) {
  const log = [];
  async function query(sql, values = []) {
    const normalized = sql.replace(/\s+/g, " ").trim().toLowerCase();
    log.push({ sql: normalized, values: [...values] });
    for (const [pattern, handler] of handlers) {
      if (pattern.test(normalized)) return { rows: handler([...values]) ?? [] };
    }
    throw new Error(`Unexpected SQL: ${normalized}`);
  }
  return {
    log,
    db: { queryDb: query, withDbTransaction: (run) => run({ query }) },
  };
}

function routeHarness(file, handlers, user = OWNER) {
  const { db, log } = scriptedDb(handlers);
  const session = { user };
  const v4api = load("lib/v4-api.ts", {
    "/db": db,
    "/private-data": { privateHeaders: () => ({ "Cache-Control": "private, no-store" }) },
  });
  const route = load(file, {
    "/db": db,
    "/workspace-api": { currentOwnerId: async () => session.user },
    "/store-campaigns.mjs": rules,
    "/kakao-local.mjs": kakao,
    "/site-config": { SERVICE_NAME: "Re:Place" },
    "/v4-api": v4api,
  });
  return { route, log, session };
}

const json = async (response) => ({ status: response.status, body: await response.json() });
const post = (body) => new Request("http://local/api", { method: "POST", body: JSON.stringify(body) });
const ctx = (id) => ({ params: Promise.resolve({ id: String(id) }) });

test("anonymous requests are rejected before any query", async () => {
  for (const [file, method, args] of [
    ["app/api/v1/owner/stores/route.ts", "POST", [post({})]],
    ["app/api/v1/owner/campaigns/route.ts", "POST", [post({})]],
    ["app/api/v1/owner/campaigns/[id]/applications/route.ts", "GET", [new Request("http://x"), ctx(1)]],
    ["app/api/v1/owner/applications/[id]/select/route.ts", "POST", [new Request("http://x"), ctx(1)]],
    ["app/api/v1/me/applications/route.ts", "POST", [post({})]],
    ["app/api/v1/admin/stores/route.ts", "GET", []],
  ]) {
    const h = routeHarness(file, [], null);
    const result = await json(await h.route[method](...args));
    assert.equal(result.status, 401, file);
    assert.equal(h.log.length, 0, file);
  }
});

test("creating a store grants the owner role and stores only Kakao ID and URL", async () => {
  let inserted;
  const h = routeHarness("app/api/v1/owner/stores/route.ts", [
    [/^select count\(\*\)::int as count from stores/, () => [{ count: 0 }]],
    [/^insert into stores/, (values) => ((inserted = values), [{ id: 1 }])],
    [/^insert into user_roles .*'owner'/, () => []],
  ]);
  const result = await json(
    await h.route.POST(
      post({ name: "국밥집", region: "성수동", category: "한식", kakaoPlace: "https://place.map.kakao.com/99" }),
    ),
  );
  assert.equal(result.status, 201);
  assert.deepEqual(inserted, [OWNER, "국밥집", "성수동", "한식", "99", "https://place.map.kakao.com/99"]);
  assert.ok(h.log.some((entry) => /insert into user_roles/.test(entry.sql) && entry.values[0] === OWNER));
});

test("campaigns can only be opened on the owner's own approved store", async () => {
  const body = { ...campaign(), applyDeadline: new Date(Date.now() + 86400000).toISOString(), visitFrom: "2099-01-01", visitTo: "2099-01-05" };

  const foreign = routeHarness("app/api/v1/owner/campaigns/route.ts", [
    [/^select id, approved_at from stores where owner_user_id = \$1 and id = \$2/, () => []],
  ]);
  assert.equal((await json(await foreign.route.POST(post(body)))).status, 404);
  assert.equal(foreign.log[0].values[0], OWNER);

  const pending = routeHarness("app/api/v1/owner/campaigns/route.ts", [
    [/^select id, approved_at from stores/, () => [{ id: 1, approved_at: null }]],
  ]);
  const pendingResult = await json(await pending.route.POST(post(body)));
  assert.equal(pendingResult.status, 409);
  assert.equal(pendingResult.body.error.code, "STORE_NOT_APPROVED");
});

test("another owner's applicant list is a 404 and lists nothing", async () => {
  const h = routeHarness(
    "app/api/v1/owner/campaigns/[id]/applications/route.ts",
    [[/^select c\.id from store_campaigns c join stores s .* where s\.owner_user_id = \$1 and c\.id = \$2/, () => []]],
    STRANGER,
  );
  const result = await json(await h.route.GET(new Request("http://x"), ctx(5)));
  assert.equal(result.status, 404);
  assert.deepEqual(h.log[0].values, [STRANGER, 5]);
  assert.equal(h.log.length, 1);
});

test("applicant cards expose public blog data only", () => {
  const source = fs.readFileSync(path.join(root, "app/api/v1/owner/campaigns/[id]/applications/route.ts"), "utf8");
  const select = source.slice(source.indexOf("select a.id"), source.indexOf("from applications a"));
  assert.doesNotMatch(select, /blogger_user_id\s*,|a\.blogger_user_id as|email/);
});

function applyHandlers({ campaignRow, verified = true, insertRows = [{ id: 9, status: "applied" }] }) {
  return [
    [/^select c\.id, c\.status, c\.apply_deadline/, () => (campaignRow ? [campaignRow] : [])],
    [/^select 1 from blogger_verifications/, () => (verified ? [{ "?column?": 1 }] : [])],
    [/^insert into applications/, () => insertRows],
  ];
}

const openCampaign = {
  id: 7,
  status: "recruiting",
  apply_deadline: new Date(Date.now() + 86400000).toISOString(),
  store_approved: true,
  owner_user_id: OWNER,
};

test("only verified bloggers can apply, with their own verified blog", async () => {
  const unverified = routeHarness("app/api/v1/me/applications/route.ts", applyHandlers({ campaignRow: openCampaign, verified: false }), BLOGGER);
  const denied = await json(await unverified.route.POST(post({ campaignId: 7, blogId: "SomeBlog" })));
  assert.equal(denied.status, 403);
  assert.equal(denied.body.error.code, "BLOGGER_NOT_VERIFIED");
  const check = unverified.log.find((entry) => /from blogger_verifications/.test(entry.sql));
  assert.deepEqual(check.values, [BLOGGER, "someblog"]);

  const ok = routeHarness("app/api/v1/me/applications/route.ts", applyHandlers({ campaignRow: openCampaign }), BLOGGER);
  assert.equal((await json(await ok.route.POST(post({ campaignId: 7, blogId: "myblog", message: "잘 부탁드립니다" })))).status, 201);
});

test("unapproved, closed, own-store and duplicate applications are refused", async () => {
  const hidden = routeHarness("app/api/v1/me/applications/route.ts", applyHandlers({ campaignRow: { ...openCampaign, store_approved: false } }), BLOGGER);
  assert.equal((await json(await hidden.route.POST(post({ campaignId: 7, blogId: "myblog" })))).status, 404);

  const closed = routeHarness("app/api/v1/me/applications/route.ts", applyHandlers({ campaignRow: { ...openCampaign, status: "closed" } }), BLOGGER);
  assert.equal((await json(await closed.route.POST(post({ campaignId: 7, blogId: "myblog" })))).body.error.code, "NOT_OPEN");

  const own = routeHarness("app/api/v1/me/applications/route.ts", applyHandlers({ campaignRow: openCampaign }), OWNER);
  assert.equal((await json(await own.route.POST(post({ campaignId: 7, blogId: "myblog" })))).status, 403);

  const duplicate = routeHarness("app/api/v1/me/applications/route.ts", applyHandlers({ campaignRow: openCampaign, insertRows: [] }), BLOGGER);
  assert.equal((await json(await duplicate.route.POST(post({ campaignId: 7, blogId: "myblog" })))).status, 409);
});

function selectHandlers({ target, held = 0 }) {
  return [
    [/^select a\.id as application_id/, () => (target ? [target] : [])],
    [/^select count\(\*\)::int as count from applications/, () => [{ count: held }]],
    [/^update applications set status = 'selected'/, () => []],
    [/^insert into user_campaign_records/, () => []],
  ];
}

const target = {
  application_id: 3,
  application_status: "applied",
  blogger_user_id: BLOGGER,
  campaign_id: 7,
  campaign_status: "recruiting",
  slots: 2,
  title: "저녁 코스",
  offer: "2인 코스",
  visit_to: "2026-12-20",
  store_name: "국밥집",
  region: "성수동",
};

test("selection is owner-scoped, respects slots and links the blogger's V2 record", async () => {
  const foreign = routeHarness("app/api/v1/owner/applications/[id]/select/route.ts", selectHandlers({ target: null }), STRANGER);
  assert.equal((await json(await foreign.route.POST(new Request("http://x"), ctx(3)))).status, 404);
  assert.deepEqual(foreign.log[0].values, [STRANGER, 3]);
  assert.match(foreign.log[0].sql, /for update/);

  const full = routeHarness("app/api/v1/owner/applications/[id]/select/route.ts", selectHandlers({ target, held: 2 }));
  assert.equal((await json(await full.route.POST(new Request("http://x"), ctx(3)))).body.error.code, "SLOTS_FULL");
  assert.equal(full.log.some((entry) => /^update applications/.test(entry.sql)), false);

  const ok = routeHarness("app/api/v1/owner/applications/[id]/select/route.ts", selectHandlers({ target, held: 1 }));
  assert.equal((await json(await ok.route.POST(new Request("http://x"), ctx(3)))).status, 200);
  const record = ok.log.find((entry) => /^insert into user_campaign_records/.test(entry.sql));
  assert.equal(record.values[0], BLOGGER);
  assert.equal(record.values[3], "/campaigns/7");
  assert.equal(record.values[7], 7);

  const again = routeHarness(
    "app/api/v1/owner/applications/[id]/select/route.ts",
    selectHandlers({ target: { ...target, application_status: "selected" } }),
  );
  assert.equal((await json(await again.route.POST(new Request("http://x"), ctx(3)))).status, 409);
});

test("bloggers can cancel only their own application", async () => {
  const h = routeHarness(
    "app/api/v1/me/applications/[id]/cancel/route.ts",
    [[/^select status, campaign_id from applications where blogger_user_id = \$1 and id = \$2/, () => []]],
    STRANGER,
  );
  assert.equal((await json(await h.route.POST(new Request("http://x"), ctx(3)))).status, 404);
  assert.deepEqual(h.log[0].values, [STRANGER, 3]);
});

test("admin store review is invisible to non-admins", async () => {
  for (const [file, method, args] of [
    ["app/api/v1/admin/stores/route.ts", "GET", []],
    ["app/api/v1/admin/stores/[id]/review/route.ts", "POST", [post({ decision: "approve" }), ctx(1)]],
  ]) {
    const h = routeHarness(file, [[/^select 1 as ok from user_roles/, () => []]], STRANGER);
    const result = await json(await h.route[method](...args));
    assert.equal(result.status, 404, file);
    assert.deepEqual(h.log[0].values, [STRANGER, "admin"]);
    assert.equal(h.log.length, 1);
  }
});

test("place search is unavailable until a Kakao key is configured", async () => {
  const previous = process.env.KAKAO_REST_API_KEY;
  delete process.env.KAKAO_REST_API_KEY;
  try {
    const h = routeHarness("app/api/v1/owner/places/route.ts", []);
    const result = await json(await h.route.GET(new Request("http://x/api?q=국밥")));
    assert.equal(result.status, 503);
    assert.equal(result.body.error.code, "NOT_CONFIGURED");
  } finally {
    if (previous !== undefined) process.env.KAKAO_REST_API_KEY = previous;
  }
});

// ---------- schema and public reads ----------

test("migration is additive and limits stored Kakao data to ID and URL", () => {
  const sql = fs.readFileSync(path.join(root, "db/migrations/20261208_v4_stores_campaigns.sql"), "utf8");
  assert.doesNotMatch(sql, /drop |alter table public\.campaigns\b/i);
  assert.match(sql, /kakao_place_url = 'https:\/\/place\.map\.kakao\.com\/' \|\| kakao_place_id/);
  assert.doesNotMatch(sql, /^\s+(place_name|address\w*|x|y|latitude|longitude|phone)\s+\w+/im);
  assert.match(sql, /unique \(campaign_id, blogger_user_id\)/);
  assert.match(sql, /add column if not exists store_campaign_id bigint null/);
  assert.match(sql, /slots between 1 and 20/);
});

test("public campaign reads only expose approved stores", () => {
  const data = fs.readFileSync(path.join(root, "lib/store-campaign-data.ts"), "utf8");
  assert.equal((data.match(/s\.approved_at is not null/g) || []).length, 2);
  assert.doesNotMatch(data, /owner_user_id|blogger_user_id/);
});
