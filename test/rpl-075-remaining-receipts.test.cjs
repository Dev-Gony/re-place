const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

test("remaining screens use the app look (RPL-077)", () => {
  for (const file of ["app/support/page.tsx", "app/calendar/page.tsx", "app/blog-analysis/page.tsx", "app/admin/stores/page.tsx"]) {
    assert.match(read(file), /className="rc-app"/, file);
  }
});

test("support page reads as leaving change, with the same notices", () => {
  const support = read("app/support/page.tsx");
  assert.match(support, /거스름돈은/);
  for (const coin of ["500원", "커피값", "운영비 지원"]) assert.ok(support.includes(coin), coin);
  assert.match(support, /필수 금액/);
});

test("blog page is framed as the blogger's own blog and keeps verification first", () => {
  const page = read("app/blog-analysis/page.tsx");
  assert.match(page, /내 블로그/);
  assert.ok(page.indexOf("<BloggerVerificationPanel />") < page.indexOf("<BlogAnalysisClient />"));
});
