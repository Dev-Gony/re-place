const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

const root = path.join(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

function loadSiteConfig() {
  const { outputText } = ts.transpileModule(read("lib/site-config.ts"), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  });
  const sandbox = { exports: {} };
  new Function("module", "exports", "process", outputText)(sandbox, sandbox.exports, process);
  return sandbox.exports;
}

const PAGES = ["app/terms/page.tsx", "app/privacy/page.tsx", "app/support/page.tsx"];

test("policy and support pages name no campaign platform and promise no results", () => {
  for (const file of PAGES) {
    const copy = read(file);
    for (const banned of [
      "디너의여왕", "미블", "리뷰플레이스", "리뷰어스", "강남맛집", "레뷰", "리뷰노트", "아싸뷰",
      "상위 노출", "공식 지수", "최적", "준최", "기부금품", "모금합니다",
    ]) {
      assert.doesNotMatch(copy, new RegExp(banned), `${file}: ${banned}`);
    }
    assert.match(copy, /SERVICE_NAME/, file);
    assert.doesNotMatch(copy, /"Re:Place"|← Re:Place/, file);
  }
  // Results are mentioned only as something the service does not promise.
  assert.match(read("app/terms/page.tsx"), /성과를 약속하지 않습니다/);
});

test("terms cover the V4 rules: free, disclosure, no positive-review demand, private feedback", () => {
  const terms = read("app/terms/page.tsx");
  for (const phrase of [
    "무료", "경제적 대가", "긍정적인 글을 요구하지 않습니다", "해당 가게 사장님만", "공개 글 주소를 제출한 뒤", "익명",
    "선정, 노출, 기능에 영향을 주지 않습니다",
  ]) {
    assert.match(terms, new RegExp(phrase), phrase);
  }
  assert.doesNotMatch(terms, /원본 플랫폼|공개 캠페인 정보를 정리/);
});

test("privacy lists V4 data, masking, and the external services actually used", () => {
  const privacy = read("app/privacy/page.tsx");
  for (const phrase of ["블로그 ID", "비공개 피드백", "카카오맵 장소 ID", "가린", "Neon", "Vercel", "카카오 로컬 API", "공개 RSS"]) {
    assert.match(privacy, new RegExp(phrase), phrase);
  }
  assert.match(privacy, /현재 리포트 자동 정리는 운영하지 않으며/);
});

test("support page is a developer support notice that changes nothing in the service", () => {
  const support = read("app/support/page.tsx");
  assert.match(support, /개발자 후원/);
  assert.match(support, /기부금 영수증은 발급할 수 없습니다/);
  assert.match(support, /체험단 선정, 목록 노출 순서, 기능 사용에 영향을 주지 않습니다/);
  assert.match(support, /후원 페이지는 준비 중입니다/);
  assert.match(support, /rel="noopener noreferrer"/);
  // No payment handling of our own.
  assert.doesNotMatch(support, /fetch\(|action=|<form/);
});

test("donation link is a single config value and only https links are shown", () => {
  const config = loadSiteConfig();
  assert.equal(config.DONATION_URL, "");
  assert.equal(config.safeDonationUrl(), null);
  assert.equal(config.safeDonationUrl("https://example.org/support/dev"), "https://example.org/support/dev");
  for (const bad of ["http://example.org", "javascript:alert(1)", "https://user:pw@example.org", "not a url", "  "]) {
    assert.equal(config.safeDonationUrl(bad), null, bad);
  }
});

test("support is linked from the footer and listed like the other policy pages", () => {
  assert.match(read("app/v4-landing.tsx"), /href="\/support"/);
  assert.match(read("app/sitemap.ts"), /\/support/);
  assert.match(read("app/mobile-bottom-nav.tsx"), /pathname\.startsWith\("\/support"\)/);
});

test("expert review items are written down", () => {
  const review = read("docs/LEGAL_REVIEW.md");
  for (const heading of ["이용약관", "개인정보처리방침", "개발자 후원"]) assert.match(review, new RegExp(`## ${heading}`));
  assert.match(review, /법률·세무 자문이 아니며/);
});
