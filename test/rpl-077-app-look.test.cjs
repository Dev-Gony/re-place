const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const screens = read("app/screens.css");

function tsxFiles(dir) {
  return fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((entry) => {
    const rel = path.join(dir, entry.name);
    if (entry.isDirectory()) return tsxFiles(rel);
    return rel.endsWith(".tsx") ? [rel] : [];
  });
}

test("only the landing keeps the receipt look; working screens use the app look", () => {
  assert.match(read("app/v4-landing.tsx"), /<WebHeader active="explore" look="receipt" \/>/);
  assert.match(read("app/web-header.tsx"), /look = "app"/);
  assert.match(read("app/web-header.tsx"), /look === "app" \? "rc-header is-app" : "rc-header"/);
  assert.match(read("app/mobile-bottom-nav.tsx"), /pathname === "\/" \? "" : " is-app"/);
  const pages = tsxFiles("app").filter((file) => /className="[^"]*\brc-page\b/.test(read(file)));
  assert.deepEqual(pages, ["app/v4-landing.tsx"]);
});

test("app look tokens follow the chosen soft-card direction", () => {
  for (const token of ["--ap-bg: #f2f4f8", "--ap-ink: #191f28", "--ap-sub: #4e5968", "--ap-blue: #2563eb", "--ap-blue-soft: #e8f0fe", "--ap-r-card: 24px"]) {
    assert.ok(screens.includes(token), token);
  }
  assert.match(screens, /\.rc-app \.rc-sheet, \.rc-app \.rc-paper \{[\s\S]*?-webkit-mask: none;/);
  assert.doesNotMatch(screens, /conic-gradient/);
  assert.doesNotMatch(read("app/receipt.css"), /\.rc-page \.v4-card|\.rc-auth-card|\.rc-app\b \{/);
});

test("working screens drop the receipt wording", () => {
  const files = tsxFiles("app").filter((file) => file !== "app/v4-landing.tsx");
  for (const file of files) {
    const text = read(file).replace("기부금 영수증", "");
    assert.doesNotMatch(text, /영수증/, file);
  }
});

test("/my opens with the one thing to do now", () => {
  const page = read("app/my/page.tsx");
  assert.match(page, /const \[focus, \.\.\.restLines\] = todoLines;/);
  assert.match(page, /className="rc-focus"/);
  assert.match(page, /\{restLines\.map\(\(line\) => \{/);
});

test("loading shows placeholder cards and stays still for reduced motion", () => {
  const ui = read("app/ui/receipt-ui.tsx");
  assert.match(ui, /export function ScreenLoading\(/);
  assert.match(ui, /className="rc-app rc-load"/);
  assert.doesNotMatch(ui, /ReceiptLoading|rc-load-paper/);
  assert.match(screens, /@media \(prefers-reduced-motion: reduce\) \{\s*\.rc-load-card i \{ animation: none; \}/);
});
