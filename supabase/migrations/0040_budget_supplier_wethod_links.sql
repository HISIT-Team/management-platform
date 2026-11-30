-- ============================================================
-- Wethod supplier links
--
-- Supplier IDs belong to a specific Wethod company/environment.
-- The same numeric ID may exist in Venezia, Vicenza and Rosà.
-- ============================================================

create table if not exists public.budget_supplier_wethod_links (
  id uuid primary key default gen_random_uuid(),

  supplier_id uuid not null
    references public.budget_suppliers(id)
    on delete cascade,

  school text not null
    check (school in ('venezia', 'vicenza', 'rosa')),

  wethod_supplier_id text not null
    check (length(btrim(wethod_supplier_id)) > 0),

  created_at timestamptz not null default now(),

  unique (school, wethod_supplier_id)
);

create index if not exists budget_supplier_wethod_links_supplier_idx
on public.budget_supplier_wethod_links (supplier_id);

create index if not exists budget_supplier_wethod_links_school_idx
on public.budget_supplier_wethod_links (school);

-- ============================================================
-- RLS
-- ============================================================

alter table public.budget_supplier_wethod_links
enable row level security;

drop policy if exists budget_supplier_wethod_links_select
on public.budget_supplier_wethod_links;

drop policy if exists budget_supplier_wethod_links_insert
on public.budget_supplier_wethod_links;

drop policy if exists budget_supplier_wethod_links_update
on public.budget_supplier_wethod_links;

drop policy if exists budget_supplier_wethod_links_delete
on public.budget_supplier_wethod_links;

create policy budget_supplier_wethod_links_select
on public.budget_supplier_wethod_links
for select
to authenticated
using (public.is_budget_admin());

create policy budget_supplier_wethod_links_insert
on public.budget_supplier_wethod_links
for insert
to authenticated
with check (public.is_budget_admin());

create policy budget_supplier_wethod_links_update
on public.budget_supplier_wethod_links
for update
to authenticated
using (public.is_budget_admin())
with check (public.is_budget_admin());

create policy budget_supplier_wethod_links_delete
on public.budget_supplier_wethod_links
for delete
to authenticated
using (public.is_budget_admin());