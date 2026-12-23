-- ==========================================
-- DOCUMENTS - SECURITY POLICIES
-- ==========================================

-- Funzione per verificare i privilegi amministrativi
CREATE OR REPLACE FUNCTION public.can_manage_legal_documents()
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
          AND role IN ('owner', 'superadmin')
    );
$$;

-- ==========================================
-- LEGAL DOCUMENTS
-- ==========================================

-- Lettura dei documenti pubblicati
CREATE POLICY "Read published legal documents"
ON public.legal_documents
FOR SELECT
TO anon, authenticated
USING (
    status = 'published'
);

-- Lettura delle bozze per amministratori
CREATE POLICY "Admins read legal documents"
ON public.legal_documents
FOR SELECT
TO authenticated
USING (
    public.can_manage_legal_documents()
);

-- Inserimento
CREATE POLICY "Admins insert legal documents"
ON public.legal_documents
FOR INSERT
TO authenticated
WITH CHECK (
    public.can_manage_legal_documents()
);

-- Modifica
CREATE POLICY "Admins update legal documents"
ON public.legal_documents
FOR UPDATE
TO authenticated
USING (
    public.can_manage_legal_documents()
)
WITH CHECK (
    public.can_manage_legal_documents()
);

-- Eliminazione
CREATE POLICY "Admins delete legal documents"
ON public.legal_documents
FOR DELETE
TO authenticated
USING (
    public.can_manage_legal_documents()
);

-- ==========================================
-- DOCUMENT VERSIONS
-- ==========================================

-- Lettura dello storico
CREATE POLICY "Admins read legal versions"
ON public.legal_document_versions
FOR SELECT
TO authenticated
USING (
    public.can_manage_legal_documents()
);

-- Inserimento delle versioni
CREATE POLICY "Admins insert legal versions"
ON public.legal_document_versions
FOR INSERT
TO authenticated
WITH CHECK (
    public.can_manage_legal_documents()
);

-- Nessuna policy UPDATE o DELETE:
-- le versioni precedenti non possono essere
-- modificate o eliminate dagli utenti.