const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

const auth = read("app/auth-status.tsx");
const workbench = read("app/campaign-workbench.tsx");
// RPL-076: the old board, drawer and calendar workspace were replaced by
// application cards (/my), the schedule book (/calendar) and the campaign journey.
const board = read("app/my/application-cards.tsx");
const my = read("app/my/page.tsx");
const calendar = read("app/calendar/schedule-book.tsx");
const journey = read("app/campaigns/[id]/apply-panel.tsx");
const page = read("app/page.tsx");
const css = read("app/globals.css");

test("account UI is compact product-owned UI rather than default purple UserButton", () => {
  assert.doesNotMatch(auth, /UserButton/);
  assert.match(auth, /account-menu-trigger/);
  assert.match(auth, /authClient\.signOut\(\)/);
  assert.match(css, /\.account-menu-trigger/);
});

test("campaign inspector has one primary action and a light source link", () => {
  assert.match(workbench, /내 체험단 추가/);
  assert.match(workbench, /원문에서 확인/);
  assert.doesNotMatch(workbench, /원문 제공 정보/);
  assert.match(workbench, /campaign-source-note/);
});

test("application cards open the campaign directly and deletion confirms in place", () => {
  assert.match(board, /<Link href=\{`\/campaigns\/\$\{item\.campaign_id\}`\}>/);
  assert.match(calendar, /confirmId !== id/);
  assert.match(calendar, /"정말 지우기"/);
  assert.match(journey, /"정말 취소하기"/);
  for (const source of [board, my, calendar, journey]) {
    assert.doesNotMatch(source, /window\.confirm/);
  }
});

test("cards and agenda name the visit window and visit deadline explicitly", () => {
  assert.match(board, /방문 \{shortDate\(item\.visit_from\)\}~\{shortDate\(item\.visit_to\)\}/);
  assert.match(read("lib/blogger-agenda.ts"), /label: "방문 마감"/);
  assert.doesNotMatch(board, /다음 일정/);
});

test("task controls live only on /calendar; /my links there", () => {
  assert.match(my, /href="\/calendar"/);
  assert.doesNotMatch(my, /createTask|updateTask|deleteTask/);
});

test("pagination preserves the current viewport", () => {
  assert.match(page, /currentPage - 1\)\} scroll=\{false\}/);
  assert.match(page, /currentPage \+ 1\)\} scroll=\{false\}/);
});

test("filters use one compact surface and blog analysis readability is raised", () => {
  assert.match(css, /RPL-035 stabilization C/);
  assert.match(css, /\.editorial-filter-toolbar \.filter-toolbar-group\s*\{[\s\S]*?grid-template-columns:\s*64px/);
  assert.match(css, /\.editorial-filter-toolbar \.filter-toolbar-label/);
  assert.match(css, /\.blog-analysis-score\s*\{[\s\S]*?font-size:\s*64px/);
  assert.match(css, /--rp-pink:/);
});


test("blog analysis missing-data states and small labels are accessible", () => {
  assert.match(css, /\.blog-analysis-dimension\.unavailable/);
  assert.match(css, /background:\s*#eee8fb/);
  assert.match(css, /\.blog-analysis-disclaimer,[\s\S]*?font-size:\s*12px/);
  assert.match(css, /\.blog-analysis-dimension-head strong,[\s\S]*?font-size:\s*13px/);
});


test("the header keeps no saved shortcut", () => {
  const header = read("app/web-header.tsx");
  assert.doesNotMatch(header, /web-saved-link/);
});


test("no drawer is left: every blogger view is a page or an in-place step", () => {
  for (const source of [board, my, calendar, journey]) {
    assert.doesNotMatch(source, /drawer|document\.body\.style\.overflow/);
  }
});
