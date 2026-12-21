import { useEffect, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import {
  fetchCourseAssignments,
  fetchCourseSubmissions,
  reviewSubmissionByStaff,
} from '../../lib/academicService';
import { fetchCourseModules, recordModuleGrade } from '../../lib/firestoreService';
import { Assignment, Course, CourseModule, Submission } from '../../types/academic';

interface Props {
  courses: Course[];
}

export function SubmissionsReviewPanel({ courses }: Props) {
  const [selectedCourseId, setSelectedCourseId] = useState(courses[0]?.id || '');
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [modules, setModules] = useState<CourseModule[]>([]);
  const [scores, setScores] = useState<Record<string, string>>({});
  const [feedbacks, setFeedbacks] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (!selectedCourseId && courses.length > 0) {
      setSelectedCourseId(courses[0].id);
    }
  }, [courses, selectedCourseId]);

  async function loadData(courseId: string) {
    if (!courseId) return;
    try {
      const [subs, asgs, mods] = await Promise.all([
        fetchCourseSubmissions(courseId),
        fetchCourseAssignments(courseId),
        fetchCourseModules(courseId),
      ]);
      setSubmissions(subs);
      setAssignments(asgs);
      setModules(mods);
      const nextScores: Record<string, string> = {};
      const nextFeedbacks: Record<string, string> = {};
      subs.forEach((s) => {
        nextScores[s.id] = typeof s.score === 'number' ? String(s.score) : '';
        nextFeedbacks[s.id] = s.feedback || '';
      });
      setScores(nextScores);
      setFeedbacks(nextFeedbacks);
    } catch {
      setMsg({ type: 'err', text: 'Não foi possível carregar os trabalhos deste curso.' });
    }
  }

  useEffect(() => {
    loadData(selectedCourseId);
  }, [selectedCourseId]);

  async function handleReview(sub: Submission, status: 'corrigido' | 'devolvido') {
    const rawScore = scores[sub.id]?.trim() || '';
    const parsed = rawScore === '' ? undefined : Number(rawScore.replace(',', '.'));
    if (status === 'corrigido' && (parsed === undefined || Number.isNaN(parsed) || parsed < 0 || parsed > 10)) {
      setMsg({ type: 'err', text: 'Informe uma nota válida entre 0 e 10 para concluir a correção.' });
      return;
    }
    setBusyId(sub.id);
    setMsg(null);
    try {
      await reviewSubmissionByStaff({
        submissionId: sub.id,
        status,
        score: status === 'corrigido' ? parsed : undefined,
        feedback: feedbacks[sub.id] || '',
      });
      if (status === 'corrigido' && typeof parsed === 'number') {
        const mod = modules.find((m) => m.id === sub.moduleId);
        await recordModuleGrade({
          studentId: sub.studentId,
          studentName: sub.studentName || sub.studentId,
          courseId: sub.courseId,
          moduleId: sub.moduleId,
          moduleTitle: mod?.title || sub.moduleId,
          assignmentScore: parsed,
          note: 'Correção de trabalho (40%)',
        });
      }
      setMsg({
        type: 'ok',
        text:
          status === 'corrigido'
            ? 'Trabalho corrigido e nota lançada no boletim (peso 40%).'
            : 'Trabalho devolvido ao aluno para ajustes.',
      });
      await loadData(selectedCourseId);
    } catch {
      setMsg({ type: 'err', text: 'Erro ao registrar avaliação do trabalho.' });
    } finally {
      setBusyId(null);
    }
  }

  if (courses.length === 0) {
    return (
      <div className="bg-white border border-line p-8 text-sm text-ink-muted">
        Nenhum curso atribuído para correção de trabalhos.
      </div>
    );
  }

  const assignmentMap = new Map(assignments.map((a) => [a.id, a]));
  const moduleMap = new Map(modules.map((m) => [m.id, m]));

  return (
    <div className="space-y-6">
      {msg && (
        <div
          className={`p-4 border text-sm ${
            msg.type === 'ok'
              ? 'bg-white border-gold-500 text-navy-900'
              : 'bg-white border-red-700/40 text-red-900'
          }`}
        >
          {msg.text}
        </div>
      )}

      <div className="bg-white border border-line p-6">
        <label className="block text-xs font-semibold text-navy-900 mb-1">Curso / Disciplina</label>
        <select
          value={selectedCourseId}
          onChange={(e) => setSelectedCourseId(e.target.value)}
          className="w-full max-w-sm px-3 py-2 border border-line-strong text-sm bg-white"
        >
          {courses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.title}
            </option>
          ))}
        </select>
      </div>

      {submissions.length === 0 ? (
        <div className="bg-white border border-line p-8 text-sm text-ink-muted">
          Nenhum trabalho enviado neste curso até o momento.
        </div>
      ) : (
        <div className="space-y-4">
          {submissions.map((sub) => {
            const asg = assignmentMap.get(sub.assignmentId);
            const mod = moduleMap.get(sub.moduleId);
            return (
              <article key={sub.id} className="bg-white border border-line p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div>
                    <p className="text-xs text-gold-700 font-medium">
                      {mod ? `Módulo ${mod.order}: ${mod.title}` : sub.moduleId} ·{' '}
                      <span className="capitalize">{sub.status}</span>
                    </p>
                    <h3 className="font-display text-lg font-semibold text-navy-900 mt-0.5">
                      {asg?.title || 'Trabalho acadêmico'} — {sub.studentName || sub.studentId}
                    </h3>
                    <p className="text-xs text-ink-subtle mt-1">{sub.fileName}</p>
                  </div>
                  <a
                    href={sub.fileUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2 border border-navy-900 text-navy-900 text-xs font-semibold hover:bg-navy-900 hover:text-white transition-colors whitespace-nowrap"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Abrir arquivo
                  </a>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-3 border-t border-line">
                  <div className="md:col-span-2">
                    <label className="block text-xs font-semibold text-navy-900 mb-1">Nota (0–10)</label>
                    <input
                      type="number"
                      step="0.1"
                      min={0}
                      max={10}
                      value={scores[sub.id] ?? ''}
                      onChange={(e) => setScores((p) => ({ ...p, [sub.id]: e.target.value }))}
                      className="w-full px-3 py-2 border border-line-strong text-sm tabular-nums"
                    />
                  </div>
                  <div className="md:col-span-10">
                    <label className="block text-xs font-semibold text-navy-900 mb-1">
                      Comentários do professor
                    </label>
                    <textarea
                      rows={2}
                      value={feedbacks[sub.id] ?? ''}
                      onChange={(e) => setFeedbacks((p) => ({ ...p, [sub.id]: e.target.value }))}
                      placeholder="Escreva orientações, pontos fortes e ajustes necessários..."
                      className="w-full px-3 py-2 border border-line-strong text-sm"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    disabled={busyId === sub.id}
                    onClick={() => handleReview(sub, 'corrigido')}
                    className="px-4 py-2 bg-navy-900 text-white text-xs font-semibold hover:bg-navy-800 disabled:opacity-50 cursor-pointer"
                  >
                    Aprovar correção e lançar nota
                  </button>
                  <button
                    type="button"
                    disabled={busyId === sub.id}
                    onClick={() => handleReview(sub, 'devolvido')}
                    className="px-4 py-2 border border-line-strong text-navy-900 text-xs font-semibold hover:bg-canvas disabled:opacity-50 cursor-pointer"
                  >
                    Devolver para ajustes
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
