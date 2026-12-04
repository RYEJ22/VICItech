-- =====================================================================================
-- ViciTech OS Migration 20261204: Partner Product Attribution & Financial Safeguards
-- Safe to re-run (idempotent). Adds partner ownership columns, prevents client-side
-- partner tampering with financial/commission fields, and keeps strict per-operation RLS.
-- =====================================================================================

-- 1. Ensure additive partner & financial columns exist on public.partners and public.products
alter table public.partners
  add column if not exists commission_rate numeric(5, 4) not null default 0.0650,
  add column if not exists owner_user_id uuid references auth.users (id) on delete set null;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.partners'::regclass
      and conname = 'partners_commission_rate_range'
  ) then
    alter table public.partners
      add constraint partners_commission_rate_range
      check (commission_rate >= 0 and commission_rate <= 0.5);
  end if;
end $$;

alter table public.products
  add column if not exists partner_id uuid references public.partners (id) on delete set null,
  add column if not exists created_by_user_id uuid references auth.users (id) on delete set null,
  add column if not exists cost_price bigint not null default 0,
  add column if not exists stock_quantity integer not null default 0,
  add column if not exists metadata jsonb not null default '{}'::jsonb;

create index if not exists products_partner_id_idx
  on public.products (partner_id)
  where partner_id is not null;

create index if not exists products_created_by_user_id_idx
  on public.products (created_by_user_id)
  where created_by_user_id is not null;

-- Backfill partner_id from metadata.partner_id when it references a real partner row
update public.products as p
set partner_id = (p.metadata ->> 'partner_id')::uuid
where p.partner_id is null
  and (p.metadata ->> 'partner_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  and exists (
    select 1
    from public.partners as partner_row
    where partner_row.id = (p.metadata ->> 'partner_id')::uuid
  );

-- 2. Trigger preventing non-admin clients from altering financial/commission fields on products
create or replace function public.protect_partner_product_financials()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('postgres', 'supabase_admin') or public.is_admin() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.seller_type := 'partner';
    new.cost_price := 0;
    new.created_by_user_id := (select auth.uid());
    return new;
  end if;

  -- On UPDATE, lock immutable ownership & financial settlement fields for non-admins
  new.seller_type := old.seller_type;
  new.partner_id := old.partner_id;
  new.created_by_user_id := old.created_by_user_id;
  new.cost_price := old.cost_price;
  return new;
end;
$$;

drop trigger if exists products_protect_partner_financials on public.products;
create trigger products_protect_partner_financials
  before insert or update on public.products
  for each row execute function public.protect_partner_product_financials();

-- 3. Strict per-operation RLS on public.products (public read; owner partner or admin writes)
alter table public.products enable row level security;
revoke all on table public.products from public;
grant select on table public.products to anon, authenticated;
grant insert, update, delete on table public.products to authenticated;

drop policy if exists "products_select_public" on public.products;
drop policy if exists "products_insert_admin" on public.products;
drop policy if exists "products_update_admin" on public.products;
drop policy if exists "products_delete_admin" on public.products;
drop policy if exists "products_insert_partner_or_admin" on public.products;
drop policy if exists "products_update_partner_or_admin" on public.products;
drop policy if exists "products_delete_partner_or_admin" on public.products;

create policy "products_select_public"
  on public.products
  for select
  to anon, authenticated
  using (true);

create policy "products_insert_partner_or_admin"
  on public.products
  for insert
  to authenticated
  with check (
    public.is_admin()
    or (
      seller_type = 'partner'
      and partner_id is not null
      and created_by_user_id = (select auth.uid())
      and exists (
        select 1
        from public.partners as partner_row
        where partner_row.id = partner_id
          and (partner_row.owner_user_id is null or partner_row.owner_user_id = (select auth.uid()))
      )
    )
  );

create policy "products_update_partner_or_admin"
  on public.products
  for update
  to authenticated
  using (
    public.is_admin()
    or (
      seller_type = 'partner'
      and created_by_user_id = (select auth.uid())
    )
  )
  with check (
    public.is_admin()
    or (
      seller_type = 'partner'
      and created_by_user_id = (select auth.uid())
    )
  );

create policy "products_delete_partner_or_admin"
  on public.products
  for delete
  to authenticated
  using (
    public.is_admin()
    or (
      seller_type = 'partner'
      and created_by_user_id = (select auth.uid())
    )
  );

-- 4. Keep partners commission_rate strictly admin-managed (public read, admin write only)
alter table public.partners enable row level security;
drop policy if exists "partners_select_public" on public.partners;
create policy "partners_select_public"
  on public.partners
  for select
  to anon, authenticated
  using (true);

drop policy if exists "partners_update_admin" on public.partners;
create policy "partners_update_admin"
  on public.partners
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());
