const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");

const root = path.join(__dirname, "..");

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

const { createPendingActionRegistry } = compile("lib/pending-actions.ts");
// RPL-076: task rows live in the schedule book; records are no longer deleted from the UI.
const book = fs.readFileSync(
  path.join(root, "app/calendar/schedule-book.tsx"),
  "utf8",
);

test("pending registry blocks one row while leaving other rows independent", () => {
  const registry = createPendingActionRegistry();

  assert.equal(registry.begin(7, "toggle"), true);
  assert.equal(registry.begin(7, "delete"), false);
  assert.equal(registry.get(7), "toggle");
  assert.equal(registry.begin(8, "delete"), true);

  const snapshot = registry.snapshot();
  assert.equal(snapshot.size, 2);
  assert.equal(snapshot.get(8), "delete");

  registry.end(7);
  assert.equal(registry.has(7), false);
  assert.equal(snapshot.has(7), true);
  assert.equal(registry.begin(7, "delete"), true);
});

test("task mutations acquire and always release the row registry", () => {
  assert.match(book, /function toggle\(id: number, completed: boolean\)[\s\S]*?void run\(id, "toggle"/);
  assert.match(book, /function remove\(id: number\)[\s\S]*?void run\(id, "delete"/);
  assert.match(book, /async function run[\s\S]*?if \(!pending\.begin\(id, kind\)\) return;[\s\S]*?finally \{[\s\S]*?pending\.end\(id\)/);
  assert.ok((book.match(/disabled=\{busy === entry\.key\}/g) ?? []).length >= 2);
});

test("records are kept: the rebuilt screens offer no record deletion", () => {
  assert.doesNotMatch(book, /deleteRecord/);
  for (const file of ["app/my/page.tsx", "app/my/application-cards.tsx"]) {
    assert.doesNotMatch(fs.readFileSync(path.join(root, file), "utf8"), /deleteRecord/);
  }
});
