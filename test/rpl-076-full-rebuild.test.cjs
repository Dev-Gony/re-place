const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");

// RPL-076: every blogger screen rebuilt on the receipt skeleton (not reskinned).
// Replaces the source checks of the removed V2 board, month grid, overview and deadline board.

const root = path.join(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

function compile(file, requireMap = {}) {
  const { outputText } = ts.transpileModule(read(file), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  });
  const exports = {};
  vm.runInNewContext(outputText, { exports, require: (name) => requireMap[name], Intl, Date }, { filename: file });
  return exports;
}

const taskDate = compile("lib/task-date.ts");
const agenda = compile("lib/blogger-agenda.ts", { "./task-date": taskDate });

const my = read("app/my/page.tsx");
const cards = read("app/my/application-cards.tsx");
const calendar = read("app/calendar/page.tsx");
const book = read("app/calendar/schedule-book.tsx");
const tasksRoute = read("app/api/v1/me/tasks/route.ts");
const notifications = read("app/my/notifications/page.tsx");
const data = read("lib/my-application-data.ts");
const detail = read("app/campaigns/[id]/page.tsx");
const panel = read("app/campaigns/[id]/apply-panel.tsx");
const forms = read("app/campaigns/[id]/work-forms.tsx");
const blogPage = read("app/blog-analysis/page.tsx");
const verify = read("app/blog-analysis/blogger-verification-panel.tsx");
const check = read("app/blog-analysis/blog-analysis-client.tsx");
const ui = read("app/ui/receipt-ui.tsx");

const task = (id, due, extra = {}) => ({
  id,
  record_id: 1,
  task_type: "content",
  title: `할 일 ${id}`,
  due_at: due,
  completed_at: null,
  record_title: "가게",
  ...extra,
});

test("agenda buckets follow Seoul days: late, today, tomorrow, this week, later", () => {
  const entries = agenda.agendaEntries(
    [
      task(1, "2026-12-07T00:00:00Z"),
      task(2, "2026-12-07T00:00:00Z", { completed_at: "2026-12-07T01:00:00Z" }),
      task(3, "2026-12-08T16:00:00Z"), // 12-09 01:00 in Seoul
      task(4, "2026-12-10T00:00:00Z"),
      task(5, "2026-12-15T00:00:00Z"),
      task(6, "2026-12-30T00:00:00Z"),
    ],
    [],
  );
  const buckets = agenda.agendaBuckets(entries, "2026-12-09");
  const shape = Object.fromEntries(buckets.map((bucket) => [bucket.key, bucket.entries.map((entry) => entry.taskId)]));
  assert.deepEqual(JSON.parse(JSON.stringify(shape)), { late: [1], today: [3], tomorrow: [4], week: [5], later: [6] });
  const withPast = agenda.agendaBuckets(entries, "2026-12-09", true);
  assert.deepEqual([...withPast.find((bucket) => bucket.key === "past").entries.map((entry) => entry.taskId)], [2]);
});

test("selected campaigns add their visit deadline until the post is in", () => {
  const app = { id: 4, campaign_id: 9, status: "selected", title: "저녁", store_name: "국밥집", visit_from: "2026-12-09", visit_to: "2026-12-12", post_url: null };
  const entries = agenda.agendaEntries([], [app, { ...app, id: 5, status: "applied" }, { ...app, id: 6, post_url: "https://blog.naver.com/a/1" }]);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].dateKey, "2026-12-12");
  assert.equal(entries[0].href, "/campaigns/9#journey");
  assert.equal(agenda.addDays("2026-12-31", 1), "2027-01-01");
});

test("/my leads with to-dos, a week of schedule, notices and application cards", () => {
  assert.match(my, /redirect\("\/auth\/sign-in\?callbackURL=\/my"\)/);
  assert.match(my, /seoulDateKey\(new Date\(\)\)/);
  assert.match(my, /지금 할 일/);
  assert.match(my, /반영 소식/);
  assert.match(my, /<LinkTabs/);
  assert.match(my, /view=done/);
  assert.match(my, /<ApplicationCards items=\{shown\} \/>/);
  assert.match(cards, /className="rc-track"/);
  assert.match(cards, /rc-card-next is-todo/);
  assert.match(cards, /반영 완료/);
});

test("calendar splits schedule and a light money record through address tabs", () => {
  assert.match(calendar, /tab === "money"|\.tab === "money"/);
  assert.match(calendar, /href: "\/calendar\?tab=money"/);
  assert.match(book, /받은 것 영수증/);
  assert.match(book, /saveSettlement\(item\.record_id/);
  assert.match(book, /createPendingActionRegistry/);
  assert.match(book, /if \(!pending\.begin\(id, kind\)\) return;/);
  assert.match(book, /finally \{[\s\S]*?pending\.end\(id\)/);
});

test("task creation still goes through the owner-scoped task API", () => {
  assert.match(tasksRoute, /currentOwnerId\(\)/);
  assert.match(tasksRoute, /where auth_user_id = \$1[\s\S]*and id = \$2/);
  assert.doesNotMatch(tasksRoute, /body\?\.auth_user_id|body\?\.userId/);
});

test("notices are read on the server for the caller only", () => {
  assert.match(data, /export async function listMyNotifications\(userId: string/);
  assert.match(data, /where auth_user_id = \$1/);
  assert.match(notifications, /listMyNotifications\(session\.user\.id\)/);
  assert.match(notifications, /<MarkReadButton id=\{item\.id\} \/>/);
});

test("campaign detail puts my journey next to the facts", () => {
  assert.match(detail, /rc-detail-grid/);
  assert.match(detail, /className="is-journey"/);
  assert.match(panel, /id="journey"/);
  assert.match(panel, /className="rc-track is-4"/);
  assert.match(panel, /블로그 인증하러 가기/);
  assert.match(forms, /className="rc-scale"/);
  assert.match(forms, /이 가게 사장님만 봅니다/);
  assert.doesNotMatch(panel + forms, /v4-form|verification-button|v4-card/);
});

test("my blog page splits verification and the check into tabs", () => {
  assert.match(blogPage, /href: "\/blog-analysis\?tab=check"/);
  assert.match(verify, /className="rc-code"/);
  assert.match(verify, /navigator\.clipboard\.writeText/);
  assert.match(verify, /인증 영수증/);
  assert.match(check, /점검 영수증/);
  assert.doesNotMatch(check, /상위 노출/);
  assert.doesNotMatch(verify + check, /verification-panel|blog-analysis-workspace/);
});

test("loading screens print a receipt instead of the old white card", () => {
  for (const file of ["app/loading.tsx", "app/my/loading.tsx", "app/calendar/loading.tsx", "app/owner/loading.tsx", "app/campaigns/[id]/loading.tsx", "app/blog-analysis/loading.tsx", "app/admin/loading.tsx"]) {
    const source = read(file);
    assert.match(source, /<ReceiptLoading /, file);
    assert.doesNotMatch(source, /state-page/, file);
  }
  assert.match(ui, /role="status"/);
  for (const file of ["app/not-found.tsx", "app/error.tsx", "app/global-error.tsx", "app/offline/page.tsx"]) {
    assert.doesNotMatch(read(file), /state-page|offline-card/, file);
  }
});

test("store approval sorts stores into state tabs and confirms a reject in place", () => {
  const review = read("app/admin/stores/store-review.tsx");
  assert.match(review, /export function storeReviewState/);
  assert.match(review, /\{ key: "pending", label: "승인 대기" \}/);
  assert.match(review, /"정말 반려하기"/);
  assert.match(review, /실제로 운영 중인 가게인가요\?/);
  assert.doesNotMatch(review, /v4-card|v4-table|verification-button|window\.confirm/);
});

test("terms and privacy are receipt documents", () => {
  for (const file of ["app/terms/page.tsx", "app/privacy/page.tsx"]) {
    const source = read(file);
    assert.match(source, /className="rc-sheet rc-doc"/, file);
    assert.doesNotMatch(source, /legal-shell|legal-page/, file);
  }
});

test("owner menus open console tabs instead of in-page anchors", () => {
  for (const file of ["app/web-header.tsx", "app/mobile-bottom-nav.tsx"]) {
    const source = read(file);
    assert.match(source, /"\/owner\?tab=stores"/, file);
    assert.match(source, /"\/owner\?tab=campaigns"/, file);
    assert.doesNotMatch(source, /\/owner#/, file);
  }
});
