import { useEffect, useRef, useState } from 'react';
import { Clock, X } from 'lucide-react';
import { fetchExamQuestions, submitExamAttempt } from '../../lib/academicService';
import { Exam, ExamQuestion } from '../../types/academic';

interface Props {
  exam: Exam;
  attemptId: string;
  attemptNumber: number;
  onClose: () => void;
  onSubmitted: () => void;
}

export function ExamPlayerModal({ exam, attemptId, attemptNumber, onClose, onSubmitted }: Props) {
  const [questions, setQuestions] = useState<ExamQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const answersRef = useRef<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState((exam.durationMinutes || 45) * 60);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  useEffect(() => {
    fetchExamQuestions(exam.courseId, exam.id)
      .then((qs) => setQuestions(qs))
      .catch(() => setErrorMsg('Não foi possível carregar as questões desta prova.'))
      .finally(() => setLoading(false));
  }, [exam.courseId, exam.id]);

  async function doSubmit() {
    if (submitting) return;
    setSubmitting(true);
    setErrorMsg('');
    try {
      await submitExamAttempt(attemptId, answersRef.current);
      onSubmitted();
    } catch {
      setErrorMsg('Erro ao enviar respostas. Tente novamente imediatamente.');
      setSubmitting(false);
    }
  }

  useEffect(() => {
    if (loading || submitting) return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          doSubmit();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [loading, submitting]);

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');

  return (
    <div className="fixed inset-0 z-50 bg-navy-950/80 flex items-center justify-center p-4">
      <div className="bg-white border border-line max-w-3xl w-full max-h-[90vh] flex flex-col">
        <div className="px-6 py-4 bg-navy-900 text-white flex items-center justify-between gap-4">
          <div>
            <p className="text-xs text-gold-300 tabular-nums">
              Tentativa {attemptNumber} de {exam.maxAttempts}
            </p>
            <h2 className="font-display text-lg font-semibold leading-tight">{exam.title}</h2>
          </div>
          <div className="flex items-center gap-4 shrink-0">
            <span className="inline-flex items-center gap-1.5 font-mono text-sm tabular-nums text-gold-300">
              <Clock className="w-4 h-4" />
              {mm}:{ss}
            </span>
            <button
              type="button"
              onClick={onClose}
              className="text-white/80 hover:text-white cursor-pointer"
              aria-label="Fechar prova"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-6 overflow-y-auto flex-1 space-y-6">
          {exam.instructions && (
            <p className="text-sm text-ink-muted bg-canvas p-4 border border-line leading-relaxed">
              {exam.instructions}
            </p>
          )}

          {errorMsg && (
            <div className="p-3 bg-red-50 border border-red-200 text-sm text-red-900">
              {errorMsg}
            </div>
          )}

          {loading ? (
            <p className="text-sm text-ink-muted">Carregando questões...</p>
          ) : questions.length === 0 ? (
            <p className="text-sm text-ink-muted">
              Esta prova ainda não possui questões cadastradas.
            </p>
          ) : (
            questions.map((q) => (
              <div key={q.id} className="pb-5 border-b border-line last:border-b-0">
                <p className="text-sm font-semibold text-navy-900 mb-3">
                  <span className="font-mono text-gold-700 mr-2 tabular-nums">{q.order}.</span>
                  {q.prompt}{' '}
                  <span className="text-xs font-normal text-ink-subtle tabular-nums">
                    ({q.points} pt{q.points !== 1 ? 's' : ''})
                  </span>
                </p>
                <div className="space-y-2">
                  {q.options.map((opt, idx) => (
                    <label
                      key={idx}
                      className={`flex items-start gap-2.5 p-3 border text-sm cursor-pointer transition-colors ${
                        answers[q.id] === idx
                          ? 'border-navy-900 bg-gold-100/40 text-navy-900'
                          : 'border-line hover:bg-canvas/60 text-ink'
                      }`}
                    >
                      <input
                        type="radio"
                        name={`q-${q.id}`}
                        checked={answers[q.id] === idx}
                        onChange={() => setAnswers((prev) => ({ ...prev, [q.id]: idx }))}
                        className="mt-0.5"
                      />
                      <span>{opt}</span>
                    </label>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>

        <div className="px-6 py-4 bg-canvas border-t border-line flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs text-ink-subtle">
            Respostas enviadas não podem ser alteradas. O gabarito permanece protegido.
          </p>
          <button
            type="button"
            disabled={submitting || questions.length === 0}
            onClick={doSubmit}
            className="px-6 py-2.5 bg-navy-900 text-white text-sm font-semibold hover:bg-navy-800 disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            {submitting ? 'Enviando...' : 'Finalizar e enviar prova'}
          </button>
        </div>
      </div>
    </div>
  );
}
