BEGIN;

-- ==========================================
-- DOCUMENTS - UNPUBLISH SUPPORT
-- ==========================================

-- Registra il ritiro della pubblicazione
ALTER TABLE public.legal_documents
ADD COLUMN IF NOT EXISTS unpublished_at timestamptz,
ADD COLUMN IF NOT EXISTS unpublished_by uuid
    REFERENCES auth.users(id)
    ON DELETE SET NULL;

-- Funzione per rimuovere la pubblicazione
CREATE OR REPLACE FUNCTION public.unpublish_legal_document(
    p_document_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    doc public.legal_documents%ROWTYPE;
BEGIN

    -- Verifica autorizzazioni
    IF NOT public.can_manage_legal_documents() THEN
        RAISE EXCEPTION 'Not authorized';
    END IF;

    -- Recupera e blocca il documento
    SELECT *
    INTO doc
    FROM public.legal_documents
    WHERE id = p_document_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Document not found';
    END IF;

    -- Consente il ritiro solo dei documenti pubblicati
    IF doc.status <> 'published' THEN
        RAISE EXCEPTION 'Document is not published';
    END IF;

    -- Rimuove la pubblicazione senza eliminare contenuti
    UPDATE public.legal_documents
    SET
        status = 'draft',
        unpublished_at = now(),
        unpublished_by = auth.uid(),
        updated_at = now(),
        updated_by = auth.uid()
    WHERE id = p_document_id;

END;
$function$;

-- Consenti l'esecuzione agli utenti autenticati.
-- La funzione verifica internamente Owner / Super Admin.
REVOKE ALL ON FUNCTION public.unpublish_legal_document(uuid)
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.unpublish_legal_document(uuid)
TO authenticated;

COMMIT;