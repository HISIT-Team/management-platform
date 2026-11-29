-- Finance Overview: remove the legacy IT budget.
-- Only expenses belonging to the current Budget Management structure
-- through budget_schools are included.

create or replace function public.finance_budget_overview()
returns table(
  budget_id uuid,
  budget_name text,
  lifecycle text,
  school_code text,
  school_name text,
  line_code text,
  line_name text,
  expense_id uuid,
  description text,
  supplier text,
  amount numeric,
  spent_on date,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_budget_admin() then
    raise exception 'Finance overview required'
      using errcode = '42501';
  end if;

  return query
    select
      bc.id,
      bc.name,
      bc.lifecycle,
      e.school,
      bs.name,
      e.budget_code,
      coalesce(l.name, e.budget_code),
      e.id,
      e.description,
      e.supplier,
      e.amount,
      e.spent_on,
      e.created_at
    from public.it_budget_expenses e

    -- Only expenses belonging to a current managed budget are included.
    inner join public.budget_schools bs
      on bs.code = e.school

    inner join public.budget_catalog bc
      on bc.id = bs.budget_id
     and bc.legacy_it = false

    left join public.budget_lines l
      on l.school = e.school
     and l.code = e.budget_code

    order by
      e.spent_on desc,
      e.created_at desc;
end;
$$;

grant execute
on function public.finance_budget_overview()
to authenticated;