import React, { useEffect, useState } from 'react';
import { Check, Copy, CreditCard, Tag, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  createCouponRegistration,
  createPixRegistration,
  fetchPixSettings,
  submitPixPaymentReport,
  validateCouponForStudent,
} from '../../lib/financeService';
import { Course } from '../../types/academic';
import {
  Coupon,
  CourseRegistration,
  PIX_KEY_TYPE_LABELS,
  PAYMENT_STATUS_LABELS,
  PaymentSettings,
  REGISTRATION_STATUS_LABELS,
  formatBRLFromCents,
  getCourseEnrollmentFeeCents,
  normalizeCouponCode,
  parseBRLToCents,
} from '../../types/finance';

interface CourseCheckoutModalProps {
  course: Course;
  existingRegistration?: CourseRegistration | null;
  onClose: () => void;
  onUpdated: () => Promise<void>;
}

type CheckoutMode = 'pix' | 'cupom';

export function CourseCheckoutModal({
  course,
  existingRegistration,
  onClose,
  onUpdated,
}: CourseCheckoutModalProps) {
  const { user, profile } = useAuth();
  const feeCents = getCourseEnrollmentFeeCents(course);
  const [mode, setMode] = useState<CheckoutMode>(
    existingRegistration?.paymentMethod === 'cupom_100' ? 'cupom' : 'pix'
  );
  const [pixSettings, setPixSettings] = useState<PaymentSettings | null>(null);
  const [loadingPix, setLoadingPix] = useState(true);
  const [copied, setCopied] = useState(false);

  const [registration, setRegistration] = useState<CourseRegistration | null>(
    existingRegistration || null
  );
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // PIX report form
  const [pixDate, setPixDate] = useState(
    existingRegistration?.pixReportedDate || new Date().toISOString().slice(0, 10)
  );
  const [pixAmount, setPixAmount] = useState(
    existingRegistration?.pixReportedAmountCents
      ? (existingRegistration.pixReportedAmountCents / 100).toFixed(2).replace('.', ',')
      : (feeCents / 100).toFixed(2).replace('.', ',')
  );
  const [pixTxId, setPixTxId] = useState(existingRegistration?.pixTransactionId || '');

  // Coupon form
  const [couponInput, setCouponInput] = useState('');
  const [validatedCoupon, setValidatedCoupon] = useState<Coupon | null>(null);

  useEffect(() => {
    let active = true;
    fetchPixSettings()
      .then((s) => {
        if (active) setPixSettings(s);
      })
      .catch(() => {
        if (active) setPixSettings(null);
      })
      .finally(() => {
        if (active) setLoadingPix(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleCopyPixKey() {
    if (!pixSettings?.pixKey) return;
    try {
      await navigator.clipboard.writeText(pixSettings.pixKey);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setFeedback({ type: 'err', text: 'Não foi possível copiar automaticamente. Selecione e copie a chave manualmente.' });
    }
  }

  async function handleStartPix() {
    if (!user) return;
    setBusy(true);
    setFeedback(null);
    try {
      const reg = await createPixRegistration({
        studentId: user.uid,
        studentName: profile?.displayName || user.displayName || user.email || 'Aluno',
        studentEmail: user.email || '',
        course,
      });
      setRegistration(reg);
      setFeedback({
        type: 'ok',
        text: 'Inscrição registrada como aguardando pagamento. Realize o PIX e informe os dados da transação abaixo.',
      });
      await onUpdated();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Não foi possível iniciar a inscrição.',
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleReportPix(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    const amountCents = parseBRLToCents(pixAmount);
    if (amountCents === null || amountCents <= 0) {
      setFeedback({ type: 'err', text: 'Informe um valor pago válido (ex.: 50,00).' });
      return;
    }
    if (pixTxId.trim().length < 3) {
      setFeedback({
        type: 'err',
        text: 'Informe o identificador (ID / E2E) da transação PIX.',
      });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      let currentReg = registration;
      if (!currentReg) {
        currentReg = await createPixRegistration({
          studentId: user.uid,
          studentName: profile?.displayName || user.displayName || user.email || 'Aluno',
          studentEmail: user.email || '',
          course,
        });
        setRegistration(currentReg);
      }
      await submitPixPaymentReport({
        registrationId: currentReg.id,
        pixReportedDate: pixDate,
        pixReportedAmountCents: amountCents,
        pixTransactionId: pixTxId,
      });
      setRegistration({
        ...currentReg,
        status: 'pending_confirmation',
        paymentStatus: 'aguardando_confirmacao',
        pixReportedDate: pixDate,
        pixReportedAmountCents: amountCents,
        pixTransactionId: pixTxId.trim(),
      });
      setFeedback({
        type: 'ok',
        text: 'Dados informados enviados para conferência. O pagamento ainda NÃO está confirmado: nossa administração verificará o recebimento na conta bancária antes de liberar o acesso.',
      });
      await onUpdated();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao enviar dados da transação PIX.',
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleValidateCoupon() {
    if (!user) return;
    setBusy(true);
    setFeedback(null);
    setValidatedCoupon(null);
    try {
      const check = await validateCouponForStudent({
        rawCode: couponInput,
        courseId: course.id,
        studentId: user.uid,
      });
      if (!check.valid || !check.coupon) {
        setFeedback({ type: 'err', text: check.reason || 'Cupom inválido.' });
      } else {
        setValidatedCoupon(check.coupon);
        setFeedback({
          type: 'ok',
          text: `Cupom "${check.coupon.code}" válido (100% de desconto: ${check.coupon.description}). Envie a solicitação abaixo para aprovação administrativa.`,
        });
      }
    } catch {
      setFeedback({ type: 'err', text: 'Não foi possível validar o cupom no momento.' });
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmitCoupon() {
    if (!user) return;
    setBusy(true);
    setFeedback(null);
    try {
      const reg = await createCouponRegistration({
        studentId: user.uid,
        studentName: profile?.displayName || user.displayName || user.email || 'Aluno',
        studentEmail: user.email || '',
        course,
        rawCode: couponInput,
      });
      setRegistration(reg);
      setFeedback({
        type: 'ok',
        text: 'Solicitação de isenção por cupom registrada! O acesso ao curso será liberado somente após aprovação administrativa.',
      });
      await onUpdated();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Não foi possível aplicar o cupom.',
      });
    } finally {
      setBusy(false);
    }
  }

  const isLocked =
    registration?.status === 'pending_confirmation' ||
    registration?.status === 'pending_coupon_approval' ||
    registration?.status === 'active';

  const hasPixKeyConfigured = Boolean(pixSettings?.pixKey && pixSettings.pixKey.trim().length > 0);

  return (
    <div className="fixed inset-0 z-50 bg-navy-950/75 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white border border-navy-900 w-full max-w-2xl max-h-[92vh] overflow-y-auto">
        <div className="bg-navy-900 text-white px-6 py-4 flex items-start justify-between gap-4">
          <div>
            <p className="text-xs text-gold-300 font-medium">Inscrição e Taxa do Curso</p>
            <h2 className="font-display text-xl font-semibold mt-0.5">{course.title}</h2>
            <p className="text-xs text-white/80 mt-1 tabular-nums">
              Taxa de inscrição deste curso: <strong className="text-gold-300">{formatBRLFromCents(feeCents)}</strong> (cobrança independente por curso)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-white/80 hover:text-white cursor-pointer"
            aria-label="Fechar janela de pagamento"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {registration && (
            <div className="bg-canvas border border-line p-4 text-xs space-y-1">
              <p className="font-semibold text-navy-900">
                Situação atual da inscrição: {REGISTRATION_STATUS_LABELS[registration.status]}
              </p>
              <p className="text-ink-muted">
                Status financeiro: {PAYMENT_STATUS_LABELS[registration.paymentStatus]}
                {registration.couponCode ? ` · Cupom: ${registration.couponCode}` : ''}
              </p>
              {registration.status === 'rejected' && registration.rejectionReason && (
                <p className="text-red-800 font-medium">
                  Justificativa da recusa: {registration.rejectionReason}
                </p>
              )}
              {registration.status !== 'active' && (
                <p className="text-ink-subtle">
                  O conteúdo acadêmico só é liberado após aprovação administrativa (status ativo).
                </p>
              )}
            </div>
          )}

          {feedback && (
            <div
              className={`p-3.5 border text-sm ${
                feedback.type === 'ok'
                  ? 'bg-white border-gold-500 text-navy-900'
                  : 'bg-white border-red-700/40 text-red-900'
              }`}
            >
              {feedback.text}
            </div>
          )}

          {!isLocked && (
            <>
              {/* Seletor de método */}
              <div className="grid grid-cols-2 border border-line">
                <button
                  type="button"
                  onClick={() => {
                    setMode('pix');
                    setFeedback(null);
                  }}
                  className={`flex items-center justify-center gap-2 py-3 text-sm font-medium cursor-pointer transition-colors ${
                    mode === 'pix'
                      ? 'bg-navy-900 text-white'
                      : 'bg-canvas text-ink-muted hover:text-navy-900'
                  }`}
                >
                  <CreditCard className="w-4 h-4" />
                  Pagar via PIX
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('cupom');
                    setFeedback(null);
                  }}
                  className={`flex items-center justify-center gap-2 py-3 text-sm font-medium cursor-pointer transition-colors ${
                    mode === 'cupom'
                      ? 'bg-navy-900 text-white'
                      : 'bg-canvas text-ink-muted hover:text-navy-900'
                  }`}
                >
                  <Tag className="w-4 h-4" />
                  Cupom de 100%
                </button>
              </div>

              {mode === 'pix' && (
                <div className="space-y-4">
                  <div className="bg-canvas/70 border border-line p-4 space-y-2.5">
                    <h3 className="text-sm font-semibold text-navy-900">Dados para transferência PIX</h3>
                    {loadingPix ? (
                      <p className="text-xs text-ink-muted">Carregando dados PIX...</p>
                    ) : !hasPixKeyConfigured ? (
                      <p className="text-xs text-red-900">
                        A administração ainda não configurou a chave PIX institucional. Entre em
                        contato com a secretaria antes de realizar qualquer transferência.
                      </p>
                    ) : (
                      <>
                        <div className="text-xs space-y-1">
                          <p>
                            <span className="text-ink-subtle">Recebedor:</span>{' '}
                            <strong className="text-navy-900">{pixSettings?.receiverName || '—'}</strong>
                          </p>
                          {pixSettings?.bankName && (
                            <p>
                              <span className="text-ink-subtle">Banco:</span> {pixSettings.bankName}
                            </p>
                          )}
                          <p>
                            <span className="text-ink-subtle">Tipo de chave:</span>{' '}
                            {PIX_KEY_TYPE_LABELS[pixSettings?.pixKeyType || '']}
                          </p>
                          <p className="tabular-nums">
                            <span className="text-ink-subtle">Valor exato:</span>{' '}
                            <strong className="text-navy-900">{formatBRLFromCents(feeCents)}</strong>
                          </p>
                          <p>
                            <span className="text-ink-subtle">Identificação do curso:</span>{' '}
                            {course.title}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 pt-1">
                          <code className="flex-1 px-3 py-2 bg-white border border-line-strong text-xs font-mono text-navy-900 break-all">
                            {pixSettings?.pixKey}
                          </code>
                          <button
                            type="button"
                            onClick={handleCopyPixKey}
                            className="inline-flex items-center gap-1.5 px-3 py-2 bg-navy-900 text-white text-xs font-medium hover:bg-navy-800 cursor-pointer shrink-0"
                          >
                            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                            {copied ? 'Copiada!' : 'Copiar chave'}
                          </button>
                        </div>
                        {pixSettings?.instructions && (
                          <p className="text-xs text-ink-muted pt-1 leading-relaxed">
                            {pixSettings.instructions}
                          </p>
                        )}
                      </>
                    )}
                  </div>

                  {!registration && hasPixKeyConfigured && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleStartPix}
                      className="w-full py-2.5 border border-navy-900 text-navy-900 text-sm font-medium hover:bg-navy-900 hover:text-white transition-colors cursor-pointer disabled:opacity-50"
                    >
                      Gerar inscrição (Aguardando pagamento)
                    </button>
                  )}

                  {hasPixKeyConfigured && (
                    <form onSubmit={handleReportPix} className="border-t border-line pt-4 space-y-3">
                      <h3 className="text-sm font-semibold text-navy-900">
                        Informar pagamento PIX já realizado
                      </h3>
                      <p className="text-xs text-ink-muted">
                        Atenção: informar estes dados <strong>não confirma</strong> o pagamento
                        automaticamente. Nossa equipe conferirá o extrato bancário manualmente.
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-navy-900 mb-1">
                            Data da transferência *
                          </label>
                          <input
                            type="date"
                            required
                            value={pixDate}
                            onChange={(e) => setPixDate(e.target.value)}
                            className="w-full px-3 py-2 border border-line-strong text-sm"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-navy-900 mb-1">
                            Valor pago (R$) *
                          </label>
                          <input
                            type="text"
                            required
                            value={pixAmount}
                            onChange={(e) => setPixAmount(e.target.value)}
                            placeholder="50,00"
                            className="w-full px-3 py-2 border border-line-strong text-sm tabular-nums"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-navy-900 mb-1">
                          Identificador / ID da transação PIX (E2E) *
                        </label>
                        <input
                          type="text"
                          required
                          minLength={3}
                          maxLength={120}
                          value={pixTxId}
                          onChange={(e) => setPixTxId(e.target.value)}
                          placeholder="Informe o código/ID do comprovante bancário"
                          className="w-full px-3 py-2 border border-line-strong text-sm font-mono"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={busy}
                        className="w-full py-2.5 bg-navy-900 text-white text-sm font-medium hover:bg-navy-800 cursor-pointer disabled:opacity-50"
                      >
                        {busy ? 'Enviando...' : 'Enviar dados para conferência manual'}
                      </button>
                    </form>
                  )}
                </div>
              )}

              {mode === 'cupom' && (
                <div className="space-y-4">
                  <p className="text-xs text-ink-muted leading-relaxed">
                    Os cupons promocionais concedem <strong>100% de desconto</strong> na taxa de
                    inscrição deste curso. O uso do cupom cria uma <strong>solicitação de isenção</strong>{' '}
                    aguardando aprovação manual do administrador (não libera a matrícula automaticamente).
                  </p>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      maxLength={40}
                      value={couponInput}
                      onChange={(e) => {
                        setCouponInput(normalizeCouponCode(e.target.value));
                        setValidatedCoupon(null);
                      }}
                      placeholder="Digite o código do cupom"
                      className="flex-1 px-3 py-2 border border-line-strong text-sm font-mono uppercase"
                    />
                    <button
                      type="button"
                      disabled={busy || couponInput.length < 3}
                      onClick={handleValidateCoupon}
                      className="px-4 py-2 border border-navy-900 text-navy-900 text-sm font-medium hover:bg-navy-900 hover:text-white transition-colors cursor-pointer disabled:opacity-50"
                    >
                      Validar código
                    </button>
                  </div>

                  {validatedCoupon && (
                    <div className="bg-gold-100 border border-gold-500 p-4 space-y-3">
                      <div className="text-xs text-navy-900 space-y-1">
                        <p className="font-semibold">
                          Cupom {validatedCoupon.code} — 100% de desconto
                        </p>
                        <p>{validatedCoupon.description}</p>
                        <p className="tabular-nums">
                          De {formatBRLFromCents(feeCents)} por <strong>R$ 0,00</strong> (sujeito à aprovação)
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={handleSubmitCoupon}
                        className="w-full py-2.5 bg-navy-900 text-white text-sm font-medium hover:bg-navy-800 cursor-pointer disabled:opacity-50"
                      >
                        {busy ? 'Enviando solicitação...' : 'Solicitar isenção com este cupom'}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {isLocked && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 bg-navy-900 text-white text-sm font-medium cursor-pointer"
              >
                Fechar
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
