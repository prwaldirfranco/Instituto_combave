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
  writeBatch,
} from 'firebase/firestore';
import {
  Assignment,
  Exam,
  ExamAttempt,
  ExamQuestion,
  Lesson,
  Material,
  MaterialType,
  QuestionKey,
  QuestionType,
  Submission,
  SubmissionStatus,
  makeExamAttemptId,
  validateMaterialInput,
} from '../types/academic';
import { db, handleFirestoreError, OperationType } from './firebase';

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

// --- Lessons ---
export async function fetchCourseLessons(courseId: string): Promise<Lesson[]> {
  try {
    const q = query(collection(db, 'lessons'), where('courseId', '==', courseId), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Lesson).sort((a, b) => a.order - b.order);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'lessons');
  }
}

export async function createLesson(input: {
  courseId: string;
  moduleId: string;
  order: number;
  discipline?: string;
  title: string;
  contentSummary?: string;
  contentText?: string;
  videoUrl?: string;
  durationMinutes: number;
  releaseDate?: string;
}): Promise<Lesson> {
  const id = makeId('aula');
  const payload: Record<string, unknown> = {
    id,
    courseId: input.courseId,
    moduleId: input.moduleId,
    order: Math.max(1, Math.min(200, Math.round(input.order))),
    title: input.title.trim().slice(0, 160),
    durationMinutes: Math.max(1, Math.min(600, Math.round(input.durationMinutes))),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (input.discipline?.trim()) payload.discipline = input.discipline.trim().slice(0, 120);
  if (input.contentSummary?.trim()) payload.contentSummary = input.contentSummary.trim().slice(0, 1200);
  if (input.contentText?.trim()) payload.contentText = input.contentText.trim().slice(0, 4000);
  if (input.videoUrl?.trim()) payload.videoUrl = input.videoUrl.trim().slice(0, 400);
  if (input.releaseDate?.trim()) payload.releaseDate = input.releaseDate.trim().slice(0, 40);

  try {
    await setDoc(doc(db, 'lessons', id), payload);
    return {
      id,
      courseId: input.courseId,
      moduleId: input.moduleId,
      order: payload.order as number,
      discipline: payload.discipline as string | undefined,
      title: payload.title as string,
      contentSummary: payload.contentSummary as string | undefined,
      contentText: payload.contentText as string | undefined,
      videoUrl: payload.videoUrl as string | undefined,
      durationMinutes: payload.durationMinutes as number,
      releaseDate: payload.releaseDate as string | undefined,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `lessons/${id}`);
  }
}

export async function updateLesson(
  lessonId: string,
  updates: {
    order?: number;
    discipline?: string;
    title?: string;
    contentSummary?: string;
    contentText?: string;
    videoUrl?: string;
    durationMinutes?: number;
    releaseDate?: string;
  }
): Promise<void> {
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (updates.order !== undefined) payload.order = Math.max(1, Math.min(200, Math.round(updates.order)));
  if (updates.discipline !== undefined) payload.discipline = updates.discipline.trim().slice(0, 120);
  if (updates.title !== undefined) payload.title = updates.title.trim().slice(0, 160);
  if (updates.contentSummary !== undefined) payload.contentSummary = updates.contentSummary.trim().slice(0, 1200);
  if (updates.contentText !== undefined) payload.contentText = updates.contentText.trim().slice(0, 4000);
  if (updates.videoUrl !== undefined) payload.videoUrl = updates.videoUrl.trim().slice(0, 400);
  if (updates.durationMinutes !== undefined) {
    payload.durationMinutes = Math.max(1, Math.min(600, Math.round(updates.durationMinutes)));
  }
  if (updates.releaseDate !== undefined) payload.releaseDate = updates.releaseDate.trim().slice(0, 40);

  try {
    await updateDoc(doc(db, 'lessons', lessonId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `lessons/${lessonId}`);
  }
}

export async function deleteLesson(lessonId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'lessons', lessonId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `lessons/${lessonId}`);
  }
}

// --- Materials (Apostilas / Leituras) ---
export async function fetchCourseMaterials(courseId: string): Promise<Material[]> {
  try {
    const q = query(collection(db, 'materials'), where('courseId', '==', courseId), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Material);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'materials');
  }
}

export async function createMaterial(input: {
  courseId: string;
  moduleId: string;
  title: string;
  materialType: MaterialType;
  fileUrl: string;
  storagePath?: string;
  description?: string;
}): Promise<void> {
  const check = validateMaterialInput({
    title: input.title,
    fileUrl: input.fileUrl,
  });
  if (!check.valid) {
    throw new Error(check.error || 'Dados do material inválidos.');
  }

  const id = makeId('mat');
  const payload: Record<string, unknown> = {
    id,
    courseId: input.courseId,
    moduleId: input.moduleId,
    title: check.cleanTitle,
    materialType: input.materialType,
    fileUrl: check.cleanUrl,
    createdAt: serverTimestamp(),
  };
  if (input.storagePath?.trim()) payload.storagePath = input.storagePath.trim().slice(0, 400);
  if (input.description?.trim()) payload.description = input.description.trim().slice(0, 400);

  try {
    await setDoc(doc(db, 'materials', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `materials/${id}`);
  }
}

export async function deleteMaterial(materialId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'materials', materialId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `materials/${materialId}`);
  }
}

// --- Exams ---
export async function fetchCourseExams(courseId: string, onlyPublished = false): Promise<Exam[]> {
  try {
    const constraints = onlyPublished
      ? [where('courseId', '==', courseId), where('published', '==', true), limit(100)]
      : [where('courseId', '==', courseId), limit(100)];
    const q = query(collection(db, 'exams'), ...constraints);
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Exam);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'exams');
  }
}

export async function createExam(input: {
  courseId: string;
  moduleId: string;
  title: string;
  instructions?: string;
  durationMinutes: number;
  maxAttempts: number;
  weight?: number;
  published: boolean;
}): Promise<string> {
  const id = makeId('prova');
  const payload: Record<string, unknown> = {
    id,
    courseId: input.courseId,
    moduleId: input.moduleId,
    title: input.title.trim().slice(0, 160),
    durationMinutes: Math.max(5, Math.min(240, Math.round(input.durationMinutes))),
    maxAttempts: Math.max(1, Math.min(10, Math.round(input.maxAttempts))),
    weight: Math.max(0, Math.min(100, Number(input.weight ?? 60))),
    published: input.published,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (input.instructions?.trim()) {
    payload.instructions = input.instructions.trim().slice(0, 1200);
  }
  try {
    await setDoc(doc(db, 'exams', id), payload);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `exams/${id}`);
  }
}

export async function toggleExamPublished(examId: string, published: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'exams', examId), {
      published,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `exams/${examId}`);
  }
}

export async function deleteExam(examId: string, courseId?: string): Promise<void> {
  try {
    let resolvedCourseId = courseId;
    if (!resolvedCourseId) {
      const exSnap = await getDoc(doc(db, 'exams', examId));
      if (!exSnap.exists()) return;
      resolvedCourseId = (exSnap.data() as Exam).courseId;
    }

    const attSnap = await getDocs(
      query(collection(db, 'examAttempts'), where('courseId', '==', resolvedCourseId), limit(500))
    );
    const hasAttempts = attSnap.docs.some((d) => d.data().examId === examId);
    if (hasAttempts) {
      throw new Error(
        'Esta prova já possui tentativas registradas por alunos. Oculte-a como rascunho em vez de excluí-la para preservar o histórico acadêmico.'
      );
    }

    const [qsSnap, keysSnap] = await Promise.all([
      getDocs(query(collection(db, 'questions'), where('courseId', '==', resolvedCourseId), limit(500))),
      getDocs(query(collection(db, 'questionKeys'), where('courseId', '==', resolvedCourseId), limit(500))),
    ]);

    const batch = writeBatch(db);
    keysSnap.docs.filter((d) => d.data().examId === examId).forEach((d) => batch.delete(d.ref));
    qsSnap.docs.filter((d) => d.data().examId === examId).forEach((d) => batch.delete(d.ref));
    batch.delete(doc(db, 'exams', examId));
    await batch.commit();
  } catch (error) {
    if (error instanceof Error && error.message.includes('histórico acadêmico')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.DELETE, `exams/${examId}`);
  }
}

// --- Questions + Protected Answer Keys ---
export async function fetchExamQuestions(courseId: string, examId: string): Promise<ExamQuestion[]> {
  try {
    const q = query(
      collection(db, 'questions'),
      where('courseId', '==', courseId),
      where('examId', '==', examId),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ExamQuestion).sort((a, b) => a.order - b.order);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'questions');
  }
}

export async function fetchExamQuestionKeys(courseId: string, examId: string): Promise<QuestionKey[]> {
  try {
    const q = query(
      collection(db, 'questionKeys'),
      where('courseId', '==', courseId),
      where('examId', '==', examId),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as QuestionKey);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'questionKeys');
  }
}

export async function createQuestionWithKey(input: {
  examId: string;
  courseId: string;
  questionType: QuestionType;
  prompt: string;
  options: string[];
  correctIndex: number;
  points: number;
  order: number;
}): Promise<void> {
  const id = makeId('qst');
  const cleanOptions =
    input.questionType === 'verdadeiro_falso'
      ? ['Verdadeiro', 'Falso']
      : input.options.map((o) => o.trim()).filter(Boolean).slice(0, 6);

  const batch = writeBatch(db);
  batch.set(doc(db, 'questions', id), {
    id,
    examId: input.examId,
    courseId: input.courseId,
    questionType: input.questionType,
    prompt: input.prompt.trim().slice(0, 800),
    options: cleanOptions,
    points: Math.max(0.1, Math.min(100, Number(input.points))),
    order: Math.max(1, Math.min(200, Math.round(input.order))),
    createdAt: serverTimestamp(),
  });
  batch.set(doc(db, 'questionKeys', id), {
    id,
    examId: input.examId,
    courseId: input.courseId,
    correctIndex: Math.max(0, Math.min(cleanOptions.length - 1, Math.round(input.correctIndex))),
    points: Math.max(0.1, Math.min(100, Number(input.points))),
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `questions/${id}`);
  }
}

export async function deleteQuestionWithKey(questionId: string): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'questions', questionId));
  batch.delete(doc(db, 'questionKeys', questionId));
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `questions/${questionId}`);
  }
}

// --- Exam Attempts ---
export async function fetchStudentAttempts(studentId: string): Promise<ExamAttempt[]> {
  try {
    const q = query(
      collection(db, 'examAttempts'),
      where('studentId', '==', studentId),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ExamAttempt);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'examAttempts');
  }
}

export async function fetchCourseAttempts(courseId: string): Promise<ExamAttempt[]> {
  try {
    const q = query(
      collection(db, 'examAttempts'),
      where('courseId', '==', courseId),
      limit(200)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ExamAttempt);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'examAttempts');
  }
}

export async function startExamAttempt(input: {
  examId: string;
  courseId: string;
  moduleId: string;
  studentId: string;
  studentName: string;
  attemptNumber: number;
  maxAttempts?: number;
}): Promise<string> {
  const safeAttemptNumber = Math.max(1, Math.min(10, Math.round(input.attemptNumber)));
  if (typeof input.maxAttempts === 'number' && safeAttemptNumber > input.maxAttempts) {
    throw new Error('Você já atingiu o limite máximo de tentativas desta avaliação.');
  }

  const id = makeExamAttemptId(input.studentId, input.examId, safeAttemptNumber);
  const refDoc = doc(db, 'examAttempts', id);
  try {
    const existingSnap = await getDoc(refDoc);
    if (existingSnap.exists()) {
      const existingData = existingSnap.data() as ExamAttempt;
      if (existingData.status === 'em_andamento') {
        return id;
      }
      throw new Error(
        `A tentativa #${safeAttemptNumber} já foi enviada e não pode ser duplicada.`
      );
    }

    await setDoc(refDoc, {
      id,
      examId: input.examId,
      courseId: input.courseId,
      moduleId: input.moduleId,
      studentId: input.studentId,
      studentName: input.studentName.trim().slice(0, 120),
      attemptNumber: safeAttemptNumber,
      status: 'em_andamento',
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('duplicada') || error.message.includes('limite máximo'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, `examAttempts/${id}`);
  }
}

export async function submitExamAttempt(
  attemptId: string,
  answers: Record<string, number>
): Promise<void> {
  try {
    await updateDoc(doc(db, 'examAttempts', attemptId), {
      answers,
      status: 'enviada',
      submittedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `examAttempts/${attemptId}`);
  }
}

/**
 * Correção automática executada somente por Administrador ou Professor atribuído,
 * mantendo o gabarito (questionKeys) estritamente inacessível aos alunos.
 */
export async function autoGradeAttemptByStaff(
  attempt: ExamAttempt
): Promise<{ normalizedScore: number; earned: number; maxScore: number }> {
  try {
    const keys = await fetchExamQuestionKeys(attempt.courseId, attempt.examId);
    if (keys.length === 0) {
      throw new Error('Esta prova não possui gabarito cadastrado.');
    }
    const answers = attempt.answers || {};
    let maxScore = 0;
    let earned = 0;
    for (const key of keys) {
      maxScore += key.points;
      if (answers[key.id] === key.correctIndex) {
        earned += key.points;
      }
    }
    const normalizedScore =
      maxScore > 0 ? Math.round((earned / maxScore) * 10 * 100) / 100 : 0;

    await updateDoc(doc(db, 'examAttempts', attempt.id), {
      score: Math.max(0, Math.min(10, normalizedScore)),
      maxScore: Math.round(maxScore * 100) / 100,
      autoGraded: true,
      status: 'finalizada',
      gradedAt: serverTimestamp(),
    });

    return { normalizedScore, earned, maxScore };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `examAttempts/${attempt.id}`);
  }
}

// --- Assignments ---
export async function fetchCourseAssignments(courseId: string): Promise<Assignment[]> {
  try {
    const q = query(collection(db, 'assignments'), where('courseId', '==', courseId), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Assignment);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'assignments');
  }
}

export async function createAssignment(input: {
  courseId: string;
  moduleId: string;
  title: string;
  instructions?: string;
  weight?: number;
  dueDate?: string;
}): Promise<string> {
  const id = makeId('trab');
  const payload: Record<string, unknown> = {
    id,
    courseId: input.courseId,
    moduleId: input.moduleId,
    title: input.title.trim().slice(0, 160),
    weight: Math.max(0, Math.min(100, Number(input.weight ?? 40))),
    createdAt: serverTimestamp(),
  };
  if (input.instructions?.trim()) {
    payload.instructions = input.instructions.trim().slice(0, 1500);
  }
  if (input.dueDate?.trim()) {
    payload.dueDate = input.dueDate.trim().slice(0, 40);
  }
  try {
    await setDoc(doc(db, 'assignments', id), payload);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `assignments/${id}`);
  }
}

export async function updateAssignment(
  assignmentId: string,
  updates: {
    title?: string;
    instructions?: string;
    weight?: number;
    dueDate?: string;
  }
): Promise<void> {
  const payload: Record<string, unknown> = {};
  if (updates.title !== undefined) payload.title = updates.title.trim().slice(0, 160);
  if (updates.instructions !== undefined) {
    payload.instructions = updates.instructions.trim().slice(0, 1500);
  }
  if (updates.weight !== undefined) {
    payload.weight = Math.max(0, Math.min(100, Number(updates.weight)));
  }
  if (updates.dueDate !== undefined) payload.dueDate = updates.dueDate.trim().slice(0, 40);
  try {
    await updateDoc(doc(db, 'assignments', assignmentId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `assignments/${assignmentId}`);
  }
}

export async function deleteAssignment(assignmentId: string, courseId?: string): Promise<void> {
  try {
    let resolvedCourseId = courseId;
    if (!resolvedCourseId) {
      const asgSnap = await getDoc(doc(db, 'assignments', assignmentId));
      if (!asgSnap.exists()) return;
      resolvedCourseId = (asgSnap.data() as Assignment).courseId;
    }

    const subSnap = await getDocs(
      query(collection(db, 'submissions'), where('courseId', '==', resolvedCourseId), limit(500))
    );
    const hasSubmissions = subSnap.docs.some((d) => d.data().assignmentId === assignmentId);
    if (hasSubmissions) {
      throw new Error(
        'Este trabalho já possui envios de alunos e não pode ser excluído para preservar o histórico acadêmico.'
      );
    }

    await deleteDoc(doc(db, 'assignments', assignmentId));
  } catch (error) {
    if (error instanceof Error && error.message.includes('histórico acadêmico')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.DELETE, `assignments/${assignmentId}`);
  }
}

// --- Submissions ---
export async function fetchStudentSubmissions(studentId: string): Promise<Submission[]> {
  try {
    const q = query(
      collection(db, 'submissions'),
      where('studentId', '==', studentId),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Submission);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'submissions');
  }
}

export async function fetchCourseSubmissions(courseId: string): Promise<Submission[]> {
  try {
    const q = query(collection(db, 'submissions'), where('courseId', '==', courseId), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Submission);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'submissions');
  }
}

export async function createOrResubmitAssignment(input: {
  existingSubmissionId?: string;
  assignmentId: string;
  courseId: string;
  moduleId: string;
  studentId: string;
  studentName: string;
  fileName: string;
  fileUrl: string;
  storagePath?: string;
  contentType?: string;
  fileSizeBytes?: number;
}): Promise<string> {
  if (input.existingSubmissionId) {
    const refDoc = doc(db, 'submissions', input.existingSubmissionId);
    const existingSnap = await getDoc(refDoc);
    if (existingSnap.exists() && existingSnap.data().status === 'devolvido') {
      const updates: Record<string, unknown> = {
        fileName: input.fileName.trim().slice(0, 180),
        fileUrl: input.fileUrl.trim().slice(0, 600),
        status: 'enviado',
        updatedAt: serverTimestamp(),
      };
      if (input.storagePath) updates.storagePath = input.storagePath.slice(0, 400);
      if (input.contentType) updates.contentType = input.contentType.slice(0, 120);
      if (typeof input.fileSizeBytes === 'number') updates.fileSizeBytes = input.fileSizeBytes;
      try {
        await updateDoc(refDoc, updates);
        return input.existingSubmissionId;
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `submissions/${input.existingSubmissionId}`);
      }
    }
  }

  const id = makeId('env');
  const payload: Record<string, unknown> = {
    id,
    assignmentId: input.assignmentId,
    courseId: input.courseId,
    moduleId: input.moduleId,
    studentId: input.studentId,
    studentName: input.studentName.trim().slice(0, 120),
    fileName: input.fileName.trim().slice(0, 180),
    fileUrl: input.fileUrl.trim().slice(0, 600),
    status: 'enviado',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (input.storagePath) payload.storagePath = input.storagePath.slice(0, 400);
  if (input.contentType) payload.contentType = input.contentType.slice(0, 120);
  if (typeof input.fileSizeBytes === 'number') payload.fileSizeBytes = input.fileSizeBytes;

  try {
    await setDoc(doc(db, 'submissions', id), payload);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `submissions/${id}`);
  }
}

export async function reviewSubmissionByStaff(input: {
  submissionId: string;
  status: SubmissionStatus;
  score?: number;
  feedback?: string;
}): Promise<void> {
  const updates: Record<string, unknown> = {
    status: input.status,
    updatedAt: serverTimestamp(),
  };
  if (typeof input.score === 'number' && !Number.isNaN(input.score)) {
    updates.score = Math.max(0, Math.min(10, input.score));
  }
  if (input.feedback !== undefined) {
    updates.feedback = input.feedback.trim().slice(0, 1500);
  }
  try {
    await updateDoc(doc(db, 'submissions', input.submissionId), updates);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `submissions/${input.submissionId}`);
  }
}
