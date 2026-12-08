import { queryDb, withDbTransaction } from "../../../../../lib/db";
import { currentOwnerId } from "../../../../../lib/workspace-api";
import { InputError, validateStoreInput } from "../../../../../lib/store-campaigns.mjs";
import { apiError, apiOk, readJson } from "../../../../../lib/v4-api";

export const dynamic = "force-dynamic";

const STORE_COLUMNS = `id, name, region, category, kakao_place_id, kakao_place_url,
  approved_at, rejected_at, review_note, created_at`;

export async function GET() {
  const owner = await currentOwnerId();
  if (!owner) return apiError("UNAUTHORIZED");
  const result = await queryDb(
    `select ${STORE_COLUMNS}
       from stores
      where owner_user_id = $1
      order by created_at desc`,
    [owner],
  );
  return apiOk({ stores: result.rows });
}

export async function POST(request: Request) {
  const owner = await currentOwnerId();
  if (!owner) return apiError("UNAUTHORIZED");

  let input;
  try {
    input = validateStoreInput(await readJson(request));
  } catch (error) {
    if (error instanceof InputError) return apiError("INVALID_INPUT", error.field);
    throw error;
  }

  const count = await queryDb<{ count: number }>(
    `select count(*)::int as count from stores where owner_user_id = $1`,
    [owner],
  );
  if (Number(count.rows[0]?.count ?? 0) >= 5) return apiError("CONFLICT", "store_limit");

  // Name and region are what the owner typed; Kakao only contributes ID and URL.
  const store = await withDbTransaction(async (client) => {
    const created = await client.query(
      `insert into stores (owner_user_id, name, region, category, kakao_place_id, kakao_place_url)
       values ($1, $2, $3, $4, $5, $6)
       returning ${STORE_COLUMNS}`,
      [
        owner,
        input.name,
        input.region,
        input.category,
        input.place?.placeId ?? null,
        input.place?.placeUrl ?? null,
      ],
    );
    await client.query(
      `insert into user_roles (auth_user_id, role) values ($1, 'owner')
       on conflict (auth_user_id, role) do nothing`,
      [owner],
    );
    return created.rows[0];
  });

  return apiOk({ store }, 201);
}
