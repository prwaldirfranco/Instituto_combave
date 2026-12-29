import {
  DocumentReference,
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
  writeBatch,
} from 'firebase/firestore';
import { OFFICIAL_CURRICULUM } from '../data/officialCurriculum';
import {
  Announcement,
  AnnouncementAudience,
  ApprovalCriteria,
  CertificateRecord,
  CertificateVerification,
  Course,
  CourseCategory,
  CourseModality,
  CourseModule,
  CourseStatus,
  Enrollment,
  GradeRecord,
  IssuerType,
  UserProfile,
  UserRole,
  UserStatus,
  calculateModuleAverage,
} from '../types/academic';
import { auth, db, handleFirestoreError, OperationType } from './firebase';

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100);
}

// --- Courses ---
export async function fetchPublishedCourses(): Promise<Course[]> {
  try {
    const q = query(
      collection(db, 'courses'),
      where('published', '==', true),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as Course)
      .filter((c) => c.status !== 'arquivado' && c.status !== 'rascunho')
      .sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'courses');
  }
}

export async function fetchAllCourses(): Promise<Course[]> {
  try {
    const q = query(collection(db, 'courses'), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as Course)
      .sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'courses');
  }
}

export async function fetchCourseModules(courseId: string): Promise<CourseModule[]> {
  try {
    const q = query(
      collection(db, 'modules'),
      where('courseId', '==', courseId),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as CourseModule)
      .sort((a, b) => a.order - b.order);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'modules');
  }
}

export interface CourseWriteInput {
  title: string;
  category: CourseCategory;
  summary: string;
  coverImageUrl?: string;
  durationMonths: number;
  workloadHours: number;
  modality?: CourseModality;
  isFree?: boolean;
  priceLabel?: string;
  enrollmentFeeCents?: number;
  minPassingGrade?: number;
  examWeight?: number;
  assignmentWeight?: number;
  professorId?: string;
  professorName?: string;
  issuerType: IssuerType;
  partnerInstitution?: string;
  status?: CourseStatus;
  published: boolean;
  order?: number;
}

export type CreateCourseInput = CourseWriteInput;

export async function createCourse(input: CreateCourseInput): Promise<string> {
  const id = makeId('curso');
  const slug = slugify(input.title) || id;
  const effectiveStatus: CourseStatus = input.status || (input.published ? 'publicado' : 'rascunho');
  const isPublished = effectiveStatus === 'publicado';
  const examWeight = Math.max(0, Math.min(100, Math.round(input.examWeight ?? 60)));
  const assignmentWeight = Math.max(0, Math.min(100, Math.round(input.assignmentWeight ?? 40)));
  const minPassingGrade = Math.max(0, Math.min(10, Number(input.minPassingGrade ?? 7)));

  const payload: Record<string, unknown> = {
    id,
    title: input.title.trim().slice(0, 160),
    slug,
    category: input.category,
    summary: input.summary.trim().slice(0, 1500),
    durationMonths: Math.max(1, Math.min(48, Math.round(input.durationMonths))),
    workloadHours: Math.max(1, Math.min(2000, Math.round(input.workloadHours))),
    modality: input.modality || 'online',
    isFree: input.isFree ?? true,
    minPassingGrade,
    examWeight,
    assignmentWeight,
    issuerType: input.issuerType,
    status: effectiveStatus,
    published: isPublished,
    order: Math.max(0, Math.min(999, Math.round(input.order ?? 10))),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (input.coverImageUrl?.trim()) {
    payload.coverImageUrl = input.coverImageUrl.trim().slice(0, 600);
  }
  if (input.isFree === false) {
    const safeFee = Math.max(
      0,
      Math.min(1000000, Math.round(input.enrollmentFeeCents ?? 5000))
    );
    payload.enrollmentFeeCents = safeFee;
    if (input.priceLabel?.trim()) {
      payload.priceLabel = input.priceLabel.trim().slice(0, 40);
    }
  } else {
    payload.enrollmentFeeCents = 0;
  }
  if (input.professorId?.trim()) {
    payload.professorId = input.professorId.trim().slice(0, 128);
    payload.professorName = (input.professorName || '').trim().slice(0, 120);
  }
  if (input.issuerType === 'parceiro' && input.partnerInstitution?.trim()) {
    payload.partnerInstitution = input.partnerInstitution.trim().slice(0, 160);
  }
  try {
    await setDoc(doc(db, 'courses', id), payload);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `courses/${id}`);
  }
}

export async function updateCourse(
  courseId: string,
  input: Partial<CourseWriteInput>
): Promise<void> {
  const updates: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  if (input.title !== undefined) {
    updates.title = input.title.trim().slice(0, 160);
    updates.slug = slugify(input.title) || courseId;
  }
  if (input.category !== undefined) updates.category = input.category;
  if (input.summary !== undefined) updates.summary = input.summary.trim().slice(0, 1500);
  if (input.coverImageUrl !== undefined) {
    updates.coverImageUrl = input.coverImageUrl.trim().slice(0, 600);
  }
  if (input.durationMonths !== undefined) {
    updates.durationMonths = Math.max(1, Math.min(48, Math.round(input.durationMonths)));
  }
  if (input.workloadHours !== undefined) {
    updates.workloadHours = Math.max(1, Math.min(2000, Math.round(input.workloadHours)));
  }
  if (input.modality !== undefined) updates.modality = input.modality;
  if (input.isFree !== undefined) updates.isFree = input.isFree;
  if (input.priceLabel !== undefined) updates.priceLabel = input.priceLabel.trim().slice(0, 40);
  if (input.enrollmentFeeCents !== undefined) {
    updates.enrollmentFeeCents = Math.max(0, Math.min(1000000, Math.round(input.enrollmentFeeCents)));
  }
  if (input.minPassingGrade !== undefined) {
    updates.minPassingGrade = Math.max(0, Math.min(10, Number(input.minPassingGrade)));
  }
  if (input.examWeight !== undefined) {
    updates.examWeight = Math.max(0, Math.min(100, Math.round(input.examWeight)));
  }
  if (input.assignmentWeight !== undefined) {
    updates.assignmentWeight = Math.max(0, Math.min(100, Math.round(input.assignmentWeight)));
  }
  if (input.professorId !== undefined) {
    updates.professorId = input.professorId.trim().slice(0, 128);
  }
  if (input.professorName !== undefined) {
    updates.professorName = input.professorName.trim().slice(0, 120);
  }
  if (input.issuerType !== undefined) updates.issuerType = input.issuerType;
  if (input.partnerInstitution !== undefined) {
    updates.partnerInstitution = input.partnerInstitution.trim().slice(0, 160);
  }
  if (input.order !== undefined) {
    updates.order = Math.max(0, Math.min(999, Math.round(input.order)));
  }
  if (input.status !== undefined) {
    updates.status = input.status;
    updates.published = input.status === 'publicado';
  } else if (input.published !== undefined) {
    updates.published = input.published;
    updates.status = input.published ? 'publicado' : 'rascunho';
  }

  try {
    await updateDoc(doc(db, 'courses', courseId), updates);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `courses/${courseId}`);
  }
}

export async function setCourseStatus(courseId: string, status: CourseStatus): Promise<void> {
  try {
    await updateDoc(doc(db, 'courses', courseId), {
      status,
      published: status === 'publicado',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `courses/${courseId}`);
  }
}

export async function toggleCoursePublished(courseId: string, published: boolean): Promise<void> {
  await setCourseStatus(courseId, published ? 'publicado' : 'rascunho');
}

async function deleteRefsInChunks(refs: DocumentReference[]): Promise<void> {
  const CHUNK_SIZE = 400;
  for (let i = 0; i < refs.length; i += CHUNK_SIZE) {
    const batch = writeBatch(db);
    refs.slice(i, i + CHUNK_SIZE).forEach((r) => batch.delete(r));
    await batch.commit();
  }
}

export interface CourseDeleteResult {
  action: 'deleted' | 'archived';
  reason: string;
  removedDocs: number;
  historyCounts: {
    enrollments: number;
    grades: number;
    examAttempts: number;
    submissions: number;
    certificates: number;
  };
}

/**
 * Exclusão segura de curso:
 * - Se houver qualquer histórico acadêmico (matrículas, notas, tentativas de prova,
 *   trabalhos enviados ou certificados), ARQUIVA o curso automaticamente para preservar o histórico.
 * - Caso contrário, remove de forma ordenada os documentos estruturais dependentes e o curso.
 */
export async function deleteCourse(courseId: string): Promise<CourseDeleteResult> {
  try {
    const [enrSnap, grdSnap, attSnap, subSnap, certSnap] = await Promise.all([
      getDocs(query(collection(db, 'enrollments'), where('courseId', '==', courseId), limit(5))),
      getDocs(query(collection(db, 'grades'), where('courseId', '==', courseId), limit(5))),
      getDocs(query(collection(db, 'examAttempts'), where('courseId', '==', courseId), limit(5))),
      getDocs(query(collection(db, 'submissions'), where('courseId', '==', courseId), limit(5))),
      getDocs(query(collection(db, 'certificates'), where('courseId', '==', courseId), limit(5))),
    ]);

    const historyCounts = {
      enrollments: enrSnap.size,
      grades: grdSnap.size,
      examAttempts: attSnap.size,
      submissions: subSnap.size,
      certificates: certSnap.size,
    };
    const hasHistory =
      historyCounts.enrollments > 0 ||
      historyCounts.grades > 0 ||
      historyCounts.examAttempts > 0 ||
      historyCounts.submissions > 0 ||
      historyCounts.certificates > 0;

    if (hasHistory) {
      await setCourseStatus(courseId, 'arquivado');
      return {
        action: 'archived',
        reason:
          'Este curso possui histórico acadêmico vinculado (matrículas, notas, provas, trabalhos ou certificados). Por segurança, ele foi ARQUIVADO em vez de excluído.',
        removedDocs: 0,
        historyCounts,
      };
    }

    const [keysSnap, qsSnap, exSnap, asgSnap, lesSnap, matSnap, modSnap] = await Promise.all([
      getDocs(query(collection(db, 'questionKeys'), where('courseId', '==', courseId), limit(500))),
      getDocs(query(collection(db, 'questions'), where('courseId', '==', courseId), limit(500))),
      getDocs(query(collection(db, 'exams'), where('courseId', '==', courseId), limit(200))),
      getDocs(query(collection(db, 'assignments'), where('courseId', '==', courseId), limit(200))),
      getDocs(query(collection(db, 'lessons'), where('courseId', '==', courseId), limit(500))),
      getDocs(query(collection(db, 'materials'), where('courseId', '==', courseId), limit(500))),
      getDocs(query(collection(db, 'modules'), where('courseId', '==', courseId), limit(200))),
    ]);

    const childRefs: DocumentReference[] = [
      ...keysSnap.docs.map((d) => d.ref),
      ...qsSnap.docs.map((d) => d.ref),
      ...exSnap.docs.map((d) => d.ref),
      ...asgSnap.docs.map((d) => d.ref),
      ...lesSnap.docs.map((d) => d.ref),
      ...matSnap.docs.map((d) => d.ref),
      ...modSnap.docs.map((d) => d.ref),
    ];

    if (childRefs.length > 0) {
      await deleteRefsInChunks(childRefs);
    }
    await deleteDoc(doc(db, 'courses', courseId));

    return {
      action: 'deleted',
      reason: 'Curso sem histórico acadêmico excluído juntamente com seus módulos, aulas, materiais e avaliações.',
      removedDocs: childRefs.length + 1,
      historyCounts,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `courses/${courseId}`);
  }
}

export async function assignCourseProfessor(
  courseId: string,
  professorId: string,
  professorName: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'courses', courseId), {
      professorId: professorId.trim(),
      professorName: professorName.trim().slice(0, 120),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `courses/${courseId}`);
  }
}

export async function fetchProfessorCourses(professorId: string): Promise<Course[]> {
  try {
    const q = query(
      collection(db, 'courses'),
      where('professorId', '==', professorId),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as Course)
      .sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'courses');
  }
}

export async function updateModuleReleaseDate(
  moduleId: string,
  releaseDate: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'modules', moduleId), {
      releaseDate: releaseDate.trim().slice(0, 40),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `modules/${moduleId}`);
  }
}

export async function createModule(input: {
  courseId: string;
  order: number;
  title: string;
  description: string;
  workloadHours: number;
  requiredReading?: string;
  releaseDate?: string;
}): Promise<void> {
  const id = makeId('mod');
  const payload: Record<string, unknown> = {
    id,
    courseId: input.courseId,
    order: Math.max(1, Math.min(100, Math.round(input.order))),
    title: input.title.trim().slice(0, 160),
    description: input.description.trim().slice(0, 500),
    workloadHours: Math.max(1, Math.min(500, Math.round(input.workloadHours))),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (input.requiredReading?.trim()) {
    payload.requiredReading = input.requiredReading.trim().slice(0, 600);
  }
  if (input.releaseDate?.trim()) {
    payload.releaseDate = input.releaseDate.trim().slice(0, 40);
  }
  try {
    await setDoc(doc(db, 'modules', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `modules/${id}`);
  }
}

export async function updateModule(
  moduleId: string,
  updates: {
    order?: number;
    title?: string;
    description?: string;
    workloadHours?: number;
    requiredReading?: string;
    releaseDate?: string;
  }
): Promise<void> {
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (updates.order !== undefined) payload.order = Math.max(1, Math.min(100, Math.round(updates.order)));
  if (updates.title !== undefined) payload.title = updates.title.trim().slice(0, 160);
  if (updates.description !== undefined) payload.description = updates.description.trim().slice(0, 500);
  if (updates.workloadHours !== undefined) {
    payload.workloadHours = Math.max(1, Math.min(500, Math.round(updates.workloadHours)));
  }
  if (updates.requiredReading !== undefined) {
    payload.requiredReading = updates.requiredReading.trim().slice(0, 600);
  }
  if (updates.releaseDate !== undefined) {
    payload.releaseDate = updates.releaseDate.trim().slice(0, 40);
  }
  try {
    await updateDoc(doc(db, 'modules', moduleId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `modules/${moduleId}`);
  }
}

export async function deleteModule(moduleId: string, courseId?: string): Promise<number> {
  try {
    let resolvedCourseId = courseId;
    if (!resolvedCourseId) {
      const modSnap = await getDoc(doc(db, 'modules', moduleId));
      if (!modSnap.exists()) return 0;
      resolvedCourseId = (modSnap.data() as CourseModule).courseId;
    }

    const [grdSnap, attSnap, subSnap] = await Promise.all([
      getDocs(query(collection(db, 'grades'), where('courseId', '==', resolvedCourseId), limit(500))),
      getDocs(query(collection(db, 'examAttempts'), where('courseId', '==', resolvedCourseId), limit(500))),
      getDocs(query(collection(db, 'submissions'), where('courseId', '==', resolvedCourseId), limit(500))),
    ]);

    const hasHistory =
      grdSnap.docs.some((d) => d.data().moduleId === moduleId) ||
      attSnap.docs.some((d) => d.data().moduleId === moduleId) ||
      subSnap.docs.some((d) => d.data().moduleId === moduleId);

    if (hasHistory) {
      throw new Error(
        'Este módulo possui histórico acadêmico (notas, tentativas de prova ou trabalhos enviados) e não pode ser excluído. Preserve o módulo ou arquive o curso.'
      );
    }

    const [exSnap, asgSnap, lesSnap, matSnap, qsSnap, keysSnap] = await Promise.all([
      getDocs(query(collection(db, 'exams'), where('courseId', '==', resolvedCourseId), limit(200))),
      getDocs(query(collection(db, 'assignments'), where('courseId', '==', resolvedCourseId), limit(200))),
      getDocs(query(collection(db, 'lessons'), where('courseId', '==', resolvedCourseId), limit(500))),
      getDocs(query(collection(db, 'materials'), where('courseId', '==', resolvedCourseId), limit(500))),
      getDocs(query(collection(db, 'questions'), where('courseId', '==', resolvedCourseId), limit(500))),
      getDocs(query(collection(db, 'questionKeys'), where('courseId', '==', resolvedCourseId), limit(500))),
    ]);

    const modExams = exSnap.docs.filter((d) => d.data().moduleId === moduleId);
    const modExamIds = new Set(modExams.map((d) => d.id));
    const childRefs: DocumentReference[] = [
      ...keysSnap.docs.filter((d) => modExamIds.has(d.data().examId)).map((d) => d.ref),
      ...qsSnap.docs.filter((d) => modExamIds.has(d.data().examId)).map((d) => d.ref),
      ...modExams.map((d) => d.ref),
      ...asgSnap.docs.filter((d) => d.data().moduleId === moduleId).map((d) => d.ref),
      ...lesSnap.docs.filter((d) => d.data().moduleId === moduleId).map((d) => d.ref),
      ...matSnap.docs.filter((d) => d.data().moduleId === moduleId).map((d) => d.ref),
    ];

    if (childRefs.length > 0) {
      await deleteRefsInChunks(childRefs);
    }
    await deleteDoc(doc(db, 'modules', moduleId));
    return childRefs.length + 1;
  } catch (error) {
    if (error instanceof Error && error.message.includes('histórico acadêmico')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.DELETE, `modules/${moduleId}`);
  }
}

// Explicit admin-triggered seeding of the official COMBAVE curriculum (never run automatically on mount)
export async function seedOfficialCatalog(): Promise<{ coursesCount: number; modulesCount: number }> {
  try {
    // Load existing IDs once so repeat clicks update without mutating immutable createdAt
    const [existingCoursesSnap, existingModulesSnap] = await Promise.all([
      getDocs(query(collection(db, 'courses'), limit(100))),
      getDocs(query(collection(db, 'modules'), limit(200))),
    ]);
    const existingCourseIds = new Set(existingCoursesSnap.docs.map((d) => d.id));
    const existingModuleIds = new Set(existingModulesSnap.docs.map((d) => d.id));

    // Commit parent courses first so module foreign-key rules always succeed
    const coursesBatch = writeBatch(db);
    for (const course of OFFICIAL_CURRICULUM) {
      const courseRef = doc(db, 'courses', course.id);
      const baseData = {
        title: course.title,
        slug: course.slug,
        category: course.category,
        summary: course.summary,
        durationMonths: course.durationMonths,
        workloadHours: course.workloadHours,
        minPassingGrade: course.minPassingGrade,
        examWeight: course.examWeight,
        assignmentWeight: course.assignmentWeight,
        issuerType: course.issuerType,
        published: course.published,
        order: course.order,
        updatedAt: serverTimestamp(),
      };
      if (existingCourseIds.has(course.id)) {
        coursesBatch.update(courseRef, baseData);
      } else {
        coursesBatch.set(courseRef, { id: course.id, ...baseData, createdAt: serverTimestamp() });
      }
    }
    await coursesBatch.commit();

    const modulesBatch = writeBatch(db);
    let modulesCount = 0;
    for (const course of OFFICIAL_CURRICULUM) {
      for (const mod of course.modules) {
        const modRef = doc(db, 'modules', mod.id);
        const modBase = {
          order: mod.order,
          title: mod.title,
          description: mod.description,
          workloadHours: mod.workloadHours,
          requiredReading: mod.requiredReading,
          updatedAt: serverTimestamp(),
        };
        if (existingModuleIds.has(mod.id)) {
          modulesBatch.update(modRef, modBase);
        } else {
          modulesBatch.set(modRef, {
            id: mod.id,
            courseId: course.id,
            ...modBase,
            createdAt: serverTimestamp(),
          });
        }
        modulesCount += 1;
      }
    }
    await modulesBatch.commit();

    return { coursesCount: OFFICIAL_CURRICULUM.length, modulesCount };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'courses/seed');
  }
}

// --- Users (Admin only for list/role change) ---
export async function fetchAllUsers(): Promise<UserProfile[]> {
  try {
    const q = query(collection(db, 'users'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as UserProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export async function updateUserRoleOrStatus(
  uid: string,
  updates: { role?: UserRole; status?: UserStatus }
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

// --- Enrollments ---
export async function fetchStudentEnrollments(studentId: string): Promise<Enrollment[]> {
  try {
    const q = query(
      collection(db, 'enrollments'),
      where('studentId', '==', studentId),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Enrollment);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'enrollments');
  }
}

export async function fetchAllEnrollments(): Promise<Enrollment[]> {
  try {
    const q = query(collection(db, 'enrollments'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Enrollment);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'enrollments');
  }
}

export async function fetchCourseEnrollments(courseId: string): Promise<Enrollment[]> {
  try {
    const q = query(
      collection(db, 'enrollments'),
      where('courseId', '==', courseId),
      limit(200)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Enrollment);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'enrollments');
  }
}

export async function enrollInCourse(params: {
  studentId: string;
  studentName: string;
  courseId: string;
  courseTitle: string;
}): Promise<void> {
  const enrollmentId = `${params.studentId}_${params.courseId}`;
  const rawName = params.studentName.trim();
  const safeStudentName = rawName.length >= 2 ? rawName.slice(0, 120) : 'Aluno COMBAVE';

  // Ensure the JWT carries the latest email_verified claim right after email confirmation
  if (auth.currentUser && auth.currentUser.uid === params.studentId) {
    await auth.currentUser.reload();
    if (auth.currentUser.emailVerified) {
      const tokenResult = await auth.currentUser.getIdTokenResult();
      if (tokenResult.claims.email_verified !== true) {
        await auth.currentUser.getIdToken(true);
      }
    }
  }

  try {
    await setDoc(doc(db, 'enrollments', enrollmentId), {
      id: enrollmentId,
      studentId: params.studentId,
      studentName: safeStudentName,
      courseId: params.courseId,
      courseTitle: params.courseTitle.trim().slice(0, 160),
      status: 'ativa',
      progressPercent: 0,
      completedModuleIds: [],
      completedLessonIds: [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `enrollments/${enrollmentId}`);
  }
}

export async function updateEnrollmentProgress(
  enrollmentId: string,
  completedModuleIds: string[],
  totalModules: number
): Promise<void> {
  const safeIds = completedModuleIds.slice(0, 60);
  const progressPercent =
    totalModules > 0 ? Math.min(100, Math.round((safeIds.length / totalModules) * 100)) : 0;
  try {
    await updateDoc(doc(db, 'enrollments', enrollmentId), {
      completedModuleIds: safeIds,
      progressPercent,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `enrollments/${enrollmentId}`);
  }
}

export async function updateEnrollmentLessonProgress(
  enrollmentId: string,
  completedLessonIds: string[],
  completedModuleIds: string[],
  totalUnits: number
): Promise<void> {
  const safeLessons = completedLessonIds.slice(0, 300);
  const safeModules = completedModuleIds.slice(0, 60);
  const doneCount = totalUnits > 0 ? safeLessons.length : safeModules.length;
  const progressPercent =
    totalUnits > 0 ? Math.min(100, Math.round((doneCount / totalUnits) * 100)) : 0;
  try {
    await updateDoc(doc(db, 'enrollments', enrollmentId), {
      completedLessonIds: safeLessons,
      completedModuleIds: safeModules,
      progressPercent,
      selfDeclaredProgressPercent: progressPercent,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `enrollments/${enrollmentId}`);
  }
}

/**
 * Recalcula a conclusão acadêmica VALIDADA com base exclusivamente nas notas aprovadas.
 * Deve ser executada apenas por professor atribuído ou administrador.
 */
export async function recalculateValidatedEnrollmentProgress(
  studentId: string,
  courseId: string
): Promise<void> {
  const enrollmentId = `${studentId}_${courseId}`;
  const enrollmentRef = doc(db, 'enrollments', enrollmentId);
  try {
    const [enrSnap, modsSnap, gradesSnap] = await Promise.all([
      getDoc(enrollmentRef),
      getDocs(query(collection(db, 'modules'), where('courseId', '==', courseId), limit(100))),
      getDocs(query(collection(db, 'grades'), where('courseId', '==', courseId), limit(500))),
    ]);
    if (!enrSnap.exists()) return;

    const moduleIds = modsSnap.docs.map((d) => d.id);
    const approvedModuleIds = Array.from(
      new Set(
        gradesSnap.docs
          .map((d) => d.data() as GradeRecord)
          .filter((g) => g.studentId === studentId && g.status === 'aprovado')
          .map((g) => g.moduleId)
      )
    ).slice(0, 60);

    const validatedProgressPercent =
      moduleIds.length > 0
        ? Math.min(100, Math.round((approvedModuleIds.length / moduleIds.length) * 100))
        : 0;

    const academicCompletionStatus =
      moduleIds.length > 0 && approvedModuleIds.length >= moduleIds.length
        ? 'concluido_validado'
        : 'em_andamento';

    await updateDoc(enrollmentRef, {
      validatedCompletedModuleIds: approvedModuleIds,
      validatedProgressPercent,
      academicCompletionStatus,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Atualização secundária não deve impedir o salvamento da nota principal
  }
}

// --- Grades ---
export async function fetchStudentGrades(studentId: string): Promise<GradeRecord[]> {
  try {
    const q = query(
      collection(db, 'grades'),
      where('studentId', '==', studentId),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as GradeRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'grades');
  }
}

export async function fetchCourseGrades(courseId: string): Promise<GradeRecord[]> {
  try {
    const q = query(collection(db, 'grades'), where('courseId', '==', courseId), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as GradeRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'grades');
  }
}

export async function fetchAllGrades(): Promise<GradeRecord[]> {
  try {
    const q = query(collection(db, 'grades'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as GradeRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'grades');
  }
}

export async function recordModuleGrade(input: {
  studentId: string;
  studentName: string;
  courseId: string;
  moduleId: string;
  moduleTitle: string;
  examScore?: number;
  assignmentScore?: number;
  recoveryScore?: number;
  note?: string;
  criteria?: ApprovalCriteria;
}): Promise<void> {
  const id = `${input.studentId}_${input.moduleId}`;
  const refDoc = doc(db, 'grades', id);

  try {
    const existingSnap = await getDoc(refDoc);
    const existingData = existingSnap.exists() ? (existingSnap.data() as GradeRecord) : null;

    const mergedExam =
      typeof input.examScore === 'number' && !Number.isNaN(input.examScore)
        ? Math.max(0, Math.min(10, input.examScore))
        : existingData?.examScore;

    const mergedAssignment =
      typeof input.assignmentScore === 'number' && !Number.isNaN(input.assignmentScore)
        ? Math.max(0, Math.min(10, input.assignmentScore))
        : existingData?.assignmentScore;

    const mergedRecovery =
      typeof input.recoveryScore === 'number' && !Number.isNaN(input.recoveryScore)
        ? Math.max(0, Math.min(10, input.recoveryScore))
        : existingData?.recoveryScore;

    let effectiveCriteria = input.criteria;
    if (!effectiveCriteria) {
      const courseSnap = await getDoc(doc(db, 'courses', input.courseId));
      if (courseSnap.exists()) {
        const cData = courseSnap.data() as Course;
        effectiveCriteria = {
          examWeight: cData.examWeight,
          assignmentWeight: cData.assignmentWeight,
          minPassingGrade: cData.minPassingGrade,
        };
      }
    }

    const { baseAverage, finalAverage, status } = calculateModuleAverage(
      mergedExam,
      mergedAssignment,
      mergedRecovery,
      effectiveCriteria
    );

    const dateStamp = new Date().toLocaleDateString('pt-BR');
    const summaryParts = [dateStamp];
    if (typeof mergedExam === 'number') summaryParts.push(`Prova ${mergedExam.toFixed(1)}`);
    if (typeof mergedAssignment === 'number') summaryParts.push(`Trab. ${mergedAssignment.toFixed(1)}`);
    if (typeof mergedRecovery === 'number') summaryParts.push(`Rec. ${mergedRecovery.toFixed(1)}`);
    summaryParts.push(`Status: ${status}`);
    if (input.note?.trim()) summaryParts.push(input.note.trim().slice(0, 60));

    const prevHistory = Array.isArray(existingData?.history) ? existingData.history : [];
    const history = [...prevHistory.slice(-29), summaryParts.join(' · ')];

    const basePayload: Record<string, unknown> = {
      studentName: input.studentName.trim().slice(0, 120),
      moduleTitle: input.moduleTitle.trim().slice(0, 160),
      status,
      history,
      updatedAt: serverTimestamp(),
    };
    if (typeof mergedExam === 'number') basePayload.examScore = mergedExam;
    if (typeof mergedAssignment === 'number') basePayload.assignmentScore = mergedAssignment;
    if (typeof mergedRecovery === 'number') basePayload.recoveryScore = mergedRecovery;
    if (baseAverage !== null) basePayload.previousAverage = baseAverage;
    if (finalAverage !== null) basePayload.finalAverage = finalAverage;

    if (existingSnap.exists()) {
      await updateDoc(refDoc, basePayload);
    } else {
      await setDoc(refDoc, {
        id,
        studentId: input.studentId,
        courseId: input.courseId,
        moduleId: input.moduleId,
        ...basePayload,
      });
    }

    await recalculateValidatedEnrollmentProgress(input.studentId, input.courseId);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `grades/${id}`);
  }
}

// --- Certificates ---
export async function fetchStudentCertificates(studentId: string): Promise<CertificateRecord[]> {
  try {
    const q = query(
      collection(db, 'certificates'),
      where('studentId', '==', studentId),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as CertificateRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'certificates');
  }
}

export async function fetchAllCertificates(): Promise<CertificateRecord[]> {
  try {
    const q = query(collection(db, 'certificates'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as CertificateRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'certificates');
  }
}

function secureRandomCode(length: number): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return out;
}

export async function issueCertificate(input: {
  studentId: string;
  studentName: string;
  courseId: string;
  courseTitle: string;
  workloadHours: number;
  completedAt: string;
  issuerType: IssuerType;
  partnerInstitution?: string;
  institutionalSignature: string;
}): Promise<{ certificateNumber: string; authenticityCode: string }> {
  const year = new Date().getFullYear();
  const certificateNumber = `COMBAVE-${year}-${secureRandomCode(8)}`;
  const authenticityCode = `ITC-${year}-${secureRandomCode(10)}`;

  const certData: Record<string, unknown> = {
    id: certificateNumber,
    certificateNumber,
    authenticityCode,
    studentId: input.studentId,
    studentName: input.studentName.trim().slice(0, 120),
    courseId: input.courseId,
    courseTitle: input.courseTitle.trim().slice(0, 160),
    workloadHours: Math.max(1, Math.min(2000, Math.round(input.workloadHours))),
    completedAt: input.completedAt.trim().slice(0, 40),
    issuerType: input.issuerType,
    institutionalSignature: input.institutionalSignature.trim().slice(0, 160),
    status: 'emitido',
    createdAt: serverTimestamp(),
  };

  const verificationData: Record<string, unknown> = {
    authenticityCode,
    certificateNumber,
    studentName: input.studentName.trim().slice(0, 120),
    courseTitle: input.courseTitle.trim().slice(0, 160),
    workloadHours: Math.max(1, Math.min(2000, Math.round(input.workloadHours))),
    completedAt: input.completedAt.trim().slice(0, 40),
    issuerType: input.issuerType,
    institutionalSignature: input.institutionalSignature.trim().slice(0, 160),
    status: 'emitido',
    createdAt: serverTimestamp(),
  };

  if (input.issuerType === 'parceiro' && input.partnerInstitution?.trim()) {
    certData.partnerInstitution = input.partnerInstitution.trim().slice(0, 160);
    verificationData.partnerInstitution = input.partnerInstitution.trim().slice(0, 160);
  }

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'certificateVerifications', authenticityCode), verificationData);
    batch.set(doc(db, 'certificates', certificateNumber), certData);
    await batch.commit();
    return { certificateNumber, authenticityCode };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `certificates/${certificateNumber}`);
  }
}

export async function revokeCertificate(
  certificateId: string,
  authenticityCode: string
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'certificates', certificateId), { status: 'revogado' });
    batch.update(doc(db, 'certificateVerifications', authenticityCode), { status: 'revogado' });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `certificates/${certificateId}`);
  }
}

export async function deleteCertificateAtomically(
  certificateId: string,
  authenticityCode: string
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'certificateVerifications', authenticityCode));
    batch.delete(doc(db, 'certificates', certificateId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `certificates/${certificateId}`);
  }
}

export async function verifyCertificateCode(code: string): Promise<CertificateVerification | null> {
  const cleanCode = code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (!cleanCode || cleanCode.length < 6) return null;
  try {
    const snap = await getDoc(doc(db, 'certificateVerifications', cleanCode));
    if (!snap.exists()) return null;
    return snap.data() as CertificateVerification;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `certificateVerifications/${cleanCode}`);
  }
}

// --- Announcements ---
export async function fetchPublicAnnouncements(): Promise<Announcement[]> {
  try {
    const q = query(
      collection(db, 'announcements'),
      where('audience', '==', 'publico'),
      limit(10)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Announcement);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'announcements');
  }
}

export async function fetchStudentAnnouncements(): Promise<Announcement[]> {
  try {
    const q = query(
      collection(db, 'announcements'),
      where('audience', 'in', ['publico', 'alunos']),
      limit(15)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Announcement);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'announcements');
  }
}

export async function fetchAllAnnouncements(): Promise<Announcement[]> {
  try {
    const q = query(collection(db, 'announcements'), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Announcement);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'announcements');
  }
}

export async function createAnnouncement(input: {
  title: string;
  body: string;
  audience: AnnouncementAudience;
  authorId: string;
  authorName: string;
}): Promise<void> {
  const id = makeId('aviso');
  try {
    await setDoc(doc(db, 'announcements', id), {
      id,
      title: input.title.trim().slice(0, 160),
      body: input.body.trim().slice(0, 1500),
      audience: input.audience,
      authorId: input.authorId,
      authorName: input.authorName.trim().slice(0, 120),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `announcements/${id}`);
  }
}
