export interface DocComment {
  id: string;
  quote: string;
  text: string;
  createdAt: number;
  resolved: boolean;
}

export interface DocSnapshot {
  id: string;
  savedAt: number;
  html: string;
}

export interface SlideItem {
  id: string;
  title: string;
  body: string;
  notes: string;
  theme: 'light' | 'navy' | 'sand';
}

export interface DocRecord {
  id: string;
  kind?: 'doc' | 'deck';
  title: string;
  html: string;
  slides?: SlideItem[];
  header: string;
  footer: string;
  updatedAt: number;
  comments: DocComment[];
  snapshots: DocSnapshot[];
}
