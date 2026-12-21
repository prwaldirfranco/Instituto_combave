import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  CopyrightStatus,
  LibraryAccessScope,
  LibraryHistoryEntry,
  LibraryItem,
  ReadingPlan,
  ReadingProgress,
  TheologicalDiscipline,
  TheologicalTerm,
} from '../types/library';
import { db, handleFirestoreError, OperationType } from './firebase';

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

// --- Library Items ---
export async function fetchPublicLibraryItems(): Promise<LibraryItem[]> {
  try {
    const q = query(
      collection(db, 'libraryItems'),
      where('accessScope', '==', 'publico'),
      limit(150)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as LibraryItem);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'libraryItems');
  }
}

export async function fetchCourseLibraryItems(courseId: string): Promise<LibraryItem[]> {
  try {
    const q = query(
      collection(db, 'libraryItems'),
      where('primaryCourseId', '==', courseId),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as LibraryItem);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'libraryItems');
  }
}

export async function fetchAllLibraryItems(): Promise<LibraryItem[]> {
  try {
    const q = query(collection(db, 'libraryItems'), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as LibraryItem);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'libraryItems');
  }
}

export async function createLibraryItem(input: {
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
}): Promise<string> {
  const id = makeId('bib');
  const payload: Record<string, unknown> = {
    id,
    title: input.title.trim().slice(0, 180),
    author: input.author.trim().slice(0, 140),
    discipline: input.discipline,
    description: input.description.trim().slice(0, 1200),
    copyrightStatus: input.copyrightStatus,
    accessScope: input.accessScope,
    allowedCourseIds: input.allowedCourseIds.slice(0, 5),
    recommended: input.recommended,
    createdBy: input.createdBy,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (input.bibliographicReference?.trim()) {
    payload.bibliographicReference = input.bibliographicReference.trim().slice(0, 600);
  }
  if (input.licenseNote?.trim()) {
    payload.licenseNote = input.licenseNote.trim().slice(0, 400);
  }
  if (input.primaryCourseId?.trim()) {
    payload.primaryCourseId = input.primaryCourseId.trim().slice(0, 128);
  }
  if (input.linkedModuleId?.trim()) {
    payload.linkedModuleId = input.linkedModuleId.trim().slice(0, 128);
  }
  if (input.fileUrl?.trim()) {
    payload.fileUrl = input.fileUrl.trim().slice(0, 600);
  }
  if (input.externalUrl?.trim()) {
    payload.externalUrl = input.externalUrl.trim().slice(0, 600);
  }
  if (input.storagePath?.trim()) {
    payload.storagePath = input.storagePath.trim().slice(0, 400);
  }

  try {
    await setDoc(doc(db, 'libraryItems', id), payload);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `libraryItems/${id}`);
  }
}

export async function deleteLibraryItem(itemId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'libraryItems', itemId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `libraryItems/${itemId}`);
  }
}

// --- Library Consulted History ---
export async function recordLibraryConsultation(params: {
  studentId: string;
  item: LibraryItem;
}): Promise<void> {
  const id = `${params.studentId}_${params.item.id}`;
  const refDoc = doc(db, 'libraryHistory', id);
  try {
    const snap = await getDoc(refDoc);
    if (snap.exists()) {
      const prevCount = Number(snap.data().accessCount || 1);
      await updateDoc(refDoc, {
        itemTitle: params.item.title.slice(0, 180),
        discipline: params.item.discipline.slice(0, 80),
        accessCount: Math.min(10000, prevCount + 1),
        lastAccessedAt: serverTimestamp(),
      });
    } else {
      await setDoc(refDoc, {
        id,
        studentId: params.studentId,
        itemId: params.item.id,
        itemTitle: params.item.title.slice(0, 180),
        discipline: params.item.discipline.slice(0, 80),
        accessCount: 1,
        lastAccessedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `libraryHistory/${id}`);
  }
}

export async function fetchStudentLibraryHistory(studentId: string): Promise<LibraryHistoryEntry[]> {
  try {
    const q = query(
      collection(db, 'libraryHistory'),
      where('studentId', '==', studentId),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as LibraryHistoryEntry);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'libraryHistory');
  }
}

// --- Theological Dictionary ---
export async function fetchTheologicalTerms(): Promise<TheologicalTerm[]> {
  try {
    const q = query(collection(db, 'theologicalTerms'), limit(300));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as TheologicalTerm)
      .sort((a, b) => a.termLower.localeCompare(b.termLower, 'pt-BR'));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'theologicalTerms');
  }
}

export async function createTheologicalTerm(input: {
  term: string;
  definition: string;
  biblicalContext: string;
  biblicalReferences: string;
  category: TheologicalDiscipline;
  authorId: string;
}): Promise<string> {
  const id = makeId('termo');
  const cleanTerm = input.term.trim().slice(0, 120);
  try {
    await setDoc(doc(db, 'theologicalTerms', id), {
      id,
      term: cleanTerm,
      termLower: cleanTerm.toLowerCase(),
      definition: input.definition.trim().slice(0, 1800),
      biblicalContext: input.biblicalContext.trim().slice(0, 1200),
      biblicalReferences: input.biblicalReferences.trim().slice(0, 400),
      category: input.category,
      authorId: input.authorId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `theologicalTerms/${id}`);
  }
}

export async function deleteTheologicalTerm(termId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'theologicalTerms', termId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `theologicalTerms/${termId}`);
  }
}

// --- Bible Reading Plans & Progress ---
export async function fetchPublicReadingPlans(): Promise<ReadingPlan[]> {
  try {
    const q = query(
      collection(db, 'readingPlans'),
      where('isPublic', '==', true),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ReadingPlan);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'readingPlans');
  }
}

export async function fetchCourseReadingPlans(courseId: string): Promise<ReadingPlan[]> {
  try {
    const q = query(
      collection(db, 'readingPlans'),
      where('courseId', '==', courseId),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ReadingPlan);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'readingPlans');
  }
}

export async function fetchAllReadingPlans(): Promise<ReadingPlan[]> {
  try {
    const q = query(collection(db, 'readingPlans'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ReadingPlan);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'readingPlans');
  }
}

export async function createReadingPlan(input: {
  title: string;
  description: string;
  targetPeriod: string;
  isPublic: boolean;
  courseId?: string;
  moduleId?: string;
  entries: string[];
  authorId: string;
}): Promise<string> {
  const id = makeId('plano');
  const cleanEntries = input.entries.map((e) => e.trim()).filter(Boolean).slice(0, 366);
  const payload: Record<string, unknown> = {
    id,
    title: input.title.trim().slice(0, 160),
    description: input.description.trim().slice(0, 800),
    targetPeriod: input.targetPeriod.trim().slice(0, 80),
    isPublic: input.isPublic,
    entries: cleanEntries,
    authorId: input.authorId,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (input.courseId?.trim()) payload.courseId = input.courseId.trim().slice(0, 128);
  if (input.moduleId?.trim()) payload.moduleId = input.moduleId.trim().slice(0, 128);

  try {
    await setDoc(doc(db, 'readingPlans', id), payload);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `readingPlans/${id}`);
  }
}

export async function deleteReadingPlan(planId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'readingPlans', planId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `readingPlans/${planId}`);
  }
}

export async function fetchStudentReadingProgress(studentId: string): Promise<ReadingProgress[]> {
  try {
    const q = query(
      collection(db, 'readingProgress'),
      where('studentId', '==', studentId),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ReadingProgress);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'readingProgress');
  }
}

export async function toggleReadingEntryProgress(params: {
  studentId: string;
  plan: ReadingPlan;
  entryKey: string;
  entryLabel: string;
  currentCompleted: string[];
  currentHistory: string[];
}): Promise<ReadingProgress> {
  const id = `${params.studentId}_${params.plan.id}`;
  const isDone = params.currentCompleted.includes(params.entryKey);
  const nextCompleted = isDone
    ? params.currentCompleted.filter((k) => k !== params.entryKey)
    : [...params.currentCompleted, params.entryKey].slice(0, 366);

  const stamp = new Date().toLocaleDateString('pt-BR');
  const logLine = `${stamp} · ${isDone ? 'Desmarcada' : 'Concluída'}: ${params.entryLabel.slice(0, 70)}`;
  const nextHistory = [...params.currentHistory.slice(-99), logLine];

  const total = params.plan.entries.length;
  const progressPercent = total > 0 ? Math.min(100, Math.round((nextCompleted.length / total) * 100)) : 0;

  const refDoc = doc(db, 'readingProgress', id);
  try {
    const snap = await getDoc(refDoc);
    if (snap.exists()) {
      await updateDoc(refDoc, {
        completedKeys: nextCompleted,
        history: nextHistory,
        progressPercent,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(refDoc, {
        id,
        studentId: params.studentId,
        planId: params.plan.id,
        completedKeys: nextCompleted,
        history: nextHistory,
        progressPercent,
        updatedAt: serverTimestamp(),
      });
    }
    return {
      id,
      studentId: params.studentId,
      planId: params.plan.id,
      completedKeys: nextCompleted,
      history: nextHistory,
      progressPercent,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `readingProgress/${id}`);
  }
}
