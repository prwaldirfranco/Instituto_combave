import { Timestamp } from 'firebase/firestore';

export type UserRole = 'admin' | 'professor' | 'aluno';
export type UserStatus = 'ativo' | 'inativo';
export type CourseCategory = 'formacao_completa' | 'curso_livre';
export type IssuerType = 'proprio' | 'parceiro';
export type EnrollmentStatus = 'ativa' | 'concluida' | 'trancada';
export type GradeStatus = 'pendente' | 'em_recuperacao' | 'aprovado' | 'reprovado';
export type AnnouncementAudience = 'publico' | 'alunos' | 'professores';
export type MaterialType = 'apostila_pdf' | 'leitura_obrigatoria' | 'complementar';
export type QuestionType = 'multipla_escolha' | 'verdadeiro_falso';
export type AttemptStatus = 'em_andamento' | 'enviada' | 'finalizada';
export type SubmissionStatus = 'enviado' | 'corrigido' | 'devolvido';

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  role: UserRole;
  phone?: string;
  church?: string;
  city?: string;
  status: UserStatus;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface Course {
  id: string;
  title: string;
  slug: string;
  category: CourseCategory;
  summary: string;
  durationMonths: number;
  workloadHours: number;
  minPassingGrade: number;
  examWeight: number;
  assignmentWeight: number;
  professorId?: string;
  professorName?: string;
  issuerType: IssuerType;
  partnerInstitution?: string;
  published: boolean;
  order: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface CourseModule {
  id: string;
  courseId: string;
  order: number;
  title: string;
  description?: string;
  workloadHours: number;
  requiredReading?: string;
  releaseDate?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Lesson {
  id: string;
  courseId: string;
  moduleId: string;
  order: number;
  title: string;
  contentSummary?: string;
  videoUrl?: string;
  durationMinutes: number;
  releaseDate?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Material {
  id: string;
  courseId: string;
  moduleId: string;
  title: string;
  materialType: MaterialType;
  fileUrl: string;
  storagePath?: string;
  description?: string;
  createdAt?: Timestamp;
}

export interface Enrollment {
  id: string;
  studentId: string;
  studentName: string;
  courseId: string;
  courseTitle: string;
  status: EnrollmentStatus;
  progressPercent: number;
  completedModuleIds: string[];
  completedLessonIds?: string[];
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface Exam {
  id: string;
  courseId: string;
  moduleId: string;
  title: string;
  instructions?: string;
  durationMinutes?: number;
  maxAttempts: number;
  weight: number;
  published: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

/** Questão pública (sem gabarito) para leitura segura por alunos matriculados */
export interface ExamQuestion {
  id: string;
  examId: string;
  courseId: string;
  questionType: QuestionType;
  prompt: string;
  options: string[];
  points: number;
  order: number;
  createdAt?: Timestamp;
}

/** Gabarito protegido — acessível somente a Administrador ou Professor atribuído */
export interface QuestionKey {
  id: string;
  examId: string;
  courseId: string;
  correctIndex: number;
  points: number;
  updatedAt?: Timestamp;
}

export interface ExamAttempt {
  id: string;
  examId: string;
  courseId: string;
  moduleId: string;
  studentId: string;
  studentName?: string;
  attemptNumber: number;
  answers?: Record<string, number>;
  score?: number;
  maxScore?: number;
  autoGraded?: boolean;
  status: AttemptStatus;
  createdAt: Timestamp;
  submittedAt?: Timestamp;
  gradedAt?: Timestamp;
}

export interface Assignment {
  id: string;
  courseId: string;
  moduleId: string;
  title: string;
  instructions?: string;
  weight: number;
  dueDate?: string;
  createdAt?: Timestamp;
}

export interface Submission {
  id: string;
  assignmentId: string;
  courseId: string;
  moduleId: string;
  studentId: string;
  studentName?: string;
  fileName: string;
  fileUrl: string;
  storagePath?: string;
  contentType?: string;
  fileSizeBytes?: number;
  status: SubmissionStatus;
  score?: number;
  feedback?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface GradeRecord {
  id: string;
  studentId: string;
  studentName?: string;
  courseId: string;
  moduleId: string;
  moduleTitle?: string;
  examScore?: number;
  assignmentScore?: number;
  recoveryScore?: number;
  previousAverage?: number;
  finalAverage?: number;
  history?: string[];
  status: GradeStatus;
  updatedAt: Timestamp;
}

export interface CertificateRecord {
  id: string;
  certificateNumber: string;
  authenticityCode: string;
  studentId: string;
  studentName: string;
  courseId: string;
  courseTitle: string;
  workloadHours: number;
  completedAt: string;
  issuerType: IssuerType;
  partnerInstitution?: string;
  institutionalSignature: string;
  status: 'emitido' | 'revogado';
  createdAt: Timestamp;
}

export interface CertificateVerification {
  authenticityCode: string;
  certificateNumber: string;
  studentName: string;
  courseTitle: string;
  workloadHours: number;
  completedAt: string;
  issuerType: IssuerType;
  partnerInstitution?: string;
  institutionalSignature: string;
  status: 'emitido' | 'revogado';
  createdAt: Timestamp;
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  audience: AnnouncementAudience;
  authorId: string;
  authorName?: string;
  createdAt: Timestamp;
}

export function extractYouTubeEmbedUrl(rawUrl?: string): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/,
  ];
  for (const regex of patterns) {
    const match = trimmed.match(regex);
    if (match && match[1]) {
      return `https://www.youtube-nocookie.com/embed/${match[1]}`;
    }
  }
  return null;
}

export function isReleasedYet(releaseDate?: string): boolean {
  if (!releaseDate || !releaseDate.trim()) return true;
  const today = new Date().toISOString().slice(0, 10);
  return releaseDate.trim() <= today;
}

export function calculateModuleAverage(
  examScore: number | undefined,
  assignmentScore: number | undefined,
  recoveryScore?: number | undefined
): {
  baseAverage: number | null;
  finalAverage: number | null;
  status: GradeStatus;
} {
  const hasExam = typeof examScore === 'number' && !Number.isNaN(examScore);
  const hasAssignment = typeof assignmentScore === 'number' && !Number.isNaN(assignmentScore);
  const hasRecovery = typeof recoveryScore === 'number' && !Number.isNaN(recoveryScore);

  if (!hasExam || !hasAssignment) {
    return { baseAverage: null, finalAverage: null, status: 'pendente' };
  }

  const baseAverage = Math.round((examScore * 0.6 + assignmentScore * 0.4) * 100) / 100;

  if (baseAverage >= 7.0) {
    return { baseAverage, finalAverage: baseAverage, status: 'aprovado' };
  }

  if (hasRecovery) {
    const finalAverage = Math.round(Math.max(baseAverage, recoveryScore) * 100) / 100;
    return {
      baseAverage,
      finalAverage,
      status: finalAverage >= 7.0 ? 'aprovado' : 'reprovado',
    };
  }

  return {
    baseAverage,
    finalAverage: baseAverage,
    status: 'em_recuperacao',
  };
}
