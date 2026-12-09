const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

const page = read("app/my/page.tsx");
const header = read("app/web-header.tsx");
const account = read("app/auth-status.tsx");
const mobile = read("app/mobile-bottom-nav.tsx");
const migration = read("db/migrations/20260929_user_campaigns.sql");
const api = read("app/api/v1/me/favorites/route.ts");
const provider = read("app/favorites-provider.tsx");

test("favorites are gone from /my while their data stays (RPL-076, Gony: remove 찜)", () => {
  assert.doesNotMatch(page, /FavoriteList|favorites|찜/);
  assert.ok(!fs.existsSync(path.join(root, "app/my/favorite-list.tsx")));
  assert.match(migration, /create table if not exists public\.user_favorites/);
});

test("favorites are removed from desktop, account, and mobile navigation (RPL-072)", () => {
  for (const source of [header, account, mobile]) {
    assert.doesNotMatch(source, /\/my#favorites/);
    assert.doesNotMatch(source, /찜목록/);
  }
  assert.doesNotMatch(mobile, /key: "favorites"/);
});

test("the existing authenticated Neon ownership boundary remains intact", () => {
  assert.match(page, /redirect\("\/auth\/sign-in\?callbackURL=\/my"\)/);
  assert.match(migration, /create table if not exists public\.user_favorites/);
  assert.match(migration, /auth_user_id uuid not null/);
  assert.match(api, /const owner = await currentOwnerId\(\)/);
  assert.match(api, /auth_user_id, campaign_id/);
});

test("the hidden V1 discovery keeps one shared heart state", () => {
  assert.match(provider, /FAVORITE_STATE_EVENT/);
  assert.match(provider, /next\.delete\(campaignId\)/);
});
