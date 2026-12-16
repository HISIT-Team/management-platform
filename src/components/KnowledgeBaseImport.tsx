'use client';

import React, { useState } from 'react';
import {
  importKnowledgeGuide,
  type KnowledgeGuide,
} from '@/lib/knowledgeBase';

type Props = {
  onImported: (guide: KnowledgeGuide) => void;
  onCancel: () => void;
};

const CATEGORIES = [
  { id: 'accounts', name: 'Account & Security' },
  { id: 'devices', name: 'Devices & Apple' },
  { id: 'microsoft', name: 'Microsoft 365' },
  { id: 'infrastructure', name: 'IT Infrastructure' },
  { id: 'management', name: 'Asset Management' },
  { id: 'procurement', name: 'Procurement' },
  { id: 'boarding', name: 'Boarding & Facilities' },
  { id: 'platform', name: 'Management Platform' },
];

export default function KnowledgeBaseImport({
  onImported,
  onCancel,
}: Props) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('accounts');
  const [language, setLanguage] = useState<'IT' | 'EN'>('IT');
  const [files, setFiles] = useState<File[]>([]);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();

    if (saving) return;

    if (!title.trim()) {
      setError('Inserisci il titolo della guida.');
      return;
    }

    if (files.length === 0) {
  setError('Seleziona almeno un documento.');
  return;
}

const documents = files.filter((selectedFile) =>
  /\.(md|pdf)$/i.test(selectedFile.name)
);

if (documents.length !== 1) {
  setError(
    'Seleziona esattamente un documento Markdown o PDF.'
  );
  return;
}

const documentFile = documents[0];

const images = files.filter((selectedFile) =>
  /\.(png|jpg|jpeg|webp)$/i.test(selectedFile.name)
);

if (documents.length + images.length !== files.length) {
  setError('Uno o più file hanno un formato non supportato.');
  return;
}

if (documentFile.name.toLowerCase().endsWith('.pdf') && images.length > 0) {
  setError('Per i PDF non è necessario caricare immagini separate.');
  return;
}

    setSaving(true);
    setError(null);

    try {
        const guide = await importKnowledgeGuide({
          title,
          description,
          category,
          language,
          file: documentFile,
          images,
        });

      onImported(guide);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Errore durante l’importazione.'
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="kb-import"
    >
      <div className="kb-import-heading">
        <div>
          <h2>Importa una guida</h2>
          <p>
            Carica un documento nella Knowledge Base.
          </p>
        </div>
      </div>

      <div className="kb-import-grid">
        <label>
          Titolo *
          <input
            type="text"
            value={title}
            onChange={(event) =>
              setTitle(event.target.value)
            }
            required
            maxLength={200}
            placeholder="Es. Gestione inventario"
          />
        </label>

        <label>
          Categoria *
          <select
            value={category}
            onChange={(event) =>
              setCategory(event.target.value)
            }
          >
            {CATEGORIES.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>

        <label>
          Lingua *
          <select
            value={language}
            onChange={(event) =>
              setLanguage(event.target.value as 'IT' | 'EN')
            }
          >
            <option value="IT">Italiano</option>
            <option value="EN">English</option>
          </select>
        </label>

<div className="kb-upload-field">
  <label htmlFor="kb-files">
    Documento e immagini *
  </label>

  <input
    id="kb-files"
    type="file"
    accept=".md,.pdf,.png,.jpg,.jpeg,.webp"
    multiple
    onChange={(event) => {
      const selected = Array.from(event.target.files ?? []);

      setFiles((current) => {
        const updated = [...current];

        for (const file of selected) {
          const exists = updated.some(
            (existing) =>
              existing.name.toLowerCase() === file.name.toLowerCase()
          );

          if (!exists) {
            updated.push(file);
          }
        }

        return updated;
      });

      setError(null);

      // Permette di selezionare nuovamente lo stesso file.
      event.target.value = '';
    }}
  />

  <small>
    Seleziona il documento Markdown o PDF e aggiungi
    eventuali immagini. Puoi effettuare più selezioni.
  </small>

  {files.length > 0 && (
    <div className="kb-selected-files">
      <strong>
        File selezionati ({files.length})
      </strong>

      {files.map((selectedFile) => (
        <div
          className="kb-selected-file"
          key={selectedFile.name}
        >
          <span>{selectedFile.name}</span>

          <button
            type="button"
            disabled={saving}
            onClick={() => {
              setFiles((current) =>
                current.filter(
                  (file) => file.name !== selectedFile.name
                )
              );
            }}
            aria-label={`Rimuovi ${selectedFile.name}`}
          >
            ×
          </button>
        </div>
      ))}
    </div>
  )}
</div>

        <label className="kb-import-full">
          Descrizione
          <textarea
            value={description}
            onChange={(event) =>
              setDescription(event.target.value)
            }
            rows={3}
            placeholder="Breve descrizione della guida"
          />
        </label>
      </div>

      {error && (
        <p className="kb-import-error" role="alert">
          {error}
        </p>
      )}

      <div className="kb-import-actions">
        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          className="kb-import-cancel"
        >
          Annulla
        </button>

        <button
          type="submit"
          disabled={saving}
          className="kb-import-submit"
        >
          {saving ? 'Importazione...' : 'Importa guida'}
        </button>
      </div>

      <style>{`
        .kb-import {
          background: white;
          border: 1px solid #EFE5E7;
          border-radius: 18px;
          padding: 28px;
          margin-bottom: 32px;
        }

        .kb-import-heading h2 {
          margin: 0;
          color: #241B1E;
          font-size: 23px;
        }

        .kb-import-heading p {
          color: #82777B;
          font-size: 13px;
          margin: 8px 0 24px;
        }

        .kb-import-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 18px;
        }

        .kb-import-grid label {
          display: flex;
          flex-direction: column;
          gap: 8px;
          font-size: 13px;
          font-weight: 600;
          color: #55484D;
          min-width: 0;
        }

        .kb-import-grid input,
        .kb-import-grid select,
        .kb-import-grid textarea {
          width: 100%;
          min-width: 0;
          padding: 12px;
          border: 1px solid #E8DDE0;
          border-radius: 10px;
          background: white;
          color: #241B1E;
          font: inherit;
          font-weight: 400;
        }

        .kb-import-grid input:focus,
        .kb-import-grid select:focus,
        .kb-import-grid textarea:focus {
          outline: 2px solid #8B1A2B;
          outline-offset: 1px;
        }

        .kb-import-full {
          grid-column: 1 / -1;
        }

        .kb-import-error {
          color: #A11D32;
          font-size: 13px;
          margin-top: 18px;
        }

        .kb-upload-field {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}

.kb-upload-field label {
  font-size: 13px;
  font-weight: 600;
  color: #55484D;
}

.kb-upload-field input {
  width: 100%;
  min-width: 0;
  padding: 12px;
  border: 1px solid #E8DDE0;
  border-radius: 10px;
  background: white;
  color: #241B1E;
}

.kb-upload-field small {
  font-size: 12px;
  color: #82777B;
  line-height: 1.5;
}

.kb-selected-file {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  padding: 7px 0;
  border-bottom: 1px solid #E8DDE0;
}

.kb-selected-file:last-child {
  border-bottom: none;
}

.kb-selected-file span {
  min-width: 0;
  overflow-wrap: anywhere;
}

.kb-selected-file button {
  flex-shrink: 0;
  border: none;
  background: transparent;
  color: #8B1A2B;
  font-size: 20px;
  cursor: pointer;
}

        .kb-selected-files {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: 10px;
  padding: 12px;
  background: #F9EFF0;
  border-radius: 10px;
  font-size: 12px;
  color: #55484D;
}

.kb-selected-files strong {
  color: #8B1A2B;
  margin-bottom: 4px;
}

.kb-selected-files span {
  overflow-wrap: anywhere;
}

        .kb-import-actions {
          display: flex;
          justify-content: flex-end;
          gap: 12px;
          margin-top: 24px;
        }

        .kb-import-actions button {
          border-radius: 10px;
          padding: 12px 20px;
          font-size: 13px;
          font-weight: 700;
          cursor: pointer;
        }

        .kb-import-cancel {
          background: white;
          color: #55484D;
          border: 1px solid #E8DDE0;
        }

        .kb-import-submit {
          background: #8B1A2B;
          color: white;
          border: 1px solid #8B1A2B;
        }

        .kb-import-actions button:disabled {
          opacity: .6;
          cursor: not-allowed;
        }

        @media (max-width: 600px) {
          .kb-import {
            padding: 20px;
          }

          .kb-import-grid {
            grid-template-columns: 1fr;
          }
        }
      `}</style>
    </form>
  );
}