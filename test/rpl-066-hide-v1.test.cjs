const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

test("V1 collection workflow has no automatic trigger", () => {
  const workflow = read(".github/workflows/collect-campaigns.yml");
  const on = workflow.slice(workflow.indexOf("\non:"), workflow.indexOf("\nconcurrency:"));
  assert.match(on, /workflow_dispatch:/);
  assert.doesNotMatch(on, /schedule:|cron:|push:|pull_request:/);
});

test("V1 live source probe no longer runs on pull requests", () => {
  const workflow = read(".github/workflows/assaview-live-probe.yml");
  assert.doesNotMatch(workflow, /pull_request/);
  assert.match(workflow, /workflow_dispatch:/);
});

test("V1 discovery flag is fail-closed and only 'true' enables it", () => {
  const config = read("lib/site-config.ts");
  assert.match(config, /isV1DiscoveryEnabled\(value = process\.env\.V1_DISCOVERY_ENABLED\)/);
  assert.match(config, /return value === "true";/);
});

test("home returns the V4 landing before any campaign query when V1 is hidden", () => {
  const page = read("app/page.tsx");
  const guard = page.indexOf("if (!isV1DiscoveryEnabled()) return <V4Landing searchParams={searchParams} />;");
  assert.ok(guard > 0, "guard exists");
  assert.ok(guard < page.indexOf("await queryDb"), "guard runs before DB reads");
  assert.ok(guard < page.indexOf("await searchParams"), "guard runs first");
});

test("V1 admin for collected listings is hidden while V1 is hidden", () => {
  const access = read("lib/admin/campaign-visibility-access.ts");
  assert.match(access, /v1DiscoveryValue = process\.env\.V1_DISCOVERY_ENABLED/);
  assert.match(access, /value === "true" && v1DiscoveryValue === "true"/);
});

test("V1 code and data are kept, not deleted", () => {
  for (const file of ["crawlers/run_all.py", "crawlers/common.py", "app/campaign-workbench.tsx"]) {
    assert.equal(fs.existsSync(path.join(root, file)), true, file);
  }
});

test("service name comes from one constant on shared surfaces", () => {
  for (const file of ["app/layout.tsx", "app/manifest.ts", "app/web-header.tsx", "app/v4-landing.tsx"]) {
    const source = read(file);
    assert.match(source, /SERVICE_NAME/, file);
    assert.doesNotMatch(source, /"Re:Place"/, file);
  }
});

test("V4 copy names no other platform and promises no exposure or traffic", () => {
  const copy = [read("app/v4-landing.tsx"), read("lib/site-config.ts"), read("app/opengraph-image.tsx")].join("\n");
  for (const banned of [
    "디너의여왕", "미블", "리뷰플레이스", "리뷰어스", "강남맛집", "레뷰", "리뷰노트", "아싸뷰",
    "상위 노출", "방문자 수", "공식 지수", "최적", "준최",
  ]) {
    assert.doesNotMatch(copy, new RegExp(banned), banned);
  }
});
