const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const consoleSrc = read("app/owner/owner-console.tsx");
const page = read("app/owner/page.tsx");

test("owner screen uses the receipt page and leads with today's to-dos", () => {
  assert.match(page, /className="rc-page"/);
  assert.match(consoleSrc, /export function ownerTodos\(/);
  assert.match(consoleSrc, /aria-labelledby="owner-today"/);
  assert.ok(consoleSrc.indexOf('aria-labelledby="owner-today"') < consoleSrc.indexOf('aria-labelledby="owner-stores"'));
  for (const text of ["가게를 먼저 등록해 주세요.", "첫 체험단을 열어 보세요.", "살펴보고 골라 주세요.", "받은 의견을 확인해 보세요."]) {
    assert.ok(consoleSrc.includes(text), text);
  }
});

test("applicants keep a slot for the future blog sincerity score", () => {
  assert.match(consoleSrc, /data-slot="blog-sincerity"/);
  assert.match(consoleSrc, /블로그 성실도/);
  assert.match(consoleSrc, /export function lowActivity\(/);
  assert.match(consoleSrc, /recent === 0 \|\| \(since !== null && since > 60\)/);
});
