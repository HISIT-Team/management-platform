CREATE OR REPLACE FUNCTION public.publish_legal_document(
    p_document_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    doc public.legal_documents%ROWTYPE;
    next_version integer;
BEGIN

    -- Controllo autorizzazioni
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

    -- Verifica presenza bozza
    IF doc.draft_title IS NULL
       OR doc.draft_content IS NULL THEN
        RAISE EXCEPTION 'No draft available';
    END IF;

    -- Calcola nuova versione
    next_version :=
        CASE
            WHEN doc.status = 'published'
                THEN doc.version + 1
            ELSE 1
        END;

    -- Archivia la versione precedente
    IF doc.status = 'published' THEN
        INSERT INTO public.legal_document_versions (
            document_id,
            version,
            title,
            content,
            created_by
        )
        VALUES (
            doc.id,
            doc.version,
            doc.title,
            doc.content,
            auth.uid()
        );
    END IF;

    -- Pubblica la nuova versione
    UPDATE public.legal_documents
    SET
        title = doc.draft_title,
        content = doc.draft_content,
        version = next_version,
        status = 'published',
        published_at = now(),
        updated_at = now(),
        updated_by = auth.uid(),
        draft_title = NULL,
        draft_content = NULL,
        draft_updated_at = NULL,
        draft_updated_by = NULL
    WHERE id = doc.id;

END;
$function$;