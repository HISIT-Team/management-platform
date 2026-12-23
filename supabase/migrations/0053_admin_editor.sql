-- ==========================================
-- DOCUMENTS - SECURE DRAFT MANAGEMENT
-- ==========================================

-- 1. Rimuove la policy di aggiornamento diretto
DROP POLICY IF EXISTS "Admins update legal documents"
ON public.legal_documents;

-- 2. Rimuove la policy di eliminazione diretta
DROP POLICY IF EXISTS "Admins delete legal documents"
ON public.legal_documents;

-- 3. Funzione per salvare le bozze
CREATE OR REPLACE FUNCTION public.save_legal_document_draft(
    p_document_id uuid,
    p_title text,
    p_content text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN

    -- Controllo autorizzazioni
    IF NOT public.can_manage_legal_documents() THEN
        RAISE EXCEPTION 'Not authorized';
    END IF;

    -- Controllo contenuto
    IF trim(coalesce(p_title, '')) = '' THEN
        RAISE EXCEPTION 'Title is required';
    END IF;

    -- Aggiorna esclusivamente la bozza
    UPDATE public.legal_documents
    SET
        draft_title = p_title,
        draft_content = p_content,
        draft_updated_at = now(),
        draft_updated_by = auth.uid()
    WHERE id = p_document_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Document not found';
    END IF;

END;
$function$;