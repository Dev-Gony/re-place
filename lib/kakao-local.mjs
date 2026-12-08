// RPL-068 Kakao Local keyword search for picking a store's place.
// Results are shown to the owner to choose from. Only the place ID and place URL
// of the chosen result are stored (docs/REVAMP_PLAN.md §8).

export const KAKAO_TIMEOUT_MS = 5000;
export const KAKAO_MAX_BYTES = 256 * 1024;
export const KAKAO_RESULT_SIZE = 10;

export function isKakaoSearchConfigured(apiKey = process.env.KAKAO_REST_API_KEY) {
  return typeof apiKey === "string" && apiKey.trim().length > 0;
}

export function normalizeKakaoQuery(input) {
  if (typeof input !== "string") throw new Error("INVALID_QUERY");
  const query = input.replace(/\s+/g, " ").trim();
  if (query.length < 2 || query.length > 50) throw new Error("INVALID_QUERY");
  return query;
}

export async function searchKakaoPlaces(
  queryInput,
  {
    apiKey = process.env.KAKAO_REST_API_KEY,
    fetchImpl = fetch,
    timeoutMs = KAKAO_TIMEOUT_MS,
    maxBytes = KAKAO_MAX_BYTES,
  } = {},
) {
  if (!isKakaoSearchConfigured(apiKey)) throw new Error("KAKAO_NOT_CONFIGURED");
  const query = normalizeKakaoQuery(queryInput);
  const url = new URL("https://dapi.kakao.com/v2/local/search/keyword.json");
  url.searchParams.set("query", query);
  url.searchParams.set("size", String(KAKAO_RESULT_SIZE));

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(url.toString(), {
      method: "GET",
      headers: { Authorization: `KakaoAK ${apiKey.trim()}`, Accept: "application/json" },
      cache: "no-store",
      redirect: "error",
      signal: controller.signal,
    });
    if (!response.ok) throw new Error("KAKAO_UPSTREAM_ERROR");
    const buffer = await response.arrayBuffer();
    if (buffer.byteLength > maxBytes) throw new Error("KAKAO_TOO_LARGE");
    const payload = JSON.parse(new TextDecoder("utf-8").decode(buffer));
    const documents = Array.isArray(payload?.documents) ? payload.documents : [];
    return documents
      .filter((doc) => typeof doc?.id === "string" && /^[0-9]{1,20}$/.test(doc.id))
      .map((doc) => ({
        placeId: doc.id,
        placeUrl: `https://place.map.kakao.com/${doc.id}`,
        // Display only. Never stored.
        label: String(doc.place_name ?? "").slice(0, 80),
        address: String(doc.road_address_name || doc.address_name || "").slice(0, 120),
      }));
  } catch (error) {
    if (error?.name === "AbortError") throw new Error("KAKAO_TIMEOUT");
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}
