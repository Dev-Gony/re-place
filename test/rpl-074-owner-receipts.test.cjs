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
  // RPL-076: today is the first tab and the default; stores and campaigns are their own tabs.
  assert.match(consoleSrc, /\{ key: "today", label: "오늘" \},\s*\{ key: "campaigns"/);
  assert.match(consoleSrc, /initialTab = "today"/);
  assert.match(page, /tab = OWNER_TABS\.includes\(raw as OwnerTab\) \? \(raw as OwnerTab\) : "today"/);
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

test("owner console is rebuilt on tabs, a campaign desk and a step-by-step creator (RPL-076)", () => {
  for (const name of ["function CampaignWizard", "function CampaignDesk", "function CampaignList", "function StoresTab"]) {
    assert.ok(consoleSrc.includes(name), name);
  }
  assert.match(consoleSrc, /const WIZARD = \["무엇을", "언제", "무엇을 물을지", "확인"\]/);
  assert.match(consoleSrc, /\{ key: "applicants", label: "신청자"/);
  assert.match(consoleSrc, /\{ key: "report", label: "리포트" \}/);
  assert.match(consoleSrc, /window\.history\.replaceState\(null, "", next === "today" \? "\/owner" : `\/owner\?tab=\$\{next\}`\)/);
  assert.doesNotMatch(consoleSrc + read("app/owner/report-panel.tsx"), /v4-card|v4-form|v4-table|verification-button|window\.(prompt|confirm)/);
});
