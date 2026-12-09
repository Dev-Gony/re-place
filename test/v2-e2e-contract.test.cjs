const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

// RPL-076: the V2 journey now starts from a V4 application instead of a favorite (찜 removed by Gony,
// 2026-12-08). Selection creates the record; schedule and the light money record build on it.
const root = path.join(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

const select = read("app/api/v1/owner/applications/[id]/select/route.ts");
const panel = read("app/campaigns/[id]/apply-panel.tsx");
const book = read("app/calendar/schedule-book.tsx");
const my = read("app/my/page.tsx");
const client = read("lib/workspace-client.ts");
const nav = read("app/mobile-bottom-nav.tsx");
const docs = read("docs/V2_COMPLETION.md");

test("lifecycle runs from application to record, schedule and money record", () => {
  assert.match(panel, /"\/api\/v1\/me\/applications"/);
  assert.match(select, /insert into user_campaign_records/);
  assert.match(book, /createTask\(\{ recordId: record\.id/);
  assert.match(book, /saveSettlement\(item\.record_id/);
  assert.match(client, /\/api\/v1\/me\/records/);
  assert.match(client, /\/api\/v1\/me\/tasks/);
  assert.match(client, /\/api\/v1\/me\/settlements/);
});

test("each step points to the next one", () => {
  assert.match(my, /href: `\/campaigns\/\$\{item\.campaign_id\}#journey`/);
  assert.match(my, /href="\/calendar"/);
  assert.match(panel, /선정되면 내 일정에 방문 마감이 들어가요/);
  assert.match(book, /<Link href=\{entry\.href\}/);
});

test("empty states point users to the prerequisite", () => {
  assert.match(my, /<Link href="\/">모집 중인 체험단<\/Link>/);
  assert.match(my, /<Link href="\/blog-analysis">블로그 인증<\/Link>/);
  assert.match(book, /먼저 체험단에 선정되어야 해요/);
  assert.match(book, /선정된 체험단이 생기면/);
});

test("mobile navigation keeps the route-based blogger tabs", () => {
  assert.match(nav, /href: "\/my"/);
  assert.match(nav, /href: "\/calendar"/);
  assert.match(nav, /href: "\/blog-analysis"/);
});

test("V2 completion document still records the original journey", () => {
  for (const phrase of [
    "방문·작성·제출 일정을 등록한다",
    "제공 내역과 실제 현금·환급을 입력한다",
  ]) {
    assert.ok(docs.includes(phrase));
  }
});
