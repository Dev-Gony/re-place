const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

const page = read("app/my/page.tsx");
const receipts = read("app/my/application-receipts.tsx");
const data = read("lib/my-application-data.ts");
const workspace = read("app/my/my-workspace.tsx");
const detail = read("app/campaigns/[id]/page.tsx");
const notifications = read("app/my/notifications/page.tsx");
const css = read("app/receipt.css");

test("/my leads with the blogger's own V4 applications as receipts", () => {
  assert.match(page, /listMyApplications\(session\.user\.id\)/);
  assert.match(page, /<ApplicationReceipts items=\{applications\} \/>/);
  assert.match(page, /신청 내역을 불러오지 못했습니다/);
  assert.match(page, /className="my-page rc-page"/);
  assert.ok(page.indexOf("<ApplicationReceipts") < page.indexOf("<MyWorkspace"));
});

test("application data is private to the caller and counts applied actions", () => {
  assert.match(data, /where a\.blogger_user_id = \$1/);
  assert.match(data, /ia\.status = 'done'/);
  assert.match(data, /f\.id = any\(ia\.source_feedback_ids\)/);
});

test("receipts show five steps, one next action and a stamp when applied", () => {
  for (const step of ["신청", "선정", "글 제출", "의견 전달", "반영"]) {
    assert.ok(receipts.includes(`"${step}"`), step);
  }
  assert.match(receipts, /aria-current=\{current \? "step" : undefined\}/);
  assert.match(receipts, /반영 완료/);
  assert.match(receipts, /href=\{`\/campaigns\/\$\{item\.campaign_id\}`\}/);
  assert.match(receipts, /아직 신청한 체험단이 없어요/);
});

test("favorites and manual records are hidden but kept in code", () => {
  assert.match(workspace, /const SHOW_FAVORITES = false;/);
  assert.match(workspace, /const SHOW_MANUAL_RECORDS = false;/);
  assert.match(workspace, /showFavorites = SHOW_FAVORITES/);
  assert.match(workspace, /\{showFavorites && <FavoriteList/);
  assert.match(workspace, /showManualRecords && manualOpen/);
  assert.doesNotMatch(read("app/my/page.tsx"), /showFavorites|showManualRecords/);
  assert.doesNotMatch(workspace, /찜 편집|찜 관리/);
});

test("campaign detail and notifications use the receipt page", () => {
  assert.match(detail, /className="rc-page"/);
  assert.match(detail, /<ApplyPanel campaignId=\{Number\(campaign\.id\)\}/);
  assert.match(notifications, /className="rc-page"/);
  assert.match(notifications, /반영 소식/);
  assert.match(css, /\.rc-page \.v4-card\s*\{/);
  assert.match(css, /\.rc-steps/);
});

test("landing carries the Re:Place motto from one constant", () => {
  const config = read("lib/site-config.ts");
  const landing = read("app/v4-landing.tsx");
  assert.match(config, /SERVICE_MOTTO = "다시 찾고 싶은 장소"/);
  assert.match(landing, /\{SERVICE_MOTTO\}/);
  assert.match(landing, /성의 없이 쓰는 신청은 받지 않아요/);
});
