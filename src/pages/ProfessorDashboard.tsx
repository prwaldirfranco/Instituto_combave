import React, { useEffect, useState } from 'react';
import { BookOpen, ClipboardCheck, FileText, Library, LogOut, Users, Video } from 'lucide-react';
import { CourseContentEditor } from '../components/academic/CourseContentEditor';
import { ExamEditorAndGrader } from '../components/academic/ExamEditorAndGrader';
import { SubmissionsReviewPanel } from '../components/academic/SubmissionsReviewPanel';
import { LibraryManagerPanel } from '../components/library/LibraryManagerPanel';
import { AppRoute } from '../components/Navbar';
import { useAuth } from '../context/AuthContext';
import { fetchCourseAttempts, fetchCourseSubmissions } from '../lib/academicService';
import {
  fetchCourseEnrollments,
  fetchCourseGrades,
  fetchCourseModules,
  fetchProfessorCourses,
  recordModuleGrade,
} from '../lib/firestoreService';
import {
  Course,
  CourseModule,
  Enrollment,
  GradeRecord,
  calculateModuleAverage,
} from '../types/academic';

type ProfTab = 'resumo' | 'conteudo' | 'provas' | 'trabalhos' | 'biblioteca' | 'notas';

export function ProfessorDashboard({ onNavigate }: { onNavigate: (route: AppRoute) => void }) {
  const { user, profile, logout } = useAuth();
  const [tab, setTab] = useState<ProfTab>('resumo');
  const [courses, setCourses] = useState<Course[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [grades, setGrades] = useState<GradeRecord[]>([]);
  const [pendingSubsCount, setPendingSubsCount] = useState(0);
  const [pendingExamsCount, setPendingExamsCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Manual grade/recovery form
  const [modulesList, setModulesList] = useState<CourseModule[]>([]);
  const [selectedEnrollmentId, setSelectedEnrollmentId] = useState('');
  const [moduleId, setModuleId] = useState('');
  const [examScore, setExamScore] = useState('');
  const [assignmentScore, setAssignmentScore] = useState('');
  const [recoveryScore, setRecoveryScore] = useState('');

  async function loadAssignedData() {
    if (!user) return;
    setLoading(true);
    try {
      const assignedCourses = await fetchProfessorCourses(user.uid);
      setCourses(assignedCourses);

      const allEnr: Enrollment[] = [];
      const allGrades: GradeRecord[] = [];
      let subsPending = 0;
      let examsPending = 0;

      await Promise.all(
        assignedCourses.map(async (c) => {
          const [enr, grd, subs, atts] = await Promise.all([
            fetchCourseEnrollments(c.id),
            fetchCourseGrades(c.id),
            fetchCourseSubmissions(c.id),
            fetchCourseAttempts(c.id),
          ]);
          allEnr.push(...enr);
          allGrades.push(...grd);
          subsPending += subs.filter((s) => s.status === 'enviado').length;
          examsPending += atts.filter((a) => a.status === 'enviada').length;
        })
      );

      setEnrollments(allEnr);
      setGrades(allGrades);
      setPendingSubsCount(subsPending);
      setPendingExamsCount(examsPending);
    } catch {
      setMsg({ type: 'err', text: 'Não foi possível carregar suas disciplinas atribuídas.' });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAssignedData();
  }, [user?.uid]);

  const enrollment = enrollments.find((e) => e.id === selectedEnrollmentId);
  const selectedCourse = courses.find((c) => c.id === enrollment?.courseId);

  useEffect(() => {
    if (!enrollment) {
      setModulesList([]);
      return;
    }
    fetchCourseModules(enrollment.courseId)
      .then((mods) => {
        setModulesList(mods);
        if (mods.length > 0) setModuleId(mods[0].id);
      })
      .catch(() => setModulesList([]));
  }, [enrollment?.courseId]);

  async function handleSaveGrade(e: React.FormEvent) {
    e.preventDefault();
    if (!enrollment || !moduleId) return;
    const examNum = examScore.trim() === '' ? undefined : Number(examScore.replace(',', '.'));
    const assignNum = assignmentScore.trim() === '' ? undefined : Number(assignmentScore.replace(',', '.'));
    const recNum = recoveryScore.trim() === '' ? undefined : Number(recoveryScore.replace(',', '.'));
    const mod = modulesList.find((m) => m.id === moduleId);
    setMsg(null);
    try {
      const criteria = selectedCourse
        ? {
            examWeight: selectedCourse.examWeight,
            assignmentWeight: selectedCourse.assignmentWeight,
            minPassingGrade: selectedCourse.minPassingGrade,
          }
        : undefined;
      await recordModuleGrade({
        studentId: enrollment.studentId,
        studentName: enrollment.studentName,
        courseId: enrollment.courseId,
        moduleId,
        moduleTitle: mod?.title || moduleId,
        examScore: examNum,
        assignmentScore: assignNum,
        recoveryScore: recNum,
        note: 'Lançamento docente',
        criteria,
      });
      const res = calculateModuleAverage(examNum, assignNum, recNum, criteria);
      setExamScore('');
      setAssignmentScore('');
      setRecoveryScore('');
      setMsg({
        type: 'ok',
        text: `Nota registrada (Situação: ${res.status}${
          res.finalAverage !== null ? ` — média ${res.finalAverage.toFixed(2).replace('.', ',')}` : ''
        }).`,
      });
      await loadAssignedData();
    } catch {
      setMsg({ type: 'err', text: 'Permissão negada ou erro ao registrar nota.' });
    }
  }

  return (
    <div className="bg-canvas min-h-[75vh]">
      <section className="bg-navy-900 text-white">
        <div className="max-w-7xl mx-auto px-6 py-10 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-gold-300 mb-1.5">Área Docente</p>
            <h1 className="font-display text-3xl font-semibold">Painel do Professor</h1>
            <p className="text-sm text-white/75 mt-1">{profile?.displayName || user?.email}</p>
          </div>
          <button
            type="button"
            onClick={async () => {
              await logout();
              onNavigate('home');
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-navy-800 text-white text-sm hover:bg-navy-700 cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-4 h-4" />
            Sair
          </button>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-6 py-8">
        {msg && (
          <div
            className={`mb-6 p-4 border text-sm ${
              msg.type === 'ok'
                ? 'bg-white border-gold-500 text-navy-900'
                : 'bg-white border-red-700/40 text-red-900'
            }`}
          >
            {msg.text}
          </div>
        )}

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          <div className="bg-white border border-line p-5">
            <p className="text-xs text-ink-subtle mb-1">Disciplinas atribuídas</p>
            <p className="font-mono text-2xl font-medium text-navy-900 tabular-nums">
              {courses.length}
            </p>
          </div>
          <div className="bg-white border border-line p-5">
            <p className="text-xs text-ink-subtle mb-1">Alunos matriculados</p>
            <p className="font-mono text-2xl font-medium text-navy-900 tabular-nums">
              {enrollments.length}
            </p>
          </div>
          <div className="bg-white border border-line p-5">
            <p className="text-xs text-ink-subtle mb-1">Trabalhos pendentes</p>
            <p className="font-mono text-2xl font-medium text-gold-700 tabular-nums">
              {pendingSubsCount}
            </p>
          </div>
          <div className="bg-white border border-line p-5">
            <p className="text-xs text-ink-subtle mb-1">Provas pendentes</p>
            <p className="font-mono text-2xl font-medium text-gold-700 tabular-nums">
              {pendingExamsCount}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-1 border-b border-line mb-8">
          {[
            { id: 'resumo' as ProfTab, label: 'Disciplinas e alunos', icon: Users },
            { id: 'conteudo' as ProfTab, label: 'Aulas e materiais', icon: Video },
            { id: 'provas' as ProfTab, label: 'Provas e correção', icon: ClipboardCheck },
            { id: 'trabalhos' as ProfTab, label: 'Trabalhos', icon: FileText },
            { id: 'biblioteca' as ProfTab, label: 'Biblioteca', icon: Library },
            { id: 'notas' as ProfTab, label: 'Notas e histórico', icon: BookOpen },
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
            Carregando suas disciplinas atribuídas...
          </div>
        ) : courses.length === 0 ? (
          <div className="bg-white border border-line p-8">
            <h2 className="font-display text-xl font-semibold text-navy-900 mb-2">
              Nenhuma disciplina atribuída ainda
            </h2>
            <p className="text-sm text-ink-muted leading-relaxed">
              Por segurança (RBAC), professores só podem editar conteúdos, corrigir trabalhos e
              lançar notas das disciplinas explicitamente atribuídas pela Administração.
            </p>
          </div>
        ) : (
          <>
            {tab === 'resumo' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-5 bg-white border border-line p-6">
                  <h2 className="font-display text-xl font-semibold text-navy-900 mb-4">
                    Suas disciplinas
                  </h2>
                  <ul className="divide-y divide-line text-sm">
                    {courses.map((c) => (
                      <li key={c.id} className="py-3 flex justify-between gap-3">
                        <span className="font-medium text-navy-900">{c.title}</span>
                        <span className="text-xs text-ink-subtle tabular-nums shrink-0">
                          {c.workloadHours}h
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="lg:col-span-7 bg-white border border-line p-6 overflow-x-auto">
                  <h2 className="font-display text-xl font-semibold text-navy-900 mb-4">
                    Alunos matriculados ({enrollments.length})
                  </h2>
                  {enrollments.length === 0 ? (
                    <p className="text-sm text-ink-muted">Nenhum aluno matriculado ainda.</p>
                  ) : (
                    <table className="w-full text-sm text-left">
                      <thead className="border-b border-line text-xs text-ink-subtle">
                        <tr>
                          <th className="py-2 pr-4 font-semibold">Aluno</th>
                          <th className="py-2 pr-4 font-semibold">Curso</th>
                          <th className="py-2 font-semibold text-right">Progresso</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line">
                        {enrollments.map((en) => (
                          <tr key={en.id}>
                            <td className="py-2.5 pr-4 font-medium text-navy-900">{en.studentName}</td>
                            <td className="py-2.5 pr-4 text-xs text-ink-muted">{en.courseTitle}</td>
                            <td className="py-2.5 text-right font-mono text-xs tabular-nums">
                              {en.progressPercent}%
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            )}

            {tab === 'conteudo' && <CourseContentEditor courses={courses} />}
            {tab === 'provas' && <ExamEditorAndGrader courses={courses} />}
            {tab === 'trabalhos' && <SubmissionsReviewPanel courses={courses} />}
            {tab === 'biblioteca' && <LibraryManagerPanel courses={courses} isAdmin={false} />}

            {tab === 'notas' && (
              <div className="space-y-6">
                <form
                  onSubmit={handleSaveGrade}
                  className="bg-white border border-line p-6 space-y-4"
                >
                  <h2 className="font-display text-xl font-semibold text-navy-900">
                    Lançamento de notas e recuperação
                    {selectedCourse
                      ? ` (Prova ${selectedCourse.examWeight ?? 60}% · Trabalho ${selectedCourse.assignmentWeight ?? 40}% · Média mín. ${(selectedCourse.minPassingGrade ?? 7).toFixed(1).replace('.', ',')})`
                      : ' (conforme critérios do curso)'}
                  </h2>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <select
                      value={selectedEnrollmentId}
                      onChange={(e) => setSelectedEnrollmentId(e.target.value)}
                      className="px-3 py-2 border border-line-strong text-sm bg-white"
                    >
                      <option value="">Selecione aluno / curso</option>
                      {enrollments.map((en) => (
                        <option key={en.id} value={en.id}>
                          {en.studentName} — {en.courseTitle}
                        </option>
                      ))}
                    </select>
                    <select
                      value={moduleId}
                      onChange={(e) => setModuleId(e.target.value)}
                      className="px-3 py-2 border border-line-strong text-sm bg-white"
                    >
                      <option value="">Selecione o módulo</option>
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
                      value={examScore}
                      onChange={(e) => setExamScore(e.target.value)}
                      placeholder="Nota da prova (0–10)"
                      className="px-3 py-2 border border-line-strong text-sm tabular-nums"
                    />
                    <input
                      type="number"
                      step="0.1"
                      min={0}
                      max={10}
                      value={assignmentScore}
                      onChange={(e) => setAssignmentScore(e.target.value)}
                      placeholder="Nota do trabalho (0–10)"
                      className="px-3 py-2 border border-line-strong text-sm tabular-nums"
                    />
                    <input
                      type="number"
                      step="0.1"
                      min={0}
                      max={10}
                      value={recoveryScore}
                      onChange={(e) => setRecoveryScore(e.target.value)}
                      placeholder="Nota de recuperação (opcional, 0–10)"
                      className="px-3 py-2 border border-line-strong text-sm tabular-nums md:col-span-2"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={!selectedEnrollmentId || !moduleId}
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
                            Nenhuma nota registrada ainda.
                          </td>
                        </tr>
                      ) : (
                        grades.map((g) => (
                          <tr key={g.id}>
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
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
