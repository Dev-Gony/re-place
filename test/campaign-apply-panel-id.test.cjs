const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

// pg returns bigint ids as strings, so the campaign page must not compare
// a string id with a number when it looks up the blogger's own application.
test("campaign page passes a numeric id and the panel compares numbers", () => {
  const root = path.join(__dirname, "..");
  const page = fs.readFileSync(path.join(root, "app/campaigns/[id]/page.tsx"), "utf8");
  const panel = fs.readFileSync(path.join(root, "app/campaigns/[id]/apply-panel.tsx"), "utf8");
  assert.match(page, /<ApplyPanel campaignId=\{Number\(campaign\.id\)\}/);
  assert.match(panel, /Number\(item\.campaign_id\) === Number\(campaignId\)/);
});
