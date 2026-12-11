-- ============================================================
-- Student device damage details
-- ============================================================

alter table public.student_device_log
  add column if not exists has_damage boolean,
  add column if not exists damage_category text,
  add column if not exists accidental_damage_type text,
  add column if not exists damage_notes text,
  add column if not exists damage_amount numeric(10,2),
  add column if not exists damage_paid boolean;

-- Valid damage categories
alter table public.student_device_log
  add constraint student_device_damage_category_check
  check (
    damage_category is null
    or damage_category in ('technical', 'accidental')
  );

-- Valid accidental damage types
alter table public.student_device_log
  add constraint student_device_damage_type_check
  check (
    accidental_damage_type is null
    or accidental_damage_type in (
      'screen',
      'keyboard',
      'liquid',
      'other'
    )
  );

-- Non-negative requested amounts
alter table public.student_device_log
  add constraint student_device_damage_amount_check
  check (
    damage_amount is null
    or damage_amount >= 0
  );