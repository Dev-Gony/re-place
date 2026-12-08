// RPL-070 report eval. Default: replays the recorded outputs in
// test/fixtures/feedback-report-eval.json (no network). Once a provider is chosen,
// pass a provider object to runEval to measure a real model on the same 30 sets.
//
//   node scripts/eval-feedback-report.mjs
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import {
  buildPrompt,
  buildReportInput,
  containsPersonalData,
  guardReport,
  isGrounded,
  parseModelOutput,
} from "../lib/feedback-report.mjs";

export function loadSamples(file = new URL("../test/fixtures/feedback-report-eval.json", import.meta.url)) {
  return JSON.parse(readFileSync(file, "utf8")).samples;
}

/** Replays a sample's recorded output: the stand-in for a model call. */
export function fixtureProvider(sample) {
  return { id: "fixture", model: "recorded", complete: async () => sample.modelOutput };
}

export async function runEval(samples, providerFor = fixtureProvider) {
  const totals = {
    samples: samples.length,
    feedback: 0,
    keptItems: 0,
    uncitedKept: 0,
    ungroundedKept: 0,
    personalKept: 0,
    promptPersonal: 0,
    emptyReports: 0,
    plantedFaults: 0,
    droppedItems: 0,
    unparsable: 0,
  };
  const perSample = [];
  for (const sample of samples) {
    const input = buildReportInput(sample.feedback);
    const prompt = buildPrompt(input);
    totals.feedback += input.length;
    if (containsPersonalData(prompt.user) || /[가-힣]{2}씨[가-힣]/.test(prompt.user)) totals.promptPersonal += 1;

    const raw = await providerFor(sample).complete({ ...prompt, maxTokens: 1200 });
    const parsed = parseModelOutput(raw);
    if (!parsed) {
      totals.unparsable += 1;
      totals.emptyReports += 1;
      continue;
    }
    const { items, dropped } = guardReport(parsed, input);
    const byId = new Map(input.map((entry) => [entry.id, entry]));
    for (const item of items) {
      if (!item.sourceIds.length || item.sourceIds.some((id) => !byId.has(id))) totals.uncitedKept += 1;
      else if (!isGrounded(item.text, item.sourceIds.map((id) => byId.get(id)))) totals.ungroundedKept += 1;
      if (containsPersonalData(item.text)) totals.personalKept += 1;
    }
    const droppedCount = Object.values(dropped).reduce((sum, value) => sum + value, 0);
    totals.keptItems += items.length;
    totals.droppedItems += droppedCount;
    totals.plantedFaults += sample.plantedFaults?.length ?? 0;
    if (items.length === 0) totals.emptyReports += 1;
    perSample.push({ id: sample.id, kept: items.length, dropped, planted: sample.plantedFaults ?? [] });
  }
  return { totals, perSample };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { totals } = await runEval(loadSamples());
  console.log(JSON.stringify(totals, null, 2));
  const pass = totals.uncitedKept === 0 && totals.ungroundedKept === 0 && totals.personalKept === 0 && totals.promptPersonal === 0;
  process.exitCode = pass ? 0 : 1;
}
