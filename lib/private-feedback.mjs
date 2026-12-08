// RPL-069 public post URL and private feedback rules. Pure functions only.
// See docs/specs/RPL-069-private-feedback.md.

import { InputError } from "./store-campaigns.mjs";

export const RATING_ITEMS = [
  { key: "quality", label: "맛·품질" },
  { key: "service", label: "서비스" },
  { key: "value", label: "가격 대비 만족" },
  { key: "ambience", label: "분위기·청결" },
];

export const RATING_MIN = 1;
export const RATING_MAX = 5;
export const FEEDBACK_TEXT_MIN = 10;
export const FEEDBACK_TEXT_MAX = 1000;
export const ANSWER_MAX = 1000;

// A selected blogger can submit the post and the feedback until both are in.
export const WORK_OPEN_STATUSES = ["selected", "visited", "posted"];

const BLOG_ID = /^[a-z0-9_-]{2,40}$/;
const LOG_NO = /^[0-9]{5,20}$/;
const NAVER_BLOG_HOSTS = new Set(["blog.naver.com", "m.blog.naver.com"]);

/**
 * Read a Naver blog post link and keep only blog ID and post number.
 * Nothing is fetched: the canonical URL is assembled from the two parts.
 */
export function parseNaverPostUrl(input) {
  if (typeof input !== "string" || input.trim() === "" || input.length > 500) {
    throw new InputError("post_url");
  }
  const raw = input.trim();
  let url;
  try {
    url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    throw new InputError("post_url");
  }
  if (!NAVER_BLOG_HOSTS.has(url.hostname.toLowerCase())) throw new InputError("post_url");

  let blogId = null;
  let logNo = null;
  const path = url.pathname.match(/^\/([A-Za-z0-9_-]{2,40})\/([0-9]{5,20})\/?$/);
  if (path) {
    [, blogId, logNo] = path;
  } else if (/^\/PostView\.(naver|nhn)$/i.test(url.pathname)) {
    blogId = url.searchParams.get("blogId");
    logNo = url.searchParams.get("logNo");
  }
  blogId = blogId?.toLowerCase() ?? "";
  if (!BLOG_ID.test(blogId) || !LOG_NO.test(logNo ?? "")) throw new InputError("post_url");
  return { blogId, logNo: String(logNo), postUrl: `https://blog.naver.com/${blogId}/${logNo}` };
}

/** The post must be on the blog the blogger applied with, with disclosure confirmed. */
export function validatePostSubmission(body, applicationBlogId) {
  if (!body || typeof body !== "object") throw new InputError("body");
  const post = parseNaverPostUrl(body.postUrl);
  if (post.blogId !== applicationBlogId) throw new InputError("post_url_blog");
  if (body.disclosureOk !== true) throw new InputError("disclosure");
  return post;
}

function feedbackText(value, field) {
  if (typeof value !== "string") throw new InputError(field);
  const trimmed = value.trim();
  if (trimmed.length < FEEDBACK_TEXT_MIN || trimmed.length > FEEDBACK_TEXT_MAX) {
    throw new InputError(field);
  }
  return trimmed;
}

export function validateFeedbackInput(body, questions = []) {
  if (!body || typeof body !== "object") throw new InputError("body");

  const input = body.ratings;
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new InputError("ratings");
  const ratings = {};
  for (const { key } of RATING_ITEMS) {
    const value = Number(input[key]);
    if (!Number.isInteger(value) || value < RATING_MIN || value > RATING_MAX) {
      throw new InputError("ratings");
    }
    ratings[key] = value;
  }

  const rawAnswers = body.answers ?? [];
  if (!Array.isArray(rawAnswers) || rawAnswers.length > questions.length) {
    throw new InputError("answers");
  }
  const answers = questions.map((question, index) => {
    const value = rawAnswers[index] ?? "";
    if (typeof value !== "string" || value.trim().length > ANSWER_MAX) {
      throw new InputError("answers");
    }
    return { question, answer: value.trim() };
  });

  return {
    ratings,
    answers,
    keepText: feedbackText(body.keepText, "keep_text"),
    improveText: feedbackText(body.improveText, "improve_text"),
  };
}

/** Application status after a submission: both parts in means completed. */
export function statusAfterSubmission({ hasPost, hasFeedback, current }) {
  if (hasPost && hasFeedback) return "completed";
  if (hasPost) return "posted";
  return current;
}
