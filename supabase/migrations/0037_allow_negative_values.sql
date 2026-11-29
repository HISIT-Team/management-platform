alter table public.it_budget_expenses
  drop constraint if exists it_budget_expenses_amount_check;

alter table public.it_budget_expenses
  add constraint it_budget_expenses_amount_check
  check (amount <> 0);