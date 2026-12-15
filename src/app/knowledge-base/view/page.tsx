'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import KnowledgeBaseViewer from '@/components/KnowledgeBaseViewer';

function KnowledgeGuideContent() {
  const searchParams = useSearchParams();
  const guideId = searchParams.get('id');

  if (!guideId) {
    return (
      <main className="shell" style={{ padding: 40 }}>
        <p>Nessuna guida selezionata.</p>
      </main>
    );
  }

  return <KnowledgeBaseViewer guideId={guideId} />;
}

export default function KnowledgeGuidePage() {
  return (
    <Suspense fallback={<p>Caricamento guida...</p>}>
      <KnowledgeGuideContent />
    </Suspense>
  );
}