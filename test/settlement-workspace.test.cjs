const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

const route = read("app/api/private/settlements/route.ts");
// RPL-076: settlements moved from the old /my workspace to the calendar's money tab.
const page = read("app/calendar/page.tsx");
const workspace = read("app/calendar/schedule-book.tsx");
const workspaceData = read("lib/workspace-data.ts");
const recordRoute = read("app/api/v1/me/records/route.ts");
const section = workspace;
const mutationState = read("lib/settlement-mutation-state.ts");
const client = read("lib/workspace-client.ts");

test("settlement API derives owner from the session and validates record ownership", () => {
  assert.match(route, /await auth\.getSession\(\)/);
  assert.match(route, /session\?\.user\?\.id/);
  assert.match(
    route,
    /from user_campaign_records[\s\S]*where auth_user_id = \$1[\s\S]*and id = \$2/,
  );
  assert.doesNotMatch(route, /body\?\.auth_user_id|body\?\.userId/);
  assert.match(route, /privateHeaders\(\)/);
});

test("settlement workspace server-loads settlement rows through the shared loader", () => {
  assert.match(page, /loadWorkspace\(session\.user\.id\)/);
  assert.match(workspaceData, /left join user_campaign_settlements s/);
  assert.match(page, /initialSettlements=\{workspace\.settlements\}/);
  assert.match(workspace, /initialSettlements/);
  assert.match(recordRoute, /left join user_campaign_settlements s/);
  assert.match(recordRoute, /source_cash_amount/);
  assert.doesNotMatch(workspace, /getWorkspace\(\)/);
  assert.match(client, /"\/api\/v1\/me\/workspace"/);
});

test("settlement UI saves through the shared v1 client", () => {
  assert.match(section, /saveSettlement\(item\.record_id/);
  assert.match(section, /onSaved\(\{ \.\.\.item, \.\.\.result\.data\.item \}\)/);
  assert.match(client, /item: SettlementMutationItem/);
  assert.match(client, /\/api\/v1\/me\/settlements\/\$\{recordId\}/);
  assert.doesNotMatch(section, /\/api\/private\/settlements/);
});

test("settlement UI keeps every stored category it does not edit", () => {
  // The light form edits provided value, cash, date and note; the rest is sent back unchanged.
  for (const field of [
    "expectedCashAmount: item.expected_cash_amount",
    "expectedPointsAmount: item.expected_points_amount",
    "expectedReimbursementAmount: item.expected_reimbursement_amount",
    "actualReimbursementReceivedAmount: item.actual_reimbursement_received_amount",
    "reimbursementReceivedAt: item.reimbursement_received_at",
  ]) {
    assert.ok(section.includes(field), field);
  }
  assert.match(section, /제공 가치 \(원\)/);
  assert.match(section, /받은 현금 \(원\)/);
});

test("pending settlement summary only uses cash and reimbursement", () => {
  assert.match(section, /summarizeSettlements\(items\)/);
  assert.match(section, /pending\.cashPending \+ pending\.reimbursementPending/);
  assert.match(mutationState, /expected_cash_amount/);
  assert.match(mutationState, /actual_cash_received_amount/);
  assert.match(mutationState, /expected_reimbursement_amount/);
  assert.match(mutationState, /actual_reimbursement_received_amount/);
  assert.doesNotMatch(
    mutationState,
    /remainingSettlementAmount\([\s\S]{0,120}expected_provided_value_amount/,
  );
});

test("source reward values are references rather than automatic settlement values", () => {
  assert.match(section, /참고 \$\{won\(item\.source_provided_value_amount\)\}/);
  assert.match(section, /function providedValue\(item: SettlementItem\) \{\s*return item\.expected_provided_value_amount;/);
  assert.doesNotMatch(section, /useState\(\s*item\.source_/);
  assert.doesNotMatch(section, /\?\? item\.source_provided_value_amount/);
});

test("settlement workspace remains responsive", () => {
  const screens = read("app/screens.css");
  assert.match(screens, /\.rc-app \.rc-fields \{ display: grid; grid-template-columns: repeat\(auto-fit, minmax\(min\(100%, 200px\), 1fr\)\)/);
  assert.match(screens, /@media \(max-width: 880px\) \{ \.rc-app \.rc-split \{ grid-template-columns: 1fr; \} \}/);
});
