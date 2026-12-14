const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

const listRoute = read("app/api/private/tasks/route.ts");
const itemRoute = read("app/api/private/tasks/[id]/route.ts");
// RPL-076: tasks are added and finished in the calendar's schedule book.
const page = read("app/calendar/page.tsx");
const workspace = read("app/calendar/schedule-book.tsx");
const agenda = read("lib/blogger-agenda.ts");
const workspaceData = read("lib/workspace-data.ts");
const client = read("lib/workspace-client.ts");
const migration = read("db/migrations/20260929_user_campaign_tasks.sql");

test("task schema keeps schedule separate from campaign deadline", () => {
  assert.match(migration, /create table if not exists public\.user_campaign_tasks/);
  assert.match(migration, /record_id bigint not null/);
  assert.match(migration, /due_at timestamptz not null/);
  assert.match(migration, /completed_at timestamptz null/);
  assert.doesNotMatch(migration, /alter table public\.user_campaign_records[\s\S]*deadline_at/i);
});

test("task creation verifies record ownership inside the insert query", () => {
  assert.match(listRoute, /await auth\.getSession\(\)/);
  assert.match(
    listRoute,
    /from user_campaign_records[\s\S]*where auth_user_id = \$1[\s\S]*and id = \$2/,
  );
  assert.doesNotMatch(listRoute, /body\?\.auth_user_id|body\?\.userId/);
});

test("task list is owner scoped and joins only the same owner's record", () => {
  assert.match(listRoute, /where t\.auth_user_id = \$1/);
  assert.match(
    listRoute,
    /r\.auth_user_id = t\.auth_user_id/,
  );
  assert.match(listRoute, /privateHeaders\(\)/);
});

test("task mutation requires owner and task id and hides foreign rows", () => {
  const ownerAndId = /where auth_user_id = \$1[\s\S]*?and id = \$2/g;
  const matches = itemRoute.match(ownerAndId) ?? [];
  assert.equal(matches.length, 2);

  const notFoundResponses = itemRoute.match(/status:\s*404/g) ?? [];
  assert.equal(notFoundResponses.length, 2);
  assert.match(itemRoute, /privateHeaders\(\)/);
});

test("my page server loads tasks with records and favorites through the shared loader", () => {
  assert.match(page, /loadWorkspace\(session\.user\.id\)/);
  assert.match(workspaceData, /from user_campaign_tasks t/);
  assert.match(page, /initialTasks=\{workspace\.tasks\}/);
  assert.match(page, /records=\{workspace\.records\}/);
});

test("workspace supports adding completing reverting and deleting tasks", () => {
  assert.match(workspace, /function AddTask/);
  assert.match(workspace, /function toggle\(id: number, completed: boolean\)/);
  assert.match(workspace, /entry\.done \? "되돌리기" : "끝냄"/);
  assert.match(workspace, /function remove\(id: number\)/);
  assert.match(workspace, /createTask\(\{ recordId: record\.id, taskType, title: finalTitle, dueAt: dueDate \}\)/);
  assert.match(workspace, /updateTask\(id, \{ completed \}\)/);
  assert.match(workspace, /deleteTask\(id\)/);
  assert.match(client, /"\/api\/v1\/me\/tasks"/);
  assert.match(workspace, /일정 적기/);
  for (const label of ['visit: "방문"', 'content: "글 쓰기"', 'submit: "제출"']) {
    assert.ok(agenda.includes(label), label);
  }
});

test("workspace distinguishes late, today, soon and done task states", () => {
  assert.match(agenda, /\{ key: "late", label: "밀린 일"/);
  assert.match(agenda, /\{ key: "today", label: "오늘"/);
  assert.match(agenda, /\{ key: "week", label: "이번 주"/);
  assert.match(agenda, /\{ key: "past", label: "끝낸 일"/);
  assert.match(workspace, /entry\.done \? " is-done" : ""/);
  const screens = read("app/screens.css");
  assert.match(screens, /\.rc-line\.is-done \.rc-line-main strong \{ text-decoration: line-through;/);
  assert.match(screens, /\.rc-line\.is-hot \.rc-line-when b/);
});

test("task workspace remains responsive", () => {
  const screens = read("app/screens.css");
  assert.match(screens, /@media \(max-width: 560px\) \{\s*\.rc-app \.rc-line \{ grid-template-columns: auto minmax\(0, 1fr\); \}/);
});
