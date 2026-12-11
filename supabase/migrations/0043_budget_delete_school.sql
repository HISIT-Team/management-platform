BEGIN;

CREATE OR REPLACE FUNCTION public.budget_delete_school(
    p_budget uuid,
    p_school_code text
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
    v_school_count integer;
    v_school_code text;
    v_lifecycle text;
    v_legacy boolean;
BEGIN

    -- 1. Verifica autorizzazioni
    IF NOT public.is_budget_admin() THEN
        RAISE EXCEPTION 'Budget administrator required'
        USING ERRCODE = '42501';
    END IF;

    -- 2. Blocca il budget durante l'operazione
    SELECT lifecycle, legacy_it
    INTO v_lifecycle, v_legacy
    FROM public.budget_catalog
    WHERE id = p_budget
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Budget non trovato';
    END IF;

    IF v_legacy OR v_lifecycle <> 'active' THEN
        RAISE EXCEPTION
            'È possibile modificare soltanto budget attivi non legacy';
    END IF;

    -- 3. Verifica che la scuola appartenga al budget
    SELECT code
    INTO v_school_code
    FROM public.budget_schools
    WHERE budget_id = p_budget
      AND code = p_school_code;

    IF NOT FOUND THEN
        RAISE EXCEPTION
            'La scuola selezionata non appartiene al budget';
    END IF;

    -- 4. Conta le scuole
    SELECT COUNT(*)
    INTO v_school_count
    FROM public.budget_schools
    WHERE budget_id = p_budget;

    -- 5. Protezione delle strutture non suddivise per scuola
    IF EXISTS (
        SELECT 1
        FROM public.managed_budget_lines
        WHERE budget_id = p_budget
    )
    OR EXISTS (
        SELECT 1
        FROM public.managed_budget_expenses
        WHERE budget_id = p_budget
    ) THEN
        RAISE EXCEPTION
            'Il budget contiene dati managed che richiedono una verifica prima dell''eliminazione';
    END IF;

    -- 6. Elimina le spese della scuola
    DELETE FROM public.it_budget_expenses
    WHERE school = v_school_code;

    -- 7. Elimina gli aggiustamenti
    DELETE FROM public.budget_adjustments
    WHERE school = v_school_code;

    -- 8. Elimina le commesse
    DELETE FROM public.budget_lines
    WHERE school = v_school_code;

    -- 9. Elimina i permessi specifici della scuola
    DELETE FROM public.budget_person_access
    WHERE budget_id = p_budget
      AND school_code = v_school_code;

    -- 10. Elimina la scuola
    DELETE FROM public.budget_schools
    WHERE budget_id = p_budget
      AND code = v_school_code;

    -- 11. Se era l'ultima scuola, elimina il budget
    IF v_school_count = 1 THEN

        UPDATE public.budget_catalog
        SET lifecycle = 'trash'
        WHERE id = p_budget;

        PERFORM public.budget_delete_permanently(p_budget);

        RETURN 'budget_deleted';

    END IF;

    RETURN 'school_deleted';

END;
$function$;

REVOKE ALL ON FUNCTION public.budget_delete_school(uuid, text)
FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.budget_delete_school(uuid, text)
TO authenticated;

COMMIT;
