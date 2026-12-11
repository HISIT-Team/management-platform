-- ============================================================
-- Student device history: edit damage details
-- ============================================================

begin;

-- Remove previous 12-argument RPC.
drop function if exists public.device_log_update(
  uuid,
  timestamptz,
  text,
  text,
  text,
  text,
  text,
  text,
  boolean,
  boolean,
  boolean,
  boolean
);

create function public.device_log_update(
  p_id uuid,
  p_created_at timestamptz,
  p_operation text,
  p_email text,
  p_school text,
  p_macbook_id text,
  p_ipad_id text,
  p_signed_by text,
  p_macbook_charger boolean,
  p_ipad_charger boolean,
  p_macbook_cable boolean,
  p_ipad_cable boolean,

  -- Damage details
  p_has_damage boolean,
  p_damage_category text,
  p_accidental_damage_type text,
  p_damage_notes text,
  p_damage_amount numeric,
  p_damage_paid boolean
)
returns public.student_device_log
language plpgsql
security definer
set search_path = public
as $$
declare
  v_old public.student_device_log;
  v_new public.student_device_log;
  v_before jsonb := '{}'::jsonb;
  v_after jsonb := '{}'::jsonb;
  k text;
begin
  if not public.has_permission('it.history') then
    raise exception 'Non hai i permessi per modificare lo storico'
      using errcode = '42501';
  end if;

  if p_operation is null
     or p_operation not in ('Check-in', 'Check-out') then
    raise exception 'Operazione non valida';
  end if;

  if p_email is null
     or btrim(p_email) !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Email studente non valida';
  end if;

  if p_created_at is null
     or p_created_at > now() + interval '1 day' then
    raise exception 'Data non valida';
  end if;

  if p_school is not null
     and p_school not in (
       'H-INTERNATIONAL SCHOOL SRL',
       'H-INTERNATIONAL SCHOOL VICENZA SRL',
       'H-INTERNATIONAL SCHOOL ROSÀ SRL'
     ) then
    raise exception 'Scuola non valida';
  end if;

  if p_signed_by is not null
     and p_signed_by not in (
       'Student',
       'Parent',
       'IT Support'
     ) then
    raise exception 'Firmatario non valido';
  end if;

  -- Validate damage details.
  if p_damage_category is not null
     and p_damage_category not in (
       'technical',
       'accidental'
     ) then
    raise exception 'Categoria danno non valida';
  end if;

  if p_accidental_damage_type is not null
     and p_accidental_damage_type not in (
       'screen',
       'keyboard',
       'liquid',
       'other'
     ) then
    raise exception 'Tipologia danno non valida';
  end if;

  if p_damage_amount is not null
     and p_damage_amount < 0 then
    raise exception 'Importo danno non valido';
  end if;

  -- Read and lock existing record.
  select *
  into v_old
  from public.student_device_log
  where id = p_id
  for update;

  if not found then
    raise exception 'Record non trovato'
      using errcode = 'P0002';
  end if;

  -- Update record.
  update public.student_device_log
  set
    created_at = p_created_at,
    operation = p_operation,
    student_email = btrim(p_email),
    school = p_school,
    macbook_id = nullif(btrim(coalesce(p_macbook_id, '')), ''),
    ipad_id = nullif(btrim(coalesce(p_ipad_id, '')), ''),
    signed_by = p_signed_by,

    macbook_charger = p_macbook_charger,
    ipad_charger = p_ipad_charger,
    macbook_cable = p_macbook_cable,
    ipad_cable = p_ipad_cable,

    has_damage = p_has_damage,
    damage_category = p_damage_category,
    accidental_damage_type = p_accidental_damage_type,
    damage_notes = nullif(btrim(coalesce(p_damage_notes, '')), ''),
    damage_amount = p_damage_amount,
    damage_paid = p_damage_paid

  where id = p_id
  returning * into v_new;

  -- Audit only changed fields.
  foreach k in array array[
    'created_at',
    'operation',
    'student_email',
    'school',
    'macbook_id',
    'ipad_id',
    'signed_by',
    'macbook_charger',
    'ipad_charger',
    'macbook_cable',
    'ipad_cable',
    'has_damage',
    'damage_category',
    'accidental_damage_type',
    'damage_notes',
    'damage_amount',
    'damage_paid'
  ] loop
    if (to_jsonb(v_old) -> k)
       is distinct from
       (to_jsonb(v_new) -> k) then

      v_before := v_before ||
        jsonb_build_object(
          k,
          to_jsonb(v_old) -> k
        );

      v_after := v_after ||
        jsonb_build_object(
          k,
          to_jsonb(v_new) -> k
        );
    end if;
  end loop;

  if v_after <> '{}'::jsonb then
    perform public.audit_write(
      'device_record_updated',
      'device_record',
      p_id::text,
      v_new.student_email,
      jsonb_build_object(
        'before', v_before,
        'after', v_after
      )
    );
  end if;

  -- Never return the signature to the browser.
  v_new.signature := null;

  return v_new;
end;
$$;

revoke execute on function public.device_log_update(
  uuid, timestamptz,
  text, text, text, text, text, text,
  boolean, boolean, boolean, boolean,
  boolean, text, text, text, numeric, boolean
) from public, anon;

grant execute on function public.device_log_update(
  uuid, timestamptz,
  text, text, text, text, text, text,
  boolean, boolean, boolean, boolean,
  boolean, text, text, text, numeric, boolean
) to authenticated;

commit;