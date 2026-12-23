BEGIN;

-- ==========================================
-- 1. REMOVE DIRECT INSERT POLICIES
-- ==========================================

DROP POLICY IF EXISTS "Admins insert legal documents"
ON public.legal_documents;

DROP POLICY IF EXISTS "Admins insert legal versions"
ON public.legal_document_versions;


-- ==========================================
-- 2. CREATE DOCUMENT FUNCTION
-- ==========================================

CREATE OR REPLACE FUNCTION public.create_legal_document(
    p_document_key text,
    p_language text,
    p_title text,
    p_content text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    new_document_id uuid;
BEGIN

    -- Authorization
    IF NOT public.can_manage_legal_documents() THEN
        RAISE EXCEPTION 'Not authorized';
    END IF;

    -- Validation
    IF p_document_key NOT IN (
        'privacy-policy',
        'cookie-policy',
        'terms-conditions',
        'legal-notice',
        'cookie-preferences',
        'forms-privacy'
    ) THEN
        RAISE EXCEPTION 'Invalid document key';
    END IF;

    IF p_language NOT IN ('it', 'en') THEN
        RAISE EXCEPTION 'Invalid language';
    END IF;

    IF trim(coalesce(p_title, '')) = '' THEN
        RAISE EXCEPTION 'Title is required';
    END IF;

    -- Create as draft only
    INSERT INTO public.legal_documents (
        document_key,
        language,
        title,
        content,
        status,
        version,
        draft_title,
        draft_content,
        draft_updated_at,
        draft_updated_by
    )
    VALUES (
        p_document_key,
        p_language,
        '',
        '',
        'draft',
        1,
        p_title,
        p_content,
        now(),
        auth.uid()
    )
    RETURNING id INTO new_document_id;

    RETURN new_document_id;

END;
$function$;


-- ==========================================
-- 3. RESTRICT RPC EXECUTION
-- ==========================================

REVOKE ALL ON FUNCTION public.can_manage_legal_documents()
FROM PUBLIC, anon;

REVOKE ALL ON FUNCTION public.create_legal_document(
    text, text, text, text
)
FROM PUBLIC, anon;

REVOKE ALL ON FUNCTION public.save_legal_document_draft(
    uuid, text, text
)
FROM PUBLIC, anon;

REVOKE ALL ON FUNCTION public.publish_legal_document(uuid)
FROM PUBLIC, anon;


GRANT EXECUTE ON FUNCTION public.can_manage_legal_documents()
TO authenticated;

GRANT EXECUTE ON FUNCTION public.create_legal_document(
    text, text, text, text
)
TO authenticated;

GRANT EXECUTE ON FUNCTION public.save_legal_document_draft(
    uuid, text, text
)
TO authenticated;

GRANT EXECUTE ON FUNCTION public.publish_legal_document(uuid)
TO authenticated;

COMMIT;