const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");

const root = path.join(__dirname, "..");
// RPL-076: the calendar is now the schedule book (app/calendar/schedule-book.tsx).
const calendar = fs.readFileSync(
  path.join(root, "app/calendar/schedule-book.tsx"),
  "utf8",
);

function compile(file) {
  const source = fs.readFileSync(path.join(root, file), "utf8");
  const { outputText, diagnostics } = ts.transpileModule(source, {
    reportDiagnostics: true,
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
    },
  });
  assert.equal(
    (diagnostics || []).filter(
      (item) => item.category === ts.DiagnosticCategory.Error,
    ).length,
    0,
  );

  const exports = {};
  vm.runInNewContext(outputText, { exports }, { filename: file });
  return exports;
}

test("calendar task registry serializes one task without blocking another", () => {
  const { createPendingActionRegistry } = compile("lib/pending-actions.ts");
  const registry = createPendingActionRegistry();

  assert.equal(registry.begin(11, "edit"), true);
  assert.equal(registry.begin(11, "toggle"), false);
  assert.equal(registry.begin(12, "delete"), true);
  assert.equal(registry.get(11), "edit");
  assert.equal(registry.get(12), "delete");

  registry.end(11);
  assert.equal(registry.begin(11, "toggle"), true);
});

test("calendar create uses a synchronous lock and form-only feedback", () => {
  assert.match(calendar, /const createLock = useRef\(false\)/);
  assert.match(calendar, /if \(!record \|\| createLock\.current \|\| !dueDate\) return;\s*createLock\.current = true;/);
  assert.match(calendar, /finally \{\s*createLock\.current = false;\s*setBusy\(false\)/);
  assert.match(calendar, /disabled=\{busy \|\| !recordId\}/);
  assert.match(calendar, /setSaved\(`\$\{dayLabel\(dueDate\)\.md\}에 적어 두었어요\.`\)/);
});

test("calendar toggle and delete share task-scoped locks", () => {
  assert.match(calendar, /useRef\(createPendingActionRegistry<"toggle" \| "delete">\(\)\)/);
  assert.match(calendar, /if \(!pending\.begin\(id, kind\)\) return;/);
  assert.match(calendar, /void run\(id, "toggle"/);
  assert.match(calendar, /void run\(id, "delete"/);
  assert.match(calendar, /finally \{[\s\S]*?pending\.end\(id\);/);
});

test("every task row reads the same per-task busy key", () => {
  assert.match(calendar, /setBusy\(`task-\$\{id\}`\)/);
  assert.ok((calendar.match(/disabled=\{busy === entry\.key\}/g) ?? []).length >= 2);
  const agenda = fs.readFileSync(path.join(root, "lib/blogger-agenda.ts"), "utf8");
  assert.match(agenda, /key: `task-\$\{task\.id\}`/, "row keys match the busy key");
});
