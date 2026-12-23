'use client';

import React, { useEffect, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { getSupabase } from '@/lib/supabase';

type Language = 'it' | 'en';

type DocumentVersion = {
  id: string;
  version: number;
  title: string;
  content: string;
  created_at: string;
};

type LegalDocument = {
  id: string;
  title: string;
  content: string;
  version: number;
  status: string;
  published_at: string | null;
};

type Props = {
  documentKey: string;
  language: Language;
};

export default function DocumentsVersionHistory({
  documentKey,
  language,
}: Props) {
  const [versions, setVersions] = useState<DocumentVersion[]>([]);
  const [current, setCurrent] = useState<LegalDocument | null>(null);
  const [selected, setSelected] = useState<DocumentVersion | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);
      setError(null);
      setSelected(null);

      try {
        const supabase = getSupabase();

        const { data: document, error: documentError } = await supabase
          .from('legal_documents')
          .select('id, title, content, version, status, published_at')
          .eq('document_key', documentKey)
          .eq('language', language)
          .maybeSingle();

        if (documentError) throw documentError;

        if (!document) {
          if (active) {
            setCurrent(null);
            setVersions([]);
          }
          return;
        }

        const { data: history, error: historyError } = await supabase
          .from('legal_document_versions')
          .select('id, version, title, content, created_at')
          .eq('document_id', document.id)
          .order('version', { ascending: false });

        if (historyError) throw historyError;

        if (active) {
          setCurrent(document as LegalDocument);
          setVersions((history ?? []) as DocumentVersion[]);
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : 'Impossibile caricare lo storico.'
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

  function formatDate(value: string | null) {
    if (!value) return '—';

    return new Intl.DateTimeFormat(
      language === 'it' ? 'it-IT' : 'en-GB',
      {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
      }
    ).format(new Date(value));
  }

  return (
    <section className="docs-history">
      <div className="docs-history-heading">
        <div>
          <span>AMMINISTRAZIONE</span>
          <h3>Version History</h3>
        </div>
      </div>

      {loading ? (
        <p>Caricamento dello storico...</p>
      ) : error ? (
        <div className="docs-history-error" role="alert">
          {error}
        </div>
      ) : !current || current.status !== 'published' ? (
        <p className="docs-history-empty">
          Nessuna versione pubblicata disponibile.
        </p>
      ) : (
        <>
          <div className="docs-history-list">
            <button
              type="button"
              className={
                'docs-history-item' +
                (selected === null ? ' selected' : '')
              }
              onClick={() => setSelected(null)}
            >
              <strong>Versione {current.version}</strong>
              <span>Attuale</span>
              <small>{formatDate(current.published_at)}</small>
            </button>

            {versions.map((item) => (
              <button
                type="button"
                key={item.id}
                className={
                  'docs-history-item' +
                  (selected?.id === item.id ? ' selected' : '')
                }
                onClick={() => setSelected(item)}
              >
                <strong>Versione {item.version}</strong>
                <span>Archiviata</span>
                <small>{formatDate(item.created_at)}</small>
              </button>
            ))}
          </div>

          <div className="docs-history-preview">
            <h4>{selected?.title ?? current.title}</h4>

            <ReactMarkdown remarkPlugins={[remarkGfm]}>
              {selected?.content ?? current.content}
            </ReactMarkdown>
          </div>
        </>
      )}

      <style>{`
        .docs-history {
          margin-top: 24px;
          padding: 28px;
          border: 1px solid #EFE5E7;
          border-radius: 16px;
          background: white;
        }

        .docs-history-heading {
          margin-bottom: 22px;
        }

        .docs-history-heading span {
          color: #A12A38;
          font-size: 11px;
          font-weight: 800;
          letter-spacing: 1.4px;
        }

        .docs-history-heading h3 {
          margin: 6px 0 0;
          color: #241B1E;
          font-size: 22px;
        }

        .docs-history-list {
          display: flex;
          gap: 12px;
          flex-wrap: wrap;
          margin-bottom: 24px;
        }

        .docs-history-item {
          display: flex;
          flex-direction: column;
          gap: 6px;
          min-width: 150px;
          padding: 14px 18px;
          border: 1px solid #EFE5E7;
          border-radius: 12px;
          background: #FAF8F8;
          text-align: left;
          cursor: pointer;
        }

        .docs-history-item.selected {
          border-color: #A12A38;
          background: #FFF6F7;
        }

        .docs-history-item strong {
          font-size: 13px;
          color: #241B1E;
        }

        .docs-history-item span {
          font-size: 11px;
          font-weight: 700;
          color: #A12A38;
        }

        .docs-history-item small {
          font-size: 11px;
          color: #82777B;
        }

        .docs-history-preview {
          padding: 24px;
          border: 1px solid #EFE5E7;
          border-radius: 12px;
          background: white;
          color: #30272A;
          font-size: 14px;
          line-height: 1.8;
          overflow-wrap: anywhere;
        }

        .docs-history-preview h4 {
          color: #A12A38;
          font-size: 20px;
          margin: 0 0 20px;
        }

        .docs-history-preview h1,
        .docs-history-preview h2,
        .docs-history-preview h3 {
          color: #A12A38;
        }

        .docs-history-preview ul,
        .docs-history-preview ol {
          padding-left: 24px;
        }

        .docs-history-preview a {
          color: #A12A38;
        }

        .docs-history-preview table {
          width: 100%;
          border-collapse: collapse;
        }

        .docs-history-preview th,
        .docs-history-preview td {
          border: 1px solid #E8DDE0;
          padding: 10px;
          text-align: left;
        }

        .docs-history-empty {
          color: #82777B;
          font-size: 13px;
        }

        .docs-history-error {
          color: #A12A38;
          background: #FFF2F4;
          padding: 12px;
          border-radius: 10px;
        }

        @media (max-width: 600px) {
          .docs-history {
            padding: 18px;
          }

          .docs-history-item {
            flex: 1;
          }
        }
      `}</style>
    </section>
  );
}