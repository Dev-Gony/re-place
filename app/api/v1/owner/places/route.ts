import { currentOwnerId } from "../../../../../lib/workspace-api";
import {
  isKakaoSearchConfigured,
  searchKakaoPlaces,
} from "../../../../../lib/kakao-local.mjs";
import { apiError, apiOk } from "../../../../../lib/v4-api";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  const owner = await currentOwnerId();
  if (!owner) return apiError("UNAUTHORIZED");
  if (!isKakaoSearchConfigured()) return apiError("NOT_CONFIGURED");

  const query = new URL(request.url).searchParams.get("q") ?? "";
  try {
    return apiOk({ places: await searchKakaoPlaces(query) });
  } catch (error) {
    if (error instanceof Error && error.message === "INVALID_QUERY") {
      return apiError("INVALID_INPUT", "q");
    }
    return apiError("UPSTREAM_UNAVAILABLE");
  }
}
