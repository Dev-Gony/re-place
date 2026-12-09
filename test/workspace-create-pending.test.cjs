const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

// RPL-076: the create forms that remain are "일정 적기" (AddTask) and "받은 것 적기" (MoneyForm)
// in the schedule book. Manual record creation stays hidden (Gony, 2026-12-08).
const root = path.join(__dirname, "..");
const book = fs.readFileSync(
  path.join(root, "app/calendar/schedule-book.tsx"),
  "utf8",
);

test("create handlers block re-entry before sending requests", () => {
  assert.match(book, /const createLock = useRef\(false\)/);
  assert.match(book, /const saveLock = useRef\(false\)/);
  assert.match(book, /createLock\.current \|\| !dueDate\) return;\s*createLock\.current = true;/);
  assert.match(book, /if \(saveLock\.current\) return;\s*saveLock\.current = true;/);
});

test("create locks are always released after success or failure", () => {
  assert.match(book, /finally \{\s*createLock\.current = false;\s*setBusy\(false\)/);
  assert.match(book, /finally \{\s*saveLock\.current = false;\s*setBusy\(false\)/);
});

test("both forms expose pending feedback and a disabled submit", () => {
  assert.ok((book.match(/aria-busy=\{busy\}/g) ?? []).length >= 2);
  assert.match(book, /busy \? "적는 중\.\.\." : "일정에 적기"/);
  assert.match(book, /busy \? "저장 중\.\.\." : "저장"/);
  assert.match(book, /disabled=\{busy \|\| !recordId\}/);
});

test("the schedule form clears only after the create request succeeds", () => {
  assert.match(book, /const result = await createTask\([\s\S]*?\);[\s\S]*?setTitle\(""\)/);
  const start = book.indexOf("const result = await createTask(");
  const handler = book.slice(start, book.indexOf("} finally {", start));
  assert.ok(handler.indexOf('setTitle("")') < handler.indexOf("} catch (caught) {"));
});
