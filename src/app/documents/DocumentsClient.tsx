'use client';

import React, { useEffect, useState } from 'react';

import AuthGuard, { RoleOnly } from '@/components/AuthGuard';
import Topbar from '@/components/Topbar';
import Icon from '@/components/Icon';
import { getSupabase } from '@/lib/supabase';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import DocumentsEditor from './DocumentsEditor';
import DocumentsVersionHistory from './DocumentsVersionHistory';

type Language = 'it' | 'en';

type LegalDocument = {
  id: string;
  document_key: string;
  language: Language;
  title: string;
  content: string;
  version: number;
  status: string;
  published_at: string | null;
};

type DocumentDefinition = {
  key: string;
  title: string;
  description: string;
  icon: React.ComponentProps<typeof Icon>['name'];
};

const DOCUMENTS: DocumentDefinition[] = [
  {
    key: 'privacy-policy',
    title: 'Privacy Policy',
    description: 'Informativa sul trattamento dei dati personali.',
    icon: 'shield',
  },
  {
    key: 'cookie-policy',
    title: 'Cookie Policy',
    description: 'Informazioni sui cookie e sugli strumenti di tracciamento.',
    icon: 'file',
  },
  {
    key: 'terms-conditions',
    title: 'Terms & Conditions',
    description: 'Condizioni di accesso e utilizzo della piattaforma.',
    icon: 'file',
  },
  {
    key: 'legal-notice',
    title: 'Legal Notice',
    description: 'Informazioni legali e identificazione del gestore.',
    icon: 'briefcase',
  },
  {
    key: 'cookie-preferences',
    title: 'Cookie Preferences',
    description: 'Informazioni sulla gestione delle preferenze cookie.',
    icon: 'sliders',
  },
  {
    key: 'forms-privacy',
    title: 'Forms Privacy Notice',
    description: 'Informativa sul trattamento dei dati raccolti tramite moduli.',
    icon: 'file',
  },
];

function formatDate(value: string | null, language: Language) {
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

function Inner() {
  const [language, setLanguage] = useState<Language>('it');
  const [documents, setDocuments] = useState<LegalDocument[]>([]);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function loadDocuments() {
      setLoading(true);
      setError(null);

      try {
        const { data, error: queryError } = await getSupabase()
          .from('legal_documents')
          .select(
            'id, document_key, language, title, content, version, status, published_at'
          )
          .eq('status', 'published');

        if (queryError) throw queryError;

        if (active) {
          setDocuments((data ?? []) as LegalDocument[]);
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : 'Impossibile caricare i documenti.'
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadDocuments();

    return () => {
      active = false;
    };
  }, []);

  const selectedDefinition = DOCUMENTS.find(
    (item) => item.key === selectedKey
  );

  const selectedDocument = documents.find(
    (item) =>
      item.document_key === selectedKey &&
      item.language === language
  );

  return (
    <>
      <Topbar label="Home" href="/" variant="back" />

      <main className="docs-page">
        <div className="docs-shell">

          <header className="docs-hero">
            <span className="docs-eyebrow">
              H-FARM INTERNATIONAL SCHOOL
            </span>

            <h1>
              Legal <em>Documents</em>
            </h1>

            <p>
              Informative, condizioni di utilizzo e documentazione
              legale della HIS Management Platform.
            </p>
          </header>

          <div className="docs-toolbar">
            <div>
              <span className="docs-section-label">
                DOCUMENTAZIONE
              </span>
              <h2>Documenti legali</h2>
            </div>

            <div className="docs-language">
              <button
                type="button"
                className={language === 'it' ? 'active' : ''}
                onClick={() => setLanguage('it')}
              >
                Italiano
              </button>

              <button
                type="button"
                className={language === 'en' ? 'active' : ''}
                onClick={() => setLanguage('en')}
              >
                English
              </button>
            </div>
          </div>

          {error && (
            <div className="docs-error" role="alert">
              {error}
            </div>
          )}

          <div className="docs-grid">
            {DOCUMENTS.map((item) => {
              const document = documents.find(
                (doc) =>
                  doc.document_key === item.key &&
                  doc.language === language
              );

              return (
                <button
                  type="button"
                  key={item.key}
                  className={
                    'docs-card' +
                    (selectedKey === item.key ? ' selected' : '')
                  }
                  onClick={() => setSelectedKey(item.key)}
                >
                  <span className="docs-card-icon">
                    <Icon name={item.icon} size={24} />
                  </span>

                  <strong>{item.title}</strong>
                  <p>{item.description}</p>

                  <span
                    className={
                      'docs-status' +
                      (document ? ' published' : '')
                    }
                  >
                    {loading
                      ? 'Caricamento...'
                      : document
                        ? `Versione ${document.version}`
                        : 'Non ancora pubblicato'}
                  </span>
                </button>
              );
            })}
          </div>

          {selectedDefinition && (
            <section className="docs-viewer">
              <div className="docs-viewer-header">
                <div>
                  <span className="docs-section-label">
                    DOCUMENTO
                  </span>

                  <h2>
                    {selectedDocument?.title ||
                      selectedDefinition.title}
                  </h2>

                  {selectedDocument && (
                    <p>
                      Versione {selectedDocument.version}
                      {' · '}
                      Aggiornato il{' '}
                      {formatDate(
                        selectedDocument.published_at,
                        language
                      )}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  className="docs-close"
                  onClick={() => setSelectedKey(null)}
                >
                  Chiudi
                </button>
              </div>

             {selectedDocument ? (
                <div className="docs-content">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>
                    {selectedDocument.content}
                    </ReactMarkdown>
                </div>
                ) : (
                <div className="docs-empty">
                  Questo documento non è ancora disponibile
                  nella lingua selezionata.
                </div>
              )}
            </section>
           )}

          {selectedKey && (
  <RoleOnly roles={['owner', 'superadmin']}>
    <DocumentsEditor
      key={`${selectedKey}-${language}`}
      documentKey={selectedKey}
      language={language}
      onPublished={() => {
        window.location.reload();
      }}
    />

    <DocumentsVersionHistory
      key={`history-${selectedKey}-${language}`}
      documentKey={selectedKey}
      language={language}
    />
  </RoleOnly>
)}

        </div>
      </main>

      <style>{`
        .docs-page {
          min-height: 100%;
          padding: 24px 28px 60px;
          background: #FAF8F8;
        }

        .docs-shell {
          width: 100%;
          max-width: 1440px;
          margin: 0 auto;
        }

        .docs-hero {
          background: #390D18;
          border-radius: 18px;
          padding: 32px 36px;
          color: white;
          margin-bottom: 32px;
        }

        .docs-eyebrow {
          display: block;
          color: #F0C8CF;
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 1.8px;
          margin-bottom: 12px;
        }

        .docs-hero h1 {
          margin: 0 0 12px;
          font-size: clamp(28px, 3vw, 38px);
          letter-spacing: -1px;
        }

        .docs-hero h1 em {
          color: #F0C8CF;
          font-style: normal;
        }

        .docs-hero p {
          max-width: 600px;
          color: #F1E5E8;
          font-size: 14px;
          line-height: 1.7;
        }

        .docs-toolbar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 20px;
          margin-bottom: 22px;
        }

        .docs-section-label {
          font-size: 11px;
          font-weight: 800;
          letter-spacing: 1.5px;
          color: #A12A38;
        }

        .docs-toolbar h2 {
          margin: 5px 0 0;
          color: #241B1E;
          font-size: 25px;
        }

        .docs-language {
          display: flex;
          gap: 5px;
          padding: 5px;
          border: 1px solid #EFE5E7;
          border-radius: 12px;
          background: white;
        }

        .docs-language button {
          border: none;
          border-radius: 8px;
          background: transparent;
          padding: 9px 15px;
          color: #665A5E;
          font-size: 13px;
          font-weight: 700;
          cursor: pointer;
        }

        .docs-language button.active {
          background: #A12A38;
          color: white;
        }

        .docs-grid {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 16px;
        }

        .docs-card {
          display: flex;
          flex-direction: column;
          align-items: flex-start;
          text-align: left;
          min-height: 215px;
          padding: 22px;
          border: 1px solid #EFE5E7;
          border-radius: 15px;
          background: white;
          cursor: pointer;
          transition: all .2s ease;
        }

        .docs-card:hover,
        .docs-card.selected {
          border-color: #A12A38;
          box-shadow: 0 10px 28px rgba(161,42,56,.09);
          transform: translateY(-2px);
        }

        .docs-card-icon {
          display: flex;
          align-items: center;
          justify-content: center;
          width: 45px;
          height: 45px;
          border-radius: 12px;
          background: #F9EFF0;
          color: #A12A38;
          margin-bottom: 15px;
        }

        .docs-card strong {
          font-size: 15px;
          color: #241B1E;
        }

        .docs-card p {
          font-size: 12px;
          line-height: 1.6;
          color: #82777B;
          margin: 8px 0 16px;
        }

        .docs-status {
          margin-top: auto;
          font-size: 11px;
          font-weight: 700;
          color: #9A8F93;
        }

        .docs-status.published {
          color: #287A52;
        }

        .docs-viewer {
          margin-top: 30px;
          padding: 28px;
          border: 1px solid #EFE5E7;
          border-radius: 16px;
          background: white;
        }

        .docs-viewer-header {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 20px;
          padding-bottom: 20px;
          margin-bottom: 24px;
          border-bottom: 1px solid #EFE5E7;
        }

        .docs-viewer-header h2 {
          margin: 8px 0;
          font-size: 25px;
          color: #241B1E;
        }

        .docs-viewer-header p {
          margin: 0;
          color: #82777B;
          font-size: 12px;
        }

        .docs-close {
          border: 1px solid #E8DDE0;
          border-radius: 9px;
          background: white;
          padding: 9px 14px;
          color: #A12A38;
          font-weight: 700;
          cursor: pointer;
        }

.docs-content {
  overflow-wrap: anywhere;
  color: #30272A;
  font-size: 14px;
  line-height: 1.8;
}

.docs-content h1,
.docs-content h2,
.docs-content h3 {
  color: #A12A38;
  line-height: 1.35;
  margin: 24px 0 12px;
}

.docs-content h1 {
  font-size: 27px;
}

.docs-content h2 {
  font-size: 21px;
}

.docs-content h3 {
  font-size: 17px;
}

.docs-content p {
  margin: 0 0 16px;
}

.docs-content ul,
.docs-content ol {
  padding-left: 24px;
  margin-bottom: 18px;
}

.docs-content li {
  margin-bottom: 7px;
}

.docs-content a {
  color: #A12A38;
  text-decoration: underline;
}

.docs-content strong {
  font-weight: 750;
}

.docs-content blockquote {
  border-left: 3px solid #A12A38;
  padding: 10px 18px;
  margin: 20px 0;
  background: #FAF5F6;
  color: #55484D;
}

.docs-content table {
  width: 100%;
  border-collapse: collapse;
  margin: 20px 0;
}

.docs-content th,
.docs-content td {
  border: 1px solid #E8DDE0;
  padding: 10px 12px;
  text-align: left;
}

.docs-content th {
  background: #F9EFF0;
  color: #A12A38;
}

        .docs-empty {
          padding: 35px;
          text-align: center;
          color: #82777B;
          background: #FAF8F8;
          border-radius: 12px;
        }

        .docs-error {
          padding: 14px 18px;
          margin-bottom: 20px;
          border-radius: 12px;
          background: #FFF2F4;
          border: 1px solid #F0B7C0;
          color: #A12A38;
        }

        @media (max-width: 1000px) {
          .docs-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }

        @media (max-width: 600px) {
          .docs-page {
            padding: 16px 14px 40px;
          }

          .docs-hero {
            padding: 26px 22px;
          }

          .docs-toolbar {
            align-items: flex-start;
            flex-direction: column;
          }

          .docs-grid {
            grid-template-columns: 1fr;
          }

          .docs-viewer {
            padding: 20px;
          }
        }
      `}</style>
    </>
  );
}

export default function DocumentsClient() {
  return (
    <AuthGuard
      roles={[
        'owner',
        'superadmin',
        'controller',
        'admin',
        'it',
        'hr',
        'parent',
        'teachers.hvi',
        'teachers.hro',
      ]}
    >
      <Inner />
    </AuthGuard>
  );
}