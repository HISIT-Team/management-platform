CREATE TABLE IF NOT EXISTS public.knowledge_base_guides (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

    title text NOT NULL,
    description text NOT NULL DEFAULT '',

    category text NOT NULL CHECK (
        category IN (
            'accounts',
            'devices',
            'microsoft',
            'infrastructure',
            'management',
            'procurement',
            'boarding',
            'platform'
        )
    ),

    language text NOT NULL DEFAULT 'IT'
        CHECK (language IN ('IT', 'EN')),

    file_path text NOT NULL,

    file_type text NOT NULL
        CHECK (file_type IN ('md', 'pdf')),

    created_by uuid REFERENCES auth.users(id),

    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.knowledge_base_guides
ENABLE ROW LEVEL SECURITY;
