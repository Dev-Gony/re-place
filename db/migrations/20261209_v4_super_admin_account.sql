-- Create a fresh super account for Gony (2026-12-09) that can open every screen:
-- admin, owner and blogger. Existing accounts are not touched.
-- Sign-in email: admin@re-place.devgony.com, marked as already verified, so no
-- verification mail is needed. Only the scrypt hash of a random 20-character
-- password is stored here (Better Auth format salt:key); the password itself was
-- handed to Gony privately and is not in this repo.
-- All-or-nothing: if the neon_auth tables differ from the Better Auth layout,
-- the transaction aborts and nothing is recorded, so it can be fixed and rerun.
begin;

do $$
declare
  admin_email constant text := 'admin@re-place.devgony.com';
  password_hash constant text := '3e147a4f76dd33a16e8e4aef00e23bf8:9f1962e215e5ce07a5986fc88ed1217d3795e29a29193be9bbc18b081386cdf16f51e6cd1aa57bf4c356c6a180032bf60276ebc7faa4810efbca9d436627a72b';
  new_id uuid;
begin
  if to_regclass('neon_auth."user"') is null or to_regclass('neon_auth.account') is null then
    raise exception 'neon_auth.user / neon_auth.account not found';
  end if;

  execute 'select id::uuid from neon_auth."user" where lower(email) = $1'
    into new_id using admin_email;

  if new_id is null then
    new_id := gen_random_uuid();
    execute 'insert into neon_auth."user" (id, name, email, "emailVerified", "createdAt", "updatedAt")
             values ($1, $2, $3, true, now(), now())'
      using new_id, 'Re:Place 관리자', admin_email;
  else
    execute 'update neon_auth."user" set "emailVerified" = true, "updatedAt" = now() where id::uuid = $1'
      using new_id;
    execute 'delete from neon_auth.account where "userId"::uuid = $1 and "providerId" = ''credential'''
      using new_id;
  end if;

  execute 'insert into neon_auth.account (id, "accountId", "providerId", "userId", password, "createdAt", "updatedAt")
           values ($1, $2, ''credential'', $3, $4, now(), now())'
    using gen_random_uuid(), new_id::text, new_id, password_hash;

  insert into public.user_roles (auth_user_id, role)
  values (new_id, 'admin'), (new_id, 'owner'), (new_id, 'blogger')
  on conflict (auth_user_id, role) do nothing;

  insert into public.campaign_admin_roles (auth_user_id, scope)
  values (new_id, 'campaign_visibility')
  on conflict (auth_user_id, scope) do update set active = true, revoked_at = null;

  raise notice 'super admin account ready: %', new_id;
end
$$;

commit;
