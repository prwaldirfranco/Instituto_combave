import { useEffect, useState } from 'react';
import { BookOpen, CheckCircle2, ChevronDown, ChevronUp } from 'lucide-react';
import { OFFICIAL_CURRICULUM } from '../data/officialCurriculum';
import {
  enrollInCourse,
  fetchCourseModules,
  fetchPublishedCourses,
  fetchStudentEnrollments,
} from '../lib/firestoreService';
import { useAuth } from '../context/AuthContext';
import { CourseCheckoutModal } from '../components/finance/CourseCheckoutModal';
import { fetchStudentRegistrations } from '../lib/financeService';
import {
  COURSE_CATEGORY_LABELS,
  COURSE_MODALITY_LABELS,
  Course,
  CourseCategory,
  CourseModule,
  Enrollment,
  getCourseEffectiveStatus,
  isSafeAssetUrl,
} from '../types/academic';
import {
  CourseRegistration,
  REGISTRATION_STATUS_LABELS,
  formatBRLFromCents,
  getCourseEnrollmentFeeCents,
} from '../types/finance';
import { AppRoute } from '../components/Navbar';

type FilterType = 'todos' | CourseCategory;

export function CursosPage({ onNavigate }: { onNavigate: (route: AppRoute) => void }) {
  const { user, profile, emailUnverified } = useAuth();
  const [filter, setFilter] = useState<FilterType>('todos');
  const [dbCourses, setDbCourses] = useState<Course[]>([]);
  const [usingDb, setUsingDb] = useState(false);
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState<string | null>('formacao-teologica-completa');
  const [modulesCache, setModulesCache] = useState<Record<string, CourseModule[]>>({});
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [registrations, setRegistrations] = useState<CourseRegistration[]>([]);
  const [checkoutCourse, setCheckoutCourse] = useState<Course | null>(null);
  const [enrollingId, setEnrollingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const list = await fetchPublishedCourses();
        const visible = list.filter((c) => getCourseEffectiveStatus(c) === 'publicado');
        if (active && visible.length > 0) {
          setDbCourses(visible);
          setUsingDb(true);
          setExpandedId((prev) =>
            prev && visible.some((c) => c.id === prev) ? prev : visible[0].id
          );
        } else if (active) {
          setDbCourses([]);
          setUsingDb(false);
        }
      } catch {
        if (active) setUsingDb(false);
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  async function refreshStudentState() {
    if (!user) {
      setEnrollments([]);
      setRegistrations([]);
      return;
    }
    const [enr, regs] = await Promise.all([
      fetchStudentEnrollments(user.uid).catch(() => []),
      fetchStudentRegistrations(user.uid).catch(() => []),
    ]);
    setEnrollments(enr);
    setRegistrations(regs);
  }

  useEffect(() => {
    refreshStudentState();
  }, [user?.uid]);

  useEffect(() => {
    if (!usingDb || !expandedId || modulesCache[expandedId]) return;
    let active = true;
    fetchCourseModules(expandedId)
      .then((mods) => {
        if (active) setModulesCache((prev) => ({ ...prev, [expandedId]: mods }));
      })
      .catch(() => {
        // Ignore silent failure
      });
    return () => {
      active = false;
    };
  }, [usingDb, expandedId, modulesCache]);

  const displayedCourses: Course[] = usingDb ? dbCourses : OFFICIAL_CURRICULUM;
  const filtered = displayedCourses.filter((c) => filter === 'todos' || c.category === filter);

  const activeEnrolledIds = new Set(
    enrollments.filter((e) => e.status === 'ativa').map((e) => e.courseId)
  );
  const registrationByCourseId = new Map(registrations.map((r) => [r.courseId, r]));

  async function handleEnroll(course: Course) {
    setFeedback(null);
    if (!user) {
      onNavigate('login');
      return;
    }
    if (emailUnverified) {
      setFeedback({
        type: 'err',
        text: 'Confirme seu e-mail antes de realizar a matrícula. Verifique sua caixa de entrada.',
      });
      return;
    }
    if (!usingDb) {
      setFeedback({
        type: 'err',
        text: 'O catálogo oficial ainda precisa ser publicado pelo administrador no Painel Administrativo para liberar matrículas no banco de dados.',
      });
      return;
    }
    const feeCents = getCourseEnrollmentFeeCents(course);
    if (feeCents > 0) {
      setCheckoutCourse(course);
      return;
    }
    setEnrollingId(course.id);
    try {
      await enrollInCourse({
        studentId: user.uid,
        studentName: profile?.displayName || user.displayName || user.email || 'Aluno',
        courseId: course.id,
        courseTitle: course.title,
      });
      const updated = await fetchStudentEnrollments(user.uid);
      setEnrollments(updated);
      setFeedback({ type: 'ok', text: `Matrícula realizada em "${course.title}".` });
    } catch (err) {
      setFeedback({
        type: 'err',
        text:
          err instanceof Error && err.message.includes('permissions')
            ? 'Não foi possível concluir a matrícula por restrição de permissão. Confirme se seu e-mail está verificado.'
            : 'Erro ao realizar matrícula. Tente novamente.',
      });
    } finally {
      setEnrollingId(null);
    }
  }

  function getModulesFor(course: Course): { id: string; order: number; title: string; description?: string; workloadHours: number }[] {
    if (usingDb) {
      return modulesCache[course.id] || [];
    }
    const found = OFFICIAL_CURRICULUM.find((item) => item.id === course.id);
    return found?.modules || [];
  }

  return (
    <div className="bg-canvas min-h-[70vh]">
      <section className="bg-navy-900 text-white">
        <div className="max-w-7xl mx-auto px-6 py-14">
          <p className="text-sm font-medium text-gold-300 mb-2">Catálogo Acadêmico</p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-white mb-3">
            Cursos disponíveis
          </h1>
          <p className="text-sm sm:text-base text-white/80 max-w-2xl leading-relaxed">
            Cursos estruturados com módulos, avaliações, trabalhos e certificação digital.
            Confira em cada curso se há isenção integral ou taxa de inscrição (padrão R$ 50,00 via PIX ou cupom).
          </p>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-6 py-12">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-8 border-b border-line">
          <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-white border border-line w-fit">
            {[
              { id: 'todos' as FilterType, label: 'Todos os cursos' },
              { id: 'formacao_completa' as FilterType, label: 'Formação Completa' },
              { id: 'curso_livre' as FilterType, label: 'Cursos Livres' },
              { id: 'capacitacao' as FilterType, label: 'Capacitação' },
              { id: 'extensao' as FilterType, label: 'Extensão' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-3.5 py-2 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filter === tab.id
                    ? 'bg-navy-900 text-white'
                    : 'text-ink-muted hover:text-navy-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <p className="text-xs text-ink-subtle">
            {usingDb
              ? `${filtered.length} curso(s) publicado(s) no banco de dados`
              : 'Estrutura curricular oficial (aguardando publicação no Firestore pelo administrador)'}
          </p>
        </div>

        {feedback && (
          <div
            className={`mt-6 p-4 border text-sm ${
              feedback.type === 'ok'
                ? 'bg-white border-gold-500 text-navy-900'
                : 'bg-white border-red-700/40 text-red-900'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {loading ? (
          <div className="py-16 text-center text-sm text-ink-muted">Carregando cursos...</div>
        ) : (
          <div className="mt-8 space-y-5">
            {filtered.map((course) => {
              const isOpen = expandedId === course.id;
              const isEnrolled = activeEnrolledIds.has(course.id);
              const existingReg = registrationByCourseId.get(course.id) || null;
              const feeCents = getCourseEnrollmentFeeCents(course);
              const mods = getModulesFor(course);

              return (
                <article key={course.id} className="bg-white border border-line overflow-hidden">
                  <div className="p-6 lg:p-8 flex flex-col lg:flex-row lg:items-start justify-between gap-6">
                    <div className="flex flex-col sm:flex-row gap-5 max-w-3xl flex-1">
                      {isSafeAssetUrl(course.coverImageUrl) && (
                        <img
                          src={course.coverImageUrl}
                          alt={`Capa do curso ${course.title}`}
                          className="w-full sm:w-44 h-36 sm:h-32 object-cover border border-line shrink-0 bg-canvas"
                          loading="lazy"
                        />
                      )}
                      <div className="min-w-0">
                        <p className="text-xs text-gold-700 font-medium mb-1.5 tabular-nums">
                          {COURSE_CATEGORY_LABELS[course.category] || 'Curso'}
                          {' · '}
                          {COURSE_MODALITY_LABELS[course.modality || 'online']}
                          {' · '}
                          {feeCents > 0
                            ? `Taxa: ${formatBRLFromCents(feeCents)}`
                            : 'Gratuito / Isento'}
                          {' · '}
                          {course.durationMonths} meses
                          {' · '}
                          {course.workloadHours} horas
                        </p>
                        <h2 className="font-display text-2xl font-semibold text-navy-900 mb-3">
                          {course.title}
                        </h2>
                        <p className="text-sm sm:text-base text-ink-muted leading-relaxed">
                          {course.summary}
                        </p>
                        <p className="text-xs text-ink-subtle mt-3 tabular-nums">
                          {course.issuerType === 'parceiro' && course.partnerInstitution
                            ? `Certificação em parceria: ${course.partnerInstitution}`
                            : 'Certificado próprio COMBAVE'}
                          {course.professorName ? ` · Coordenação: ${course.professorName}` : ''}
                          {' · '}
                          Aprovação: média {(course.minPassingGrade ?? 7).toFixed(1).replace('.', ',')} (Prova {course.examWeight ?? 60}% / Trabalho {course.assignmentWeight ?? 40}%)
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap lg:flex-col items-stretch gap-2.5 shrink-0 lg:min-w-52">
                      {isEnrolled ? (
                        <button
                          type="button"
                          onClick={() => onNavigate('painel')}
                          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-gold-100 text-navy-900 border border-gold-500/40 text-sm font-semibold cursor-pointer"
                        >
                          <CheckCircle2 className="w-4 h-4 text-gold-700" />
                          Matriculado
                        </button>
                      ) : existingReg && existingReg.status !== 'cancelled' && existingReg.status !== 'rejected' ? (
                        <button
                          type="button"
                          onClick={() => setCheckoutCourse(course)}
                          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-gold-100 text-navy-900 border border-gold-500 text-xs font-semibold cursor-pointer"
                        >
                          {REGISTRATION_STATUS_LABELS[existingReg.status]}
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={enrollingId === course.id}
                          onClick={() => handleEnroll(course)}
                          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-navy-900 text-white text-sm font-medium hover:bg-navy-800 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
                        >
                          {enrollingId === course.id
                            ? 'Matriculando...'
                            : feeCents > 0
                              ? `Inscrever-se · ${formatBRLFromCents(feeCents)}`
                              : 'Matricular-se'}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => setExpandedId(isOpen ? null : course.id)}
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2 border border-line text-sm text-ink-muted hover:text-navy-900 hover:border-line-strong transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <BookOpen className="w-4 h-4" />
                        {isOpen ? 'Ocultar módulos' : 'Ver módulos'}
                        {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  {isOpen && (
                    <div className="px-6 lg:px-8 pb-6 lg:pb-8 border-t border-line bg-canvas/50">
                      <h3 className="text-xs font-semibold text-navy-900 pt-5 mb-3">
                        Estrutura modular
                      </h3>
                      {mods.length === 0 ? (
                        <p className="text-sm text-ink-muted">
                          {usingDb
                            ? 'Carregando ou nenhum módulo cadastrado para este curso.'
                            : 'Módulos disponíveis na grade oficial.'}
                        </p>
                      ) : (
                        <div className="divide-y divide-line">
                          {mods.map((mod) => (
                            <div key={mod.id} className="py-3.5 flex items-baseline justify-between gap-4">
                              <div>
                                <p className="text-sm font-semibold text-navy-900">
                                  <span className="font-mono text-gold-700 mr-2 tabular-nums">
                                    Módulo {mod.order}:
                                  </span>
                                  {mod.title}
                                </p>
                                {mod.description && (
                                  <p className="text-xs sm:text-sm text-ink-muted mt-1">{mod.description}</p>
                                )}
                              </div>
                              <span className="text-xs text-ink-subtle tabular-nums shrink-0">
                                {mod.workloadHours}h
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>

      {checkoutCourse && (
        <CourseCheckoutModal
          course={checkoutCourse}
          existingRegistration={registrationByCourseId.get(checkoutCourse.id) || null}
          onClose={() => setCheckoutCourse(null)}
          onUpdated={refreshStudentState}
        />
      )}
    </div>
  );
}
