-- Grant the service owner (Gony) the admin role so every screen can be checked.
-- Gony asked for this on 2026-12-08. The account is matched by the SHA-256 of
-- its lower-cased sign-in email, so the address itself never enters this public repo.
-- Fails (and is not recorded) when no signed-up account matches, so it can be rerun
-- after Gony signs up.
begin;

do $$
declare
  target_hash constant text := 'ed2c614dbcf18f1295db04b365982f8189e7dd6f66090322b68ae1001d567fec';
  granted integer := 0;
  found_users uuid[] := '{}';
begin
  if to_regclass('neon_auth."user"') is not null then
    execute 'select coalesce(array_agg(id::uuid), ''{}'') from neon_auth."user"
              where encode(sha256(convert_to(lower(email), ''UTF8'')), ''hex'') = $1'
      into found_users using target_hash;
  end if;
  if cardinality(found_users) = 0 and to_regclass('neon_auth.users_sync') is not null then
    execute 'select coalesce(array_agg(id::uuid), ''{}'') from neon_auth.users_sync
              where deleted_at is null
                and encode(sha256(convert_to(lower(email), ''UTF8'')), ''hex'') = $1'
      into found_users using target_hash;
  end if;
  if cardinality(found_users) = 0 then
    raise exception 'No signed-up account matches the owner email hash yet';
  end if;

  insert into public.user_roles (auth_user_id, role)
  select unnest(found_users), 'admin'
  on conflict (auth_user_id, role) do nothing;
  get diagnostics granted = row_count;

  insert into public.campaign_admin_roles (auth_user_id, scope)
  select unnest(found_users), 'campaign_visibility'
  on conflict (auth_user_id, scope) do update set active = true, revoked_at = null;

  raise notice 'owner admin: % account(s) matched, % new admin role(s)', cardinality(found_users), granted;
end
$$;

commit;
