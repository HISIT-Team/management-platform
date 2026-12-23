import type { Metadata } from 'next';
import DocumentsClient from './DocumentsClient';

export const metadata: Metadata = {
  title: {
    absolute: 'HIS Management Platform — Documents',
  },
};

export default function Page() {
  return <DocumentsClient />;
}