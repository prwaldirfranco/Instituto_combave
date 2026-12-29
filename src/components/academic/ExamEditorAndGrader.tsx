import React, { useEffect, useState } from 'react';
import { CheckCircle2, ClipboardCheck, Trash2 } from 'lucide-react';
import {
  autoGradeAttemptByStaff,
  createExam,
  createQuestionWithKey,
  deleteExam,
  deleteQuestionWithKey,
  fetchCourseAttempts,
  fetchCourseExams,
  fetchExamQuestionKeys,
  fetchExamQuestions,
  toggleExamPublished,
} from '../../lib/academicService';
import { fetchCourseModules, recordModuleGrade } from '../../lib/firestoreService';
import {
  Course,
  CourseModule,
  Exam,
  ExamAttempt,
  ExamQuestion,
  QuestionKey,
  QuestionType,
} from '../../types/academic';

interface Props {
  courses: Course[];
}

export function ExamEditorAndGrader({ courses }: Props) {
  const [selectedCourseId, setSelectedCourseId] = useState(courses[0]?.id || '');
  const [modules, setModules] = useState<CourseModule[]>([]);
  const [exams, setExams] = useState<Exam[]>([]);
  const [attempts, setAttempts] = useState<ExamAttempt[]>([]);
  const [selectedExamId, setSelectedExamId] = useState('');
  const [questions, setQuestions] = useState<ExamQuestion[]>([]);
  const [keys, setKeys] = useState<QuestionKey[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Exam form
  const [eModuleId, setEModuleId] = useState('');
  const [eTitle, setETitle] = useState('');
  const [eDuration, setEDuration] = useState(45);
  const [eMaxAttempts, setEMaxAttempts] = useState(2);
  const [eInstructions, setEInstructions] = useState('');

  // Question form
  const [qType, setQType] = useState<QuestionType>('multipla_escolha');
  const [qPrompt, setQPrompt] = useState('');
  const [qOptions, setQOptions] = useState(['', '', '', '']);
  const [qCorrectIdx, setQCorrectIdx] = useState(0);
  const [qPoints, setQPoints] = useState(1);

  useEffect(() => {
    if (!selectedCourseId && courses.length > 0) {
      setSelectedCourseId(courses[0].id);
    }
  }, [courses, selectedCourseId]);

  async function loadCourseExamsData(courseId: string) {
    if (!courseId) return;
    try {
      const [mods, exs, atts] = await Promise.all([
        fetchCourseModules(courseId),
        fetchCourseExams(courseId, false),
        fetchCourseAttempts(courseId),
      ]);
      setModules(mods);
      setExams(exs);
      setAttempts(atts);
      if (mods.length > 0 && !mods.some((m) => m.id === eModuleId)) {
        setEModuleId(mods[0].id);
      }
      if (exs.length > 0) {
        const keep = exs.find((e) => e.id === selectedExamId) || exs[0];
        setSelectedExamId(keep.id);
      } else {
        setSelectedExamId('');
        setQuestions([]);
        setKeys([]);
      }
    } catch {
      setMsg({ type: 'err', text: 'Não foi possível carregar as provas deste curso.' });
    }
  }

  useEffect(() => {
    loadCourseExamsData(selectedCourseId);
  }, [selectedCourseId]);

  async function loadSelectedExamQuestions(courseId: string, examId: string) {
    if (!courseId || !examId) {
      setQuestions([]);
      setKeys([]);
      return;
    }
    try {
      const [qs, ks] = await Promise.all([
        fetchExamQuestions(courseId, examId),
        fetchExamQuestionKeys(courseId, examId),
      ]);
      setQuestions(qs);
      setKeys(ks);
    } catch {
      setMsg({ type: 'err', text: 'Erro ao carregar questões e gabarito protegido.' });
    }
  }

  useEffect(() => {
    loadSelectedExamQuestions(selectedCourseId, selectedExamId);
  }, [selectedCourseId, selectedExamId]);

  async function handleCreateExam(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedCourseId || !eModuleId || eTitle.trim().length < 3) return;
    setBusy(true);
    setMsg(null);
    try {
      const activeCourse = courses.find((c) => c.id === selectedCourseId);
      const id = await createExam({
        courseId: selectedCourseId,
        moduleId: eModuleId,
        title: eTitle,
        instructions: eInstructions,
        durationMinutes: Number(eDuration),
        maxAttempts: Number(eMaxAttempts),
        weight: activeCourse?.examWeight ?? 60,
        published: false,
      });
      setETitle('');
      setEInstructions('');
      setMsg({ type: 'ok', text: 'Prova criada em rascunho. Cadastre as questões antes de publicar.' });
      await loadCourseExamsData(selectedCourseId);
      setSelectedExamId(id);
    } catch {
      setMsg({ type: 'err', text: 'Erro ao criar prova.' });
    } finally {
      setBusy(false);
    }
  }

  async function handleAddQuestion(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedCourseId || !selectedExamId || qPrompt.trim().length < 5) return;
    const validOptions =
      qType === 'verdadeiro_falso'
        ? ['Verdadeiro', 'Falso']
        : qOptions.map((o) => o.trim()).filter(Boolean);
    if (validOptions.length < 2) {
      setMsg({ type: 'err', text: 'Informe ao menos duas alternativas.' });
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      await createQuestionWithKey({
        examId: selectedExamId,
        courseId: selectedCourseId,
        questionType: qType,
        prompt: qPrompt,
        options: validOptions,
        correctIndex: Math.min(qCorrectIdx, validOptions.length - 1),
        points: Number(qPoints),
        order: questions.length + 1,
      });
      setQPrompt('');
      setQOptions(['', '', '', '']);
      setQCorrectIdx(0);
      setMsg({ type: 'ok', text: 'Questão salva e gabarito isolado em coleção protegida.' });
      await loadSelectedExamQuestions(selectedCourseId, selectedExamId);
    } catch {
      setMsg({ type: 'err', text: 'Erro ao cadastrar questão.' });
    } finally {
      setBusy(false);
    }
  }

  async function handleAutoGrade(attempt: ExamAttempt) {
    setBusy(true);
    setMsg(null);
    try {
      const result = await autoGradeAttemptByStaff(attempt);
      const mod = modules.find((m) => m.id === attempt.moduleId);
      const activeCourse = courses.find((c) => c.id === attempt.courseId);
      const examWeight = activeCourse?.examWeight ?? 60;
      await recordModuleGrade({
        studentId: attempt.studentId,
        studentName: attempt.studentName || attempt.studentId,
        courseId: attempt.courseId,
        moduleId: attempt.moduleId,
        moduleTitle: mod?.title || attempt.moduleId,
        examScore: result.normalizedScore,
        note: `Correção automática (tentativa #${attempt.attemptNumber})`,
        criteria: activeCourse
          ? {
              examWeight: activeCourse.examWeight,
              assignmentWeight: activeCourse.assignmentWeight,
              minPassingGrade: activeCourse.minPassingGrade,
            }
          : undefined,
      });
      setMsg({
        type: 'ok',
        text: `Tentativa corrigida automaticamente: ${result.normalizedScore
          .toFixed(2)
          .replace('.', ',')}/10 (${result.earned}/${result.maxScore} pts) e lançada no boletim (peso ${examWeight}%).`,
      });
      await loadCourseExamsData(selectedCourseId);
    } catch (err) {
      setMsg({
        type: 'err',
        text:
          err instanceof Error && err.message.includes('gabarito')
            ? err.message
            : 'Erro ao corrigir tentativa automaticamente.',
      });
    } finally {
      setBusy(false);
    }
  }

  const keyByQuestion = new Map(keys.map((k) => [k.id, k]));
  const activeExam = exams.find((e) => e.id === selectedExamId);
  const examAttempts = attempts.filter((a) => a.examId === selectedExamId);

  if (courses.length === 0) {
    return (
      <div className="bg-white border border-line p-8 text-sm text-ink-muted">
        Nenhum curso atribuído para gestão de provas.
      </div>
    );
  }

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

      {/* Seleção de curso */}
      <div className="bg-white border border-line p-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="w-full sm:max-w-sm">
          <label className="block text-xs font-semibold text-navy-900 mb-1">Curso / Disciplina</label>
          <select
            value={selectedCourseId}
            onChange={(e) => setSelectedCourseId(e.target.value)}
            className="w-full px-3 py-2 border border-line-strong text-sm bg-white"
          >
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
        </div>
        <p className="text-xs text-ink-subtle leading-relaxed max-w-md">
          O gabarito é gravado separadamente em <code className="font-mono">questionKeys</code> e
          bloqueado para alunos nas regras do Firestore.
        </p>
      </div>

      {/* Criar nova prova */}
      <form onSubmit={handleCreateExam} className="bg-white border border-line p-6 space-y-4">
        <h3 className="font-display text-lg font-semibold text-navy-900">
          Criar avaliação (peso {courses.find((c) => c.id === selectedCourseId)?.examWeight ?? 60}%)
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <select
            value={eModuleId}
            onChange={(e) => setEModuleId(e.target.value)}
            className="px-3 py-2 border border-line-strong text-sm bg-white"
          >
            {modules.length === 0 && <option value="">Sem módulos</option>}
            {modules.map((m) => (
              <option key={m.id} value={m.id}>
                Mód. {m.order}: {m.title}
              </option>
            ))}
          </select>
          <input
            type="text"
            required
            value={eTitle}
            onChange={(e) => setETitle(e.target.value)}
            placeholder="Título da prova"
            className="md:col-span-2 px-3 py-2 border border-line-strong text-sm"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              min={5}
              max={240}
              value={eDuration}
              onChange={(e) => setEDuration(Number(e.target.value))}
              title="Tempo em minutos"
              placeholder="Min"
              className="px-2 py-2 border border-line-strong text-sm tabular-nums"
            />
            <input
              type="number"
              min={1}
              max={10}
              value={eMaxAttempts}
              onChange={(e) => setEMaxAttempts(Number(e.target.value))}
              title="Máximo de tentativas"
              placeholder="Tent."
              className="px-2 py-2 border border-line-strong text-sm tabular-nums"
            />
          </div>
        </div>
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={eInstructions}
            onChange={(e) => setEInstructions(e.target.value)}
            placeholder="Instruções ao aluno (ex.: tempo limite, número de tentativas, consulta permitida)"
            className="flex-1 px-3 py-2 border border-line-strong text-sm"
          />
          <button
            type="submit"
            disabled={busy || !eModuleId}
            className="px-5 py-2 bg-navy-900 text-white text-sm font-medium hover:bg-navy-800 disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            Criar prova
          </button>
        </div>
      </form>

      {/* Lista de provas */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 bg-white border border-line divide-y divide-line h-fit">
          {exams.length === 0 ? (
            <p className="p-6 text-sm text-ink-muted">Nenhuma prova cadastrada neste curso.</p>
          ) : (
            exams.map((ex) => {
              const selected = ex.id === selectedExamId;
              const pendingCount = attempts.filter((a) => a.examId === ex.id && a.status === 'enviada').length;
              return (
                <div
                  key={ex.id}
                  className={`p-4 transition-colors ${selected ? 'bg-gold-100/60' : 'hover:bg-canvas/60'}`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedExamId(ex.id)}
                    className="w-full text-left cursor-pointer"
                  >
                    <p className="text-sm font-semibold text-navy-900">{ex.title}</p>
                    <p className="text-xs text-ink-subtle tabular-nums mt-0.5">
                      {ex.durationMinutes || 45} min · Máx. {ex.maxAttempts} tent. ·{' '}
                      {ex.published ? 'Publicada' : 'Rascunho'}
                      {pendingCount > 0 ? ` · ${pendingCount} aguardando correção` : ''}
                    </p>
                  </button>
                  <div className="mt-2.5 flex items-center gap-3 text-xs">
                    <button
                      type="button"
                      onClick={async () => {
                        await toggleExamPublished(ex.id, !ex.published);
                        await loadCourseExamsData(selectedCourseId);
                      }}
                      className="font-medium text-navy-900 hover:text-gold-700 cursor-pointer"
                    >
                      {ex.published ? 'Ocultar' : 'Publicar'}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        setMsg(null);
                        try {
                          await deleteExam(ex.id, selectedCourseId);
                          setMsg({ type: 'ok', text: `Prova "${ex.title}" excluída.` });
                          await loadCourseExamsData(selectedCourseId);
                        } catch (err) {
                          setMsg({
                            type: 'err',
                            text:
                              err instanceof Error && err.message
                                ? err.message
                                : 'Não foi possível excluir esta prova.',
                          });
                        }
                      }}
                      className="text-red-700 hover:text-red-900 cursor-pointer"
                    >
                      Excluir
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Editor de Questões + Correção Automática */}
        <div className="lg:col-span-8 space-y-6">
          {activeExam ? (
            <>
              <form onSubmit={handleAddQuestion} className="bg-white border border-line p-6 space-y-4">
                <h3 className="font-display text-lg font-semibold text-navy-900">
                  Questões de: {activeExam.title}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <select
                    value={qType}
                    onChange={(e) => {
                      const next = e.target.value as QuestionType;
                      setQType(next);
                      setQCorrectIdx(0);
                    }}
                    className="sm:col-span-2 px-3 py-2 border border-line-strong text-sm bg-white"
                  >
                    <option value="multipla_escolha">Múltipla escolha</option>
                    <option value="verdadeiro_falso">Verdadeiro ou falso</option>
                  </select>
                  <input
                    type="number"
                    step="0.5"
                    min={0.5}
                    max={100}
                    value={qPoints}
                    onChange={(e) => setQPoints(Number(e.target.value))}
                    placeholder="Pontos"
                    className="px-3 py-2 border border-line-strong text-sm tabular-nums"
                  />
                </div>
                <textarea
                  rows={2}
                  required
                  value={qPrompt}
                  onChange={(e) => setQPrompt(e.target.value)}
                  placeholder="Enunciado da questão"
                  className="w-full px-3 py-2 border border-line-strong text-sm"
                />

                {qType === 'verdadeiro_falso' ? (
                  <div className="flex items-center gap-4 text-sm">
                    <span className="text-xs font-semibold text-navy-900">Resposta correta:</span>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="radio"
                        checked={qCorrectIdx === 0}
                        onChange={() => setQCorrectIdx(0)}
                      />
                      Verdadeiro
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="radio"
                        checked={qCorrectIdx === 1}
                        onChange={() => setQCorrectIdx(1)}
                      />
                      Falso
                    </label>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-navy-900">
                      Alternativas (marque a correta)
                    </p>
                    {qOptions.map((opt, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <input
                          type="radio"
                          name="correct-opt"
                          checked={qCorrectIdx === idx}
                          onChange={() => setQCorrectIdx(idx)}
                          aria-label={`Marcar alternativa ${idx + 1} como correta`}
                        />
                        <input
                          type="text"
                          value={opt}
                          onChange={(e) => {
                            const next = [...qOptions];
                            next[idx] = e.target.value;
                            setQOptions(next);
                          }}
                          placeholder={`Alternativa ${idx + 1}`}
                          className="flex-1 px-3 py-1.5 border border-line-strong text-sm"
                        />
                      </div>
                    ))}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 bg-navy-900 text-white text-sm font-medium hover:bg-navy-800 disabled:opacity-50 cursor-pointer"
                >
                  Adicionar questão
                </button>

                <div className="pt-4 border-t border-line divide-y divide-line">
                  {questions.length === 0 ? (
                    <p className="text-xs text-ink-muted py-2">Nenhuma questão cadastrada.</p>
                  ) : (
                    questions.map((q) => {
                      const key = keyByQuestion.get(q.id);
                      return (
                        <div key={q.id} className="py-3 flex items-start justify-between gap-3">
                          <div className="text-sm">
                            <p className="font-medium text-navy-900">
                              <span className="font-mono text-gold-700 mr-2 tabular-nums">
                                {q.order}.
                              </span>
                              {q.prompt}
                            </p>
                            <p className="text-xs text-ink-subtle mt-1 tabular-nums">
                              {q.points} pt(s) · Gabarito:{' '}
                              <span className="font-semibold text-navy-900">
                                {key ? q.options[key.correctIndex] : 'não definido'}
                              </span>
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={async () => {
                              await deleteQuestionWithKey(q.id);
                              await loadSelectedExamQuestions(selectedCourseId, selectedExamId);
                            }}
                            className="text-red-700 hover:text-red-900 cursor-pointer shrink-0"
                            aria-label="Excluir questão"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              </form>

              {/* Tentativas e Correção Automática */}
              <div className="bg-white border border-line p-6">
                <div className="flex items-center gap-2 mb-4">
                  <ClipboardCheck className="w-4 h-4 text-gold-700" />
                  <h3 className="font-display text-lg font-semibold text-navy-900">
                    Tentativas enviadas ({examAttempts.length})
                  </h3>
                </div>
                {examAttempts.length === 0 ? (
                  <p className="text-sm text-ink-muted">
                    Nenhum aluno realizou esta avaliação ainda.
                  </p>
                ) : (
                  <div className="divide-y divide-line">
                    {examAttempts.map((att) => (
                      <div
                        key={att.id}
                        className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div>
                          <p className="text-sm font-medium text-navy-900">
                            {att.studentName || att.studentId} · Tentativa {att.attemptNumber}
                          </p>
                          <p className="text-xs text-ink-subtle tabular-nums">
                            Situação: <span className="capitalize font-medium">{att.status}</span>
                            {typeof att.score === 'number'
                              ? ` · Nota ${att.score.toFixed(2).replace('.', ',')}/10`
                              : ''}
                          </p>
                        </div>
                        {att.status === 'enviada' ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleAutoGrade(att)}
                            className="inline-flex items-center gap-1.5 px-4 py-2 bg-navy-900 text-white text-xs font-semibold hover:bg-navy-800 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Corrigir automaticamente
                          </button>
                        ) : (
                          <span className="text-xs text-ink-subtle">
                            {att.status === 'finalizada' ? 'Nota lançada' : 'Em andamento'}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="bg-white border border-line p-8 text-sm text-ink-muted">
              Selecione ou crie uma prova para cadastrar questões e corrigir tentativas.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
