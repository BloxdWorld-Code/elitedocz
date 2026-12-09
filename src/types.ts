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

export interface DocRecord {
  id: string;
  title: string;
  html: string;
  header: string;
  footer: string;
  updatedAt: number;
  comments: DocComment[];
  snapshots: DocSnapshot[];
}
