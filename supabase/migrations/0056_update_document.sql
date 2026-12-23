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
    has_draft boolean;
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

    -- Verifica presenza di una bozza completa
    has_draft :=
        doc.draft_title IS NOT NULL
        AND doc.draft_content IS NOT NULL;

    -- Documento mai pubblicato: richiede una bozza
    IF doc.published_at IS NULL AND NOT has_draft THEN
        RAISE EXCEPTION 'No draft available';
    END IF;

    -- Documento già pubblicato: senza bozza non serve ripubblicare
    IF doc.status = 'published' AND NOT has_draft THEN
        RAISE EXCEPTION 'No changes to publish';
    END IF;

    -- Ripubblicazione senza modifiche
    IF doc.status = 'draft'
       AND doc.published_at IS NOT NULL
       AND NOT has_draft THEN

        UPDATE public.legal_documents
        SET
            status = 'published',
            published_at = now(),
            unpublished_at = NULL,
            unpublished_by = NULL,
            updated_at = now(),
            updated_by = auth.uid()
        WHERE id = doc.id;

        RETURN;
    END IF;

    -- Nuova versione se esiste una pubblicazione precedente
    next_version :=
        CASE
            WHEN doc.published_at IS NOT NULL
                THEN doc.version + 1
            ELSE 1
        END;

    -- Archivia la versione precedente
    IF doc.published_at IS NOT NULL THEN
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
        unpublished_at = NULL,
        unpublished_by = NULL,
        updated_at = now(),
        updated_by = auth.uid(),
        draft_title = NULL,
        draft_content = NULL,
        draft_updated_at = NULL,
        draft_updated_by = NULL
    WHERE id = doc.id;

END;
$function$;