-- ============================================================
-- Supplier Registry
-- ============================================================

create table if not exists public.budget_suppliers (
  id uuid primary key default gen_random_uuid(),

  -- Identificativo Wethod, se il supplier arriva dall'import
  wethod_supplier_id text unique,

  -- Dati anagrafici
  name text not null
    check (length(btrim(name)) between 1 and 160),

  email text,
  telephone text,
  notes text,
  address text,
  town text,
  zip text,
  country text,
  website text,
  vat text,
  payment_conditions text,

  -- Metadata
  source text not null default 'manual'
    check (source in ('manual', 'wethod')),

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid()
);

-- ============================================================
-- Index
-- ============================================================

create index if not exists budget_suppliers_name_idx
on public.budget_suppliers (name);

create index if not exists budget_suppliers_vat_idx
on public.budget_suppliers (vat);

-- ============================================================
-- Row Level Security
-- ============================================================

alter table public.budget_suppliers enable row level security;

drop policy if exists budget_suppliers_select
on public.budget_suppliers;

drop policy if exists budget_suppliers_insert
on public.budget_suppliers;

drop policy if exists budget_suppliers_update
on public.budget_suppliers;

drop policy if exists budget_suppliers_delete
on public.budget_suppliers;

create policy budget_suppliers_select
on public.budget_suppliers
for select
to authenticated
using (
  public.is_budget_admin()
);

create policy budget_suppliers_insert
on public.budget_suppliers
for insert
to authenticated
with check (
  public.is_budget_admin()
);

create policy budget_suppliers_update
on public.budget_suppliers
for update
to authenticated
using (
  public.is_budget_admin()
)
with check (
  public.is_budget_admin()
);

create policy budget_suppliers_delete
on public.budget_suppliers
for delete
to authenticated
using (
  public.is_budget_admin()
);

-- ============================================================
-- Link orders/expenses to Supplier Registry
-- ============================================================

alter table public.it_budget_expenses
add column if not exists supplier_id uuid
references public.budget_suppliers(id)
on delete set null;

create index if not exists it_budget_expenses_supplier_id_idx
on public.it_budget_expenses (supplier_id);