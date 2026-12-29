import { Timestamp } from 'firebase/firestore';

export type UserRole = 'admin' | 'professor' | 'aluno';
export type UserStatus = 'ativo' | 'inativo';
export type CourseCategory =
  | 'formacao_completa'
  | 'curso_livre'
  | 'capacitacao'
  | 'extensao';
export type CourseModality = 'online' | 'presencial' | 'hibrido';
export type CourseStatus = 'rascunho' | 'publicado' | 'arquivado';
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
  coverImageUrl?: string;
  durationMonths: number;
  workloadHours: number;
  modality?: CourseModality;
  isFree?: boolean;
  priceLabel?: string;
  enrollmentFeeCents?: number;
  minPassingGrade: number;
  examWeight: number;
  assignmentWeight: number;
  professorId?: string;
  professorName?: string;
  issuerType: IssuerType;
  partnerInstitution?: string;
  status?: CourseStatus;
  published: boolean;
  order: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export const COURSE_CATEGORY_LABELS: Record<CourseCategory, string> = {
  formacao_completa: 'Formação Completa',
  curso_livre: 'Curso Livre',
  capacitacao: 'Capacitação',
  extensao: 'Extensão',
};

export const COURSE_MODALITY_LABELS: Record<CourseModality, string> = {
  online: 'Online',
  presencial: 'Presencial',
  hibrido: 'Híbrido',
};

export const COURSE_STATUS_LABELS: Record<CourseStatus, string> = {
  publicado: 'Publicado',
  rascunho: 'Rascunho',
  arquivado: 'Arquivado',
};

export function getCourseEffectiveStatus(course: Pick<Course, 'status' | 'published'>): CourseStatus {
  if (course.status === 'arquivado') return 'arquivado';
  if (course.status === 'rascunho') return 'rascunho';
  if (course.status === 'publicado') return 'publicado';
  return course.published ? 'publicado' : 'rascunho';
}

export function isSafeAssetUrl(rawUrl?: string): boolean {
  if (!rawUrl || !rawUrl.trim()) return false;
  const trimmed = rawUrl.trim();
  if (trimmed.startsWith('/src/assets/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isSafeHttpsUrl(rawUrl?: string): boolean {
  if (!rawUrl || !rawUrl.trim()) return false;
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export const MATERIAL_TITLE_MIN_LENGTH = 3;
export const MATERIAL_TITLE_MAX_LENGTH = 160;
export const MATERIAL_URL_MAX_LENGTH = 600;

export const MATERIAL_TYPE_LABELS: Record<MaterialType, string> = {
  apostila_pdf: 'Apostila em PDF',
  leitura_obrigatoria: 'Leitura obrigatória',
  complementar: 'Material complementar',
};

export function validateMaterialInput(input: {
  title: string;
  fileUrl: string;
}): { valid: boolean; cleanTitle: string; cleanUrl: string; error?: string } {
  const cleanTitle = input.title.trim();
  const cleanUrl = input.fileUrl.trim();

  if (cleanTitle.length < MATERIAL_TITLE_MIN_LENGTH) {
    return {
      valid: false,
      cleanTitle,
      cleanUrl,
      error: `O título do material deve ter pelo menos ${MATERIAL_TITLE_MIN_LENGTH} caracteres.`,
    };
  }
  if (cleanTitle.length > MATERIAL_TITLE_MAX_LENGTH) {
    return {
      valid: false,
      cleanTitle,
      cleanUrl,
      error: `O título do material deve ter no máximo ${MATERIAL_TITLE_MAX_LENGTH} caracteres.`,
    };
  }
  if (!cleanUrl) {
    return {
      valid: false,
      cleanTitle,
      cleanUrl,
      error: 'Informe o link HTTPS do material ou envie um arquivo válido.',
    };
  }
  if (cleanUrl.length > MATERIAL_URL_MAX_LENGTH) {
    return {
      valid: false,
      cleanTitle,
      cleanUrl,
      error: `O link do material excede o limite máximo de ${MATERIAL_URL_MAX_LENGTH} caracteres (${cleanUrl.length} caracteres informados). Utilize um link HTTPS mais curto sem truncamento.`,
    };
  }
  if (!isSafeHttpsUrl(cleanUrl)) {
    return {
      valid: false,
      cleanTitle,
      cleanUrl,
      error: 'Informe um link externo seguro iniciando com https:// (ex.: Google Drive ou OneDrive).',
    };
  }

  return { valid: true, cleanTitle, cleanUrl };
}

export function makeExamAttemptId(
  studentId: string,
  examId: string,
  attemptNumber: number
): string {
  const safeStudent = studentId.trim().replace(/[^a-zA-Z0-9_-]/g, '');
  const safeExam = examId.trim().replace(/[^a-zA-Z0-9_-]/g, '');
  const safeNum = Math.max(1, Math.min(10, Math.round(attemptNumber)));
  return `${safeStudent}_${safeExam}_${safeNum}`;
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
  discipline?: string;
  title: string;
  contentSummary?: string;
  contentText?: string;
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
  /** Progresso declarado pelo aluno ao marcar aulas concluídas (estudo pessoal) */
  progressPercent: number;
  selfDeclaredProgressPercent?: number;
  completedModuleIds: string[];
  completedLessonIds?: string[];
  /** Conclusão acadêmica validada por professor/admin com base em módulos aprovados */
  validatedProgressPercent?: number;
  validatedCompletedModuleIds?: string[];
  academicCompletionStatus?: 'em_andamento' | 'concluido_validado';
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

export interface ApprovalCriteria {
  examWeight?: number;
  assignmentWeight?: number;
  minPassingGrade?: number;
}

export function calculateModuleAverage(
  examScore: number | undefined,
  assignmentScore: number | undefined,
  recoveryScore?: number | undefined,
  criteria?: ApprovalCriteria
): {
  baseAverage: number | null;
  finalAverage: number | null;
  status: GradeStatus;
} {
  const examWeightPct =
    typeof criteria?.examWeight === 'number' && !Number.isNaN(criteria.examWeight)
      ? Math.max(0, Math.min(100, criteria.examWeight))
      : 60;
  const assignmentWeightPct =
    typeof criteria?.assignmentWeight === 'number' && !Number.isNaN(criteria.assignmentWeight)
      ? Math.max(0, Math.min(100, criteria.assignmentWeight))
      : 40;
  const totalWeight = examWeightPct + assignmentWeightPct || 100;
  const minGrade =
    typeof criteria?.minPassingGrade === 'number' && !Number.isNaN(criteria.minPassingGrade)
      ? Math.max(0, Math.min(10, criteria.minPassingGrade))
      : 7.0;

  const hasExam = typeof examScore === 'number' && !Number.isNaN(examScore);
  const hasAssignment = typeof assignmentScore === 'number' && !Number.isNaN(assignmentScore);
  const hasRecovery = typeof recoveryScore === 'number' && !Number.isNaN(recoveryScore);

  if (examWeightPct > 0 && !hasExam) {
    return { baseAverage: null, finalAverage: null, status: 'pendente' };
  }
  if (assignmentWeightPct > 0 && !hasAssignment) {
    return { baseAverage: null, finalAverage: null, status: 'pendente' };
  }

  const safeExam = hasExam ? examScore : 0;
  const safeAssign = hasAssignment ? assignmentScore : 0;
  const baseAverage =
    Math.round(((safeExam * examWeightPct + safeAssign * assignmentWeightPct) / totalWeight) * 100) /
    100;

  if (baseAverage >= minGrade) {
    return { baseAverage, finalAverage: baseAverage, status: 'aprovado' };
  }

  if (hasRecovery) {
    const finalAverage = Math.round(Math.max(baseAverage, recoveryScore) * 100) / 100;
    return {
      baseAverage,
      finalAverage,
      status: finalAverage >= minGrade ? 'aprovado' : 'reprovado',
    };
  }

  return {
    baseAverage,
    finalAverage: baseAverage,
    status: 'em_recuperacao',
  };
}
