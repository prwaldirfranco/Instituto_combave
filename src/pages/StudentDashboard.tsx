import React, { useEffect, useState } from 'react';
import {
  Award,
  BookOpen,
  CheckSquare,
  ClipboardList,
  CreditCard,
  Download,
  ExternalLink,
  FileText,
  FileUp,
  Library,
  Lock,
  LogOut,
  Square,
  User as UserIcon,
  Video,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  createOrResubmitAssignment,
  fetchCourseAssignments,
  fetchCourseExams,
  fetchCourseLessons,
  fetchCourseMaterials,
  fetchStudentAttempts,
  fetchStudentSubmissions,
  startExamAttempt,
} from '../lib/academicService';
import {
  CourseBundle,
  CourseBundleErrors,
  loadCourseBundleSafely,
} from '../lib/courseBundleLoader';
import {
  fetchCourseModules,
  fetchPublishedCourses,
  fetchStudentAnnouncements,
  fetchStudentCertificates,
  fetchStudentEnrollments,
  fetchStudentGrades,
  updateEnrollmentLessonProgress,
} from '../lib/firestoreService';
import {
  fetchStudentLibraryHistory,
  fetchStudentReadingProgress,
} from '../lib/libraryService';
import { mapStorageError, uploadStudentSubmissionFile } from '../lib/storageService';
import {
  Announcement,
  Assignment,
  CertificateRecord,
  Course,
  Enrollment,
  Exam,
  ExamAttempt,
  GradeRecord,
  Lesson,
  MATERIAL_TYPE_LABELS,
  Submission,
  extractYouTubeEmbedUrl,
  isReleasedYet,
  isSafeHttpsUrl,
} from '../types/academic';
import { CourseCheckoutModal } from '../components/finance/CourseCheckoutModal';
import { cancelOwnRegistration, fetchStudentRegistrations } from '../lib/financeService';
import {
  CourseRegistration,
  PAYMENT_STATUS_LABELS,
  REGISTRATION_STATUS_LABELS,
  formatBRLFromCents,
} from '../types/finance';
import { CertificateDownloadModal } from '../components/academic/CertificateDownloadModal';
import { ExamPlayerModal } from '../components/academic/ExamPlayerModal';
import { AppRoute } from '../components/Navbar';

type StudentTab =
  | 'cursos'
  | 'inscricoes'
  | 'provas'
  | 'trabalhos'
  | 'notas'
  | 'certificados'
  | 'perfil';

export function StudentDashboard({ onNavigate }: { onNavigate: (route: AppRoute) => void }) {
  const {
    user,
    profile,
    emailUnverified,
    resendVerification,
    refreshUserProfile,
    updateOwnProfile,
    logout,
  } = useAuth();

  const [tab, setTab] = useState<StudentTab>('cursos');
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [registrations, setRegistrations] = useState<CourseRegistration[]>([]);
  const [checkoutTarget, setCheckoutTarget] = useState<{
    course: Course;
    registration: CourseRegistration;
  } | null>(null);
  const [grades, setGrades] = useState<GradeRecord[]>([]);
  const [certificates, setCertificates] = useState<CertificateRecord[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [attempts, setAttempts] = useState<ExamAttempt[]>([]);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [libraryConsultedCount, setLibraryConsultedCount] = useState(0);
  const [readingAvgPercent, setReadingAvgPercent] = useState<number | null>(null);
  const [bundles, setBundles] = useState<Record<string, CourseBundle>>({});
  const [bundleErrors, setBundleErrors] = useState<Record<string, CourseBundleErrors>>({});
  const [selectedCertificate, setSelectedCertificate] = useState<CertificateRecord | null>(null);
  const [coursesMap, setCoursesMap] = useState<Record<string, Course>>({});
  const [activeCourseId, setActiveCourseId] = useState<string | null>(null);
  const [playingLesson, setPlayingLesson] = useState<Lesson | null>(null);
  const [activeExamSession, setActiveExamSession] = useState<{
    exam: Exam;
    attemptId: string;
    attemptNumber: number;
  } | null>(null);

  const [loading, setLoading] = useState(true);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [uploadingAssignmentId, setUploadingAssignmentId] = useState<string | null>(null);

  // Profile form state
  const [displayName, setDisplayName] = useState(profile?.displayName || user?.displayName || '');
  const [phone, setPhone] = useState(profile?.phone || '');
  const [church, setChurch] = useState(profile?.church || '');
  const [city, setCity] = useState(profile?.city || '');
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    setDisplayName(profile?.displayName || user?.displayName || '');
    setPhone(profile?.phone || '');
    setChurch(profile?.church || '');
    setCity(profile?.city || '');
  }, [profile, user]);

  async function loadDashboard() {
    if (!user) return;
    const uid = user.uid;
    setLoading(true);
    try {
      const [enr, regs, grd, cert, ann, atts, subs, libHist, readProg, pubCourses] = await Promise.all([
        fetchStudentEnrollments(uid),
        fetchStudentRegistrations(uid).catch(() => []),
        fetchStudentGrades(uid),
        fetchStudentCertificates(uid),
        fetchStudentAnnouncements(),
        fetchStudentAttempts(uid),
        fetchStudentSubmissions(uid),
        fetchStudentLibraryHistory(uid).catch(() => []),
        fetchStudentReadingProgress(uid).catch(() => []),
        fetchPublishedCourses().catch(() => []),
      ]);
      const nextCourseMap: Record<string, Course> = {};
      pubCourses.forEach((c) => {
        nextCourseMap[c.id] = c;
      });
      setCoursesMap(nextCourseMap);
      setEnrollments(enr);
      setRegistrations(regs);
      setGrades(grd);
      setCertificates(cert);
      setAnnouncements(ann.slice(0, 5));
      setAttempts(atts);
      setSubmissions(subs);
      setLibraryConsultedCount(libHist.length);
      if (readProg.length > 0) {
        const avg = Math.round(
          readProg.reduce((sum, p) => sum + (p.progressPercent || 0), 0) / readProg.length
        );
        setReadingAvgPercent(avg);
      } else {
        setReadingAvgPercent(null);
      }

      // Load course bundles independently using Promise.allSettled so one failure never hides materials
      const nextBundles: Record<string, CourseBundle> = {};
      const nextBundleErrors: Record<string, CourseBundleErrors> = {};
      await Promise.all(
        enr.map(async (enrollment) => {
          const { bundle, errors } = await loadCourseBundleSafely({
            modules: () => fetchCourseModules(enrollment.courseId),
            lessons: () => fetchCourseLessons(enrollment.courseId),
            materials: () => fetchCourseMaterials(enrollment.courseId),
            exams: () => fetchCourseExams(enrollment.courseId, true),
            assignments: () => fetchCourseAssignments(enrollment.courseId),
          });
          nextBundles[enrollment.courseId] = bundle;
          if (Object.keys(errors).length > 0) {
            nextBundleErrors[enrollment.courseId] = errors;
          }
        })
      );
      setBundles(nextBundles);
      setBundleErrors(nextBundleErrors);
      if (enr.length > 0 && !activeCourseId) {
        setActiveCourseId(enr[0].courseId);
      }
    } catch {
      setStatusMsg({ type: 'err', text: 'Não foi possível carregar seus registros acadêmicos.' });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDashboard();
  }, [user?.uid]);

  const completedLessonsTotal = enrollments.reduce(
    (sum, item) => sum + (item.completedLessonIds?.length || 0),
    0
  );

  const allPublishedExams = enrollments.flatMap((e) => {
    const bundle = bundles[e.courseId];
    return (bundle?.exams || []).map((ex) => {
      const mod = bundle?.modules.find((m) => m.id === ex.moduleId);
      return {
        exam: ex,
        courseTitle: e.courseTitle,
        examWeight: coursesMap[e.courseId]?.examWeight ?? ex.weight ?? 60,
        released: isReleasedYet(mod?.releaseDate),
        releaseDate: mod?.releaseDate,
      };
    });
  });

  const pendingExamsCount = allPublishedExams.filter(({ exam }) => {
    const done = attempts.some(
      (a) => a.examId === exam.id && (a.status === 'enviada' || a.status === 'finalizada')
    );
    return !done;
  }).length;

  const validAverages = grades
    .map((g) => g.finalAverage)
    .filter((v): v is number => typeof v === 'number');
  const generalAverage =
    validAverages.length > 0
      ? (validAverages.reduce((a, b) => a + b, 0) / validAverages.length).toFixed(2).replace('.', ',')
      : '—';

  const hasRecovery = grades.some((g) => g.status === 'em_recuperacao');
  const hasFailed = grades.some((g) => g.status === 'reprovado');
  const academicStanding =
    enrollments.length === 0
      ? 'Sem matrícula'
      : hasFailed
        ? 'Reprovado em módulo'
        : hasRecovery
          ? 'Em recuperação'
          : 'Regular';

  async function toggleLessonCompletion(enrollment: Enrollment, lessonId: string, moduleId: string) {
    if (emailUnverified) {
      setStatusMsg({ type: 'err', text: 'Confirme seu e-mail antes de registrar progresso.' });
      return;
    }
    const bundle = bundles[enrollment.courseId];
    if (!bundle) return;

    const currentLessons = enrollment.completedLessonIds || [];
    const nextLessons = currentLessons.includes(lessonId)
      ? currentLessons.filter((id) => id !== lessonId)
      : [...currentLessons, lessonId];

    // Auto-complete module when all its lessons are completed
    const modLessonIds = bundle.lessons.filter((l) => l.moduleId === moduleId).map((l) => l.id);
    const allModDone = modLessonIds.length > 0 && modLessonIds.every((id) => nextLessons.includes(id));
    const currentMods = enrollment.completedModuleIds || [];
    const nextMods = allModDone
      ? Array.from(new Set([...currentMods, moduleId]))
      : currentMods.filter((id) => id !== moduleId);

    const totalUnits = bundle.lessons.length > 0 ? bundle.lessons.length : bundle.modules.length;
    try {
      await updateEnrollmentLessonProgress(enrollment.id, nextLessons, nextMods, totalUnits);
      setEnrollments((prev) =>
        prev.map((e) => {
          if (e.id !== enrollment.id) return e;
          const nextPct =
            totalUnits > 0
              ? Math.min(100, Math.round(((bundle.lessons.length > 0 ? nextLessons.length : nextMods.length) / totalUnits) * 100))
              : 0;
          return {
            ...e,
            completedLessonIds: nextLessons,
            completedModuleIds: nextMods,
            progressPercent: nextPct,
            selfDeclaredProgressPercent: nextPct,
          };
        })
      );
    } catch {
      setStatusMsg({ type: 'err', text: 'Não foi possível atualizar a conclusão da aula.' });
    }
  }

  async function toggleModuleCompletion(enrollment: Enrollment, moduleId: string) {
    if (emailUnverified) {
      setStatusMsg({ type: 'err', text: 'Confirme seu e-mail antes de registrar progresso.' });
      return;
    }
    const bundle = bundles[enrollment.courseId];
    if (!bundle) return;
    const currentMods = enrollment.completedModuleIds || [];
    const nextMods = currentMods.includes(moduleId)
      ? currentMods.filter((id) => id !== moduleId)
      : [...currentMods, moduleId];
    const currentLessons = enrollment.completedLessonIds || [];
    const totalUnits = bundle.lessons.length > 0 ? bundle.lessons.length : bundle.modules.length;
    try {
      await updateEnrollmentLessonProgress(enrollment.id, currentLessons, nextMods, totalUnits);
      setEnrollments((prev) =>
        prev.map((e) => {
          if (e.id !== enrollment.id) return e;
          const nextPct =
            bundle.lessons.length > 0
              ? e.selfDeclaredProgressPercent ?? e.progressPercent
              : bundle.modules.length > 0
                ? Math.min(100, Math.round((nextMods.length / bundle.modules.length) * 100))
                : 0;
          return {
            ...e,
            completedModuleIds: nextMods,
            progressPercent: nextPct,
            selfDeclaredProgressPercent: nextPct,
          };
        })
      );
    } catch {
      setStatusMsg({ type: 'err', text: 'Erro ao atualizar módulo.' });
    }
  }

  async function handleStartExam(exam: Exam) {
    if (!user) return;
    if (emailUnverified) {
      setStatusMsg({ type: 'err', text: 'Confirme seu e-mail para iniciar avaliações.' });
      return;
    }
    const existingForExam = attempts.filter((a) => a.examId === exam.id);
    const inProgress = existingForExam.find((a) => a.status === 'em_andamento');
    if (inProgress) {
      setActiveExamSession({
        exam,
        attemptId: inProgress.id,
        attemptNumber: inProgress.attemptNumber,
      });
      return;
    }
    const maxExistingNum = existingForExam.reduce(
      (max, item) => Math.max(max, item.attemptNumber || 0),
      existingForExam.length
    );
    const nextNum = maxExistingNum + 1;
    if (existingForExam.length >= exam.maxAttempts || nextNum > exam.maxAttempts) {
      setStatusMsg({ type: 'err', text: 'Você já atingiu o limite máximo de tentativas desta prova.' });
      return;
    }
    try {
      const attemptId = await startExamAttempt({
        examId: exam.id,
        courseId: exam.courseId,
        moduleId: exam.moduleId,
        studentId: user.uid,
        studentName: profile?.displayName || user.displayName || user.email || 'Aluno',
        attemptNumber: nextNum,
        maxAttempts: exam.maxAttempts,
      });
      setActiveExamSession({ exam, attemptId, attemptNumber: nextNum });
    } catch (err) {
      setStatusMsg({
        type: 'err',
        text:
          err instanceof Error && (err.message.includes('duplicada') || err.message.includes('limite máximo'))
            ? err.message
            : 'Não foi possível iniciar a avaliação.',
      });
    }
  }

  async function handleUploadSubmission(assignment: Assignment, file: File | null) {
    if (!user || !file) return;
    if (emailUnverified) {
      setStatusMsg({ type: 'err', text: 'Confirme seu e-mail para enviar trabalhos.' });
      return;
    }
    const existingSub = submissions.find((s) => s.assignmentId === assignment.id);
    if (existingSub && existingSub.status !== 'devolvido') {
      setStatusMsg({
        type: 'err',
        text: 'Este trabalho já foi enviado. Reenvios só são permitidos após devolução pelo professor.',
      });
      return;
    }
    setUploadingAssignmentId(assignment.id);
    setStatusMsg(null);
    try {
      const uploaded = await uploadStudentSubmissionFile({
        courseId: assignment.courseId,
        moduleId: assignment.moduleId,
        studentId: user.uid,
        file,
      });
      await createOrResubmitAssignment({
        existingSubmissionId: existingSub?.id,
        assignmentId: assignment.id,
        courseId: assignment.courseId,
        moduleId: assignment.moduleId,
        studentId: user.uid,
        studentName: profile?.displayName || user.displayName || user.email || 'Aluno',
        fileName: uploaded.fileName,
        fileUrl: uploaded.fileUrl,
        storagePath: uploaded.storagePath,
        contentType: uploaded.contentType,
        fileSizeBytes: uploaded.fileSizeBytes,
      });
      setStatusMsg({ type: 'ok', text: `Trabalho "${uploaded.fileName}" enviado com sucesso.` });
      await loadDashboard();
    } catch (err) {
      setStatusMsg({
        type: 'err',
        text:
          err instanceof Error && (err.message.includes('Formato') || err.message.includes('limite') || err.message.includes('vazio'))
            ? err.message
            : mapStorageError(err),
      });
    } finally {
      setUploadingAssignmentId(null);
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!displayName.trim()) return;
    setSavingProfile(true);
    setStatusMsg(null);
    try {
      await updateOwnProfile({ displayName, phone, church, city });
      setStatusMsg({ type: 'ok', text: 'Dados do perfil atualizados com sucesso.' });
    } catch {
      setStatusMsg({ type: 'err', text: 'Não foi possível salvar seu perfil. Confirme seu e-mail.' });
    } finally {
      setSavingProfile(false);
    }
  }

  const firstName = (profile?.displayName || user?.displayName || 'Estudante').split(' ')[0];

  return (
    <div className="bg-canvas min-h-[75vh]">
      <section className="bg-navy-900 text-white">
        <div className="max-w-7xl mx-auto px-6 py-10 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-gold-300 mb-1.5">Painel do Aluno</p>
            <h1 className="font-display text-3xl font-semibold text-white">Olá, {firstName}</h1>
            <p className="text-sm text-white/75 mt-1">
              {user?.email} · Situação acadêmica: <span className="text-gold-300 font-medium">{academicStanding}</span>
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('cursos')}
              className="px-4 py-2 border border-white/30 text-white text-sm hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
            >
              Ver catálogo
            </button>
            <button
              type="button"
              onClick={async () => {
                await logout();
                onNavigate('home');
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-navy-800 text-white text-sm hover:bg-navy-700 transition-colors cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-4 h-4" />
              Sair
            </button>
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-6 py-8">
        {emailUnverified && (
          <div className="mb-6 bg-gold-100 border border-gold-500/60 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="text-sm text-navy-900">
              <p className="font-semibold mb-1">Confirme seu e-mail para liberar todas as funções</p>
              <p className="text-ink-muted">
                As regras de segurança exigem e-mail verificado para registrar progresso, enviar trabalhos e realizar provas.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={async () => {
                  await resendVerification();
                  setStatusMsg({ type: 'ok', text: 'Novo e-mail de verificação enviado.' });
                }}
                className="px-4 py-2 bg-white border border-navy-900/30 text-navy-900 text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                Reenviar link
              </button>
              <button
                type="button"
                onClick={async () => {
                  setStatusMsg(null);
                  try {
                    const verified = await refreshUserProfile();
                    if (verified) {
                      setStatusMsg({
                        type: 'ok',
                        text: 'E-mail confirmado com sucesso! Recarregando seus cursos, aulas e materiais...',
                      });
                      await loadDashboard();
                    } else {
                      setStatusMsg({
                        type: 'err',
                        text: 'Ainda não identificamos a confirmação do seu e-mail. Abra o link enviado para sua caixa de entrada e clique novamente em "Já confirmei".',
                      });
                    }
                  } catch {
                    setStatusMsg({
                      type: 'err',
                      text: 'Não foi possível validar sua confirmação agora. Saia e entre novamente na conta ou aguarde alguns segundos.',
                    });
                  }
                }}
                className="px-4 py-2 bg-navy-900 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                Já confirmei
              </button>
            </div>
          </div>
        )}

        {statusMsg && (
          <div
            className={`mb-6 p-3.5 border text-sm ${
              statusMsg.type === 'ok'
                ? 'bg-white border-gold-500 text-navy-900'
                : 'bg-white border-red-700/40 text-red-900'
            }`}
          >
            {statusMsg.text}
          </div>
        )}

        {/* KPIs reais */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          <div className="bg-white border border-line p-5">
            <p className="text-xs text-ink-subtle mb-1">Aulas concluídas</p>
            <p className="font-mono text-2xl font-medium text-navy-900 tabular-nums">
              {completedLessonsTotal}
            </p>
          </div>
          <div className="bg-white border border-line p-5">
            <p className="text-xs text-ink-subtle mb-1">Avaliações pendentes</p>
            <p className="font-mono text-2xl font-medium text-navy-900 tabular-nums">
              {pendingExamsCount}
            </p>
          </div>
          <div className="bg-white border border-line p-5">
            <p className="text-xs text-ink-subtle mb-1">Média geral</p>
            <p className="font-mono text-2xl font-medium text-gold-700 tabular-nums">
              {generalAverage}
            </p>
          </div>
          <div className="bg-white border border-line p-5">
            <p className="text-xs text-ink-subtle mb-1">Trabalhos enviados</p>
            <p className="font-mono text-2xl font-medium text-navy-900 tabular-nums">
              {submissions.length}
            </p>
          </div>
        </div>

        {/* Navegação de Abas */}
        <div className="flex flex-wrap gap-1 border-b border-line mb-8">
          {[
            { id: 'cursos' as StudentTab, label: 'Cursos e aulas', icon: BookOpen },
            { id: 'inscricoes' as StudentTab, label: 'Inscrições e pagamentos', icon: CreditCard },
            { id: 'provas' as StudentTab, label: 'Avaliações', icon: ClipboardList },
            { id: 'trabalhos' as StudentTab, label: 'Trabalhos', icon: FileUp },
            { id: 'notas' as StudentTab, label: 'Notas e histórico', icon: CheckSquare },
            { id: 'certificados' as StudentTab, label: 'Certificados', icon: Award },
            { id: 'perfil' as StudentTab, label: 'Meu perfil', icon: UserIcon },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                  tab === item.id
                    ? 'border-gold-500 text-navy-900 bg-white'
                    : 'border-transparent text-ink-muted hover:text-navy-900'
                }`}
              >
                <Icon className="w-4 h-4" />
                {item.label}
              </button>
            );
          })}
        </div>

        {loading ? (
          <div className="bg-white border border-line p-10 text-center text-sm text-ink-muted">
            Carregando seus registros acadêmicos...
          </div>
        ) : (
          <>
            {tab === 'cursos' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-8 space-y-6">
                  {enrollments.length === 0 ? (
                    <div className="bg-white border border-line p-8">
                      <h2 className="font-display text-xl font-semibold text-navy-900 mb-2">
                        Nenhuma matrícula registrada ainda
                      </h2>
                      <p className="text-sm text-ink-muted mb-5 leading-relaxed">
                        Acesse o catálogo de cursos para se matricular gratuitamente na Formação
                        Teológica Completa ou em um dos Cursos Livres.
                      </p>
                      <button
                        type="button"
                        onClick={() => onNavigate('cursos')}
                        className="px-5 py-2.5 bg-navy-900 text-white text-sm font-medium hover:bg-navy-800 transition-colors cursor-pointer"
                      >
                        Explorar cursos
                      </button>
                    </div>
                  ) : (
                    enrollments.map((enrollment) => {
                      const isExpanded = activeCourseId === enrollment.courseId;
                      const bundle = bundles[enrollment.courseId];
                      const mods = bundle?.modules || [];
                      const selfPct = enrollment.selfDeclaredProgressPercent ?? enrollment.progressPercent;
                      const validatedPct = enrollment.validatedProgressPercent ?? 0;
                      const isValidatedDone = enrollment.academicCompletionStatus === 'concluido_validado';
                      return (
                        <article key={enrollment.id} className="bg-white border border-line">
                          <div className="p-6">
                            <div className="flex flex-wrap items-start justify-between gap-4 mb-4">
                              <div>
                                <p className="text-xs text-ink-subtle capitalize mb-1">
                                  Situação: {enrollment.status}
                                </p>
                                <h2 className="font-display text-xl font-semibold text-navy-900">
                                  {enrollment.courseTitle}
                                </h2>
                              </div>
                              <span
                                className={`text-xs font-semibold px-2.5 py-1 border ${
                                  isValidatedDone
                                    ? 'border-gold-500 bg-gold-100 text-navy-900'
                                    : 'border-line-strong bg-canvas text-ink-muted'
                                }`}
                              >
                                {isValidatedDone ? 'Concluído e validado' : 'Aguardando aprovação nos módulos'}
                              </span>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
                              <div>
                                <div className="flex items-center justify-between text-xs mb-1">
                                  <span className="text-ink-subtle">Progresso de estudo (autodeclarado)</span>
                                  <span className="font-mono font-medium text-navy-900 tabular-nums">{selfPct}%</span>
                                </div>
                                <div className="w-full h-2 bg-canvas overflow-hidden">
                                  <div
                                    className="h-full bg-navy-900/70 transition-all duration-300"
                                    style={{ width: `${selfPct}%` }}
                                  />
                                </div>
                              </div>
                              <div>
                                <div className="flex items-center justify-between text-xs mb-1">
                                  <span className="text-ink-subtle">Conclusão acadêmica validada</span>
                                  <span className="font-mono font-medium text-gold-700 tabular-nums">{validatedPct}%</span>
                                </div>
                                <div className="w-full h-2 bg-canvas overflow-hidden">
                                  <div
                                    className="h-full bg-gold-500 transition-all duration-300"
                                    style={{ width: `${validatedPct}%` }}
                                  />
                                </div>
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() =>
                                setActiveCourseId(isExpanded ? null : enrollment.courseId)
                              }
                              className="text-sm font-medium text-navy-900 hover:text-gold-700 cursor-pointer"
                            >
                              {isExpanded ? 'Ocultar módulos e aulas' : 'Abrir módulos e aulas'}
                            </button>
                          </div>

                          {isExpanded && (
                            <div className="border-t border-line px-6 py-5 bg-canvas/40 space-y-5">
                              {enrollment.status !== 'ativa' && (
                                <div className="bg-gold-100 border border-gold-500/60 p-3.5 text-xs text-navy-900">
                                  Sua matrícula neste curso está com situação <strong>{enrollment.status}</strong>. Materiais, aulas e avaliações protegidos exigem matrícula ativa e e-mail confirmado.
                                </div>
                              )}
                              {bundleErrors[enrollment.courseId] &&
                                Object.keys(bundleErrors[enrollment.courseId]).length > 0 && (
                                  <div className="bg-white border border-red-700/40 p-3.5 text-xs text-red-900 space-y-1">
                                    <p className="font-semibold">
                                      Alguns conteúdos deste curso não puderam ser carregados agora:
                                    </p>
                                    {Object.entries(bundleErrors[enrollment.courseId]).map(
                                      ([key, message]) => (
                                        <p key={key}>• {message}</p>
                                      )
                                    )}
                                  </div>
                                )}
                              {mods.length === 0 ? (
                                <p className="text-sm text-ink-muted">
                                  {bundleErrors[enrollment.courseId]?.modules
                                    ? 'Não foi possível exibir os módulos deste curso devido ao erro acima.'
                                    : 'Nenhum módulo cadastrado para este curso ainda.'}
                                </p>
                              ) : (
                                mods.map((mod) => {
                                  const modReleased = isReleasedYet(mod.releaseDate);
                                  const modDone = (enrollment.completedModuleIds || []).includes(mod.id);
                                  const modLessons = (bundle?.lessons || []).filter(
                                    (l) => l.moduleId === mod.id
                                  );
                                  const modMaterials = (bundle?.materials || []).filter(
                                    (m) => m.moduleId === mod.id
                                  );

                                  return (
                                    <div key={mod.id} className="bg-white border border-line p-5">
                                      <div className="flex items-start justify-between gap-4 pb-3 border-b border-line">
                                        <div className="flex items-start gap-2.5">
                                          {modReleased ? (
                                            <button
                                              type="button"
                                              onClick={() => toggleModuleCompletion(enrollment, mod.id)}
                                              className="cursor-pointer mt-0.5"
                                              aria-label={`Marcar módulo ${mod.order}`}
                                            >
                                              {modDone ? (
                                                <CheckSquare className="w-4 h-4 text-gold-700" />
                                              ) : (
                                                <Square className="w-4 h-4 text-ink-subtle" />
                                              )}
                                            </button>
                                          ) : (
                                            <Lock className="w-4 h-4 text-ink-subtle mt-0.5 shrink-0" />
                                          )}
                                          <div>
                                            <h3 className="text-sm font-semibold text-navy-900">
                                              Módulo {mod.order}: {mod.title}
                                            </h3>
                                            {!modReleased && (
                                              <p className="text-xs text-amber-800 mt-0.5">
                                                Liberação prevista em {mod.releaseDate}
                                                {modMaterials.length > 0
                                                  ? ` · ${modMaterials.length} ${
                                                      modMaterials.length === 1
                                                        ? 'material aguardando liberação'
                                                        : 'materiais aguardando liberação'
                                                    }`
                                                  : ''}
                                              </p>
                                            )}
                                          </div>
                                        </div>
                                        <span className="text-xs text-ink-subtle tabular-nums shrink-0">
                                          {mod.workloadHours}h
                                        </span>
                                      </div>

                                      {modReleased && (
                                        <div className="pt-3 space-y-3">
                                          {modLessons.length > 0 && (
                                            <div className="divide-y divide-line">
                                              {modLessons.map((les) => {
                                                const lesReleased = isReleasedYet(les.releaseDate);
                                                const lesDone = (enrollment.completedLessonIds || []).includes(les.id);
                                                return (
                                                  <div
                                                    key={les.id}
                                                    className="py-2.5 flex items-center justify-between gap-3"
                                                  >
                                                    <div className="flex items-center gap-2.5 min-w-0">
                                                      {lesReleased ? (
                                                        <button
                                                          type="button"
                                                          onClick={() =>
                                                            toggleLessonCompletion(enrollment, les.id, mod.id)
                                                          }
                                                          className="cursor-pointer shrink-0"
                                                          aria-label={`Concluir aula ${les.title}`}
                                                        >
                                                          {lesDone ? (
                                                            <CheckSquare className="w-4 h-4 text-gold-700" />
                                                          ) : (
                                                            <Square className="w-4 h-4 text-ink-subtle" />
                                                          )}
                                                        </button>
                                                      ) : (
                                                        <Lock className="w-3.5 h-3.5 text-ink-subtle shrink-0" />
                                                      )}
                                                      <div className="min-w-0">
                                                        {les.discipline && (
                                                          <p className="text-[11px] font-medium text-gold-700 truncate">
                                                            {les.discipline}
                                                          </p>
                                                        )}
                                                        <span className="text-sm text-ink block truncate">
                                                          {les.order}. {les.title}
                                                        </span>
                                                      </div>
                                                    </div>
                                                    <div className="flex items-center gap-3 shrink-0">
                                                      <span className="text-xs text-ink-subtle tabular-nums">
                                                        {les.durationMinutes} min
                                                      </span>
                                                      {lesReleased &&
                                                        (les.videoUrl || les.contentText || les.contentSummary) && (
                                                          <button
                                                            type="button"
                                                            onClick={() => setPlayingLesson(les)}
                                                            className="inline-flex items-center gap-1 text-xs font-semibold text-navy-900 hover:text-gold-700 cursor-pointer"
                                                          >
                                                            {les.videoUrl ? (
                                                              <>
                                                                <Video className="w-3.5 h-3.5" />
                                                                Assistir
                                                              </>
                                                            ) : (
                                                              <>
                                                                <BookOpen className="w-3.5 h-3.5" />
                                                                Abrir aula
                                                              </>
                                                            )}
                                                          </button>
                                                        )}
                                                    </div>
                                                  </div>
                                                );
                                              })}
                                            </div>
                                          )}

                                          {modMaterials.length > 0 ? (
                                            <div className="pt-3 border-t border-line/70 space-y-2">
                                              <p className="text-[11px] font-semibold text-navy-900 flex items-center gap-1.5">
                                                <FileText className="w-3.5 h-3.5 text-gold-700" />
                                                Materiais e apostilas ({modMaterials.length})
                                              </p>
                                              <ul className="space-y-2">
                                                {modMaterials.map((mat) => {
                                                  const hasSafeLink = isSafeHttpsUrl(mat.fileUrl);
                                                  const typeLabel =
                                                    MATERIAL_TYPE_LABELS[mat.materialType] ||
                                                    mat.materialType.replace('_', ' ');
                                                  return (
                                                    <li
                                                      key={mat.id}
                                                      className="bg-canvas/70 border border-line px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                                                    >
                                                      <div className="min-w-0 space-y-0.5">
                                                        <p className="text-[11px] font-medium text-gold-700">
                                                          {typeLabel}
                                                        </p>
                                                        <p className="text-xs font-semibold text-navy-900 break-words">
                                                          {mat.title}
                                                        </p>
                                                        {mat.description && (
                                                          <p className="text-xs text-ink-muted leading-relaxed">
                                                            {mat.description}
                                                          </p>
                                                        )}
                                                      </div>
                                                      {hasSafeLink ? (
                                                        <a
                                                          href={mat.fileUrl}
                                                          target="_blank"
                                                          rel="noopener noreferrer"
                                                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-navy-900 text-white text-xs font-medium hover:bg-navy-800 transition-colors shrink-0 self-start sm:self-center"
                                                        >
                                                          <ExternalLink className="w-3 h-3" />
                                                          Abrir material
                                                        </a>
                                                      ) : (
                                                        <span className="text-[11px] text-red-800 font-medium shrink-0">
                                                          Link indisponível (use HTTPS válido)
                                                        </span>
                                                      )}
                                                    </li>
                                                  );
                                                })}
                                              </ul>
                                            </div>
                                          ) : bundleErrors[enrollment.courseId]?.materials ? (
                                            <div className="pt-2 border-t border-line/70 text-xs text-red-800">
                                              {bundleErrors[enrollment.courseId].materials}
                                            </div>
                                          ) : (
                                            <div className="pt-2 border-t border-line/70 text-xs text-ink-subtle">
                                              Nenhum material ou apostila publicado neste módulo até o momento.
                                            </div>
                                          )}

                                          {modLessons.length === 0 && modMaterials.length === 0 && !bundleErrors[enrollment.courseId]?.materials && (
                                            <p className="text-xs text-ink-subtle">
                                              Aulas e apostilas deste módulo serão publicadas pela coordenação.
                                            </p>
                                          )}
                                        </div>
                                      )}
                                    </div>
                                  );
                                })
                              )}
                            </div>
                          )}
                        </article>
                      );
                    })
                  )}
                </div>

                <aside className="lg:col-span-4 space-y-6">
                  {playingLesson && (
                    <div className="bg-white border border-navy-900 p-4 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          {playingLesson.discipline && (
                            <p className="text-[11px] font-medium text-gold-700 mb-0.5">
                              {playingLesson.discipline}
                            </p>
                          )}
                          <h3 className="text-sm font-semibold text-navy-900">{playingLesson.title}</h3>
                        </div>
                        <button
                          type="button"
                          onClick={() => setPlayingLesson(null)}
                          className="text-xs text-ink-subtle hover:text-navy-900 cursor-pointer shrink-0"
                        >
                          Fechar
                        </button>
                      </div>
                      {playingLesson.videoUrl && (
                        extractYouTubeEmbedUrl(playingLesson.videoUrl) ? (
                          <div className="aspect-video bg-navy-950">
                            <iframe
                              src={extractYouTubeEmbedUrl(playingLesson.videoUrl) || ''}
                              title={playingLesson.title}
                              className="w-full h-full"
                              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                              allowFullScreen
                            />
                          </div>
                        ) : (
                          <a
                            href={playingLesson.videoUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-xs underline text-navy-900"
                          >
                            <ExternalLink className="w-3 h-3" />
                            Abrir vídeo em nova aba
                          </a>
                        )
                      )}
                      {playingLesson.contentSummary && (
                        <p className="text-xs text-ink-muted leading-relaxed">
                          {playingLesson.contentSummary}
                        </p>
                      )}
                      {playingLesson.contentText && (
                        <div className="border-t border-line pt-3 text-xs text-ink leading-relaxed whitespace-pre-line max-h-96 overflow-y-auto">
                          {playingLesson.contentText}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="bg-white border border-line p-6">
                    <div className="flex items-center gap-2 mb-2">
                      <Library className="w-4 h-4 text-gold-700" />
                      <h2 className="text-sm font-semibold text-navy-900">
                        Biblioteca Teológica COMBAVE
                      </h2>
                    </div>
                    <p className="text-xs text-ink-muted leading-relaxed mb-4">
                      Acesse acervo por disciplina, dicionário teológico, mapas e cronologia bíblica
                      e planos de leitura vinculados aos seus cursos.
                    </p>
                    <div className="grid grid-cols-2 gap-3 mb-4 text-xs">
                      <div className="bg-canvas border border-line p-2.5">
                        <p className="text-ink-subtle">Consultados</p>
                        <p className="font-mono text-base font-semibold text-navy-900 tabular-nums">
                          {libraryConsultedCount}
                        </p>
                      </div>
                      <div className="bg-canvas border border-line p-2.5">
                        <p className="text-ink-subtle">Leitura bíblica</p>
                        <p className="font-mono text-base font-semibold text-gold-700 tabular-nums">
                          {readingAvgPercent !== null ? `${readingAvgPercent}%` : '—'}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate('biblioteca')}
                      className="w-full py-2 px-4 bg-navy-900 text-white text-xs font-semibold hover:bg-navy-800 transition-colors cursor-pointer"
                    >
                      Abrir Biblioteca Teológica
                    </button>
                  </div>

                  <div className="bg-white border border-line p-6">
                    <h2 className="text-sm font-semibold text-navy-900 mb-3">
                      Comunicados acadêmicos
                    </h2>
                    {announcements.length === 0 ? (
                      <p className="text-sm text-ink-muted">Nenhum aviso publicado no momento.</p>
                    ) : (
                      <div className="space-y-4">
                        {announcements.map((a) => (
                          <div key={a.id} className="pb-4 border-b border-line last:border-b-0 last:pb-0">
                            <p className="text-sm font-semibold text-navy-900">{a.title}</p>
                            <p className="text-xs text-ink-muted mt-1 leading-relaxed">{a.body}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </aside>
              </div>
            )}

            {tab === 'provas' && (
              <div className="space-y-4">
                {allPublishedExams.length === 0 ? (
                  <div className="bg-white border border-line p-8 text-sm text-ink-muted">
                    Nenhuma avaliação publicada nos seus cursos matriculados até o momento.
                  </div>
                ) : (
                  allPublishedExams.map(({ exam, courseTitle, examWeight, released, releaseDate }) => {
                    const myAttempts = attempts.filter((a) => a.examId === exam.id);
                    const canStart =
                      released &&
                      (myAttempts.length < exam.maxAttempts ||
                        myAttempts.some((a) => a.status === 'em_andamento'));
                    const bestScore = myAttempts
                      .map((a) => a.score)
                      .filter((v): v is number => typeof v === 'number')
                      .sort((a, b) => b - a)[0];

                    return (
                      <article key={exam.id} className="bg-white border border-line p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div>
                          <p className="text-xs text-gold-700 font-medium tabular-nums">
                            {courseTitle} · {exam.durationMinutes || 45} min · Peso {examWeight}% · Tentativas: {myAttempts.length}/{exam.maxAttempts}
                          </p>
                          <h3 className="font-display text-xl font-semibold text-navy-900 mt-0.5">
                            {exam.title}
                          </h3>
                          {!released && (
                            <p className="text-xs text-amber-800 mt-1">
                              Módulo ainda não liberado (previsão: {releaseDate}).
                            </p>
                          )}
                          {typeof bestScore === 'number' ? (
                            <p className="text-xs text-emerald-700 font-semibold mt-1 tabular-nums">
                              Nota registrada: {bestScore.toFixed(2).replace('.', ',')}/10
                            </p>
                          ) : myAttempts.some((a) => a.status === 'enviada') ? (
                            <p className="text-xs text-ink-subtle mt-1">
                              Prova enviada · aguardando correção automática pelo professor/coordenação.
                            </p>
                          ) : null}
                        </div>
                        <button
                          type="button"
                          disabled={!canStart}
                          onClick={() => handleStartExam(exam)}
                          className="px-5 py-2.5 bg-navy-900 text-white text-sm font-medium hover:bg-navy-800 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                        >
                          {!released
                            ? 'Bloqueada'
                            : myAttempts.some((a) => a.status === 'em_andamento')
                              ? 'Retomar prova'
                              : canStart
                                ? 'Iniciar prova'
                                : 'Limite atingido'}
                        </button>
                      </article>
                    );
                  })
                )}
              </div>
            )}

            {tab === 'trabalhos' && (
              <div className="space-y-4">
                {enrollments.flatMap((e) =>
                  (bundles[e.courseId]?.assignments || []).map((a) => ({
                    assignment: a,
                    courseTitle: e.courseTitle,
                  }))
                ).length === 0 ? (
                  <div className="bg-white border border-line p-8 text-sm text-ink-muted">
                    Nenhum trabalho acadêmico cadastrado nos seus cursos no momento.
                  </div>
                ) : (
                  enrollments.flatMap((e) =>
                    (bundles[e.courseId]?.assignments || []).map((assignment) => {
                      const mod = bundles[e.courseId]?.modules.find((m) => m.id === assignment.moduleId);
                      const modReleased = isReleasedYet(mod?.releaseDate);
                      const sub = submissions.find((s) => s.assignmentId === assignment.id);
                      const canUpload = modReleased && (!sub || sub.status === 'devolvido');
                      return (
                        <article key={assignment.id} className="bg-white border border-line p-6 space-y-4">
                          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                            <div>
                              <p className="text-xs text-gold-700 font-medium tabular-nums">
                                {e.courseTitle} · Peso {coursesMap[e.courseId]?.assignmentWeight ?? assignment.weight ?? 40}%
                                {assignment.dueDate ? ` · Prazo ${assignment.dueDate}` : ''}
                              </p>
                              <h3 className="font-display text-xl font-semibold text-navy-900 mt-0.5">
                                {assignment.title}
                              </h3>
                              {!modReleased && (
                                <p className="text-xs text-amber-800 mt-1">
                                  Envio liberado a partir de {mod?.releaseDate}.
                                </p>
                              )}
                              {assignment.instructions && (
                                <p className="text-sm text-ink-muted mt-1 leading-relaxed">
                                  {assignment.instructions}
                                </p>
                              )}
                            </div>
                            {sub && (
                              <span className="text-xs font-semibold capitalize text-navy-900 shrink-0">
                                Status: {sub.status}
                              </span>
                            )}
                          </div>

                          {sub && (
                            <div className="bg-canvas border border-line p-4 text-xs space-y-1">
                              <p className="font-medium text-navy-900">
                                Arquivo enviado:{' '}
                                <a
                                  href={sub.fileUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="underline hover:text-gold-700"
                                >
                                  {sub.fileName}
                                </a>
                              </p>
                              {typeof sub.score === 'number' && (
                                <p className="font-semibold text-emerald-700 tabular-nums">
                                  Nota atribuída: {sub.score.toFixed(1).replace('.', ',')}/10
                                </p>
                              )}
                              {sub.feedback && (
                                <p className="text-ink-muted">Comentários do professor: {sub.feedback}</p>
                              )}
                            </div>
                          )}

                          {canUpload && (
                            <div className="pt-2">
                              <label className="inline-flex items-center gap-2 px-4 py-2 bg-navy-900 text-white text-xs font-semibold hover:bg-navy-800 cursor-pointer">
                                <FileUp className="w-4 h-4" />
                                {uploadingAssignmentId === assignment.id
                                  ? 'Enviando arquivo...'
                                  : sub?.status === 'devolvido'
                                    ? 'Reenviar trabalho corrigido (PDF/DOCX)'
                                    : 'Enviar trabalho (PDF ou DOCX, máx. 10 MB)'}
                                <input
                                  type="file"
                                  accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                                  className="sr-only"
                                  disabled={uploadingAssignmentId === assignment.id}
                                  onChange={(ev) => {
                                    const f = ev.target.files?.[0] || null;
                                    handleUploadSubmission(assignment, f);
                                    ev.target.value = '';
                                  }}
                                />
                              </label>
                            </div>
                          )}
                        </article>
                      );
                    })
                  )
                )}
              </div>
            )}

            {tab === 'notas' && (
              <div className="bg-white border border-line overflow-x-auto">
                {grades.length === 0 ? (
                  <div className="p-8 text-sm text-ink-muted">
                    Nenhuma nota registrada até o momento. Os pesos de prova, trabalho e a média
                    mínima de aprovação seguem os critérios definidos em cada curso.
                  </div>
                ) : (
                  <table className="w-full text-sm text-left">
                    <thead className="border-b border-line bg-canvas text-xs text-ink-subtle">
                      <tr>
                        <th className="py-3 px-4 font-semibold">Módulo</th>
                        <th className="py-3 px-4 font-semibold text-right">Prova</th>
                        <th className="py-3 px-4 font-semibold text-right">Trabalho</th>
                        <th className="py-3 px-4 font-semibold text-right">Recuperação</th>
                        <th className="py-3 px-4 font-semibold text-right">Média final</th>
                        <th className="py-3 px-4 font-semibold">Situação</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {grades.map((g) => (
                        <React.Fragment key={g.id}>
                          <tr>
                            <td className="py-3.5 px-4 font-medium text-navy-900">
                              {g.moduleTitle || g.moduleId}
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                              {typeof g.examScore === 'number'
                                ? g.examScore.toFixed(1).replace('.', ',')
                                : '—'}
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                              {typeof g.assignmentScore === 'number'
                                ? g.assignmentScore.toFixed(1).replace('.', ',')
                                : '—'}
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                              {typeof g.recoveryScore === 'number'
                                ? g.recoveryScore.toFixed(1).replace('.', ',')
                                : '—'}
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono font-semibold text-navy-900 tabular-nums">
                              {typeof g.finalAverage === 'number'
                                ? g.finalAverage.toFixed(2).replace('.', ',')
                                : '—'}
                            </td>
                            <td className="py-3.5 px-4 text-xs font-semibold">
                              <span
                                className={
                                  g.status === 'aprovado'
                                    ? 'text-emerald-700'
                                    : g.status === 'reprovado'
                                      ? 'text-red-700'
                                      : g.status === 'em_recuperacao'
                                        ? 'text-amber-700'
                                        : 'text-ink-subtle'
                                }
                              >
                                {g.status.replace('_', ' ')}
                              </span>
                            </td>
                          </tr>
                          {g.history && g.history.length > 0 && (
                            <tr className="bg-canvas/50">
                              <td colSpan={6} className="px-4 py-2 text-xs text-ink-subtle">
                                Histórico: {g.history[g.history.length - 1]}
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}

            {tab === 'inscricoes' && (
              <div className="space-y-4">
                {registrations.length === 0 ? (
                  <div className="bg-white border border-line p-8 text-sm text-ink-muted">
                    Você não possui solicitações financeiras de inscrição pendentes ou registradas.
                    Cursos gratuitos matriculados aparecem diretamente em "Cursos e aulas".
                  </div>
                ) : (
                  registrations.map((reg) => {
                    const courseObj = coursesMap[reg.courseId];
                    const canPayOrRetry =
                      reg.status === 'pending_payment' || reg.status === 'rejected';
                    const canCancel =
                      reg.status === 'pending_payment' || reg.status === 'pending_confirmation';
                    return (
                      <div
                        key={reg.id}
                        className="bg-white border border-line p-6 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
                      >
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`text-xs font-semibold px-2 py-0.5 border ${
                                reg.status === 'active'
                                  ? 'border-gold-500 bg-gold-100 text-navy-900'
                                  : reg.status === 'rejected' || reg.status === 'cancelled'
                                    ? 'border-red-700/40 bg-red-50 text-red-900'
                                    : 'border-line-strong bg-canvas text-navy-900'
                              }`}
                            >
                              {REGISTRATION_STATUS_LABELS[reg.status]}
                            </span>
                            <span className="text-xs text-ink-subtle">
                              Financeiro: {PAYMENT_STATUS_LABELS[reg.paymentStatus]}
                            </span>
                          </div>
                          <h3 className="font-display text-xl font-semibold text-navy-900">
                            {reg.courseTitle}
                          </h3>
                          <p className="text-xs text-ink-muted tabular-nums">
                            Método: {reg.paymentMethod === 'cupom_100' ? `Cupom 100% (${reg.couponCode || '—'})` : 'PIX'}
                            {' · '}Taxa original: {formatBRLFromCents(reg.originalFeeCents)}
                            {' · '}Desconto: {formatBRLFromCents(reg.discountCents)}
                            {' · '}Valor final: <strong>{formatBRLFromCents(reg.finalFeeCents)}</strong>
                          </p>
                          {reg.pixTransactionId && (
                            <p className="text-xs text-ink-subtle font-mono">
                              PIX informado: {reg.pixReportedDate || '—'} · ID: {reg.pixTransactionId}
                            </p>
                          )}
                          {reg.status === 'rejected' && reg.rejectionReason && (
                            <p className="text-xs text-red-800 font-medium">
                              Motivo da recusa: {reg.rejectionReason}
                            </p>
                          )}
                          {reg.status !== 'active' && (
                            <p className="text-[11px] text-ink-subtle">
                              O acesso às aulas deste curso será liberado somente após confirmação administrativa.
                            </p>
                          )}
                        </div>
                        <div className="flex flex-wrap sm:flex-col gap-2 shrink-0">
                          {reg.status === 'active' ? (
                            <button
                              type="button"
                              onClick={() => {
                                setActiveCourseId(reg.courseId);
                                setTab('cursos');
                              }}
                              className="px-4 py-2 bg-navy-900 text-white text-xs font-medium cursor-pointer"
                            >
                              Acessar curso
                            </button>
                          ) : (
                            canPayOrRetry &&
                            courseObj && (
                              <button
                                type="button"
                                onClick={() => setCheckoutTarget({ course: courseObj, registration: reg })}
                                className="px-4 py-2 bg-navy-900 text-white text-xs font-medium hover:bg-navy-800 cursor-pointer"
                              >
                                {reg.status === 'rejected' ? 'Reenviar / Cupom' : 'Pagar / Informar PIX'}
                              </button>
                            )
                          )}
                          {canCancel && (
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await cancelOwnRegistration(reg.id);
                                  setStatusMsg({ type: 'ok', text: 'Inscrição cancelada.' });
                                  await loadDashboard();
                                } catch {
                                  setStatusMsg({ type: 'err', text: 'Não foi possível cancelar a inscrição.' });
                                }
                              }}
                              className="px-4 py-2 border border-line-strong text-xs text-ink-muted hover:text-red-800 cursor-pointer"
                            >
                              Cancelar inscrição
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {tab === 'certificados' && (
              <div className="space-y-4">
                {certificates.length === 0 ? (
                  <div className="bg-white border border-line p-8 text-sm text-ink-muted">
                    Você ainda não possui certificados emitidos.
                  </div>
                ) : (
                  certificates.map((cert) => (
                    <div
                      key={cert.id}
                      className="bg-white border border-line p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div>
                        <p className="text-xs text-gold-700 font-medium mb-1">
                          {cert.issuerType === 'parceiro'
                            ? `Parceiro: ${cert.partnerInstitution || 'Instituição conveniada'}`
                            : 'Certificado próprio COMBAVE'}
                          {' · '}
                          <span className="capitalize">{cert.status}</span>
                        </p>
                        <h3 className="font-display text-xl font-semibold text-navy-900">
                          {cert.courseTitle}
                        </h3>
                        <p className="text-xs text-ink-subtle font-mono mt-1 tabular-nums">
                          Nº {cert.certificateNumber} · Código {cert.authenticityCode} ·{' '}
                          {cert.workloadHours}h
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setSelectedCertificate(cert)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 bg-navy-900 text-white text-sm font-medium hover:bg-navy-800 transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <Download className="w-4 h-4" />
                          {cert.status === 'emitido' ? 'Visualizar / Baixar PDF' : 'Ver registro'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onNavigate('certificados')}
                          className="px-4 py-2 border border-navy-900 text-navy-900 text-sm font-medium hover:bg-navy-900 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                        >
                          Abrir validador
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {tab === 'perfil' && (
              <form
                onSubmit={handleSaveProfile}
                className="max-w-xl bg-white border border-line p-8 space-y-4"
              >
                <h2 className="font-display text-xl font-semibold text-navy-900 mb-2">
                  Dados cadastrais
                </h2>
                <div>
                  <label className="block text-xs font-semibold text-navy-900 mb-1">
                    Nome completo
                  </label>
                  <input
                    type="text"
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="w-full px-3.5 py-2 border border-line-strong text-sm focus:outline-none focus:border-navy-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-navy-900 mb-1">
                    Telefone (opcional)
                  </label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full px-3.5 py-2 border border-line-strong text-sm focus:outline-none focus:border-navy-900"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-navy-900 mb-1">
                      Igreja (opcional)
                    </label>
                    <input
                      type="text"
                      value={church}
                      onChange={(e) => setChurch(e.target.value)}
                      className="w-full px-3.5 py-2 border border-line-strong text-sm focus:outline-none focus:border-navy-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-navy-900 mb-1">
                      Cidade (opcional)
                    </label>
                    <input
                      type="text"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="w-full px-3.5 py-2 border border-line-strong text-sm focus:outline-none focus:border-navy-900"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={savingProfile || emailUnverified}
                  className="px-6 py-2.5 bg-navy-900 text-white text-sm font-medium hover:bg-navy-800 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {savingProfile ? 'Salvando...' : 'Salvar alterações'}
                </button>
              </form>
            )}
          </>
        )}
      </div>

      {activeExamSession && (
        <ExamPlayerModal
          exam={activeExamSession.exam}
          attemptId={activeExamSession.attemptId}
          attemptNumber={activeExamSession.attemptNumber}
          onClose={() => setActiveExamSession(null)}
          onSubmitted={async () => {
            setActiveExamSession(null);
            setStatusMsg({
              type: 'ok',
              text: 'Prova enviada com segurança! O resultado ficará disponível após a correção.',
            });
            await loadDashboard();
          }}
        />
      )}
      {checkoutTarget && (
        <CourseCheckoutModal
          course={checkoutTarget.course}
          existingRegistration={checkoutTarget.registration}
          onClose={() => setCheckoutTarget(null)}
          onUpdated={loadDashboard}
        />
      )}
      {selectedCertificate && (
        <CertificateDownloadModal
          certificate={selectedCertificate}
          onClose={() => setSelectedCertificate(null)}
        />
      )}
    </div>
  );
}
