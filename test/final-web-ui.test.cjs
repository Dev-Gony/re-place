const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

const header = read("app/web-header.tsx");
const calendar = read("app/calendar/page.tsx");
const book = read("app/calendar/schedule-book.tsx");
const my = read("app/my/page.tsx");
const css = read("app/globals.css");
const screens = read("app/screens.css");

test("final web shell shares one navigation across product routes", () => {
  for (const href of ["/", "/my", "/calendar", "/blog-analysis"]) {
    assert.ok(header.includes(`href: "${href}"`));
  }
  assert.match(header, /WebHeader/);
  assert.match(css, /--rp-canvas:\s*#faf9f6/);
  assert.match(css, /--rp-green:\s*#1b3b30/);
  assert.match(css, /--rp-border:\s*#e6e5e1/);
});

test("calendar is a dedicated authenticated web route with real workspace data", () => {
  assert.match(calendar, /auth\.getSession\(\)/);
  assert.match(calendar, /callbackURL=\/calendar/);
  assert.match(calendar, /loadWorkspace/);
  assert.match(calendar, /listMyApplications/);
  assert.match(calendar, /<WebHeader active="calendar" \/>/);
  assert.match(book, /다가오는 일정/);
  assert.match(book, /createTask\(/);
  assert.match(book, /updateTask\(/);
  assert.match(book, /deleteTask\(/);
});

test("calendar keeps owner-scoped task changes local to the typed response (RPL-076)", () => {
  assert.match(book, /from "..\/..\/lib\/workspace-client"/);
  assert.match(book, /upsertTaskMutation\(current, result\.data\.item, before\)/);
  assert.match(book, /await deleteTask\(id\);[\s\S]*removeTaskMutation\(current, id\)/);
  assert.doesNotMatch(book, /getWorkspace|fetch\(/);
});

test("/my is built from applications, tasks and notices, not the old board (RPL-076)", () => {
  assert.match(my, /listMyApplications/);
  assert.match(my, /agendaEntries\(tasks, \[\]\)/);
  assert.match(my, /listMyNotifications/);
  assert.doesNotMatch(my, /MyWorkspace|MyCampaignBoard|my-shell/);
  for (const gone of ["my-workspace", "my-campaign-board", "content-deadline-board", "settlement-section", "month-calendar", "my-overview"]) {
    assert.ok(!fs.existsSync(path.join(root, `app/my/${gone}.tsx`)), gone);
  }
});

test("new screens share one sheet, line and tab vocabulary (RPL-076)", () => {
  for (const name of [".rc-sheet", ".rc-line", ".rc-tabs", ".rc-cards", ".rc-form", ".rc-load"]) {
    assert.ok(screens.includes(name), name);
  }
  assert.match(screens, /@media \(prefers-reduced-motion: reduce\)[\s\S]*rc-load-card i \{ animation: none; \}/);
});
