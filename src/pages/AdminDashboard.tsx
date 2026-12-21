import React, { useEffect, useState } from 'react';
import {
  Award,
  BookOpen,
  ClipboardCheck,
  ClipboardList,
  Database,
  FileText,
  Library,
  LogOut,
  Megaphone,
  Trash2,
  Users,
  Video,
} from 'lucide-react';
import { CourseContentEditor } from '../components/academic/CourseContentEditor';
import { ExamEditorAndGrader } from '../components/academic/ExamEditorAndGrader';
import { SubmissionsReviewPanel } from '../components/academic/SubmissionsReviewPanel';
import { LibraryManagerPanel } from '../components/library/LibraryManagerPanel';
import { AppRoute } from '../components/Navbar';
import { useAuth } from '../context/AuthContext';
import {
  assignCourseProfessor,
  createAnnouncement,
  createCourse,
  createModule,
  deleteCourse,
  enrollInCourse,
  fetchAllAnnouncements,
  fetchAllCertificates,
  fetchAllCourses,
  fetchAllEnrollments,
  fetchAllGrades,
  fetchAllUsers,
  fetchCourseModules,
  issueCertificate,
  recordModuleGrade,
  seedOfficialCatalog,
  toggleCoursePublished,
  updateUserRoleOrStatus,
} from '../lib/firestoreService';
import {
  Announcement,
  AnnouncementAudience,
  CertificateRecord,
  Course,
  CourseCategory,
  CourseModule,
  Enrollment,
  GradeRecord,
  IssuerType,
  UserProfile,
  UserRole,
  UserStatus,
  calculateModuleAverage,
} from '../types/academic';

type AdminTab =
  | 'resumo'
  | 'cursos'
  | 'conteudo'
  | 'provas'
  | 'trabalhos'
  | 'biblioteca'
  | 'usuarios'
  | 'notas'
  | 'certificados'
  | 'comunicados';

export function AdminDashboard({ onNavigate }: { onNavigate: (route: AppRoute) => void }) {
  const { user, profile, logout } = useAuth();
  const [tab, setTab] = useState<AdminTab>('resumo');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [courses, setCourses] = useState<Course[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [grades, setGrades] = useState<GradeRecord[]>([]);
  const [certificates, setCertificates] = useState<CertificateRecord[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [modulesList, setModulesList] = useState<CourseModule[]>([]);

  // Course creation state
  const [cTitle, setCTitle] = useState('');
  const [cCategory, setCCategory] = useState<CourseCategory>('curso_livre');
  const [cDuration, setCDuration] = useState(3);
  const [cWorkload, setCWorkload] = useState(60);
  const [cSummary, setCSummary] = useState('');
  const [cIssuerType, setCIssuerType] = useState<IssuerType>('proprio');
  const [cPartner, setCPartner] = useState('');

  // Module creation state
  const [mCourseId, setMCourseId] = useState('');
  const [mOrder, setMOrder] = useState(1);
  const [mTitle, setMTitle] = useState('');
  const [mDesc, setMDesc] = useState('');
  const [mHours, setMHours] = useState(20);
  const [mReleaseDate, setMReleaseDate] = useState('');

  // Grade entry state
  const [gEnrollmentId, setGEnrollmentId] = useState('');
  const [gModuleId, setGModuleId] = useState('');
  const [gExam, setGExam] = useState('');
  const [gAssignment, setGAssignment] = useState('');
  const [gRecovery, setGRecovery] = useState('');

  // Certificate issue state
  const [certStudentId, setCertStudentId] = useState('');
  const [certCourseId, setCertCourseId] = useState('');
  const [certCompletedAt, setCertCompletedAt] = useState(new Date().toISOString().slice(0, 10));
  const [certSignature, setCertSignature] = useState('Direção Acadêmica — Instituto COMBAVE');
  const [certIssuer, setCertIssuer] = useState<IssuerType>('proprio');
  const [certPartner, setCertPartner] = useState('');

  // Manual enrollment state (Admin)
  const [enrStudentId, setEnrStudentId] = useState('');
  const [enrCourseId, setEnrCourseId] = useState('');

  // Announcement state
  const [aTitle, setATitle] = useState('');
  const [aBody, setABody] = useState('');
  const [aAudience, setAAudience] = useState<AnnouncementAudience>('publico');

  async function reloadAll() {
    setLoading(true);
    try {
      const [c, u, e, g, cert, ann] = await Promise.all([
        fetchAllCourses(),
        fetchAllUsers(),
        fetchAllEnrollments(),
        fetchAllGrades(),
        fetchAllCertificates(),
        fetchAllAnnouncements(),
      ]);
      setCourses(c);
      setUsers(u);
      setEnrollments(e);
      setGrades(g);
      setCertificates(cert);
      setAnnouncements(ann);
      if (c.length > 0 && !mCourseId) setMCourseId(c[0].id);
      if (c.length > 0 && !certCourseId) setCertCourseId(c[0].id);
    } catch {
      setFeedback({
        type: 'err',
        text: 'Erro ao carregar dados do Firestore. Verifique se o usuário administrador está autenticado e com e-mail confirmado.',
      });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    reloadAll();
  }, []);

  const selectedEnrollment = enrollments.find((e) => e.id === gEnrollmentId);

  useEffect(() => {
    if (!selectedEnrollment) {
      setModulesList([]);
      return;
    }
    let active = true;
    fetchCourseModules(selectedEnrollment.courseId)
      .then((mods) => {
        if (active) {
          setModulesList(mods);
          if (mods.length > 0) setGModuleId(mods[0].id);
        }
      })
      .catch(() => {
        if (active) setModulesList([]);
      });
    return () => {
      active = false;
    };
  }, [selectedEnrollment?.courseId]);

  const professorCandidates = users.filter((u) => u.role === 'professor' || u.role === 'admin');

  async function handleSeedCatalog() {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await seedOfficialCatalog();
      setFeedback({
        type: 'ok',
        text: `Catálogo oficial publicado no Firestore: ${res.coursesCount} cursos e ${res.modulesCount} módulos.`,
      });
      await reloadAll();
    } catch {
      setFeedback({ type: 'err', text: 'Falha ao publicar catálogo oficial no Firestore.' });
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateCourse(e: React.FormEvent) {
    e.preventDefault();
    if (cTitle.trim().length < 3 || cSummary.trim().length < 10) {
      setFeedback({ type: 'err', text: 'Preencha título e resumo (mín. 10 caracteres).' });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      await createCourse({
        title: cTitle,
        category: cCategory,
        summary: cSummary,
        durationMonths: Number(cDuration),
        workloadHours: Number(cWorkload),
        issuerType: cIssuerType,
        partnerInstitution: cPartner,
        published: true,
      });
      setCTitle('');
      setCSummary('');
      setCPartner('');
      setFeedback({ type: 'ok', text: 'Curso cadastrado com sucesso.' });
      await reloadAll();
    } catch {
      setFeedback({ type: 'err', text: 'Não foi possível cadastrar o curso.' });
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateModule(e: React.FormEvent) {
    e.preventDefault();
    if (!mCourseId || mTitle.trim().length < 3) return;
    setBusy(true);
    setFeedback(null);
    try {
      await createModule({
        courseId: mCourseId,
        order: Number(mOrder),
        title: mTitle,
        description: mDesc,
        workloadHours: Number(mHours),
        releaseDate: mReleaseDate,
      });
      setMTitle('');
      setMDesc('');
      setMReleaseDate('');
      setMOrder((prev) => prev + 1);
      setFeedback({ type: 'ok', text: 'Módulo adicionado ao curso.' });
    } catch {
      setFeedback({ type: 'err', text: 'Não foi possível adicionar o módulo.' });
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveGrade(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedEnrollment || !gModuleId) {
      setFeedback({ type: 'err', text: 'Selecione uma matrícula e um módulo.' });
      return;
    }
    const mod = modulesList.find((m) => m.id === gModuleId);
    const examNum = gExam.trim() === '' ? undefined : Number(gExam.replace(',', '.'));
    const assignNum = gAssignment.trim() === '' ? undefined : Number(gAssignment.replace(',', '.'));
    const recNum = gRecovery.trim() === '' ? undefined : Number(gRecovery.replace(',', '.'));
    setBusy(true);
    setFeedback(null);
    try {
      await recordModuleGrade({
        studentId: selectedEnrollment.studentId,
        studentName: selectedEnrollment.studentName,
        courseId: selectedEnrollment.courseId,
        moduleId: gModuleId,
        moduleTitle: mod?.title || gModuleId,
        examScore: examNum,
        assignmentScore: assignNum,
        recoveryScore: recNum,
        note: 'Lançamento administrativo',
      });
      const preview = calculateModuleAverage(examNum, assignNum, recNum);
      setGExam('');
      setGAssignment('');
      setGRecovery('');
      setFeedback({
        type: 'ok',
        text: `Nota salva. Situação: ${preview.status.replace('_', ' ')}${
          preview.finalAverage !== null
            ? ` (média ${preview.finalAverage.toFixed(2).replace('.', ',')})`
            : ''
        }.`,
      });
      await reloadAll();
    } catch {
      setFeedback({ type: 'err', text: 'Erro ao salvar nota do módulo.' });
    } finally {
      setBusy(false);
    }
  }

  async function handleIssueCertificate(e: React.FormEvent) {
    e.preventDefault();
    const stu = users.find((u) => u.uid === certStudentId);
    const crs = courses.find((c) => c.id === certCourseId);
    if (!stu || !crs) {
      setFeedback({ type: 'err', text: 'Selecione um aluno e um curso válidos.' });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const issued = await issueCertificate({
        studentId: stu.uid,
        studentName: stu.displayName,
        courseId: crs.id,
        courseTitle: crs.title,
        workloadHours: crs.workloadHours,
        completedAt: certCompletedAt,
        issuerType: certIssuer,
        partnerInstitution: certPartner,
        institutionalSignature: certSignature,
      });
      setFeedback({
        type: 'ok',
        text: `Certificado emitido: ${issued.certificateNumber} · Código público: ${issued.authenticityCode}`,
      });
      await reloadAll();
    } catch {
      setFeedback({ type: 'err', text: 'Erro ao emitir certificado.' });
    } finally {
      setBusy(false);
    }
  }

  async function handleAdminEnroll(e: React.FormEvent) {
    e.preventDefault();
    const stu = users.find((u) => u.uid === enrStudentId);
    const crs = courses.find((c) => c.id === enrCourseId);
    if (!stu || !crs) {
      setFeedback({ type: 'err', text: 'Selecione um aluno e um curso válidos para matrícula.' });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      await enrollInCourse({
        studentId: stu.uid,
        studentName: stu.displayName,
        courseId: crs.id,
        courseTitle: crs.title,
      });
      setFeedback({ type: 'ok', text: `${stu.displayName} matriculado(a) em "${crs.title}".` });
      await reloadAll();
    } catch {
      setFeedback({ type: 'err', text: 'Erro ao matricular aluno (verifique se já está matriculado).' });
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateAnnouncement(e: React.FormEvent) {
    e.preventDefault();
    if (!user || aTitle.trim().length < 3 || aBody.trim().length < 5) return;
    setBusy(true);
    setFeedback(null);
    try {
      await createAnnouncement({
        title: aTitle,
        body: aBody,
        audience: aAudience,
        authorId: user.uid,
        authorName: profile?.displayName || user.displayName || 'Administração',
      });
      setATitle('');
      setABody('');
      setFeedback({ type: 'ok', text: 'Comunicado publicado.' });
      await reloadAll();
    } catch {
      setFeedback({ type: 'err', text: 'Erro ao publicar comunicado.' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="bg-canvas min-h-[75vh]">
      <section className="bg-navy-950 text-white border-b border-navy-800">
        <div className="max-w-7xl mx-auto px-6 py-10 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-gold-300 mb-1.5">Administração Geral</p>
            <h1 className="font-display text-3xl font-semibold text-white">
              Painel Administrativo
            </h1>
            <p className="text-sm text-white/75 mt-1">
              {profile?.displayName || user?.displayName} · {user?.email}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('cursos')}
              className="px-4 py-2 border border-white/30 text-white text-sm hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
            >
              Ver portal público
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
        {feedback && (
          <div
            className={`mb-6 p-4 border text-sm ${
              feedback.type === 'ok'
                ? 'bg-white border-gold-500 text-navy-900'
                : 'bg-white border-red-700/40 text-red-900'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {/* KPIs reais do Firestore */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          <div className="bg-white border border-line p-5">
            <p className="text-xs text-ink-subtle mb-1">Cursos no banco</p>
            <p className="font-mono text-2xl font-medium text-navy-900 tabular-nums">
              {courses.length}
            </p>
          </div>
          <div className="bg-white border border-line p-5">
            <p className="text-xs text-ink-subtle mb-1">Usuários cadastrados</p>
            <p className="font-mono text-2xl font-medium text-navy-900 tabular-nums">
              {users.length}
            </p>
          </div>
          <div className="bg-white border border-line p-5">
            <p className="text-xs text-ink-subtle mb-1">Matrículas</p>
            <p className="font-mono text-2xl font-medium text-navy-900 tabular-nums">
              {enrollments.length}
            </p>
          </div>
          <div className="bg-white border border-line p-5">
            <p className="text-xs text-ink-subtle mb-1">Certificados emitidos</p>
            <p className="font-mono text-2xl font-medium text-gold-700 tabular-nums">
              {certificates.length}
            </p>
          </div>
        </div>

        {/* Abas */}
        <div className="flex flex-wrap gap-1 border-b border-line mb-8">
          {[
            { id: 'resumo' as AdminTab, label: 'Visão geral', icon: Database },
            { id: 'cursos' as AdminTab, label: 'Cursos e professores', icon: BookOpen },
            { id: 'conteudo' as AdminTab, label: 'Aulas e materiais', icon: Video },
            { id: 'provas' as AdminTab, label: 'Provas', icon: ClipboardCheck },
            { id: 'trabalhos' as AdminTab, label: 'Trabalhos', icon: FileText },
            { id: 'biblioteca' as AdminTab, label: 'Biblioteca', icon: Library },
            { id: 'usuarios' as AdminTab, label: 'Usuários', icon: Users },
            { id: 'notas' as AdminTab, label: 'Notas', icon: ClipboardList },
            { id: 'certificados' as AdminTab, label: 'Certificados', icon: Award },
            { id: 'comunicados' as AdminTab, label: 'Comunicados', icon: Megaphone },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-3 text-xs sm:text-sm font-medium border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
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
            Carregando dados administrativos...
          </div>
        ) : (
          <>
            {tab === 'resumo' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 bg-white border border-line p-8">
                  <h2 className="font-display text-xl font-semibold text-navy-900 mb-3">
                    Publicação da grade curricular oficial
                  </h2>
                  <p className="text-sm text-ink-muted leading-relaxed mb-6">
                    Publique ou atualize os 7 cursos oficiais (Formação Teológica Completa com 8
                    módulos e 6 Cursos Livres de três meses) diretamente no Cloud Firestore.
                  </p>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleSeedCatalog}
                    className="px-6 py-2.5 bg-navy-900 text-white text-sm font-medium hover:bg-navy-800 disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    {busy
                      ? 'Publicando no Firestore...'
                      : courses.length === 0
                        ? 'Publicar catálogo oficial no Firestore'
                        : 'Atualizar catálogo oficial no Firestore'}
                  </button>
                </div>

                <div className="lg:col-span-5 bg-white border border-line p-8">
                  <h2 className="font-display text-xl font-semibold text-navy-900 mb-3">
                    Segurança ativa (Etapa 2)
                  </h2>
                  <ul className="space-y-2 text-xs text-ink-muted leading-relaxed">
                    <li>Gabaritos de provas isolados em <code className="font-mono">questionKeys</code> (invisíveis a alunos).</li>
                    <li>Professores acessam apenas cursos explicitamente atribuídos em "Cursos e professores".</li>
                    <li>Reenvio de trabalho só permitido quando devolvido para ajustes.</li>
                    <li>Cálculo 60% prova / 40% trabalho + recuperação com histórico auditável.</li>
                  </ul>
                </div>
              </div>
            )}

            {tab === 'cursos' && (
              <div className="space-y-8">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <form onSubmit={handleCreateCourse} className="bg-white border border-line p-6 space-y-4">
                    <h2 className="font-display text-xl font-semibold text-navy-900">
                      Cadastrar novo curso / disciplina
                    </h2>
                    <div>
                      <label className="block text-xs font-semibold text-navy-900 mb-1">Título</label>
                      <input
                        type="text"
                        required
                        value={cTitle}
                        onChange={(e) => setCTitle(e.target.value)}
                        className="w-full px-3 py-2 border border-line-strong text-sm"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-navy-900 mb-1">Tipo</label>
                        <select
                          value={cCategory}
                          onChange={(e) => setCCategory(e.target.value as CourseCategory)}
                          className="w-full px-3 py-2 border border-line-strong text-sm bg-white"
                        >
                          <option value="curso_livre">Curso Livre</option>
                          <option value="formacao_completa">Formação Completa</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-navy-900 mb-1">Meses</label>
                        <input
                          type="number"
                          min={1}
                          max={48}
                          value={cDuration}
                          onChange={(e) => setCDuration(Number(e.target.value))}
                          className="w-full px-3 py-2 border border-line-strong text-sm tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-navy-900 mb-1">Horas</label>
                        <input
                          type="number"
                          min={1}
                          max={2000}
                          value={cWorkload}
                          onChange={(e) => setCWorkload(Number(e.target.value))}
                          className="w-full px-3 py-2 border border-line-strong text-sm tabular-nums"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-navy-900 mb-1">Origem do certificado</label>
                        <select
                          value={cIssuerType}
                          onChange={(e) => setCIssuerType(e.target.value as IssuerType)}
                          className="w-full px-3 py-2 border border-line-strong text-sm bg-white"
                        >
                          <option value="proprio">Próprio (COMBAVE)</option>
                          <option value="parceiro">Instituição parceira</option>
                        </select>
                      </div>
                      {cIssuerType === 'parceiro' && (
                        <div>
                          <label className="block text-xs font-semibold text-navy-900 mb-1">Instituição parceira</label>
                          <input
                            type="text"
                            value={cPartner}
                            onChange={(e) => setCPartner(e.target.value)}
                            className="w-full px-3 py-2 border border-line-strong text-sm"
                          />
                        </div>
                      )}
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-navy-900 mb-1">Ementa resumida</label>
                      <textarea
                        rows={3}
                        required
                        value={cSummary}
                        onChange={(e) => setCSummary(e.target.value)}
                        className="w-full px-3 py-2 border border-line-strong text-sm"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={busy}
                      className="px-5 py-2.5 bg-navy-900 text-white text-sm font-medium hover:bg-navy-800 cursor-pointer"
                    >
                      Salvar curso
                    </button>
                  </form>

                  <form onSubmit={handleCreateModule} className="bg-white border border-line p-6 space-y-4">
                    <h2 className="font-display text-xl font-semibold text-navy-900">
                      Adicionar módulo
                    </h2>
                    <div>
                      <label className="block text-xs font-semibold text-navy-900 mb-1">Curso</label>
                      <select
                        value={mCourseId}
                        onChange={(e) => setMCourseId(e.target.value)}
                        className="w-full px-3 py-2 border border-line-strong text-sm bg-white"
                      >
                        {courses.length === 0 && <option value="">Cadastre ou publique cursos</option>}
                        {courses.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.title}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="grid grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-navy-900 mb-1">Ordem</label>
                        <input
                          type="number"
                          min={1}
                          max={100}
                          value={mOrder}
                          onChange={(e) => setMOrder(Number(e.target.value))}
                          className="w-full px-3 py-2 border border-line-strong text-sm tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-navy-900 mb-1">Horas</label>
                        <input
                          type="number"
                          min={1}
                          max={500}
                          value={mHours}
                          onChange={(e) => setMHours(Number(e.target.value))}
                          className="w-full px-3 py-2 border border-line-strong text-sm tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-navy-900 mb-1">Liberação</label>
                        <input
                          type="date"
                          value={mReleaseDate}
                          onChange={(e) => setMReleaseDate(e.target.value)}
                          className="w-full px-2 py-2 border border-line-strong text-xs"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-navy-900 mb-1">Título do módulo</label>
                      <input
                        type="text"
                        required
                        value={mTitle}
                        onChange={(e) => setMTitle(e.target.value)}
                        className="w-full px-3 py-2 border border-line-strong text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-navy-900 mb-1">Descrição</label>
                      <textarea
                        rows={2}
                        value={mDesc}
                        onChange={(e) => setMDesc(e.target.value)}
                        className="w-full px-3 py-2 border border-line-strong text-sm"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={busy || !mCourseId}
                      className="px-5 py-2.5 bg-navy-900 text-white text-sm font-medium hover:bg-navy-800 disabled:opacity-50 cursor-pointer"
                    >
                      Adicionar módulo
                    </button>
                  </form>
                </div>

                <div className="bg-white border border-line overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-canvas border-b border-line text-xs text-ink-subtle">
                      <tr>
                        <th className="py-3 px-4 font-semibold">Curso</th>
                        <th className="py-3 px-4 font-semibold">Professor responsável</th>
                        <th className="py-3 px-4 font-semibold">Duração</th>
                        <th className="py-3 px-4 font-semibold">Status</th>
                        <th className="py-3 px-4 font-semibold text-right">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {courses.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-8 px-4 text-center text-ink-muted">
                            Nenhum curso no banco ainda. Use "Visão geral" para publicar o catálogo oficial.
                          </td>
                        </tr>
                      ) : (
                        courses.map((c) => (
                          <tr key={c.id}>
                            <td className="py-3 px-4 font-medium text-navy-900">{c.title}</td>
                            <td className="py-3 px-4">
                              <select
                                value={c.professorId || ''}
                                onChange={async (e) => {
                                  const uid = e.target.value;
                                  const selectedProf = professorCandidates.find((p) => p.uid === uid);
                                  await assignCourseProfessor(
                                    c.id,
                                    uid,
                                    selectedProf?.displayName || ''
                                  );
                                  setFeedback({
                                    type: 'ok',
                                    text: `Professor responsável atualizado para "${c.title}".`,
                                  });
                                  await reloadAll();
                                }}
                                className="px-2 py-1 border border-line-strong text-xs bg-white max-w-52"
                              >
                                <option value="">Não atribuído</option>
                                {professorCandidates.map((p) => (
                                  <option key={p.uid} value={p.uid}>
                                    {p.displayName} ({p.role})
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="py-3 px-4 text-xs tabular-nums">
                              {c.durationMonths}m · {c.workloadHours}h
                            </td>
                            <td className="py-3 px-4 text-xs font-medium">
                              {c.published ? 'Publicado' : 'Rascunho'}
                            </td>
                            <td className="py-3 px-4 text-right space-x-3 whitespace-nowrap">
                              <button
                                type="button"
                                onClick={async () => {
                                  await toggleCoursePublished(c.id, !c.published);
                                  await reloadAll();
                                }}
                                className="text-xs font-medium text-navy-900 hover:text-gold-700 cursor-pointer"
                              >
                                {c.published ? 'Ocultar' : 'Publicar'}
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  await deleteCourse(c.id);
                                  await reloadAll();
                                }}
                                className="inline-flex items-center text-xs text-red-700 hover:text-red-900 cursor-pointer"
                                aria-label={`Excluir ${c.title}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {tab === 'conteudo' && <CourseContentEditor courses={courses} />}
            {tab === 'provas' && <ExamEditorAndGrader courses={courses} />}
            {tab === 'trabalhos' && <SubmissionsReviewPanel courses={courses} />}
            {tab === 'biblioteca' && <LibraryManagerPanel courses={courses} isAdmin={true} />}

            {tab === 'usuarios' && (
              <div className="space-y-6">
                <form
                  onSubmit={handleAdminEnroll}
                  className="bg-white border border-line p-6 flex flex-col md:flex-row md:items-end gap-4"
                >
                  <div className="flex-1">
                    <label className="block text-xs font-semibold text-navy-900 mb-1">
                      Aluno cadastrado
                    </label>
                    <select
                      value={enrStudentId}
                      onChange={(e) => setEnrStudentId(e.target.value)}
                      className="w-full px-3 py-2 border border-line-strong text-sm bg-white"
                    >
                      <option value="">Selecione um usuário</option>
                      {users.map((u) => (
                        <option key={u.uid} value={u.uid}>
                          {u.displayName} ({u.email})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex-1">
                    <label className="block text-xs font-semibold text-navy-900 mb-1">
                      Curso
                    </label>
                    <select
                      value={enrCourseId}
                      onChange={(e) => setEnrCourseId(e.target.value)}
                      className="w-full px-3 py-2 border border-line-strong text-sm bg-white"
                    >
                      <option value="">Selecione um curso</option>
                      {courses.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.title} {c.published ? '' : '(Rascunho)'}
                        </option>
                      ))}
                    </select>
                  </div>
                  <button
                    type="submit"
                    disabled={busy || !enrStudentId || !enrCourseId}
                    className="px-5 py-2 bg-navy-900 text-white text-sm font-medium hover:bg-navy-800 disabled:opacity-50 cursor-pointer whitespace-nowrap h-[38px]"
                  >
                    Matricular aluno
                  </button>
                </form>

                <div className="bg-white border border-line overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-canvas border-b border-line text-xs text-ink-subtle">
                    <tr>
                      <th className="py-3 px-4 font-semibold">Nome</th>
                      <th className="py-3 px-4 font-semibold">E-mail</th>
                      <th className="py-3 px-4 font-semibold">Perfil (RBAC)</th>
                      <th className="py-3 px-4 font-semibold">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {users.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-8 px-4 text-center text-ink-muted">
                          Nenhum usuário listado ainda.
                        </td>
                      </tr>
                    ) : (
                      users.map((u) => (
                        <tr key={u.uid}>
                          <td className="py-3 px-4 font-medium text-navy-900">{u.displayName}</td>
                          <td className="py-3 px-4 text-xs text-ink-muted">{u.email}</td>
                          <td className="py-3 px-4">
                            <select
                              value={u.role}
                              onChange={async (e) => {
                                await updateUserRoleOrStatus(u.uid, {
                                  role: e.target.value as UserRole,
                                });
                                await reloadAll();
                              }}
                              className="px-2 py-1 border border-line-strong text-xs bg-white"
                            >
                              <option value="aluno">Aluno</option>
                              <option value="professor">Professor</option>
                              <option value="admin">Administrador</option>
                            </select>
                          </td>
                          <td className="py-3 px-4">
                            <select
                              value={u.status}
                              onChange={async (e) => {
                                await updateUserRoleOrStatus(u.uid, {
                                  status: e.target.value as UserStatus,
                                });
                                await reloadAll();
                              }}
                              className="px-2 py-1 border border-line-strong text-xs bg-white"
                            >
                              <option value="ativo">Ativo</option>
                              <option value="inativo">Inativo</option>
                            </select>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
                </div>
              </div>
            )}

            {tab === 'notas' && (
              <div className="space-y-6">
                <form onSubmit={handleSaveGrade} className="bg-white border border-line p-6 space-y-4">
                  <h2 className="font-display text-xl font-semibold text-navy-900">
                    Registrar nota e recuperação (Prova 60% · Trabalho 40%)
                  </h2>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <select
                      value={gEnrollmentId}
                      onChange={(e) => setGEnrollmentId(e.target.value)}
                      className="px-3 py-2 border border-line-strong text-sm bg-white"
                    >
                      <option value="">Selecione uma matrícula</option>
                      {enrollments.map((en) => (
                        <option key={en.id} value={en.id}>
                          {en.studentName} — {en.courseTitle}
                        </option>
                      ))}
                    </select>
                    <select
                      value={gModuleId}
                      onChange={(e) => setGModuleId(e.target.value)}
                      className="px-3 py-2 border border-line-strong text-sm bg-white"
                    >
                      {modulesList.length === 0 && <option value="">Selecione matrícula primeiro</option>}
                      {modulesList.map((m) => (
                        <option key={m.id} value={m.id}>
                          Módulo {m.order}: {m.title}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      step="0.1"
                      min={0}
                      max={10}
                      value={gExam}
                      onChange={(e) => setGExam(e.target.value)}
                      placeholder="Nota da prova (0 a 10)"
                      className="px-3 py-2 border border-line-strong text-sm tabular-nums"
                    />
                    <input
                      type="number"
                      step="0.1"
                      min={0}
                      max={10}
                      value={gAssignment}
                      onChange={(e) => setGAssignment(e.target.value)}
                      placeholder="Nota do trabalho (0 a 10)"
                      className="px-3 py-2 border border-line-strong text-sm tabular-nums"
                    />
                    <input
                      type="number"
                      step="0.1"
                      min={0}
                      max={10}
                      value={gRecovery}
                      onChange={(e) => setGRecovery(e.target.value)}
                      placeholder="Nota de recuperação (opcional, 0 a 10)"
                      className="px-3 py-2 border border-line-strong text-sm tabular-nums md:col-span-2"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy || !gEnrollmentId || !gModuleId}
                    className="px-5 py-2.5 bg-navy-900 text-white text-sm font-medium disabled:opacity-50 cursor-pointer"
                  >
                    Salvar nota
                  </button>
                </form>

                <div className="bg-white border border-line overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-canvas border-b border-line text-xs text-ink-subtle">
                      <tr>
                        <th className="py-3 px-4 font-semibold">Aluno</th>
                        <th className="py-3 px-4 font-semibold">Módulo</th>
                        <th className="py-3 px-4 font-semibold text-right">Prova</th>
                        <th className="py-3 px-4 font-semibold text-right">Trabalho</th>
                        <th className="py-3 px-4 font-semibold text-right">Rec.</th>
                        <th className="py-3 px-4 font-semibold text-right">Média</th>
                        <th className="py-3 px-4 font-semibold">Situação</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {grades.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-8 px-4 text-center text-ink-muted">
                            Nenhuma nota lançada até o momento.
                          </td>
                        </tr>
                      ) : (
                        grades.map((g) => (
                          <React.Fragment key={g.id}>
                            <tr>
                              <td className="py-3 px-4 font-medium text-navy-900">
                                {g.studentName || g.studentId}
                              </td>
                              <td className="py-3 px-4 text-xs text-ink-muted">
                                {g.moduleTitle || g.moduleId}
                              </td>
                              <td className="py-3 px-4 text-right font-mono tabular-nums">
                                {typeof g.examScore === 'number' ? g.examScore.toFixed(1) : '—'}
                              </td>
                              <td className="py-3 px-4 text-right font-mono tabular-nums">
                                {typeof g.assignmentScore === 'number'
                                  ? g.assignmentScore.toFixed(1)
                                  : '—'}
                              </td>
                              <td className="py-3 px-4 text-right font-mono tabular-nums">
                                {typeof g.recoveryScore === 'number'
                                  ? g.recoveryScore.toFixed(1)
                                  : '—'}
                              </td>
                              <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums">
                                {typeof g.finalAverage === 'number'
                                  ? g.finalAverage.toFixed(2)
                                  : '—'}
                              </td>
                              <td className="py-3 px-4 text-xs font-semibold capitalize">
                                {g.status.replace('_', ' ')}
                              </td>
                            </tr>
                            {g.history && g.history.length > 0 && (
                              <tr className="bg-canvas/50">
                                <td colSpan={7} className="px-4 py-1.5 text-xs text-ink-subtle">
                                  Histórico: {g.history[g.history.length - 1]}
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {tab === 'certificados' && (
              <div className="space-y-6">
                <form onSubmit={handleIssueCertificate} className="bg-white border border-line p-6 space-y-4">
                  <h2 className="font-display text-xl font-semibold text-navy-900">
                    Emitir certificado digital
                  </h2>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <select
                      value={certStudentId}
                      onChange={(e) => setCertStudentId(e.target.value)}
                      className="px-3 py-2 border border-line-strong text-sm bg-white"
                    >
                      <option value="">Selecione um aluno</option>
                      {users.map((u) => (
                        <option key={u.uid} value={u.uid}>
                          {u.displayName} ({u.email})
                        </option>
                      ))}
                    </select>
                    <select
                      value={certCourseId}
                      onChange={(e) => setCertCourseId(e.target.value)}
                      className="px-3 py-2 border border-line-strong text-sm bg-white"
                    >
                      {courses.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.title} ({c.workloadHours}h)
                        </option>
                      ))}
                    </select>
                    <input
                      type="date"
                      value={certCompletedAt}
                      onChange={(e) => setCertCompletedAt(e.target.value)}
                      className="px-3 py-2 border border-line-strong text-sm"
                    />
                    <select
                      value={certIssuer}
                      onChange={(e) => setCertIssuer(e.target.value as IssuerType)}
                      className="px-3 py-2 border border-line-strong text-sm bg-white"
                    >
                      <option value="proprio">Próprio (COMBAVE)</option>
                      <option value="parceiro">Instituição parceira</option>
                    </select>
                    {certIssuer === 'parceiro' && (
                      <input
                        type="text"
                        value={certPartner}
                        onChange={(e) => setCertPartner(e.target.value)}
                        placeholder="Instituição parceira"
                        className="px-3 py-2 border border-line-strong text-sm"
                      />
                    )}
                    <input
                      type="text"
                      required
                      value={certSignature}
                      onChange={(e) => setCertSignature(e.target.value)}
                      placeholder="Assinatura institucional"
                      className="px-3 py-2 border border-line-strong text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy || !certStudentId || !certCourseId}
                    className="px-5 py-2.5 bg-navy-900 text-white text-sm font-medium disabled:opacity-50 cursor-pointer"
                  >
                    Emitir certificado com código público
                  </button>
                </form>

                <div className="bg-white border border-line overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-canvas border-b border-line text-xs text-ink-subtle">
                      <tr>
                        <th className="py-3 px-4 font-semibold">Código</th>
                        <th className="py-3 px-4 font-semibold">Aluno</th>
                        <th className="py-3 px-4 font-semibold">Curso</th>
                        <th className="py-3 px-4 font-semibold">Origem</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {certificates.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="py-8 px-4 text-center text-ink-muted">
                            Nenhum certificado emitido ainda.
                          </td>
                        </tr>
                      ) : (
                        certificates.map((cert) => (
                          <tr key={cert.id}>
                            <td className="py-3 px-4 font-mono text-xs text-navy-900">
                              {cert.authenticityCode}
                            </td>
                            <td className="py-3 px-4 font-medium">{cert.studentName}</td>
                            <td className="py-3 px-4 text-xs text-ink-muted">{cert.courseTitle}</td>
                            <td className="py-3 px-4 text-xs">
                              {cert.issuerType === 'parceiro'
                                ? `Parceiro (${cert.partnerInstitution || 'Conveniada'})`
                                : 'Próprio COMBAVE'}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {tab === 'comunicados' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <form
                  onSubmit={handleCreateAnnouncement}
                  className="lg:col-span-5 bg-white border border-line p-6 space-y-4 h-fit"
                >
                  <h2 className="font-display text-xl font-semibold text-navy-900">
                    Publicar comunicado
                  </h2>
                  <input
                    type="text"
                    required
                    value={aTitle}
                    onChange={(e) => setATitle(e.target.value)}
                    placeholder="Título do comunicado"
                    className="w-full px-3 py-2 border border-line-strong text-sm"
                  />
                  <select
                    value={aAudience}
                    onChange={(e) => setAAudience(e.target.value as AnnouncementAudience)}
                    className="w-full px-3 py-2 border border-line-strong text-sm bg-white"
                  >
                    <option value="publico">Portal público e alunos</option>
                    <option value="alunos">Somente alunos</option>
                    <option value="professores">Somente professores</option>
                  </select>
                  <textarea
                    rows={4}
                    required
                    value={aBody}
                    onChange={(e) => setABody(e.target.value)}
                    placeholder="Mensagem"
                    className="w-full px-3 py-2 border border-line-strong text-sm"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-5 py-2.5 bg-navy-900 text-white text-sm font-medium cursor-pointer"
                  >
                    Publicar aviso
                  </button>
                </form>

                <div className="lg:col-span-7 bg-white border border-line divide-y divide-line">
                  {announcements.length === 0 ? (
                    <div className="p-8 text-sm text-ink-muted">Nenhum comunicado publicado ainda.</div>
                  ) : (
                    announcements.map((a) => (
                      <div key={a.id} className="p-6">
                        <p className="text-xs text-gold-700 font-medium capitalize mb-1">
                          Público: {a.audience}
                        </p>
                        <h3 className="text-base font-semibold text-navy-900 mb-1">{a.title}</h3>
                        <p className="text-sm text-ink-muted leading-relaxed">{a.body}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
