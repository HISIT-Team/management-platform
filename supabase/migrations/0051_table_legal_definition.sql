ALTER TABLE public.legal_documents
ADD COLUMN IF NOT EXISTS draft_title text,
ADD COLUMN IF NOT EXISTS draft_content text,
ADD COLUMN IF NOT EXISTS draft_updated_at timestamptz,
ADD COLUMN IF NOT EXISTS draft_updated_by uuid
    REFERENCES auth.users(id)
    ON DELETE SET NULL;