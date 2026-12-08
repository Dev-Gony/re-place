const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

test("auth screens are localized in Korean through the provider", () => {
  const providers = read("app/providers.tsx");
  const ko = read("lib/auth/localization-ko.ts");
  assert.match(providers, /localization=\{AUTH_LOCALIZATION_KO\}/);
  for (const key of ["SIGN_IN:", "SIGN_IN_ACTION:", "SIGN_UP:", "EMAIL:", "PASSWORD:", "FORGOT_PASSWORD_LINK:", "DONT_HAVE_AN_ACCOUNT:", "EMAIL_OTP:"]) {
    assert.ok(ko.includes(key), key);
  }
  assert.doesNotMatch(ko, /: "[A-Za-z ]+"/);
});

test("auth page honours callbackURL and redirectTo, same-site only", () => {
  const page = read("app/auth/[path]/page.tsx");
  assert.match(page, /safeRedirectPath\(query\.redirectTo \?\? query\.callbackURL\)/);
  assert.match(page, /<AuthView path=\{path\} redirectTo=\{redirectTo\} \/>/);
  assert.doesNotMatch(page, /캠페인 검색으로 돌아가기/);
});

test("safeRedirectPath rejects other sites and auth loops", async () => {
  const src = read("lib/auth/localization-ko.ts");
  const body = src.slice(src.indexOf("export function safeRedirectPath"));
  const fn = new Function(`${body.replace("export function", "function").replace(/: unknown/, "").replace(/fallback = "\/my"\)/, 'fallback = "/my")')}; return safeRedirectPath;`)();
  assert.equal(fn("/owner"), "/owner");
  assert.equal(fn("/campaigns/3"), "/campaigns/3");
  assert.equal(fn("https://evil.example"), "/my");
  assert.equal(fn("//evil.example"), "/my");
  assert.equal(fn("/\\evil"), "/my");
  assert.equal(fn("/auth/sign-in"), "/my");
  assert.equal(fn(undefined), "/my");
  assert.equal(fn(["/calendar"]), "/calendar");
});

test("signed-out owners see an introduction instead of a bare sign-in redirect", () => {
  const page = read("app/owner/page.tsx");
  assert.match(page, /if \(!session\?\.user\) return <OwnerIntro \/>;/);
  assert.match(page, /\/auth\/sign-in\?callbackURL=\/owner/);
  assert.match(page, /\/auth\/sign-up\?callbackURL=\/owner/);
});
