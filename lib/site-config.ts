/**
 * Service-wide settings that are expected to change in one place.
 * The service name is not final yet (docs/REVAMP_PLAN.md §9).
 */
export const SERVICE_NAME = "Re:Place";

/** Re = 다시, Place = 장소 (Gony, 2026-12-08). */
export const SERVICE_MOTTO = "다시 찾고 싶은 장소";

export const SERVICE_TAGLINE = "사장님과 블로거를 무료로 잇는 피드백 체험단";

export const SERVICE_DESCRIPTION =
  "피드백을 원하는 가게 사장님과 블로그를 인증한 블로거를 무료로 연결합니다. 솔직한 개선 의견은 사장님에게만 전달됩니다.";

/**
 * V1 aggregated campaign discovery (collected external listings).
 * Hidden unless explicitly enabled, so an unset variable keeps it hidden.
 * Restore with V1_DISCOVERY_ENABLED=true. Code and data are kept (tag v1-aggregator).
 */
export function isV1DiscoveryEnabled(value = process.env.V1_DISCOVERY_ENABLED) {
  return value === "true";
}

/**
 * Developer support (donation) link, chosen as "후원 플랫폼 링크" (RPL-071).
 * Empty until Gony gives the page address; the support page then shows "준비 중".
 * Support never affects selection, visibility or features.
 */
export const DONATION_URL = "";

/** Only plain https links are shown; anything else is treated as not set. */
export function safeDonationUrl(value: string = DONATION_URL): string | null {
  if (typeof value !== "string" || value.trim() === "") return null;
  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" && !url.username && !url.password ? url.toString() : null;
  } catch {
    return null;
  }
}
