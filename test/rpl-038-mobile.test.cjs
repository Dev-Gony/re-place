const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

const nav = read("app/mobile-bottom-nav.tsx");
const filters = read("app/filter-controls.tsx");
const workbench = read("app/campaign-workbench.tsx");
// RPL-076: application cards and the schedule book replaced the old board and calendar workspace.
const calendar = read("app/calendar/schedule-book.tsx");
const screens = read("app/screens.css");
const css = read("app/globals.css");
const spec = read("docs/specs/RPL-038-mobile-responsive.md");

test("mobile bottom navigation has four real blogger routes (RPL-072)", () => {
  assert.match(nav, /href: "\/"/);
  assert.match(nav, /href: "\/my"/);
  assert.match(nav, /href: "\/calendar"/);
  assert.match(nav, /href: "\/blog-analysis"/);
  assert.doesNotMatch(nav, /key: "favorites"|\/my#favorites/);
});

test("discover uses a mobile filter sheet and existing detail bottom sheet", () => {
  assert.match(filters, /mobile-filter-trigger/);
  assert.match(filters, /mobile-filter-scrim/);
  assert.match(filters, /mobile-filter-head/);
  assert.match(filters, /mobile-filter-actions/);
  assert.match(workbench, /campaign-mobile-inspector/);
  assert.match(workbench, /campaign-mobile-scrim/);
});

test("my campaign cards stay one column and touchable on narrow screens", () => {
  assert.match(screens, /\.rc-app \.rc-cards \{[^}]*grid-template-columns: repeat\(auto-fill, minmax\(min\(100%, 300px\), 1fr\)\)/);
  assert.match(screens, /\.rc-app \.rc-btn\.is-small \{ min-height: 36px;/);
  assert.match(screens, /\.rc-app \.rc-field :where\(input, select, textarea\) \{[\s\S]*?min-height: 48px;/);
});

test("calendar is agenda-first on every screen and keeps real deadlines", () => {
  assert.match(calendar, /agendaBuckets\(agendaEntries\(tasks, applications\), todayKey, showPast\)/);
  assert.match(read("lib/blogger-agenda.ts"), /label: "밀린 일"/);
  assert.match(read("lib/blogger-agenda.ts"), /label: "이번 주"/);
  assert.match(read("lib/blogger-agenda.ts"), /dateKey: item\.visit_to\.slice\(0, 10\)/);
  assert.match(screens, /@media \(max-width: 560px\) \{\s*\.rc-app \.rc-line \{ grid-template-columns: auto minmax\(0, 1fr\); \}/);
});

test("mobile CSS covers safe areas and 320-class widths without forced desktop canvas", () => {
  assert.match(css, /env\(safe-area-inset-bottom\)/);
  assert.match(css, /@media \(max-width: 360px\)/);
  assert.doesNotMatch(css.slice(css.indexOf("RPL-038 mobile responsive reference implementation")), /min-width: 760px/);
  assert.match(css, /overflow-x: clip/);
  assert.match(css, /\.editorial-source-summary[\s\S]*scrollbar-width:\s*none/);
  assert.match(css, /\.editorial-source-summary::\-webkit-scrollbar\s*\{\s*display:\s*none/);
});

test("RPL-038 spec records the three supplied mobile references and preserves real data", () => {
  assert.match(spec, /\(8\).*탐색/s);
  assert.match(spec, /\(9\).*내 체험단/s);
  assert.match(spec, /\(10\).*일정/s);
  assert.match(spec, /가짜 캠페인 일정\/가이드 생성/);
});
