import type { Metadata } from 'next';
import KnowledgeBaseClient from './KnowledgeBaseClient';

export const metadata: Metadata = {
  title: {
    absolute: 'HIS Management Platform — Knowledge Base',
  },
};

export default function Page() {
  return <KnowledgeBaseClient />;
}