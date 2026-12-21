CREATE OR REPLACE FUNCTION public.hr_onboarding_task()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    t uuid;
BEGIN

    -- Task principale
    INSERT INTO public.hr_tasks (
        workflow,
        employee_name,
        due_date,
        onboarding_id
    )
    VALUES (
        'onboarding',
        NEW.first_name || ' ' || NEW.last_name,
        NEW.start_date,
        NEW.id
    )
    RETURNING id INTO t;

    -- Account Entra ID e licenze
    INSERT INTO public.hr_subtasks (task_id, title)
    VALUES (t, 'Check account in Entra ID e licenze');

    -- Laptop
    IF COALESCE(NEW.details->>'computer', 'No') <> 'No' THEN
        INSERT INTO public.hr_subtasks (task_id, title)
        VALUES (t, 'Prepare laptop');
    END IF;

    -- iPad
    IF COALESCE(NEW.details->>'ipad', 'No') <> 'No' THEN
        INSERT INTO public.hr_subtasks (task_id, title)
        VALUES (t, 'Prepare iPad');
    END IF;

    -- Telefono aziendale
    IF COALESCE(NEW.details->>'company_phone', 'No') = 'Yes' THEN
        INSERT INTO public.hr_subtasks (task_id, title)
        VALUES (t, 'Prepare company phone');
    END IF;

    -- SIM aziendale
    IF COALESCE(NEW.details->>'company_sim', 'No') = 'Yes' THEN
        INSERT INTO public.hr_subtasks (task_id, title)
        VALUES (t, 'Prepare company SIM');
    END IF;

    -- Badge: foto dichiarata disponibile
    IF COALESCE(NEW.details->>'badge_photo_available', 'No') = 'Yes' THEN
        INSERT INTO public.hr_subtasks (task_id, title)
        VALUES (t, 'Prepare employee badge');
    END IF;

    RETURN NEW;

END;
$function$;