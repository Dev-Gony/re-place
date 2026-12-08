// RPL-070 LLM provider registry. No provider is registered yet: the provider and
// model are an open decision (docs/REVAMP_PLAN.md 9장). Until one is added here and
// REPORT_LLM_PROVIDER is set (env change = separate approval), report generation
// answers NOT_CONFIGURED and nothing is sent anywhere.
//
// A provider is { id, model, complete({ system, user, maxTokens }) => Promise<string> }.
// It must call only its fixed API endpoint, with a timeout, and must not log inputs.

export const PROVIDERS = Object.freeze({});

export function resolveReportProvider(env = process.env, providers = PROVIDERS) {
  const name = env.REPORT_LLM_PROVIDER;
  if (!name || !Object.hasOwn(providers, name)) return null;
  return providers[name](env) ?? null;
}
