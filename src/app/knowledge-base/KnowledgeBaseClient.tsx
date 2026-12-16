'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';

import AuthGuard from '@/components/AuthGuard';
import Topbar from '@/components/Topbar';
import Icon from '@/components/Icon';
import KnowledgeBaseImport from '@/components/KnowledgeBaseImport';

import { useEffect } from 'react';
import {
  getKnowledgeGuides,
  deleteKnowledgeGuide,
  type KnowledgeGuide,
} from '@/lib/knowledgeBase';

type Category = {
  id: string;
  name: string;
  description: string;
  icon: 'shield' | 'it' | 'box' | 'file' | 'wallet' | 'house';
};

const CATEGORIES: Category[] = [
  {
    id: 'accounts',
    name: 'Account & Security',
    description: 'Account, accessi e sicurezza',
    icon: 'shield',
  },
  {
    id: 'devices',
    name: 'Devices & Apple',
    description: 'MacBook, iPad e dispositivi',
    icon: 'box',
  },
  {
    id: 'microsoft',
    name: 'Microsoft 365',
    description: 'OneDrive e strumenti Microsoft',
    icon: 'file',
  },
  {
    id: 'infrastructure',
    name: 'IT Infrastructure',
    description: 'Server, endpoint e sistemi',
    icon: 'it',
  },
  {
    id: 'management',
    name: 'Asset Management',
    description: 'Inventario e gestione asset',
    icon: 'box',
  },
  {
    id: 'procurement',
    name: 'Procurement',
    description: 'Ordini, acquisti e fornitori',
    icon: 'wallet',
  },
  {
    id: 'boarding',
    name: 'Boarding & Facilities',
    description: 'Impianti e procedure Boarding',
    icon: 'house',
  },
  {
    id: 'platform',
    name: 'Management Platform',
    description: 'Guide della piattaforma',
    icon: 'it',
  },
];

// Catalogo iniziale dimostrativo.
// Le guide reali saranno importate da SharePoint.

function Inner() {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [language, setLanguage] = useState('all');

const [guides, setGuides] = useState<KnowledgeGuide[]>([]);
const [showImport, setShowImport] = useState(false);
const [deletingId, setDeletingId] = useState<string | null>(null);
const [deleteError, setDeleteError] = useState<string | null>(null);
const [loading, setLoading] = useState(true);
const [loadError, setLoadError] = useState<string | null>(null);

useEffect(() => {
  let active = true;

  async function loadGuides() {
    try {
      const data = await getKnowledgeGuides();

      if (active) {
        setGuides(data);
      }
    } catch (error) {
      if (active) {
        setLoadError(
          error instanceof Error
            ? error.message
            : 'Errore durante il caricamento delle guide.'
        );
      }
    } finally {
      if (active) {
        setLoading(false);
      }
    }
  }

  void loadGuides();

  return () => {
    active = false;
  };
}, []);

async function handleDelete(guide: KnowledgeGuide) {
  if (deletingId) return;

  const confirmed = window.confirm(
    `Vuoi eliminare definitivamente la guida "${guide.title}"?\n\n` +
    'Il documento e tutte le immagini associate verranno eliminati.'
  );

  if (!confirmed) return;

  setDeletingId(guide.id);
  setDeleteError(null);

  try {
    await deleteKnowledgeGuide(guide);

    setGuides((current) =>
      current.filter((item) => item.id !== guide.id)
    );
  } catch (error) {
    setDeleteError(
      error instanceof Error
        ? error.message
        : 'Errore durante l’eliminazione della guida.'
    );
  } finally {
    setDeletingId(null);
  }
}

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();

    return guides.filter((guide) => {
      const matchesQuery =
        !q ||
        guide.title.toLowerCase().includes(q) ||
        guide.description.toLowerCase().includes(q);

      const matchesCategory =
        category === 'all' || guide.category === category;

      const matchesLanguage =
        language === 'all' || guide.language === language;

      return matchesQuery && matchesCategory && matchesLanguage;
    });
  }, [query, category, language, guides]);

  return (
    <>
      <Topbar label="Home" href="/" variant="back" />

      <main className="kb-page">
        <div className="shell">

          <header className="kb-hero">
            <div className="kb-hero-label">
              H-FARM INTERNATIONAL SCHOOL
            </div>

            <h1>
              Knowledge <em>Base</em>
            </h1>

            <p>
              Guide, procedure e documentazione tecnica.
              Tutto ciò che serve, in un unico posto.
            </p>

            <div className="kb-search">
              <Icon name="search" size={21} />

              <input
                type="search"
                placeholder="Cerca guide, procedure, dispositivi..."
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                aria-label="Cerca nella Knowledge Base"
              />

              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Cancella ricerca"
                >
                  ×
                </button>
              )}
            </div>
          </header>

          <section className="kb-section">
            <div className="kb-section-heading">
              <div>
                <span className="kb-eyebrow">ESPLORA</span>
                <h2>Categorie</h2>
              </div>
            </div>

            <div className="kb-categories">
              {CATEGORIES.map((item) => (
                <button
                  type="button"
                  key={item.id}
                  className={
                    'kb-category' +
                    (category === item.id ? ' selected' : '')
                  }
                  onClick={() =>
                    setCategory(
                      category === item.id ? 'all' : item.id
                    )
                  }
                >
                  <span className="kb-category-icon">
                    <Icon name={item.icon} size={23} />
                  </span>

                  <strong>{item.name}</strong>
                  <small>{item.description}</small>
                </button>
              ))}
            </div>
          </section>

          <section className="kb-section">
            <div className="kb-section-heading">
  <div>
    <span className="kb-eyebrow">DOCUMENTAZIONE</span>
    <h2>Tutte le guide</h2>
  </div>

  <div className="kb-toolbar">
    <div className="kb-filters">
      <select
        value={language}
        onChange={(event) =>
          setLanguage(event.target.value)
        }
        aria-label="Filtra per lingua"
      >
        <option value="all">Tutte le lingue</option>
        <option value="IT">Italiano</option>
        <option value="EN">English</option>
      </select>

      {category !== 'all' && (
        <button
          type="button"
          onClick={() => setCategory('all')}
        >
          Rimuovi filtro
        </button>
      )}
    </div>

    <button
      type="button"
      className="kb-import-trigger"
      onClick={() => setShowImport((current) => !current)}
    >
      {showImport ? 'Chiudi importazione' : '+ Importa guida'}
    </button>
  </div>
            </div>

            {showImport && (
                <KnowledgeBaseImport
                    onImported={(guide) => {
                    setGuides((current) =>
                        [...current, guide].sort((a, b) =>
                        a.title.localeCompare(b.title)
                        )
                    );

                    setShowImport(false);
                    setLoadError(null);
                    }}
                    onCancel={() => setShowImport(false)}
                />
                )}

                {deleteError && (
  <div className="kb-delete-error" role="alert">
    {deleteError}
  </div>
)}

            {loading ? (
                <div className="kb-empty">
                    <p>Caricamento delle guide...</p>
                </div>
                ) : loadError ? (
                <div className="kb-empty" role="alert">
                    <h3>Impossibile caricare le guide</h3>
                    <p>{loadError}</p>
                </div>
            ) : filtered.length > 0 ? (
              <div className="kb-guides">
                {filtered.map((guide) => (
  <div className="kb-guide" key={guide.id}>
    <Link
      href={`/knowledge-base/view?id=${encodeURIComponent(guide.id)}`}
      className="kb-guide-link"
    >
      <div className="kb-guide-icon">
        <Icon name="file" size={22} />
      </div>

      <div className="kb-guide-info">
        <strong>{guide.title}</strong>
        <p>{guide.description}</p>
      </div>

      <span className="kb-language">
        {guide.language}
      </span>
    </Link>

    <button
      type="button"
      className="kb-guide-delete"
      disabled={deletingId !== null}
      onClick={() => void handleDelete(guide)}
      aria-label={`Elimina ${guide.title}`}
      title="Elimina guida"
    >
      {deletingId === guide.id ? 'Eliminazione...' : 'Elimina'}
    </button>
  </div>
))}

              </div>
            ) : (
              <div className="kb-empty">
                <div className="kb-empty-icon">
                  <Icon name="book" size={32} />
                </div>

                <h3>
                  {guides.length === 0
                    ? 'La Knowledge Base è pronta'
                    : 'Nessuna guida trovata'}
                </h3>

                <p>
                  {guides.length === 0
                    ? 'Le guide saranno disponibili dopo l’importazione dei contenuti.'
                    : 'Prova a modificare la ricerca o i filtri.'}
                </p>
              </div>
            )}
          </section>

        </div>
      </main>

      <style>{`
       .kb-page {
  min-height: 100%;
  width: 100%;
  min-width: 0;
  box-sizing: border-box;
  padding: 24px 28px 60px;
  background: #FAF8F8;
}

.kb-page > .shell {
  width: 100%;
  max-width: 1440px;
  min-width: 0;
  margin: 0 auto;
  padding: 0;
  box-sizing: border-box;
}

        .kb-hero {
  background: linear-gradient(
    125deg,
    #8B1A2B 0%,
    #651322 100%
  );
  border-radius: 18px;
  padding: 32px 36px;
  color: white;
  margin-bottom: 32px;
}

        .kb-hero-label {
          font-size: 11px;
          font-weight: 700;
          letter-spacing: 2px;
          opacity: .75;
          margin-bottom: 12px;
        }

        .kb-hero h1 {
  font-size: clamp(28px, 3vw, 38px);
  font-weight: 750;
  margin: 0 0 8px;
  letter-spacing: -1px;
}

        .kb-hero h1 em {
          font-style: normal;
          color: #F0C8CF;
        }

.kb-hero p {
  font-size: 14px;
  line-height: 1.6;
  opacity: .9;
  max-width: 560px;
  margin-bottom: 20px;
}

        .kb-search {
          display: flex;
          align-items: center;
          gap: 12px;
          max-width: 650px;
          background: white;
          color: #8B1A2B;
          padding: 6px 16px;
          border-radius: 13px;
          box-shadow: 0 10px 30px rgba(0,0,0,.12);
        }

        .kb-search input {
          flex: 1;
          min-width: 0;
          border: none;
          outline: none;
          background: transparent;
          padding: 12px 0;
          color: #251B1E;
          font-size: 14px;
        }

        .kb-search button {
          border: none;
          background: transparent;
          cursor: pointer;
          color: #8B1A2B;
          font-size: 22px;
        }

        .kb-section {
          margin-bottom: 42px;
        }

        .kb-section-heading {
          display: flex;
          justify-content: space-between;
          align-items: end;
          gap: 16px;
          margin-bottom: 20px;
        }

        .kb-eyebrow {
          color: #8B1A2B;
          font-size: 11px;
          font-weight: 800;
          letter-spacing: 1.5px;
        }

        .kb-section h2 {
          margin: 5px 0 0;
          font-size: 25px;
          color: #241B1E;
        }

        .kb-categories {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 15px;
        }

        .kb-category {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  text-align: left;
  gap: 8px;
  padding: 18px;
  min-height: 130px;
  background: white;
  border: 1px solid #EFE5E7;
  border-radius: 14px;
  cursor: pointer;
  transition: all .2s ease;
}

        .kb-category:hover,
        .kb-category.selected {
          border-color: #8B1A2B;
          box-shadow: 0 8px 25px rgba(139,26,43,.08);
          transform: translateY(-2px);
        }

        .kb-category-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 38px;
  height: 38px;
  border-radius: 10px;
  background: #F9EFF0;
  color: #8B1A2B;
}

        .kb-category strong {
          font-size: 14px;
          color: #241B1E;
        }

        .kb-category small {
          font-size: 12px;
          color: #82777B;
          line-height: 1.4;
        }

        .kb-import-trigger {
            padding: 11px 18px;
            border: none;
            border-radius: 11px;
            background: #8B1A2B;
            color: white;
            font-size: 13px;
            font-weight: 700;
            cursor: pointer;
            transition: background .2s ease;
            }

            .kb-import-trigger:hover {
            background: #651322;
            }

            .kb-import-trigger:focus-visible {
            outline: 3px solid #D99AA6;
            outline-offset: 3px;
        }


        .kb-filters {
          display: flex;
          align-items: center;
          gap: 10px;
        }

        .kb-filters select,
        .kb-filters button {
          padding: 10px 14px;
          border: 1px solid #E8DDE0;
          border-radius: 10px;
          background: white;
          color: #55484D;
          font-size: 13px;
          cursor: pointer;
        }

        .kb-guides {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 14px;
        }

        .kb-guide {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px;
  border: 1px solid #EFE5E7;
  border-radius: 15px;
  background: white;
  transition: all .2s ease;
  min-width: 0;
}

.kb-guide-link {
  display: flex;
  align-items: center;
  gap: 14px;
  flex: 1;
  min-width: 0;
  text-decoration: none;
  color: inherit;
}

.kb-guide-info {
  flex: 1;
  min-width: 0;
}

.kb-guide-info strong,
.kb-guide-info p {
  overflow-wrap: anywhere;
}

.kb-guide-delete {
  flex-shrink: 0;
  padding: 8px 12px;
  border: 1px solid #E8DDE0;
  border-radius: 9px;
  background: #FFF5F5;
  color: #A11D32;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
}

.kb-guide-delete:hover:not(:disabled) {
  background: #FBE4E7;
  border-color: #A11D32;
}

.kb-guide-delete:disabled {
  opacity: .5;
  cursor: not-allowed;
}

.kb-delete-error {
  padding: 14px 18px;
  margin-bottom: 18px;
  border: 1px solid #F0B7C0;
  border-radius: 12px;
  background: #FFF2F4;
  color: #A11D32;
  font-size: 13px;
}

@media (max-width: 600px) {
  .kb-guide {
    flex-wrap: wrap;
  }

  .kb-guide-delete {
    margin-left: auto;
  }
}


        .kb-guide:hover {
          border-color: #8B1A2B;
          transform: translateY(-2px);
        }

        .kb-guide-icon,
        .kb-empty-icon {
          display: flex;
          align-items: center;
          justify-content: center;
          width: 46px;
          height: 46px;
          flex-shrink: 0;
          border-radius: 12px;
          background: #F9EFF0;
          color: #8B1A2B;
        }

        .kb-guide strong {
          font-size: 14px;
        }

        .kb-guide p {
          font-size: 12px;
          color: #82777B;
          margin: 5px 0 0;
        }

        .kb-language {
          margin-left: auto;
          font-size: 11px;
          font-weight: 700;
          color: #8B1A2B;
        }

        .kb-toolbar {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 12px;
  flex-wrap: wrap;
}

        .kb-empty {
          display: flex;
          flex-direction: column;
          align-items: center;
          text-align: center;
          padding: 60px 20px;
          border: 1px dashed #E2D2D6;
          border-radius: 18px;
          background: white;
        }

        .kb-empty h3 {
          margin: 18px 0 5px;
          font-size: 18px;
        }

        .kb-empty p {
          max-width: 380px;
          font-size: 13px;
          color: #82777B;
          line-height: 1.6;
        }

        @media (max-width: 900px) {
          .kb-categories {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }

        @media (max-width: 600px) {
  .kb-page {
    padding: 16px 14px 40px;
  }

  .kb-hero {
    padding: 26px 22px;
    border-radius: 16px;
  }

  .kb-categories,
  .kb-guides {
    grid-template-columns: 1fr;
  }

  .kb-section-heading {
    align-items: flex-start;
    flex-direction: column;
  }

  .kb-toolbar {
    width: 100%;
    justify-content: flex-start;
  }

  .kb-search {
    width: 100%;
  }
}
      `}</style>
    </>
  );
}

export default function KnowledgeBaseClient() {
  return (
    <AuthGuard
      roles={['owner', 'superadmin', 'admin', 'it']}
    >
      <Inner />
    </AuthGuard>
  );
}