// RPL-068 store / campaign / application rules. Pure functions only.
// See docs/specs/RPL-068-store-campaigns.md.

export const MAX_SLOTS = 20;
export const MAX_LIST_ITEMS = 5;
export const MAX_LIST_ITEM_LENGTH = 100;
export const MAX_APPLICATION_MESSAGE = 500;

// Statuses that hold one of the campaign's slots.
export const SLOT_HOLDING_STATUSES = ["selected", "visited", "posted", "completed"];

export const DISCLOSURE_RULE = "글에 무료로 제공받았다는 사실(경제적 대가)을 표시합니다.";

export const DEFAULT_FEEDBACK_QUESTIONS = [
  "음식이나 서비스에서 가장 좋았던 점은 무엇인가요?",
  "다시 방문한다면 바뀌었으면 하는 점은 무엇인가요?",
  "가격 대비 만족도는 어땠나요?",
];

export const STORE_CATEGORY_SUGGESTIONS = [
  "한식",
  "양식",
  "중식",
  "일식",
  "카페·디저트",
  "주점",
  "뷰티",
  "생활 서비스",
];

export class InputError extends Error {
  constructor(field) {
    super(`INVALID_${field.toUpperCase()}`);
    this.field = field;
  }
}

function text(value, field, { min = 1, max }) {
  if (typeof value !== "string") throw new InputError(field);
  const trimmed = value.replace(/\s+/g, " ").trim();
  if (trimmed.length < min || trimmed.length > max) throw new InputError(field);
  return trimmed;
}

/**
 * Accept a Kakao Map place link or a bare numeric place ID and keep only the
 * place ID and the canonical place URL. Short links are rejected because
 * resolving them would mean fetching an external page.
 */
export function parseKakaoPlace(input) {
  if (input === undefined || input === null || input === "") return null;
  const raw = String(input).trim();
  if (/^[0-9]{1,20}$/.test(raw)) {
    return { placeId: raw, placeUrl: `https://place.map.kakao.com/${raw}` };
  }
  let url;
  try {
    url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    throw new InputError("kakao_place");
  }
  const host = url.hostname.toLowerCase();
  let match = null;
  if (host === "place.map.kakao.com" || host === "m.place.map.kakao.com") {
    match = url.pathname.match(/^\/(?:m\/)?([0-9]{1,20})\/?$/);
  } else if (host === "map.kakao.com") {
    match =
      url.pathname.match(/^\/link\/map\/([0-9]{1,20})\/?$/) ??
      (url.searchParams.get("itemId")?.match(/^([0-9]{1,20})$/) || null);
  }
  if (!match) throw new InputError("kakao_place");
  return { placeId: match[1], placeUrl: `https://place.map.kakao.com/${match[1]}` };
}

export function validateStoreInput(body) {
  if (!body || typeof body !== "object") throw new InputError("body");
  return {
    name: text(body.name, "name", { max: 60 }),
    region: text(body.region, "region", { max: 40 }),
    category: text(body.category, "category", { max: 30 }),
    place: parseKakaoPlace(body.kakaoPlace),
  };
}

function list(value, field) {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value) || value.length > MAX_LIST_ITEMS) throw new InputError(field);
  return value
    .map((item) => text(item, field, { max: MAX_LIST_ITEM_LENGTH }))
    .filter((item, index, all) => all.indexOf(item) === index);
}

function dateOnly(value, field) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new InputError(field);
  }
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new InputError(field);
  }
  return value;
}

export function validateCampaignInput(body, now = new Date()) {
  if (!body || typeof body !== "object") throw new InputError("body");
  const slots = Number(body.slots);
  if (!Number.isInteger(slots) || slots < 1 || slots > MAX_SLOTS) throw new InputError("slots");

  const visitFrom = dateOnly(body.visitFrom, "visit_from");
  const visitTo = dateOnly(body.visitTo, "visit_to");
  if (visitTo < visitFrom) throw new InputError("visit_to");

  const deadline = new Date(body.applyDeadline);
  if (typeof body.applyDeadline !== "string" || Number.isNaN(deadline.getTime())) {
    throw new InputError("apply_deadline");
  }
  // Must be in the future and no later than the last visit day (KST end of day).
  const lastVisitEnd = new Date(`${visitTo}T23:59:59+09:00`);
  if (deadline.getTime() <= now.getTime() || deadline.getTime() > lastVisitEnd.getTime()) {
    throw new InputError("apply_deadline");
  }

  const rules = list(body.postRules, "post_rules");
  const postRules = [DISCLOSURE_RULE, ...rules.filter((rule) => rule !== DISCLOSURE_RULE)].slice(
    0,
    MAX_LIST_ITEMS + 1,
  );
  const questions = list(body.feedbackQuestions, "feedback_questions");

  return {
    storeId: Number(body.storeId),
    title: text(body.title, "title", { max: 80 }),
    offer: text(body.offer, "offer", { max: 300 }),
    slots,
    visitFrom,
    visitTo,
    applyDeadline: deadline.toISOString(),
    postRules,
    feedbackQuestions: questions.length > 0 ? questions : DEFAULT_FEEDBACK_QUESTIONS,
  };
}

export function validateApplicationMessage(value) {
  if (value === undefined || value === null || value === "") return null;
  return text(value, "message", { max: MAX_APPLICATION_MESSAGE });
}

export function isOpenForApplications(campaign, now = new Date()) {
  return (
    campaign?.status === "recruiting" &&
    campaign?.store_approved === true &&
    new Date(campaign.apply_deadline).getTime() > now.getTime()
  );
}

const CAMPAIGN_TRANSITIONS = {
  recruiting: ["closed", "canceled"],
  closed: ["recruiting", "completed", "canceled"],
  completed: [],
  canceled: [],
};

export function canChangeCampaignStatus(from, to) {
  return Boolean(CAMPAIGN_TRANSITIONS[from]?.includes(to));
}
