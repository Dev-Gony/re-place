import { queryDb } from "./db";

// Private reads for the signed-in blogger. Always filtered by the caller's user id.

/** One blogger's own V4 applications, newest first (RPL-073 /my receipts). */
export type MyApplication = {
  id: number;
  campaign_id: number;
  status: string;
  blog_id: string;
  created_at: string;
  title: string;
  offer: string;
  visit_from: string;
  visit_to: string;
  store_name: string;
  region: string;
  post_url: string | null;
  feedback_submitted: boolean;
  applied_count: number;
};

export async function listMyApplications(userId: string) {
  const result = await queryDb<MyApplication>(
    `select a.id, a.campaign_id, a.status, a.blog_id, a.created_at::text as created_at,
            c.title, c.offer, c.visit_from::text as visit_from, c.visit_to::text as visit_to,
            s.name as store_name, s.region,
            p.post_url, (f.id is not null) as feedback_submitted,
            (select count(*)::int from improvement_actions ia
              where f.id is not null and ia.status = 'done'
                and f.id = any(ia.source_feedback_ids)) as applied_count
       from applications a
       join store_campaigns c on c.id = a.campaign_id
       join stores s on s.id = c.store_id
       left join published_posts p on p.application_id = a.id
       left join private_feedback f on f.application_id = a.id
      where a.blogger_user_id = $1
      order by a.created_at desc
      limit 50`,
    [userId],
  );
  return result.rows;
}

/** The blogger's own in-app notices (반영 소식), newest first. */
export type MyNotification = {
  id: number;
  kind: string;
  title: string;
  body: string | null;
  link: string | null;
  read_at: string | null;
  created_at: string;
};

export async function listMyNotifications(userId: string, limit = 50) {
  const result = await queryDb<MyNotification>(
    `select id, kind, title, body, link, read_at::text as read_at, created_at::text as created_at
       from notifications
      where auth_user_id = $1
      order by created_at desc
      limit $2`,
    [userId, Math.min(Math.max(limit, 1), 50)],
  );
  return result.rows;
}
