import { Timestamp } from 'firebase/firestore';

export const THEOLOGICAL_DISCIPLINES = [
  'Teologia Bíblica',
  'Teologia Sistemática',
  'História da Igreja',
  'Hermenêutica',
  'Homilética',
  'Eclesiologia',
  'Missiologia',
  'Apologética',
  'Grego Bíblico',
  'Hebraico Bíblico',
  'Aconselhamento Pastoral',
] as const;

export type TheologicalDiscipline = (typeof THEOLOGICAL_DISCIPLINES)[number];

export type CopyrightStatus = 'proprio' | 'dominio_publico' | 'licenciado';
export type LibraryAccessScope = 'publico' | 'restrito';

export const COPYRIGHT_STATUS_LABELS: Record<CopyrightStatus, string> = {
  proprio: 'Material próprio COMBAVE',
  dominio_publico: 'Domínio público',
  licenciado: 'Uso licenciado / autorizado',
};

export interface LibraryItem {
  id: string;
  title: string;
  author: string;
  discipline: TheologicalDiscipline;
  description: string;
  bibliographicReference?: string;
  copyrightStatus: CopyrightStatus;
  licenseNote?: string;
  accessScope: LibraryAccessScope;
  allowedCourseIds: string[];
  primaryCourseId?: string;
  linkedModuleId?: string;
  fileUrl?: string;
  externalUrl?: string;
  storagePath?: string;
  recommended: boolean;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface LibraryHistoryEntry {
  id: string;
  studentId: string;
  itemId: string;
  itemTitle: string;
  discipline: string;
  accessCount: number;
  lastAccessedAt?: Timestamp;
}

export interface TheologicalTerm {
  id: string;
  term: string;
  termLower: string;
  definition: string;
  biblicalContext: string;
  biblicalReferences: string;
  category: TheologicalDiscipline;
  authorId: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ReadingPlan {
  id: string;
  title: string;
  description: string;
  targetPeriod: string;
  isPublic: boolean;
  courseId?: string;
  moduleId?: string;
  entries: string[];
  authorId: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ReadingProgress {
  id: string;
  studentId: string;
  planId: string;
  completedKeys: string[];
  history: string[];
  progressPercent: number;
  updatedAt?: Timestamp;
}

export function isSafeExternalUrl(rawUrl?: string): boolean {
  if (!rawUrl || !rawUrl.trim()) return false;
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function canEmbedPdfUrl(rawUrl?: string): boolean {
  if (!rawUrl || !isSafeExternalUrl(rawUrl)) return false;
  const lower = rawUrl.toLowerCase();
  return lower.includes('.pdf') || lower.includes('firebasestorage.googleapis.com');
}

export function parseReadingEntry(entry: string): { label: string; passage: string; note?: string } {
  const parts = entry.split('|').map((s) => s.trim());
  if (parts.length >= 3) {
    return { label: parts[0], passage: parts[1], note: parts.slice(2).join(' | ') };
  }
  if (parts.length === 2) {
    return { label: parts[0], passage: parts[1] };
  }
  return { label: 'Leitura', passage: entry.trim() };
}
