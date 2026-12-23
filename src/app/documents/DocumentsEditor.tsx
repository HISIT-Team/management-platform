'use client';

import React, { useEffect, useState } from 'react';
import { getSupabase } from '@/lib/supabase';

type Language = 'it' | 'en';

type LegalDocument = {
  id: string;
  document_key: string;
  language: Language;
  title: string;
  content: string;
  version: number;
  status: 'draft' | 'published';
  draft_title: string | null;
  draft_content: string | null;
};

type Props = {
  documentKey: string;
  language: Language;
  onPublished?: () => void;
};

export default function DocumentsEditor({
  documentKey,
  language,
  onPublished,
}: Props) {
  const [document, setDocument] = useState<LegalDocument | null>(null);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [unpublishing, setUnpublishing] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);
      setError(null);
      setMessage(null);

      try {
        const { data, error: queryError } = await getSupabase()
          .from('legal_documents')
          .select(`
            id,
            document_key,
            language,
            title,
            content,
            version,
            status,
            draft_title,
            draft_content
          `)
          .eq('document_key', documentKey)
          .eq('language', language)
          .maybeSingle();

        if (queryError) throw queryError;

        if (!active) return;

        const doc = data as LegalDocument | null;

        setDocument(doc);
        setTitle(doc?.draft_title ?? doc?.title ?? '');
        setContent(doc?.draft_content ?? doc?.content ?? '');
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : 'Errore durante il caricamento.'
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();

    return () => {
      active = false;
    };
  }, [documentKey, language]);

  async function saveDraft() {
    if (!title.trim()) {
      setError('Inserisci il titolo del documento.');
      return;
    }

    setSaving(true);
    setError(null);
    setMessage(null);

    try {
      if (!document) {
        const { data, error: createError } = await getSupabase()
          .rpc('create_legal_document', {
            p_document_key: documentKey,
            p_language: language,
            p_title: title,
            p_content: content,
          });

        if (createError) throw createError;

        setDocument({
          id: data as string,
          document_key: documentKey,
          language,
          title: '',
          content: '',
          version: 1,
          status: 'draft',
          draft_title: title,
          draft_content: content,
        });
      } else {
        const { error: saveError } = await getSupabase()
          .rpc('save_legal_document_draft', {
            p_document_id: document.id,
            p_title: title,
            p_content: content,
          });

        if (saveError) throw saveError;

        setDocument({
          ...document,
          draft_title: title,
          draft_content: content,
        });
      }

      setMessage('Bozza salvata correttamente.');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Impossibile salvare la bozza.'
      );
    } finally {
      setSaving(false);
    }
  }

  async function publish() {
    if (!document) {
      setError('Salva prima una bozza.');
      return;
    }

    if (!window.confirm(
      'Vuoi pubblicare questa versione del documento?'
    )) {
      return;
    }

    setPublishing(true);
    setError(null);
    setMessage(null);

    try {
      const { error: publishError } = await getSupabase()
        .rpc('publish_legal_document', {
          p_document_id: document.id,
        });

      if (publishError) throw publishError;

const hasDraft =
  document.draft_title !== null &&
  document.draft_content !== null;

const wasPreviouslyPublished =
  document.status === 'published' ||
  document.title.trim() !== '';

setDocument({
  ...document,
  title: hasDraft
    ? document.draft_title!
    : document.title,
  content: hasDraft
    ? document.draft_content!
    : document.content,
  status: 'published',
  version:
    hasDraft && wasPreviouslyPublished
      ? document.version + 1
      : document.version,
  draft_title: null,
  draft_content: null,
});

      setMessage('Documento pubblicato correttamente.');

      onPublished?.();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Impossibile pubblicare il documento.'
      );
    } finally {
      setPublishing(false);
    }
  }

      async function unpublish() {
  if (!document || document.status !== 'published') {
    return;
  }

  const confirmed = window.confirm(
    'Vuoi rimuovere la pubblicazione di questo documento?\n\n' +
    'Il documento non sarà più visibile agli utenti, ' +
    'ma il contenuto e lo storico saranno conservati.'
  );

  if (!confirmed) return;

  setUnpublishing(true);
  setError(null);
  setMessage(null);

  try {
    const { error: unpublishError } = await getSupabase()
      .rpc('unpublish_legal_document', {
        p_document_id: document.id,
      });

    if (unpublishError) throw unpublishError;

    setDocument({
      ...document,
      status: 'draft',
    });

    setMessage('Pubblicazione rimossa correttamente.');

    onPublished?.();
  } catch (err) {
    setError(
      err instanceof Error
        ? err.message
        : 'Impossibile rimuovere la pubblicazione.'
    );
  } finally {
    setUnpublishing(false);
  }
}

  if (loading) {
    return <div className="docs-editor-state">Caricamento editor...</div>;
  }

  return (
    <section className="docs-editor">
      <div className="docs-editor-heading">
        <div>
          <span>AMMINISTRAZIONE</span>
          <h3>Modifica documento</h3>
        </div>

        <span className="docs-editor-badge">
          {language.toUpperCase()}
        </span>
      </div>

      <div className="docs-editor-field">
        <label htmlFor="docs-editor-title">
          Titolo
        </label>

        <input
          id="docs-editor-title"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Titolo del documento"
        />
      </div>

      <div className="docs-editor-field">
        <label htmlFor="docs-editor-content">
          Contenuto Markdown
        </label>

        <textarea
          id="docs-editor-content"
          value={content}
          onChange={(event) => setContent(event.target.value)}
          placeholder="Scrivi il contenuto del documento..."
          rows={18}
        />
      </div>

      {error && (
        <div className="docs-editor-error" role="alert">
          {error}
        </div>
      )}

      {message && (
        <div className="docs-editor-success" role="status">
          {message}
        </div>
      )}

<div className="docs-editor-actions">
  <button
    type="button"
    className="docs-editor-save"
    disabled={saving || publishing || unpublishing}
    onClick={() => void saveDraft()}
  >
    {saving ? 'Salvataggio...' : 'Salva bozza'}
  </button>

  <button
    type="button"
    className="docs-editor-publish"
    disabled={
      !document ||
      publishing ||
      saving ||
      unpublishing ||
      (
        document.status === 'published' &&
        !document.draft_title
      ) ||
      (
        document.status === 'draft' &&
        !document.draft_title &&
        !document.title
      )
    }
    onClick={() => void publish()}
  >
    {publishing ? 'Pubblicazione...' : 'Pubblica'}
  </button>

  {document?.status === 'published' && (
    <button
      type="button"
      className="docs-editor-unpublish"
      disabled={saving || publishing || unpublishing}
      onClick={() => void unpublish()}
    >
      {unpublishing
        ? 'Rimozione...'
        : 'Rimuovi pubblicazione'}
    </button>
  )}
</div>

      <style>{`
        .docs-editor {
          margin-top: 24px;
          padding: 28px;
          border: 1px solid #EFE5E7;
          border-radius: 16px;
          background: white;
        }

        .docs-editor-heading {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-bottom: 24px;
        }

        .docs-editor-heading span {
          color: #A12A38;
          font-size: 11px;
          font-weight: 800;
          letter-spacing: 1.4px;
        }

        .docs-editor-heading h3 {
          margin: 6px 0 0;
          color: #241B1E;
          font-size: 22px;
        }

        .docs-editor-badge {
          padding: 7px 11px;
          background: #F9EFF0;
          border-radius: 8px;
        }

        .docs-editor-field {
          display: flex;
          flex-direction: column;
          gap: 8px;
          margin-bottom: 20px;
        }

        .docs-editor-field label {
          font-size: 13px;
          font-weight: 700;
          color: #30272A;
        }

        .docs-editor-field input,
        .docs-editor-field textarea {
          width: 100%;
          box-sizing: border-box;
          border: 1px solid #E8DDE0;
          border-radius: 11px;
          padding: 13px 15px;
          font: inherit;
          font-size: 14px;
          color: #30272A;
          background: #FFF;
        }

        .docs-editor-field textarea {
          resize: vertical;
          line-height: 1.7;
        }

        .docs-editor-field input:focus,
        .docs-editor-field textarea:focus {
          outline: 2px solid #A12A38;
          outline-offset: 2px;
        }

        .docs-editor-actions {
          display: flex;
          gap: 12px;
          justify-content: flex-end;
        }

        .docs-editor-actions button {
          padding: 12px 20px;
          border-radius: 10px;
          font-size: 13px;
          font-weight: 700;
          cursor: pointer;
        }

        .docs-editor-save {
          border: 1px solid #A12A38;
          background: white;
          color: #A12A38;
        }

        .docs-editor-publish {
          border: 1px solid #A12A38;
          background: #A12A38;
          color: white;
        }

        .docs-editor-unpublish {
  border: 1px solid #C83C4D;
  background: #FFF2F4;
  color: #A12A38;
}

.docs-editor-unpublish:hover:not(:disabled) {
  background: #FBE4E7;
}

        .docs-editor-actions button:disabled {
          opacity: .45;
          cursor: not-allowed;
        }

        .docs-editor-error,
        .docs-editor-success {
          padding: 12px 15px;
          border-radius: 10px;
          margin-bottom: 18px;
          font-size: 13px;
        }

        .docs-editor-error {
          background: #FFF2F4;
          color: #A12A38;
        }

        .docs-editor-success {
          background: #EAF7EF;
          color: #287A52;
        }

        @media (max-width: 600px) {
          .docs-editor {
            padding: 18px;
          }

          .docs-editor-actions {
            flex-direction: column;
          }
        }
      `}</style>
    </section>
  );
}