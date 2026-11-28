-- Wethod weekly imports into the existing budget expense ledger.
-- Orders are matched by budget_lines.code = Wethod Job_Order.
-- Duplicate prevention uses (budget school code, Wethod Code).

alter table public.it_budget_expenses
  add column if not exists wethod_code text,
  add column if not exists wethod_order_id text,
  add column if not exists wethod_supplier_id text,
  add column if not exists wethod_project text,
  add column if not exists wethod_job_order text,
  add column if not exists wethod_sent boolean,
  add column if not exists wethod_pm text,
  add column if not exists wethod_area text,
  add column if not exists wethod_start date,
  add column if not exists wethod_months integer,
  add column if not exists wethod_imported_at timestamptz;

-- Keep manually entered expenses valid: wethod_code remains nullable.
-- PostgreSQL allows multiple NULL values in a UNIQUE constraint.
do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'it_budget_expenses_school_wethod_code_key'
      and conrelid = 'public.it_budget_expenses'::regclass
  ) then
    alter table public.it_budget_expenses
      add constraint it_budget_expenses_school_wethod_code_key
      unique (school, wethod_code);
  end if;
end $$;

create index if not exists it_budget_expenses_wethod_job_order_idx
  on public.it_budget_expenses (school, wethod_job_order);

create index if not exists it_budget_expenses_wethod_imported_at_idx
  on public.it_budget_expenses (wethod_imported_at desc)
  where wethod_code is not null;

-- Existing RLS rules on it_budget_expenses remain in force.
-- Imports are therefore allowed only when budget_school_can_edit(school) is true.
