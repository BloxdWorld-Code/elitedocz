import { compressToEncodedURIComponent, decompressFromEncodedURIComponent } from 'lz-string';
import type { DocRecord, SlideItem } from './types';

interface SharedPayload {
  kind?: 'doc' | 'deck';
  title: string;
  html: string;
  slides?: SlideItem[];
  header: string;
  footer: string;
}

export function buildShareUrl(doc: DocRecord): string {
  const payload: SharedPayload = {
    kind: doc.kind ?? 'doc',
    title: doc.title,
    html: doc.html,
    slides: doc.slides,
    header: doc.header,
    footer: doc.footer,
  };
  const packed = compressToEncodedURIComponent(JSON.stringify(payload));
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}#share=${packed}`;
}

export function readShareFromHash(): SharedPayload | null {
  const hash = window.location.hash;
  if (!hash.startsWith('#share=')) return null;
  try {
    const raw = decompressFromEncodedURIComponent(hash.slice('#share='.length));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SharedPayload>;
    if (typeof parsed.html !== 'string' && !Array.isArray(parsed.slides)) return null;
    return {
      kind: parsed.kind === 'deck' ? 'deck' : 'doc',
      title: typeof parsed.title === 'string' ? parsed.title : 'Shared Document',
      html: typeof parsed.html === 'string' ? parsed.html : '',
      slides: Array.isArray(parsed.slides) ? parsed.slides : undefined,
      header: typeof parsed.header === 'string' ? parsed.header : '',
      footer: typeof parsed.footer === 'string' ? parsed.footer : '',
    };
  } catch {
    return null;
  }
}
