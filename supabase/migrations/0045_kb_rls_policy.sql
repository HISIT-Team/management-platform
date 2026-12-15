-- Funzione per verificare i ruoli autorizzati
CREATE OR REPLACE FUNCTION public.kb_has_access()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE id = (SELECT auth.uid())
          AND role IN ('owner', 'superadmin', 'admin', 'it')
    );
$$;

-- Consenti l'esecuzione agli utenti autenticati
REVOKE ALL ON FUNCTION public.kb_has_access() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.kb_has_access() TO authenticated;

-- Lettura delle guide
CREATE POLICY "kb_guides_select"
ON public.knowledge_base_guides
FOR SELECT
TO authenticated
USING (
    (SELECT public.kb_has_access())
);

-- Inserimento delle guide
CREATE POLICY "kb_guides_insert"
ON public.knowledge_base_guides
FOR INSERT
TO authenticated
WITH CHECK (
    (SELECT public.kb_has_access())
    AND created_by = (SELECT auth.uid())
);

-- Modifica delle guide
CREATE POLICY "kb_guides_update"
ON public.knowledge_base_guides
FOR UPDATE
TO authenticated
USING (
    (SELECT public.kb_has_access())
)
WITH CHECK (
    (SELECT public.kb_has_access())
);

-- Eliminazione delle guide
CREATE POLICY "kb_guides_delete"
ON public.knowledge_base_guides
FOR DELETE
TO authenticated
USING (
    (SELECT public.kb_has_access())
);