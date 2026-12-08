// RPL-070 feedback report pipeline: masking, prompt, provider call, grounding guard.
// Pure functions plus one provider call. See docs/specs/RPL-070-feedback-report.md.
//
// Rules: every report item cites the feedback IDs it came from; personal data is
// masked before anything leaves the server; scores are aggregated in SQL and never
// sent to the model; model and prompt version are stored with each report.

export const PROMPT_VERSION = "rpl070-v1";
export const MAX_REPORTS_PER_CAMPAIGN = 2;
export const MAX_REPORT_ITEMS = 8;
export const MAX_ITEM_LENGTH = 160;
export const MAX_FEEDBACK_PER_REPORT = 40;
export const MAX_OUTPUT_TOKENS = 1200;

// ---------- personal data masking ----------

const ROLE_WORDS = new Set([
  "사장", "직원", "손", "사모", "기사", "선생", "고객", "매니저", "실장", "점장", "알바",
  "언니", "이모", "삼촌", "형", "누나", "오빠", "여러분", "블로거", "주인",
]);

const MASKS = [
  [/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g, "[이메일]"],
  [/(?:https?:\/\/|www\.)[^\s)]+/gi, "[링크]"],
  [/\b\d{6}[-\s]?[1-4]\d{6}\b/g, "[주민번호]"],
  [/(?:\+82[-\s.]?0?|\b0)\d{1,2}[-\s.)]?\d{3,4}[-\s.]?\d{4}\b/g, "[전화번호]"],
  [/\d[\d-]{9,}\d/g, "[번호]"],
];

/** Mask contacts, ID numbers, links and "OO씨/OO님" style names. */
export function maskPersonalData(input) {
  if (typeof input !== "string") return "";
  let text = input;
  for (const [pattern, replacement] of MASKS) text = text.replace(pattern, replacement);
  text = text.replace(/([가-힣]{2,4})(씨|님)(?=$|[\s,.!?~)]|[이가은는을를께에의도])/g, (match, name) =>
    ROLE_WORDS.has(name) || ROLE_WORDS.has(name.slice(-1)) || ROLE_WORDS.has(name.slice(-2))
      ? match
      : "[이름]님",
  );
  return text;
}

const PII_LEFTOVER = [
  /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+\.[A-Za-z]/,
  /(?:\+82|\b0)\d{0,2}[-\s.]?\d{1,2}[-\s.)]?\d{3,4}[-\s.]?\d{4}/,
  /\d{6}[-\s]?[1-4]\d{6}/,
  /https?:\/\//i,
];

export function containsPersonalData(text) {
  return PII_LEFTOVER.some((pattern) => pattern.test(text));
}

// ---------- input ----------

function alias(index) {
  let label = "";
  let n = index;
  do {
    label = String.fromCharCode(65 + (n % 26)) + label;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return `블로거 ${label}`;
}

/**
 * Build the masked model input from released feedback rows
 * ({ id, keep_text, improve_text, answers }). Blog IDs and account IDs are not
 * part of the input; bloggers appear as "블로거 A", "블로거 B".
 */
export function buildReportInput(rows) {
  return rows.slice(0, MAX_FEEDBACK_PER_REPORT).map((row, index) => ({
    id: Number(row.id),
    who: alias(index),
    keep: maskPersonalData(row.keep_text ?? ""),
    improve: maskPersonalData(row.improve_text ?? ""),
    answers: (Array.isArray(row.answers) ? row.answers : [])
      .filter((item) => item && typeof item.answer === "string" && item.answer.trim())
      .map((item) => ({ q: maskPersonalData(String(item.question)), a: maskPersonalData(item.answer) })),
  }));
}

export function buildPrompt(input) {
  const system = [
    "당신은 동네 가게 사장님을 돕는 피드백 정리 도우미입니다.",
    "아래 JSON의 블로거 피드백만 근거로, 사장님이 유지할 점(keep)과 개선할 점(improve)을 정리합니다.",
    "규칙:",
    "1. 각 항목은 한국어 한 문장, 120자 이내입니다.",
    "2. 각 항목의 sourceIds에는 그 문장의 근거가 된 피드백 id를 하나 이상 넣습니다. 입력에 없는 id는 쓰지 않습니다.",
    "3. 피드백에 없는 내용, 추측, 숫자 약속(방문자 수, 노출 순위, 매출)을 쓰지 않습니다.",
    "4. 사람 이름, 연락처, 블로그 이름을 쓰지 않습니다. 필요하면 '블로거 A'처럼 씁니다.",
    "5. 다른 회사나 플랫폼을 언급하지 않습니다.",
    `6. 항목은 최대 ${MAX_REPORT_ITEMS}개이고, 여러 블로거가 말한 내용을 먼저 씁니다.`,
    '출력은 JSON 하나만: {"items":[{"kind":"keep"|"improve","text":"...","sourceIds":[1]}]}',
  ].join("\n");
  const user = JSON.stringify({ feedback: input });
  return { system, user };
}

// ---------- output guard ----------

const BANNED_PHRASES = [
  /방문자\s*수/, /상위\s*노출/, /노출\s*순위/, /공식\s*지수/, /최적/, /준최/, /보장/, /매출/,
];

const STOP_STEMS = new Set([
  "블로", "사장", "좋았", "좋아", "좋은", "좋겠", "있었", "있으", "있는", "없었", "없는", "했다", "했어",
  "합니", "하면", "해서", "점이", "부분", "느낌", "정도", "조금", "너무", "매우", "다시", "많이",
  "유지", "개선", "추천", "방문", "가게", "이번", "그리", "그래", "그런", "에서", "으로", "한다", "된다",
]);

function stems(text) {
  return (text.match(/[가-힣]{2,}|[A-Za-z]{3,}|\d{2,}/g) ?? [])
    .map((token) => token.toLowerCase().slice(0, 2))
    .filter((stem) => !STOP_STEMS.has(stem));
}

function sourceText(entry) {
  return [entry.keep, entry.improve, ...entry.answers.map((item) => item.a)].join(" ");
}

/** True when at least one content stem of the item appears in its cited sources. */
export function isGrounded(text, sources) {
  const haystack = new Set(stems(sources.map(sourceText).join(" ")));
  return stems(text).some((stem) => haystack.has(stem));
}

export function parseModelOutput(raw) {
  if (typeof raw !== "string") return null;
  const stripped = raw.replace(/```(?:json)?/gi, "");
  const start = stripped.indexOf("{");
  const end = stripped.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    const parsed = JSON.parse(stripped.slice(start, end + 1));
    return parsed && Array.isArray(parsed.items) ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * Keep only items that cite known feedback IDs, are grounded in those sources,
 * carry no personal data and no banned promise wording. Everything else is
 * dropped and counted, so a stored report has zero uncited sentences.
 */
export function guardReport(parsed, input) {
  const byId = new Map(input.map((entry) => [entry.id, entry]));
  const items = [];
  const dropped = { uncited: 0, ungrounded: 0, personal: 0, banned: 0, malformed: 0 };
  for (const raw of parsed?.items ?? []) {
    const kind = raw?.kind;
    const text = typeof raw?.text === "string" ? raw.text.replace(/\s+/g, " ").trim() : "";
    if (!["keep", "improve"].includes(kind) || text.length < 4 || text.length > MAX_ITEM_LENGTH) {
      dropped.malformed += 1;
      continue;
    }
    const ids = Array.isArray(raw.sourceIds)
      ? [...new Set(raw.sourceIds.map(Number).filter((id) => byId.has(id)))]
      : [];
    if (ids.length === 0 || ids.length !== new Set(raw.sourceIds.map(Number)).size) {
      dropped.uncited += 1;
      continue;
    }
    if (containsPersonalData(text) || /\[(이름|이메일|전화번호|주민번호|번호|링크)\]/.test(text)) {
      dropped.personal += 1;
      continue;
    }
    if (BANNED_PHRASES.some((pattern) => pattern.test(text))) {
      dropped.banned += 1;
      continue;
    }
    if (!isGrounded(text, ids.map((id) => byId.get(id)))) {
      dropped.ungrounded += 1;
      continue;
    }
    items.push({ kind, text, sourceIds: ids.sort((a, b) => a - b) });
    if (items.length >= MAX_REPORT_ITEMS) break;
  }
  return { items, dropped };
}

export class ReportError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}

/**
 * Provider contract: { id, model, complete({ system, user, maxTokens }) => Promise<string> }.
 * Raw feedback never leaves this function unmasked.
 */
export async function generateReport(rows, provider) {
  if (!provider || typeof provider.complete !== "function") throw new ReportError("NOT_CONFIGURED");
  const input = buildReportInput(rows);
  if (input.length === 0) throw new ReportError("NO_FEEDBACK");
  const prompt = buildPrompt(input);
  const raw = await provider.complete({ ...prompt, maxTokens: MAX_OUTPUT_TOKENS });
  const parsed = parseModelOutput(raw);
  if (!parsed) throw new ReportError("BAD_OUTPUT");
  const { items, dropped } = guardReport(parsed, input);
  if (items.length === 0) throw new ReportError("BAD_OUTPUT");
  const droppedCount = Object.values(dropped).reduce((sum, value) => sum + value, 0);
  return {
    items,
    sourceFeedbackIds: [...new Set(items.flatMap((item) => item.sourceIds))].sort((a, b) => a - b),
    aliases: Object.fromEntries(input.map((entry) => [entry.id, entry.who])),
    model: `${provider.id}:${provider.model}`,
    promptVersion: PROMPT_VERSION,
    dropped,
    droppedCount,
  };
}

// ---------- improvement actions ----------

export function validateActionInput(body, reportSourceIds) {
  if (!body || typeof body !== "object") return { error: "body" };
  const item = typeof body.item === "string" ? body.item.replace(/\s+/g, " ").trim() : "";
  if (item.length < 2 || item.length > 200) return { error: "item" };
  const allowed = new Set(reportSourceIds.map(Number));
  const ids = Array.isArray(body.sourceFeedbackIds)
    ? [...new Set(body.sourceFeedbackIds.map(Number))]
    : [];
  if (ids.length === 0 || ids.some((id) => !allowed.has(id))) return { error: "source_feedback_ids" };
  return { item, sourceFeedbackIds: ids.sort((a, b) => a - b) };
}

export function validateActionNote(value) {
  if (value === undefined || value === null || value === "") return { note: null };
  if (typeof value !== "string" || value.trim().length > 300) return { error: "note" };
  return { note: value.trim() };
}

export const APPLIED_NOTIFICATION_TITLE = "사장님이 내 피드백을 반영했어요";
