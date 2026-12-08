const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

const layout = read("app/layout.tsx");
const css = read("app/receipt.css");
const header = read("app/web-header.tsx");
const nav = read("app/mobile-bottom-nav.tsx");
const account = read("app/auth-status.tsx");
const landing = read("app/v4-landing.tsx");
const sealed = read("app/sealed-note.tsx");

test("receipt styles and fonts are wired into the root layout", () => {
  assert.match(layout, /import "\.\/receipt\.css"/);
  assert.match(layout, /Noto_Sans_KR/);
  assert.match(layout, /Nanum_Gothic_Coding/);
  assert.match(layout, /--font-rc-sans/);
  assert.match(layout, /--font-rc-mono/);
  assert.match(layout, /themeColor: "#1b3bff"/);
  for (const token of ["--rc-blue: #1b3bff", "--rc-hi: #f4ff52", ".rc-paper", ".rc-stamp", "prefers-reduced-motion"]) {
    assert.ok(css.includes(token), token);
  }
});

test("header splits blogger and owner menus and offers a role switch", () => {
  assert.match(header, /aria-label="역할 전환"/);
  assert.match(header, /active === "owner" \? "owner" : "blogger"/);
  for (const href of ['"/"', '"/my"', '"/calendar"', '"/blog-analysis"', '"/owner"', '"/owner#owner-stores"', '"/owner#owner-campaigns"']) {
    assert.ok(header.includes(`href: ${href}`), href);
  }
});

test("bottom navigation has four tabs per role and no favorites", () => {
  assert.match(nav, /const BLOGGER_ITEMS/);
  assert.match(nav, /const OWNER_ITEMS/);
  const count = (name) => (nav.match(new RegExp(`const ${name}: NavItem\\[\\] = \\[([\\s\\S]*?)\\];`))[1].match(/href:/g) || []).length;
  assert.equal(count("BLOGGER_ITEMS"), 4);
  assert.equal(count("OWNER_ITEMS"), 4);
  assert.match(nav, /pathname\.startsWith\("\/owner"\)/);
  assert.match(nav, /mobile-bottom-nav rc-bottom-nav/);
  assert.match(css, /\.mobile-bottom-nav\.rc-bottom-nav\s*\{\s*grid-template-columns:\s*repeat\(4/);
  for (const source of [header, nav, account]) {
    assert.doesNotMatch(source, /찜목록|#favorites/);
  }
});

test("landing keeps open campaigns, filters, empty and failure states", () => {
  assert.match(landing, /listOpenCampaigns\(\{ region, category \}\)/);
  assert.match(landing, /name="region"/);
  assert.match(landing, /name="category"/);
  assert.match(landing, /체험단을 불러오지 못했습니다/);
  assert.match(landing, /지금 모집 중인 체험단이 없습니다/);
  assert.match(landing, /href="\/support"/);
  assert.match(landing, /<SealedNote/);
  assert.match(sealed, /aria-expanded=\{open\}/);
});

test("landing copy states the free, direct model and promises no results", () => {
  assert.match(landing, /결제는 0원/);
  assert.match(landing, /중개 수수료/);
  assert.match(landing, /거스름돈/);
  for (const banned of ["방문자 수", "상위 노출", "인플루언서", "마케팅 회사", "대행사"]) {
    assert.doesNotMatch(landing, new RegExp(banned), banned);
  }
});
