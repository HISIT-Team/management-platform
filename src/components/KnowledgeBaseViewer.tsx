'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

import AuthGuard from '@/components/AuthGuard';
import Topbar from '@/components/Topbar';

import {
  getKnowledgeGuide,
  getKnowledgeFile,
  type KnowledgeGuide,
} from '@/lib/knowledgeBase';

type Props = {
  guideId: string;
};

const IMAGE_EXTENSIONS = /\.(png|jpe?g|webp)$/i;

function normalizeImageReference(reference: string): string {
  return reference
    .replace(/^\.\//, '')
    .replace(/^(img|images)\//i, '');
}

function prepareMarkdownImages(markdown: string): string {
  return markdown.replace(
    /(!?)\[([^\]]*)\]\(([^)\s]+)\)/g,
    (match, marker: string, alt: string, reference: string) => {
      const filename = normalizeImageReference(reference);

      if (!IMAGE_EXTENSIONS.test(filename)) {
        return match;
      }

      if (/^(https?:|data:|blob:)/i.test(reference)) {
        return match;
      }

      return `![${alt}](${reference})`;
    }
  );
}

function Viewer({ guideId }: Props) {
  const [guide, setGuide] = useState<KnowledgeGuide | null>(null);
  const [content, setContent] = useState('');
  const [imageUrls, setImageUrls] = useState<Record<string, string>>({});
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const objectUrls: string[] = [];

    async function loadGuide() {
      setLoading(true);
      setError(null);
      setGuide(null);
      setContent('');
      setPdfUrl(null);
      setImageUrls({});


      try {
        const data = await getKnowledgeGuide(guideId);

        if (!active) return;

        if (!data) {
          throw new Error('Guida non trovata.');
        }

        const file = await getKnowledgeFile(data.file_path);

        if (!active) return;

        if (data.file_type === 'md') {
const originalText = await file.text();
const text = prepareMarkdownImages(originalText);

  if (!active) return;

  const imageReferences = Array.from(
    text.matchAll(/!\[[^\]]*\]\(([^)]+)\)/g)
  ).map((match) => match[1]);

  const uniqueImages = [...new Set(imageReferences)];

  const urls: Record<string, string> = {};

  const basePath = data.file_path.substring(
    0,
    data.file_path.lastIndexOf('/')
  );

  for (const reference of uniqueImages) {
    if (
      reference.startsWith('http://') ||
      reference.startsWith('https://') ||
      reference.startsWith('data:')
    ) {
      continue;
    }

const filename = normalizeImageReference(reference);

    const imagePath = `${basePath}/images/${filename}`;

    try {
      const imageBlob = await getKnowledgeFile(imagePath);

      if (!active) return;

      const url = URL.createObjectURL(imageBlob);

      objectUrls.push(url);
      urls[reference] = url;
    } catch (imageError) {
      console.error(
        `Impossibile caricare immagine: ${filename}`,
        imageError
      );
    }
  }

  if (!active) return;

  setImageUrls(urls);
  setContent(text);
} else if (data.file_type === 'pdf') {
          const url = URL.createObjectURL(file);
objectUrls.push(url);
setPdfUrl(url);
        }

        setGuide(data);
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : 'Errore durante il caricamento della guida.'
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void loadGuide();

    return () => {
      active = false;

      objectUrls.forEach((url) => {
  URL.revokeObjectURL(url);
});
    };
  }, [guideId]);

  return (
    <>
      <Topbar
        label="Knowledge Base"
        href="/knowledge-base"
        variant="back"
      />

      <main className="kb-viewer-page">
        <div className="shell">
          {loading ? (
            <div className="kb-viewer-message">
              Caricamento della guida...
            </div>
          ) : error ? (
            <div className="kb-viewer-message" role="alert">
              {error}
            </div>
          ) : guide ? (
            <>
              <header className="kb-viewer-header">
                <span className="kb-viewer-label">
                  KNOWLEDGE BASE
                </span>

                <h1>{guide.title}</h1>

                {guide.description && (
                  <p>{guide.description}</p>
                )}

                <div className="kb-viewer-meta">
                  <span>{guide.category}</span>
                  <span>{guide.language}</span>
                  <span>{guide.file_type.toUpperCase()}</span>
                </div>
              </header>

              <article className="kb-viewer-content">
                {guide.file_type === 'md' ? (
                  <div className="kb-markdown">
                    <ReactMarkdown
  remarkPlugins={[remarkGfm]}
  components={{
  img: ({ src, alt }) => {
    const imageSrc =
      typeof src === 'string' ? src : '';

    return (
      <img
        src={imageUrls[imageSrc] ?? imageSrc}
        alt={alt ?? ''}
        loading="lazy"
      />
    );
  },
}}
>
  {content}
</ReactMarkdown>
                  </div>
                ) : pdfUrl ? (
                  <iframe
                    src={pdfUrl}
                    title={guide.title}
                    className="kb-pdf"
                  />
                ) : (
                  <p>Documento non disponibile.</p>
                )}
              </article>

              <Link
                href="/knowledge-base"
                className="kb-viewer-back"
              >
                ← Torna alla Knowledge Base
              </Link>
            </>
          ) : (
            <div className="kb-viewer-message">
              Guida non disponibile.
            </div>
          )}
        </div>
      </main>

      <style>{`
        .kb-viewer-page {
          min-height: 100%;
          padding: 30px 0 70px;
          background: #FAF8F8;
        }

        .kb-viewer-header {
          background: linear-gradient(
            135deg,
            #8B1A2B 0%,
            #651322 100%
          );
          border-radius: 24px;
          padding: 42px;
          color: white;
          margin-bottom: 28px;
        }

        .kb-viewer-label {
          font-size: 11px;
          font-weight: 800;
          letter-spacing: 2px;
          opacity: .75;
        }

        .kb-viewer-header h1 {
          font-size: clamp(28px, 4vw, 42px);
          margin: 14px 0;
          line-height: 1.2;
        }

        .kb-viewer-header p {
          font-size: 15px;
          line-height: 1.7;
          opacity: .9;
          max-width: 750px;
        }

        .kb-viewer-meta {
          display: flex;
          flex-wrap: wrap;
          gap: 10px;
          margin-top: 22px;
        }

        .kb-viewer-meta span {
          background: rgba(255,255,255,.15);
          padding: 7px 12px;
          border-radius: 8px;
          font-size: 12px;
          font-weight: 700;
        }

        .kb-viewer-content {
          background: white;
          border: 1px solid #EFE5E7;
          border-radius: 18px;
          padding: 35px;
          margin-bottom: 25px;
        }

        .kb-markdown {
          color: #30272A;
          font-size: 15px;
          line-height: 1.8;
          overflow-wrap: anywhere;
        }

        .kb-markdown h1,
        .kb-markdown h2,
        .kb-markdown h3 {
          color: #8B1A2B;
          margin: 28px 0 12px;
          line-height: 1.3;
        }

        .kb-markdown p {
          margin: 12px 0;
        }

        .kb-markdown ul,
        .kb-markdown ol {
          padding-left: 25px;
          margin: 15px 0;
        }

        .kb-markdown li {
          margin-bottom: 6px;
        }

        .kb-markdown code {
          background: #F7F1F2;
          padding: 2px 5px;
          border-radius: 5px;
          font-size: 13px;
        }

        .kb-markdown pre {
          background: #241B1E;
          color: white;
          padding: 20px;
          border-radius: 12px;
          overflow-x: auto;
        }

        .kb-markdown pre code {
          background: transparent;
          color: inherit;
          padding: 0;
        }

        .kb-markdown img {
          max-width: 100%;
          height: auto;
          border-radius: 12px;
          margin: 18px 0;
        }

        .kb-markdown table {
          width: 100%;
          border-collapse: collapse;
          margin: 20px 0;
          display: block;
          overflow-x: auto;
        }

        .kb-markdown th,
        .kb-markdown td {
          border: 1px solid #E8DDE0;
          padding: 10px 14px;
          text-align: left;
        }

        .kb-markdown th {
          background: #F9EFF0;
        }

        .kb-pdf {
          width: 100%;
          height: 75vh;
          min-height: 500px;
          border: none;
          border-radius: 12px;
        }

        .kb-viewer-message {
          padding: 50px;
          text-align: center;
          background: white;
          border-radius: 18px;
          color: #82777B;
        }

        .kb-viewer-back {
          display: inline-block;
          color: #8B1A2B;
          font-weight: 700;
          text-decoration: none;
          margin-top: 10px;
        }

        @media (max-width: 600px) {
          .kb-viewer-header {
            padding: 28px 22px;
          }

          .kb-viewer-content {
            padding: 20px;
          }

          .kb-pdf {
            min-height: 400px;
          }
        }
      `}</style>
    </>
  );
}

export default function KnowledgeBaseViewer({ guideId }: Props) {
  return (
    <AuthGuard roles={['owner', 'superadmin', 'admin', 'it']}>
      <Viewer guideId={guideId} />
    </AuthGuard>
  );
}