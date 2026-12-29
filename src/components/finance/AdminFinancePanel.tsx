import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  History,
  KeyRound,
  Search,
  Tag,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  adminApproveCoupon,
  adminConfirmPixPayment,
  adminRejectCoupon,
  adminRejectPixPayment,
  fetchAllCoupons,
  fetchAllRegistrations,
  fetchPaymentAuditLogs,
  fetchPixSettings,
  saveCoupon,
  savePixSettings,
  toggleCouponActive,
} from '../../lib/financeService';
import { Course } from '../../types/academic';
import {
  Coupon,
  CourseRegistration,
  DEFAULT_ENROLLMENT_FEE_CENTS,
  PAYMENT_AUDIT_ACTION_LABELS,
  PAYMENT_STATUS_LABELS,
  PaymentAuditLog,
  PixKeyType,
  REGISTRATION_STATUS_LABELS,
  RegistrationStatus,
  formatBRLFromCents,
  normalizeCouponCode,
  parseBRLToCents,
} from '../../types/finance';

type FinanceSubTab = 'inscricoes' | 'cupons' | 'pix' | 'auditoria';

interface AdminFinancePanelProps {
  courses: Course[];
  onReloadParent: () => Promise<void>;
}

export function AdminFinancePanel({ courses, onReloadParent }: AdminFinancePanelProps) {
  const { user, profile } = useAuth();
  const [subTab, setSubTab] = useState<FinanceSubTab>('inscricoes');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [registrations, setRegistrations] = useState<CourseRegistration[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [auditLogs, setAuditLogs] = useState<PaymentAuditLog[]>([]);

  // Filters
  const [courseFilter, setCourseFilter] = useState('todos');
  const [statusFilter, setStatusFilter] = useState<'todos' | RegistrationStatus>('todos');
  const [studentSearch, setStudentSearch] = useState('');

  // Inline rejection dialog
  const [rejectTarget, setRejectTarget] = useState<CourseRegistration | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  // PIX settings form (NEVER pre-filled with invented key)
  const [pixKeyType, setPixKeyType] = useState<PixKeyType>('');
  const [pixKey, setPixKey] = useState('');
  const [receiverName, setReceiverName] = useState('');
  const [bankName, setBankName] = useState('');
  const [instructions, setInstructions] = useState('');
  const [defaultFeeReais, setDefaultFeeReais] = useState('50,00');

  // Coupon form
  const today = new Date().toISOString().slice(0, 10);
  const nextMonth = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
  const [editingCouponCode, setEditingCouponCode] = useState<string | null>(null);
  const [cCode, setCCode] = useState('');
  const [cDesc, setCDesc] = useState('');
  const [cStartsAt, setCStartsAt] = useState(today);
  const [cEndsAt, setCEndsAt] = useState(nextMonth);
  const [cMaxUses, setCMaxUses] = useState(50);
  const [cAllCourses, setCAllCourses] = useState(true);
  const [cAllowedIds, setCAllowedIds] = useState<string[]>([]);
  const [cActive, setCActive] = useState(true);

  async function loadAll() {
    setLoading(true);
    try {
      const [regs, cps, logs, pix] = await Promise.all([
        fetchAllRegistrations(),
        fetchAllCoupons(),
        fetchPaymentAuditLogs(),
        fetchPixSettings(),
      ]);
      setRegistrations(regs);
      setCoupons(cps);
      setAuditLogs(logs);
      if (pix) {
        setPixKeyType(pix.pixKeyType || '');
        setPixKey(pix.pixKey || '');
        setReceiverName(pix.receiverName || '');
        setBankName(pix.bankName || '');
        setInstructions(pix.instructions || '');
        setDefaultFeeReais(((pix.defaultFeeCents ?? DEFAULT_ENROLLMENT_FEE_CENTS) / 100).toFixed(2).replace('.', ','));
      }
    } catch {
      setMsg({ type: 'err', text: 'Não foi possível carregar os dados financeiros. Verifique suas permissões.' });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  // Detect duplicate pixTransactionId across registrations so admin is alerted before confirming
  const duplicateTxIds = useMemo(() => {
    const counts = new Map<string, number>();
    registrations.forEach((r) => {
      const key = r.pixTransactionId?.trim().toLowerCase();
      if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
    });
    const dups = new Set<string>();
    counts.forEach((val, key) => {
      if (val > 1) dups.add(key);
    });
    return dups;
  }, [registrations]);

  const filteredRegistrations = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    return registrations
      .filter((r) => {
        if (courseFilter !== 'todos' && r.courseId !== courseFilter) return false;
        if (statusFilter !== 'todos' && r.status !== statusFilter) return false;
        if (
          q &&
          !r.studentName.toLowerCase().includes(q) &&
          !r.studentEmail.toLowerCase().includes(q) &&
          !(r.pixTransactionId || '').toLowerCase().includes(q) &&
          !(r.couponCode || '').toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => (b.updatedAt?.toMillis?.() ?? 0) - (a.updatedAt?.toMillis?.() ?? 0));
  }, [registrations, courseFilter, statusFilter, studentSearch]);

  const pendingPixCount = registrations.filter((r) => r.status === 'pending_confirmation').length;
  const pendingCouponCount = registrations.filter((r) => r.status === 'pending_coupon_approval').length;
  const activeCount = registrations.filter((r) => r.status === 'active').length;
  const awaitingPaymentCount = registrations.filter((r) => r.status === 'pending_payment').length;

  const adminActorName = profile?.displayName || user?.displayName || user?.email || 'Administração';

  async function handleConfirmPix(reg: CourseRegistration) {
    if (!user) return;
    setBusy(true);
    setMsg(null);
    try {
      await adminConfirmPixPayment({
        registration: reg,
        adminId: user.uid,
        adminName: adminActorName,
      });
      setMsg({
        type: 'ok',
        text: `Pagamento PIX de ${reg.studentName} confirmado para "${reg.courseTitle}". Matrícula liberada!`,
      });
      await Promise.all([loadAll(), onReloadParent()]);
    } catch {
      setMsg({ type: 'err', text: 'Não foi possível confirmar o pagamento PIX.' });
    } finally {
      setBusy(false);
    }
  }

  async function handleApproveCoupon(reg: CourseRegistration) {
    if (!user) return;
    setBusy(true);
    setMsg(null);
    try {
      await adminApproveCoupon({
        registration: reg,
        adminId: user.uid,
        adminName: adminActorName,
      });
      setMsg({
        type: 'ok',
        text: `Isenção por cupom (${reg.couponCode}) aprovada para ${reg.studentName}. Matrícula liberada!`,
      });
      await Promise.all([loadAll(), onReloadParent()]);
    } catch {
      setMsg({ type: 'err', text: 'Não foi possível aprovar a solicitação de cupom.' });
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmReject(e: React.FormEvent) {
    e.preventDefault();
    if (!user || !rejectTarget) return;
    if (rejectReason.trim().length < 5) {
      setMsg({ type: 'err', text: 'Informe uma justificativa clara (mínimo 5 caracteres).' });
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      if (rejectTarget.paymentMethod === 'cupom_100') {
        await adminRejectCoupon({
          registration: rejectTarget,
          reason: rejectReason,
          adminId: user.uid,
          adminName: adminActorName,
        });
      } else {
        await adminRejectPixPayment({
          registration: rejectTarget,
          reason: rejectReason,
          adminId: user.uid,
          adminName: adminActorName,
        });
      }
      setMsg({
        type: 'ok',
        text: `Solicitação de ${rejectTarget.studentName} recusada com justificativa registrada.`,
      });
      setRejectTarget(null);
      setRejectReason('');
      await Promise.all([loadAll(), onReloadParent()]);
    } catch (err) {
      setMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao recusar solicitação.',
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleSavePix(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    const feeCents = parseBRLToCents(defaultFeeReais);
    if (feeCents === null) {
      setMsg({ type: 'err', text: 'Informe uma taxa padrão válida (ex.: 50,00).' });
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      await savePixSettings({
        pixKey,
        pixKeyType,
        receiverName,
        bankName,
        instructions,
        defaultFeeCents: feeCents,
        updatedBy: user.uid,
        updatedByName: adminActorName,
      });
      setMsg({ type: 'ok', text: 'Configurações de pagamento PIX salvas com sucesso.' });
      await loadAll();
    } catch {
      setMsg({ type: 'err', text: 'Erro ao salvar configuração PIX.' });
    } finally {
      setBusy(false);
    }
  }

  function resetCouponForm() {
    setEditingCouponCode(null);
    setCCode('');
    setCDesc('');
    setCStartsAt(today);
    setCEndsAt(nextMonth);
    setCMaxUses(50);
    setCAllCourses(true);
    setCAllowedIds([]);
    setCActive(true);
  }

  function startEditCoupon(c: Coupon) {
    setEditingCouponCode(c.code);
    setCCode(c.code);
    setCDesc(c.description);
    setCStartsAt(c.startsAt);
    setCEndsAt(c.endsAt);
    setCMaxUses(c.maxUses);
    setCAllCourses(c.appliesToAllCourses);
    setCAllowedIds(c.allowedCourseIds || []);
    setCActive(c.active);
  }

  async function handleSaveCoupon(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    setBusy(true);
    setMsg(null);
    try {
      const savedCode = await saveCoupon({
        isEditing: Boolean(editingCouponCode),
        code: cCode,
        description: cDesc,
        startsAt: cStartsAt,
        endsAt: cEndsAt,
        maxUses: Number(cMaxUses),
        appliesToAllCourses: cAllCourses,
        allowedCourseIds: cAllowedIds,
        active: cActive,
        createdBy: user.uid,
      });
      setMsg({
        type: 'ok',
        text: editingCouponCode
          ? `Cupom "${savedCode}" atualizado com sucesso.`
          : `Cupom "${savedCode}" (100% de desconto) criado com sucesso.`,
      });
      resetCouponForm();
      await loadAll();
    } catch (err) {
      setMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao salvar cupom promocional.',
      });
    } finally {
      setBusy(false);
    }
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

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-line p-5">
          <p className="text-xs text-ink-subtle mb-1">Aguardando confirmação PIX</p>
          <p className="font-mono text-2xl font-medium text-gold-700 tabular-nums">{pendingPixCount}</p>
        </div>
        <div className="bg-white border border-line p-5">
          <p className="text-xs text-ink-subtle mb-1">Cupons em análise</p>
          <p className="font-mono text-2xl font-medium text-navy-900 tabular-nums">{pendingCouponCount}</p>
        </div>
        <div className="bg-white border border-line p-5">
          <p className="text-xs text-ink-subtle mb-1">Aguardando pagamento</p>
          <p className="font-mono text-2xl font-medium text-ink-muted tabular-nums">{awaitingPaymentCount}</p>
        </div>
        <div className="bg-white border border-line p-5">
          <p className="text-xs text-ink-subtle mb-1">Inscrições liberadas</p>
          <p className="font-mono text-2xl font-medium text-navy-900 tabular-nums">{activeCount}</p>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-1 border-b border-line">
        {[
          { id: 'inscricoes' as FinanceSubTab, label: 'Inscrições e PIX', icon: CreditCard },
          { id: 'cupons' as FinanceSubTab, label: 'Cupons 100%', icon: Tag },
          { id: 'pix' as FinanceSubTab, label: 'Configuração PIX', icon: KeyRound },
          { id: 'auditoria' as FinanceSubTab, label: 'Histórico', icon: History },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSubTab(item.id)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors cursor-pointer ${
                subTab === item.id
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
        <div className="bg-white border border-line p-8 text-sm text-ink-muted text-center">
          Carregando registros financeiros...
        </div>
      ) : (
        <>
          {subTab === 'inscricoes' && (
            <div className="space-y-4">
              {/* Filtros */}
              <div className="bg-white border border-line p-4 grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="relative">
                  <Search className="w-4 h-4 text-ink-subtle absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={studentSearch}
                    onChange={(e) => setStudentSearch(e.target.value)}
                    placeholder="Buscar aluno, e-mail, ID PIX ou cupom..."
                    className="w-full pl-9 pr-3 py-2 border border-line-strong text-sm"
                  />
                </div>
                <select
                  value={courseFilter}
                  onChange={(e) => setCourseFilter(e.target.value)}
                  className="px-3 py-2 border border-line-strong text-sm bg-white"
                >
                  <option value="todos">Todos os cursos</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </select>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as 'todos' | RegistrationStatus)}
                  className="px-3 py-2 border border-line-strong text-sm bg-white"
                >
                  <option value="todos">Todas as situações</option>
                  {(Object.entries(REGISTRATION_STATUS_LABELS) as [RegistrationStatus, string][]).map(
                    ([val, label]) => (
                      <option key={val} value={val}>
                        {label}
                      </option>
                    )
                  )}
                </select>
              </div>

              {/* Justificativa inline de recusa */}
              {rejectTarget && (
                <form onSubmit={handleConfirmReject} className="bg-white border border-red-700 p-5 space-y-3">
                  <p className="text-sm font-semibold text-navy-900">
                    Recusar solicitação de {rejectTarget.studentName} — {rejectTarget.courseTitle}
                  </p>
                  <textarea
                    rows={2}
                    required
                    minLength={5}
                    maxLength={500}
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    placeholder="Informe a justificativa (ex.: transferência não localizada no extrato bancário ou cupom indevido)."
                    className="w-full px-3 py-2 border border-line-strong text-sm"
                  />
                  <div className="flex items-center gap-2">
                    <button
                      type="submit"
                      disabled={busy}
                      className="px-4 py-2 bg-red-800 text-white text-xs font-semibold hover:bg-red-900 cursor-pointer disabled:opacity-50"
                    >
                      Confirmar recusa
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRejectTarget(null);
                        setRejectReason('');
                      }}
                      className="px-4 py-2 border border-line-strong text-xs text-ink-muted hover:text-navy-900 cursor-pointer"
                    >
                      Cancelar
                    </button>
                  </div>
                </form>
              )}

              <div className="bg-white border border-line overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-canvas border-b border-line text-xs text-ink-subtle">
                    <tr>
                      <th className="py-3 px-4 font-semibold">Aluno</th>
                      <th className="py-3 px-4 font-semibold">Curso</th>
                      <th className="py-3 px-4 font-semibold">Método / Valor</th>
                      <th className="py-3 px-4 font-semibold">Dados informados</th>
                      <th className="py-3 px-4 font-semibold">Situação</th>
                      <th className="py-3 px-4 font-semibold">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {filteredRegistrations.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-8 px-4 text-center text-ink-muted">
                          Nenhuma inscrição financeira encontrada para os filtros selecionados.
                        </td>
                      </tr>
                    ) : (
                      filteredRegistrations.map((reg) => {
                        const txLower = reg.pixTransactionId?.trim().toLowerCase();
                        const isDupTx = txLower ? duplicateTxIds.has(txLower) : false;
                        return (
                          <tr key={reg.id} className="align-top">
                            <td className="py-3 px-4">
                              <p className="font-medium text-navy-900">{reg.studentName}</p>
                              <p className="text-xs text-ink-subtle">{reg.studentEmail}</p>
                            </td>
                            <td className="py-3 px-4 text-xs text-navy-900 max-w-xs">{reg.courseTitle}</td>
                            <td className="py-3 px-4 text-xs tabular-nums">
                              <p className="font-medium text-navy-900">
                                {reg.paymentMethod === 'cupom_100'
                                  ? `Cupom 100% (${reg.couponCode || '—'})`
                                  : 'PIX'}
                              </p>
                              <p className="text-ink-subtle">
                                Original: {formatBRLFromCents(reg.originalFeeCents)} · Final:{' '}
                                {formatBRLFromCents(reg.finalFeeCents)}
                              </p>
                            </td>
                            <td className="py-3 px-4 text-xs text-ink-muted">
                              {reg.paymentMethod === 'pix' && reg.pixTransactionId ? (
                                <div className="space-y-0.5">
                                  <p>Data: {reg.pixReportedDate || '—'}</p>
                                  <p>
                                    Valor:{' '}
                                    {reg.pixReportedAmountCents
                                      ? formatBRLFromCents(reg.pixReportedAmountCents)
                                      : '—'}
                                  </p>
                                  <p className="font-mono text-[11px] break-all">
                                    ID: {reg.pixTransactionId}
                                  </p>
                                  {isDupTx && (
                                    <p className="text-red-800 font-semibold">
                                      Atenção: ID repetido em outra inscrição!
                                    </p>
                                  )}
                                </div>
                              ) : reg.paymentMethod === 'cupom_100' ? (
                                <p>Solicitação de isenção integral</p>
                              ) : (
                                <p className="text-ink-subtle">Aguardando envio pelo aluno</p>
                              )}
                              {reg.rejectionReason && (
                                <p className="text-red-800 mt-1">Recusa: {reg.rejectionReason}</p>
                              )}
                              {reg.reviewedByName && (
                                <p className="text-[11px] text-ink-subtle mt-1">
                                  Revisado por {reg.reviewedByName}
                                </p>
                              )}
                            </td>
                            <td className="py-3 px-4 text-xs">
                              <span
                                className={`inline-block font-semibold px-2 py-0.5 border ${
                                  reg.status === 'active'
                                    ? 'border-gold-500 bg-gold-100 text-navy-900'
                                    : reg.status === 'rejected' || reg.status === 'cancelled'
                                      ? 'border-red-700/40 bg-red-50 text-red-900'
                                      : 'border-line-strong bg-canvas text-navy-900'
                                }`}
                              >
                                {REGISTRATION_STATUS_LABELS[reg.status]}
                              </span>
                              <p className="text-[11px] text-ink-subtle mt-1">
                                Financeiro: {PAYMENT_STATUS_LABELS[reg.paymentStatus]}
                              </p>
                            </td>
                            <td className="py-3 px-4 text-xs space-y-1.5 whitespace-nowrap">
                              {reg.status === 'pending_confirmation' && reg.paymentMethod === 'pix' && (
                                <div className="flex flex-col gap-1.5">
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => handleConfirmPix(reg)}
                                    className="inline-flex items-center gap-1 px-3 py-1.5 bg-navy-900 text-white font-medium hover:bg-navy-800 cursor-pointer disabled:opacity-50"
                                  >
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    Confirmar PIX
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => {
                                      setRejectTarget(reg);
                                      setRejectReason('');
                                    }}
                                    className="inline-flex items-center gap-1 px-3 py-1.5 border border-red-700/40 text-red-800 hover:bg-red-50 cursor-pointer"
                                  >
                                    <XCircle className="w-3.5 h-3.5" />
                                    Recusar
                                  </button>
                                </div>
                              )}
                              {reg.status === 'pending_coupon_approval' && reg.paymentMethod === 'cupom_100' && (
                                <div className="flex flex-col gap-1.5">
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => handleApproveCoupon(reg)}
                                    className="inline-flex items-center gap-1 px-3 py-1.5 bg-navy-900 text-white font-medium hover:bg-navy-800 cursor-pointer disabled:opacity-50"
                                  >
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    Aprovar cupom
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => {
                                      setRejectTarget(reg);
                                      setRejectReason('');
                                    }}
                                    className="inline-flex items-center gap-1 px-3 py-1.5 border border-red-700/40 text-red-800 hover:bg-red-50 cursor-pointer"
                                  >
                                    <XCircle className="w-3.5 h-3.5" />
                                    Recusar
                                  </button>
                                </div>
                              )}
                              {reg.status === 'pending_payment' && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => {
                                    setRejectTarget(reg);
                                    setRejectReason('');
                                  }}
                                  className="text-red-700 hover:text-red-900 cursor-pointer"
                                >
                                  Recusar / invalidar
                                </button>
                              )}
                              {(reg.status === 'active' || reg.status === 'rejected' || reg.status === 'cancelled') && (
                                <span className="text-ink-subtle">—</span>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {subTab === 'cupons' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <form onSubmit={handleSaveCoupon} className="lg:col-span-5 bg-white border border-line p-6 space-y-4 h-fit">
                <h3 className="font-display text-lg font-semibold text-navy-900">
                  {editingCouponCode ? `Editar cupom ${editingCouponCode}` : 'Novo cupom de 100%'}
                </h3>
                <p className="text-xs text-ink-muted">
                  Nesta versão, todos os cupons concedem isenção integral (100%) mediante aprovação
                  manual do administrador. Limite fixo de 1 utilização por aluno.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-navy-900 mb-1">Código *</label>
                    <input
                      type="text"
                      required
                      disabled={Boolean(editingCouponCode)}
                      value={cCode}
                      onChange={(e) => setCCode(normalizeCouponCode(e.target.value))}
                      placeholder="Ex.: BOLSA2026"
                      className="w-full px-3 py-2 border border-line-strong text-sm font-mono uppercase disabled:bg-canvas"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-navy-900 mb-1">
                      Limite total de usos *
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={100000}
                      required
                      value={cMaxUses}
                      onChange={(e) => setCMaxUses(Number(e.target.value))}
                      className="w-full px-3 py-2 border border-line-strong text-sm tabular-nums"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-navy-900 mb-1">
                    Descrição / campanha *
                  </label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={300}
                    value={cDesc}
                    onChange={(e) => setCDesc(e.target.value)}
                    placeholder="Ex.: Bolsa pastoral 1º semestre"
                    className="w-full px-3 py-2 border border-line-strong text-sm"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-navy-900 mb-1">Início *</label>
                    <input
                      type="date"
                      required
                      value={cStartsAt}
                      onChange={(e) => setCStartsAt(e.target.value)}
                      className="w-full px-3 py-2 border border-line-strong text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-navy-900 mb-1">Término *</label>
                    <input
                      type="date"
                      required
                      value={cEndsAt}
                      onChange={(e) => setCEndsAt(e.target.value)}
                      className="w-full px-3 py-2 border border-line-strong text-sm"
                    />
                  </div>
                </div>
                <label className="flex items-center gap-2 text-sm text-navy-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cAllCourses}
                    onChange={(e) => setCAllCourses(e.target.checked)}
                  />
                  Válido para todos os cursos
                </label>
                {!cAllCourses && (
                  <div className="border border-line p-3 max-h-40 overflow-y-auto space-y-1.5">
                    <p className="text-xs font-semibold text-ink-subtle mb-1">Cursos permitidos:</p>
                    {courses.map((crs) => (
                      <label key={crs.id} className="flex items-center gap-2 text-xs text-navy-900 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={cAllowedIds.includes(crs.id)}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setCAllowedIds((prev) => Array.from(new Set([...prev, crs.id])));
                            } else {
                              setCAllowedIds((prev) => prev.filter((id) => id !== crs.id));
                            }
                          }}
                        />
                        {crs.title}
                      </label>
                    ))}
                  </div>
                )}
                <label className="flex items-center gap-2 text-sm text-navy-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cActive}
                    onChange={(e) => setCActive(e.target.checked)}
                  />
                  Cupom ativo
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-5 py-2.5 bg-navy-900 text-white text-sm font-medium hover:bg-navy-800 cursor-pointer disabled:opacity-50"
                  >
                    {editingCouponCode ? 'Salvar alterações' : 'Criar cupom'}
                  </button>
                  {editingCouponCode && (
                    <button
                      type="button"
                      onClick={resetCouponForm}
                      className="px-4 py-2.5 border border-line-strong text-sm text-ink-muted cursor-pointer"
                    >
                      Cancelar
                    </button>
                  )}
                </div>
              </form>

              <div className="lg:col-span-7 bg-white border border-line divide-y divide-line">
                {coupons.length === 0 ? (
                  <p className="p-8 text-sm text-ink-muted">Nenhum cupom cadastrado ainda.</p>
                ) : (
                  coupons.map((cp) => (
                    <div key={cp.code} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <div className="flex items-center gap-2 mb-1">
                          <span className="font-mono text-sm font-semibold text-navy-900">{cp.code}</span>
                          <span
                            className={`text-[11px] px-2 py-0.5 border font-medium ${
                              cp.active
                                ? 'border-gold-500 bg-gold-100 text-navy-900'
                                : 'border-line-strong bg-canvas text-ink-subtle'
                            }`}
                          >
                            {cp.active ? 'Ativo' : 'Inativo'}
                          </span>
                        </div>
                        <p className="text-xs text-ink-muted">{cp.description}</p>
                        <p className="text-xs text-ink-subtle mt-1 tabular-nums">
                          Validade: {cp.startsAt} até {cp.endsAt} · Uso: {cp.usedCount} / {cp.maxUses} ·{' '}
                          {cp.appliesToAllCourses
                            ? 'Todos os cursos'
                            : `${cp.allowedCourseIds.length} curso(s)`}
                        </p>
                      </div>
                      <div className="flex items-center gap-3 text-xs shrink-0">
                        <button
                          type="button"
                          onClick={() => startEditCoupon(cp)}
                          className="font-medium text-navy-900 hover:text-gold-700 cursor-pointer"
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={async () => {
                            await toggleCouponActive(cp.code, !cp.active);
                            await loadAll();
                          }}
                          className="text-ink-muted hover:text-navy-900 cursor-pointer"
                        >
                          {cp.active ? 'Desativar' : 'Ativar'}
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {subTab === 'pix' && (
            <form onSubmit={handleSavePix} className="bg-white border border-line p-6 max-w-2xl space-y-4">
              <div>
                <h3 className="font-display text-lg font-semibold text-navy-900">
                  Configuração da chave PIX institucional
                </h3>
                <p className="text-xs text-ink-muted mt-1">
                  Preencha com os dados oficiais do Instituto. Nenhuma chave fictícia é exibida ao
                  aluno enquanto este cadastro estiver vazio.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-navy-900 mb-1">Tipo da chave</label>
                  <select
                    value={pixKeyType}
                    onChange={(e) => setPixKeyType(e.target.value as PixKeyType)}
                    className="w-full px-3 py-2 border border-line-strong text-sm bg-white"
                  >
                    <option value="">Selecione...</option>
                    <option value="cnpj">CNPJ</option>
                    <option value="cpf">CPF</option>
                    <option value="email">E-mail</option>
                    <option value="telefone">Telefone</option>
                    <option value="aleatoria">Chave aleatória</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-navy-900 mb-1">Chave PIX</label>
                  <input
                    type="text"
                    maxLength={160}
                    value={pixKey}
                    onChange={(e) => setPixKey(e.target.value)}
                    placeholder="Informe a chave PIX oficial do instituto"
                    className="w-full px-3 py-2 border border-line-strong text-sm font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-navy-900 mb-1">
                    Nome do recebedor
                  </label>
                  <input
                    type="text"
                    maxLength={140}
                    value={receiverName}
                    onChange={(e) => setReceiverName(e.target.value)}
                    placeholder="Nome exibido no comprovante PIX"
                    className="w-full px-3 py-2 border border-line-strong text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-navy-900 mb-1">
                    Banco / Instituição (opcional)
                  </label>
                  <input
                    type="text"
                    maxLength={100}
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    placeholder="Ex.: Banco do Brasil"
                    className="w-full px-3 py-2 border border-line-strong text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-navy-900 mb-1">
                  Taxa padrão de inscrição (R$)
                </label>
                <input
                  type="text"
                  maxLength={20}
                  value={defaultFeeReais}
                  onChange={(e) => setDefaultFeeReais(e.target.value)}
                  className="w-40 px-3 py-2 border border-line-strong text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-navy-900 mb-1">
                  Instruções adicionais ao aluno (opcional)
                </label>
                <textarea
                  rows={3}
                  maxLength={800}
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  placeholder="Ex.: Após transferir, informe a data, valor e identificador da transação (E2E) para conferência."
                  className="w-full px-3 py-2 border border-line-strong text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="px-5 py-2.5 bg-navy-900 text-white text-sm font-medium hover:bg-navy-800 cursor-pointer disabled:opacity-50"
              >
                Salvar configuração PIX
              </button>
            </form>
          )}

          {subTab === 'auditoria' && (
            <div className="bg-white border border-line overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-canvas border-b border-line text-xs text-ink-subtle">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Data/Hora</th>
                    <th className="py-3 px-4 font-semibold">Ação</th>
                    <th className="py-3 px-4 font-semibold">Aluno / Curso</th>
                    <th className="py-3 px-4 font-semibold">Valor / Cupom</th>
                    <th className="py-3 px-4 font-semibold">Responsável</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {auditLogs.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 px-4 text-center text-ink-muted">
                        Nenhuma decisão financeira registrada ainda.
                      </td>
                    </tr>
                  ) : (
                    auditLogs.map((log) => (
                      <tr key={log.id} className="align-top">
                        <td className="py-3 px-4 text-xs text-ink-subtle tabular-nums whitespace-nowrap">
                          {log.createdAt?.toDate ? log.createdAt.toDate().toLocaleString('pt-BR') : '—'}
                        </td>
                        <td className="py-3 px-4 text-xs font-medium text-navy-900">
                          {PAYMENT_AUDIT_ACTION_LABELS[log.action]}
                          {log.reason && (
                            <p className="font-normal text-red-800 mt-0.5">{log.reason}</p>
                          )}
                        </td>
                        <td className="py-3 px-4 text-xs">
                          <p className="font-medium text-navy-900">{log.studentName}</p>
                          <p className="text-ink-subtle">{log.courseTitle}</p>
                        </td>
                        <td className="py-3 px-4 text-xs tabular-nums">
                          {formatBRLFromCents(log.amountCents)}
                          {log.couponCode ? ` · ${log.couponCode}` : ''}
                        </td>
                        <td className="py-3 px-4 text-xs text-ink-muted">{log.actorName}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
