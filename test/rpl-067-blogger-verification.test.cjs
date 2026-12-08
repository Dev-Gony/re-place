const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");

const root = path.join(__dirname, "..");
const verification = require("../lib/blogger-verification.mjs");
const rss = require("../lib/naver-blog-rss.mjs");

const OWNER = "11111111-1111-1111-1111-111111111111";
const OTHER = "22222222-2222-2222-2222-222222222222";
const NOW = new Date("2026-12-08T06:00:00Z");

function rssXml(items, channelTitle = "내 블로그") {
  const body = items
    .map(
      (item) => `<item>
        <title><![CDATA[${item.title}]]></title>
        <link>${item.link ?? "https://blog.naver.com/myblog/223000000001"}</link>
        <description><![CDATA[${item.description ?? ""}]]></description>
        <pubDate>Mon, 07 Dec 2026 10:00:00 +0900</pubDate>
        <category>일상</category>
      </item>`,
    )
    .join("");
  return `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel>
    <title>${channelTitle}</title><description>${channelTitle}</description>${body}</channel></rss>`;
}

// ---------- pure helpers ----------

test("verification codes use the fixed prefix and an unambiguous alphabet", () => {
  for (let index = 0; index < 200; index += 1) {
    const code = verification.generateVerificationCode(crypto.randomBytes);
    assert.match(code, /^RP-[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{6}$/);
    assert.ok(verification.isVerificationCode(code));
  }
  assert.equal(verification.isVerificationCode("RP-O0I1L0"), false);
});

test("blog ids are normalized to lowercase so one blog maps to one account", () => {
  assert.equal(verification.verificationBlogId("MyBlog"), "myblog");
  assert.equal(verification.verificationBlogId("https://m.blog.naver.com/MyBlog"), "myblog");
  assert.throws(() => verification.verificationBlogId("https://evil.example/myblog"));
  assert.throws(() => verification.verificationBlogId("x"));
});

test("code is found in a post title or description, case and spaces ignored", () => {
  const code = "RP-ABC234";
  assert.equal(verification.findVerificationCode(rssXml([{ title: `인증 ${code}` }]), code).found, true);
  assert.equal(
    verification.findVerificationCode(
      rssXml([{ title: "오늘 일기", description: "<p>코드: rp- abc 234</p>" }]),
      code,
    ).found,
    true,
  );
  const hit = verification.findVerificationCode(
    rssXml([{ title: code, link: "https://blog.naver.com/myblog/223000000009" }]),
    code,
  );
  assert.equal(hit.postLink, "https://blog.naver.com/myblog/223000000009");
});

test("code outside posts or a different code does not verify", () => {
  const code = "RP-ABC234";
  assert.equal(verification.findVerificationCode(rssXml([{ title: "글" }], code), code).found, false);
  assert.equal(verification.findVerificationCode(rssXml([{ title: "RP-ABC235" }]), code).found, false);
  assert.equal(verification.findVerificationCode("not xml", code).found, false);
  assert.equal(verification.findVerificationCode(rssXml([{ title: "RP-ABC234" }]), "bad").found, false);
});

test("check gate blocks expired, exhausted, too-soon and non-pending rows", () => {
  const base = {
    status: "pending",
    code_expires_at: "2026-12-09T00:00:00Z",
    attempt_count: 0,
    last_checked_at: null,
  };
  assert.equal(verification.verificationCheckBlock(base, NOW), null);
  assert.equal(verification.verificationCheckBlock(null, NOW), "NOT_FOUND");
  assert.equal(verification.verificationCheckBlock({ ...base, status: "revoked" }, NOW), "NOT_PENDING");
  assert.equal(
    verification.verificationCheckBlock({ ...base, code_expires_at: "2026-12-08T05:59:59Z" }, NOW),
    "CODE_EXPIRED",
  );
  assert.equal(
    verification.verificationCheckBlock({ ...base, attempt_count: verification.MAX_CHECK_ATTEMPTS }, NOW),
    "TOO_MANY_ATTEMPTS",
  );
  assert.equal(
    verification.verificationCheckBlock({ ...base, last_checked_at: "2026-12-08T05:59:45Z" }, NOW),
    "CHECK_TOO_SOON",
  );
  assert.equal(
    verification.verificationCheckBlock({ ...base, last_checked_at: "2026-12-08T05:59:00Z" }, NOW),
    null,
  );
});

test("snapshot reuses the same RSS response and keeps unobserved signals null", () => {
  const snapshot = verification.snapshotFromRss("myblog", rssXml([{ title: "글" }]), NOW);
  assert.ok(snapshot);
  assert.equal(snapshot.signals.searchVisibleCount.available, false);
  assert.ok(snapshot.coverage >= 0 && snapshot.coverage <= 1);
  assert.equal(verification.snapshotFromRss("myblog", "broken", NOW), null);
});

// ---------- RSS fetch boundary ----------

test("raw RSS fetch only calls the fixed rss.blog.naver.com URL with limits", async () => {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    return new Response(rssXml([{ title: "글" }]), { status: 200 });
  };
  const result = await rss.fetchNaverBlogRssXml("https://blog.naver.com/MyBlog", { fetchImpl });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://rss.blog.naver.com/MyBlog.xml");
  assert.equal(calls[0].init.redirect, "error");
  assert.match(result.xml, /<rss/);

  await assert.rejects(
    rss.fetchNaverBlogRssXml("myblog", {
      fetchImpl: async () => new Response("x".repeat(2048), { status: 200 }),
      maxBytes: 1024,
    }),
    /RSS_TOO_LARGE/,
  );
  await assert.rejects(rss.fetchNaverBlogRssXml("https://evil.example/x", { fetchImpl }));
});

// ---------- route runtime with an in-memory database ----------

function compileRoute(file, dependencies) {
  const source = fs.readFileSync(path.join(root, file), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  });
  const exports = {};
  vm.runInNewContext(
    outputText,
    {
      exports,
      require(name) {
        if (!(name in dependencies)) throw new Error(`Unexpected dependency: ${name}`);
        return dependencies[name];
      },
      Response,
      Request,
      Date,
      JSON,
      Number,
      Promise,
      Error,
      Object,
    },
    { filename: file },
  );
  return exports;
}

function memoryDb() {
  const state = { rows: [], roles: [], snapshots: [], nextId: 1, failVerifyWith: null };
  const norm = (sql) => sql.replace(/\s+/g, " ").trim().toLowerCase();
  const isOpen = (row) => row.status === "pending" || row.status === "verified";

  async function query(sql, values = []) {
    const q = norm(sql);
    if (q.startsWith("select auth_user_id from blogger_verifications where blog_id = $1 and status = 'verified'")) {
      return { rows: state.rows.filter((r) => r.blog_id === values[0] && r.status === "verified") };
    }
    if (q.includes("from blogger_verifications where auth_user_id = $1 and blog_id = $2")) {
      return { rows: state.rows.filter((r) => r.auth_user_id === values[0] && r.blog_id === values[1] && isOpen(r)) };
    }
    if (q.startsWith("select count(*)::int as count from blogger_verifications")) {
      return {
        rows: [{ count: state.rows.filter((r) => r.auth_user_id === values[0] && r.status === "pending").length }],
      };
    }
    if (q.startsWith("insert into blogger_verifications")) {
      if (state.rows.some((r) => r.auth_user_id === values[0] && r.blog_id === values[1] && isOpen(r))) {
        throw Object.assign(new Error("duplicate"), { code: "23505" });
      }
      const row = {
        id: state.nextId++,
        auth_user_id: values[0],
        blog_id: values[1],
        code: values[2],
        code_expires_at: values[3],
        status: "pending",
        attempt_count: 0,
        last_checked_at: null,
        verified_at: null,
        verified_post_url: null,
        created_at: NOW.toISOString(),
      };
      state.rows.push(row);
      return { rows: [row] };
    }
    if (q.includes("from blogger_verifications where auth_user_id = $1 and id = $2")) {
      return { rows: state.rows.filter((r) => r.auth_user_id === values[0] && r.id === Number(values[1])) };
    }
    if (q.startsWith("update blogger_verifications set attempt_count = attempt_count + 1")) {
      const row = state.rows.find((r) => r.auth_user_id === values[0] && r.id === Number(values[1]) && r.status === "pending");
      if (!row) return { rows: [] };
      row.attempt_count += 1;
      row.last_checked_at = new Date().toISOString();
      return { rows: [row] };
    }
    if (q.startsWith("update blogger_verifications set status = 'verified'")) {
      if (state.failVerifyWith) throw state.failVerifyWith;
      const row = state.rows.find((r) => r.auth_user_id === values[0] && r.id === Number(values[1]) && r.status === "pending");
      if (!row) return { rows: [] };
      if (state.rows.some((r) => r !== row && r.blog_id === row.blog_id && r.status === "verified")) {
        throw Object.assign(new Error("duplicate"), { code: "23505" });
      }
      Object.assign(row, { status: "verified", verified_at: new Date().toISOString(), verified_post_url: values[2] });
      return { rows: [row] };
    }
    if (q.startsWith("insert into user_roles")) {
      if (!state.roles.some((r) => r.auth_user_id === values[0] && r.role === "blogger")) {
        state.roles.push({ auth_user_id: values[0], role: "blogger" });
      }
      return { rows: [] };
    }
    if (q.startsWith("insert into blog_snapshots")) {
      state.snapshots.push({ blog_id: values[0], score: values[1], coverage: values[2], signals: JSON.parse(values[3]) });
      return { rows: [] };
    }
    if (q.startsWith("select role from user_roles")) {
      return { rows: state.roles.filter((r) => r.auth_user_id === values[0]) };
    }
    if (q.includes("from blogger_verifications where auth_user_id = $1 and status in")) {
      return { rows: state.rows.filter((r) => r.auth_user_id === values[0] && isOpen(r)) };
    }
    throw new Error(`Unexpected SQL: ${q}`);
  }

  return {
    state,
    db: {
      queryDb: query,
      async withDbTransaction(run) {
        const snapshot = JSON.stringify({ rows: state.rows, roles: state.roles, snapshots: state.snapshots });
        try {
          return await run({ query });
        } catch (error) {
          const restored = JSON.parse(snapshot);
          state.rows.splice(0, state.rows.length, ...restored.rows);
          state.roles.splice(0, state.roles.length, ...restored.roles);
          state.snapshots.splice(0, state.snapshots.length, ...restored.snapshots);
          throw error;
        }
      },
    },
  };
}

// The API helper is TypeScript; compile it into a CommonJS module for the harness.
function compileApiHelper() {
  const source = fs.readFileSync(path.join(root, "lib/blogger-verification-api.ts"), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  });
  const exports = {};
  vm.runInNewContext(
    outputText,
    {
      exports,
      require(name) {
        if (name === "./private-data") return { privateHeaders: () => ({ "Cache-Control": "private, no-store" }) };
        throw new Error(`Unexpected dependency: ${name}`);
      },
      Response,
    },
    { filename: "lib/blogger-verification-api.ts" },
  );
  return exports;
}
const api = compileApiHelper();

function harness({ rssBody = rssXml([{ title: "글" }]) } = {}) {
  const memory = memoryDb();
  const session = { owner: OWNER };
  const fetchLog = [];
  const workspaceApi = {
    currentOwnerId: async () => session.owner,
    positiveId: (value) => {
      const id = Number(value);
      return Number.isInteger(id) && id > 0 ? id : null;
    },
  };
  const rssModule = {
    fetchNaverBlogRssXml: async (blogId) => {
      fetchLog.push(blogId);
      if (typeof harness.rss === "function") return { xml: harness.rss(blogId) };
      return { xml: rssBody };
    },
  };
  const issueRoute = compileRoute("app/api/v1/me/blogger-verification/route.ts", {
    "node:crypto": crypto,
    "../../../../../lib/db": memory.db,
    "../../../../../lib/workspace-api": workspaceApi,
    "../../../../../lib/blogger-verification.mjs": verification,
    "../../../../../lib/blogger-verification-api": api,
  });
  const checkRoute = compileRoute("app/api/v1/me/blogger-verification/[id]/check/route.ts", {
    "../../../../../../../lib/db": memory.db,
    "../../../../../../../lib/workspace-api": workspaceApi,
    "../../../../../../../lib/naver-blog-rss.mjs": rssModule,
    "../../../../../../../lib/blogger-verification.mjs": verification,
    "../../../../../../../lib/blogger-verification-api": api,
  });

  return {
    memory,
    session,
    fetchLog,
    async issue(blog) {
      const response = await issueRoute.POST(
        new Request("http://local/api", { method: "POST", body: JSON.stringify({ blog }) }),
      );
      return { status: response.status, body: await response.json(), headers: response.headers };
    },
    async list() {
      const response = await issueRoute.GET();
      return { status: response.status, body: await response.json() };
    },
    async check(id) {
      const response = await checkRoute.POST(new Request("http://local/api", { method: "POST" }), {
        params: Promise.resolve({ id: String(id) }),
      });
      return { status: response.status, body: await response.json() };
    },
  };
}

test("anonymous users cannot issue, list or check", async () => {
  const h = harness();
  h.session.owner = null;
  assert.equal((await h.issue("myblog")).status, 401);
  assert.equal((await h.list()).status, 401);
  assert.equal((await h.check(1)).status, 401);
  assert.equal(h.fetchLog.length, 0);
});

test("own blog: issue a code, post it, and verification succeeds with blogger role", async () => {
  const h = harness();
  const issued = await h.issue("https://blog.naver.com/MyBlog");
  assert.equal(issued.status, 201);
  assert.equal(issued.headers.get("cache-control"), "private, no-store");
  const { id, code, blogId } = issued.body.data.verification;
  assert.equal(blogId, "myblog");
  assert.ok(verification.isVerificationCode(code));

  harness.rss = () => rssXml([{ title: `체험단 인증 ${code}` }]);
  try {
    const checked = await h.check(id);
    assert.equal(checked.status, 200);
    assert.equal(checked.body.data.verified, true);
    assert.equal(checked.body.data.verification.status, "verified");
    assert.equal(checked.body.data.verification.code, null);
  } finally {
    harness.rss = null;
  }

  assert.deepEqual(h.memory.state.roles, [{ auth_user_id: OWNER, role: "blogger" }]);
  assert.equal(h.memory.state.snapshots.length, 1);
  assert.equal(h.memory.state.snapshots[0].blog_id, "myblog");
  assert.deepEqual(h.fetchLog, ["myblog"]);

  const listed = await h.list();
  assert.deepEqual(listed.body.data.roles, ["blogger"]);
});

test("someone else's blog id fails because the code is not in that blog's posts", async () => {
  const h = harness({ rssBody: rssXml([{ title: "주인이 쓴 글" }]) });
  const issued = await h.issue("someone-else");
  const checked = await h.check(issued.body.data.verification.id);
  assert.equal(checked.status, 200);
  assert.equal(checked.body.data.verified, false);
  assert.equal(checked.body.data.reason, "CODE_NOT_FOUND");
  assert.equal(h.memory.state.rows[0].status, "pending");
  assert.equal(h.memory.state.rows[0].attempt_count, 1);
  assert.equal(h.memory.state.roles.length, 0);
});

test("a blog already verified by another account cannot be linked again", async () => {
  const h = harness();
  h.memory.state.rows.push({
    id: 99,
    auth_user_id: OTHER,
    blog_id: "myblog",
    code: "RP-ABC234",
    status: "verified",
    attempt_count: 1,
    last_checked_at: null,
    code_expires_at: NOW.toISOString(),
    verified_at: NOW.toISOString(),
    verified_post_url: null,
    created_at: NOW.toISOString(),
  });
  const issued = await h.issue("MyBlog");
  assert.equal(issued.status, 409);
  assert.equal(issued.body.error.code, "BLOG_ALREADY_LINKED");
});

test("a race where another account verifies first is rejected and rolled back", async () => {
  const h = harness();
  const issued = await h.issue("myblog");
  const { id, code } = issued.body.data.verification;
  h.memory.state.failVerifyWith = Object.assign(new Error("duplicate"), { code: "23505" });
  harness.rss = () => rssXml([{ title: code }]);
  try {
    const checked = await h.check(id);
    assert.equal(checked.status, 409);
    assert.equal(checked.body.error.code, "BLOG_ALREADY_LINKED");
  } finally {
    harness.rss = null;
  }
  assert.equal(h.memory.state.roles.length, 0);
  assert.equal(h.memory.state.snapshots.length, 0);
});

test("another account's verification returns 404 without reading RSS", async () => {
  const h = harness();
  const issued = await h.issue("myblog");
  h.session.owner = OTHER;
  const checked = await h.check(issued.body.data.verification.id);
  assert.equal(checked.status, 404);
  assert.equal(h.fetchLog.length, 0);
  const listed = await h.list();
  assert.deepEqual(listed.body.data.verifications, []);
});

test("repeated checks are throttled before any external request", async () => {
  const h = harness();
  const issued = await h.issue("myblog");
  const id = issued.body.data.verification.id;
  assert.equal((await h.check(id)).status, 200);
  const second = await h.check(id);
  assert.equal(second.status, 429);
  assert.equal(second.body.error.code, "CHECK_TOO_SOON");
  assert.equal(h.fetchLog.length, 1);
});

test("issuing twice for the same blog reuses the open request", async () => {
  const h = harness();
  const first = await h.issue("myblog");
  const second = await h.issue("MYBLOG");
  assert.equal(second.status, 200);
  assert.equal(second.body.data.verification.id, first.body.data.verification.id);
  assert.equal(h.memory.state.rows.length, 1);
});

test("pending requests per account are capped", async () => {
  const h = harness();
  for (const blog of ["blog-a", "blog-b", "blog-c"]) {
    assert.equal((await h.issue(blog)).status, 201);
  }
  const capped = await h.issue("blog-d");
  assert.equal(capped.status, 429);
  assert.equal(capped.body.error.code, "TOO_MANY_PENDING");
});

test("invalid blog input is rejected before any database work", async () => {
  const h = harness();
  assert.equal((await h.issue("https://evil.example/myblog")).body.error.code, "INVALID_BLOG");
  assert.equal(h.memory.state.rows.length, 0);
});

// ---------- schema ----------

test("migration enforces roles, one account per blog and bounded snapshots", () => {
  const sql = fs.readFileSync(
    path.join(root, "db/migrations/20261208_v4_roles_blogger_verification.sql"),
    "utf8",
  );
  assert.match(sql, /check \(role in \('blogger', 'owner', 'admin'\)\)/);
  assert.match(sql, /blogger_verifications_verified_blog_uidx[\s\S]*?\(blog_id\)[\s\S]*?where status = 'verified'/);
  assert.match(sql, /blogger_verifications_open_owner_blog_uidx[\s\S]*?\(auth_user_id, blog_id\)/);
  assert.match(sql, /auth_user_id uuid not null/);
  assert.match(sql, /\(status = 'verified'\) = \(verified_at is not null\)/);
  assert.match(sql, /score is null or \(score >= 0 and score <= 100\)/);
  assert.doesNotMatch(sql, /drop |alter table public\.campaigns/i);
});
