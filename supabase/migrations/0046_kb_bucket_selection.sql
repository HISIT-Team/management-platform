-- Lettura dei documenti
CREATE POLICY "kb_storage_select"
ON storage.objects
FOR SELECT
TO authenticated
USING (
    bucket_id = 'knowledge-base'
    AND (SELECT public.kb_has_access())
);

-- Caricamento dei documenti
CREATE POLICY "kb_storage_insert"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
    bucket_id = 'knowledge-base'
    AND (SELECT public.kb_has_access())
);

-- Aggiornamento dei documenti
CREATE POLICY "kb_storage_update"
ON storage.objects
FOR UPDATE
TO authenticated
USING (
    bucket_id = 'knowledge-base'
    AND (SELECT public.kb_has_access())
)
WITH CHECK (
    bucket_id = 'knowledge-base'
    AND (SELECT public.kb_has_access())
);

-- Eliminazione dei documenti
CREATE POLICY "kb_storage_delete"
ON storage.objects
FOR DELETE
TO authenticated
USING (
    bucket_id = 'knowledge-base'
    AND (SELECT public.kb_has_access())
);