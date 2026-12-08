import { queryDb } from "./db";

// Public reads for V4 owner campaigns. Only approved stores are ever exposed.

export type PublicCampaign = {
  id: number;
  title: string;
  offer: string;
  slots: number;
  visit_from: string;
  visit_to: string;
  apply_deadline: string;
  status: string;
  post_rules: string[];
  feedback_questions: string[];
  store_name: string;
  region: string;
  category: string;
  kakao_place_url: string | null;
  application_count: number;
};

const PUBLIC_SELECT = `select c.id, c.title, c.offer, c.slots,
         c.visit_from::text as visit_from, c.visit_to::text as visit_to,
         c.apply_deadline::text as apply_deadline, c.status,
         c.post_rules, c.feedback_questions,
         s.name as store_name, s.region, s.category, s.kakao_place_url,
         (select count(*)::int from applications a
           where a.campaign_id = c.id and a.status <> 'canceled') as application_count
    from store_campaigns c
    join stores s on s.id = c.store_id`;

export async function listOpenCampaigns(filters: { region?: string; category?: string }) {
  const values: unknown[] = [];
  const where = [
    "s.approved_at is not null",
    "c.status = 'recruiting'",
    "c.apply_deadline > now()",
  ];
  if (filters.region) {
    values.push(`%${filters.region.replace(/[\\%_]/g, "\\$&")}%`);
    where.push(`s.region ilike $${values.length}`);
  }
  if (filters.category) {
    values.push(filters.category);
    where.push(`s.category = $${values.length}`);
  }
  const result = await queryDb<PublicCampaign>(
    `${PUBLIC_SELECT}
      where ${where.join(" and ")}
      order by c.apply_deadline asc
      limit 60`,
    values,
  );
  return result.rows;
}

export async function getPublicCampaign(id: number) {
  const result = await queryDb<PublicCampaign>(
    `${PUBLIC_SELECT}
      where c.id = $1
        and s.approved_at is not null
        and c.status <> 'canceled'`,
    [id],
  );
  return result.rows[0] ?? null;
}
