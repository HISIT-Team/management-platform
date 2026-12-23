-- ==========================================
-- HIS MANAGEMENT PLATFORM
-- DOCUMENTS - DATABASE
-- ==========================================

CREATE TABLE IF NOT EXISTS public.legal_documents (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

    document_key text NOT NULL,
    language text NOT NULL
        CHECK (language IN ('it', 'en')),

    title text NOT NULL DEFAULT '',
    content text NOT NULL DEFAULT '',

    version integer NOT NULL DEFAULT 1
        CHECK (version > 0),

    status text NOT NULL DEFAULT 'draft'
        CHECK (status IN ('draft', 'published')),

    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    published_at timestamptz,

    updated_by uuid REFERENCES auth.users(id)
        ON DELETE SET NULL,

    CONSTRAINT legal_documents_unique_language
        UNIQUE (document_key, language)
);

CREATE TABLE IF NOT EXISTS public.legal_document_versions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

    document_id uuid NOT NULL
        REFERENCES public.legal_documents(id)
        ON DELETE CASCADE,

    version integer NOT NULL,
    title text NOT NULL,
    content text NOT NULL,

    created_at timestamptz NOT NULL DEFAULT now(),

    created_by uuid REFERENCES auth.users(id)
        ON DELETE SET NULL,

    CONSTRAINT legal_document_versions_unique
        UNIQUE (document_id, version)
);

-- Index for document retrieval
CREATE INDEX IF NOT EXISTS idx_legal_documents_status
ON public.legal_documents(status);

CREATE INDEX IF NOT EXISTS idx_legal_documents_key
ON public.legal_documents(document_key);

CREATE INDEX IF NOT EXISTS idx_legal_document_versions_document
ON public.legal_document_versions(document_id);

-- Enable Row Level Security
ALTER TABLE public.legal_documents
ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.legal_document_versions
ENABLE ROW LEVEL SECURITY;