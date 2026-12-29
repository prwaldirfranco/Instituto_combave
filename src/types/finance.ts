import { Timestamp } from 'firebase/firestore';
import { Course } from './academic';

export const DEFAULT_ENROLLMENT_FEE_CENTS = 5000; // R$ 50,00

export type PixKeyType = '' | 'cpf' | 'cnpj' | 'email' | 'telefone' | 'aleatoria';

export type RegistrationStatus =
  | 'pending_payment'
  | 'pending_confirmation'
  | 'pending_coupon_approval'
  | 'active'
  | 'rejected'
  | 'cancelled';

export type PaymentStatus =
  | 'aguardando_pagamento'
  | 'aguardando_confirmacao'
  | 'aprovado'
  | 'recusado'
  | 'isento';

export type PaymentMethod = 'pix' | 'cupom_100' | 'gratuito';

export type CouponRedemptionStatus = 'pending_coupon_approval' | 'approved' | 'rejected';

export type PaymentAuditAction =
  | 'pix_confirmed'
  | 'pix_rejected'
  | 'coupon_approved'
  | 'coupon_rejected'
  | 'cancelled';

export interface PaymentSettings {
  id: 'pix';
  pixKey: string;
  pixKeyType: PixKeyType;
  receiverName: string;
  bankName?: string;
  instructions?: string;
  defaultFeeCents: number;
  updatedBy?: string;
  updatedByName?: string;
  updatedAt?: Timestamp;
}

export interface Coupon {
  code: string;
  description: string;
  discountPercent: 100;
  startsAt: string; // YYYY-MM-DD
  endsAt: string; // YYYY-MM-DD
  startsAtTimestamp: Timestamp;
  endsAtTimestamp: Timestamp;
  maxUses: number;
  usedCount: number;
  appliesToAllCourses: boolean;
  allowedCourseIds: string[];
  active: boolean;
  createdBy?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface CouponRedemption {
  id: string; // `${code}_${studentId}`
  code: string;
  studentId: string;
  studentName: string;
  courseId: string;
  courseTitle: string;
  registrationId: string; // `${studentId}_${courseId}`
  status: CouponRedemptionStatus;
  reviewedBy?: string;
  reviewedByName?: string;
  reviewedAt?: Timestamp;
  reviewNote?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface CourseRegistration {
  id: string; // `${studentId}_${courseId}`
  studentId: string;
  studentName: string;
  studentEmail: string;
  courseId: string;
  courseTitle: string;
  status: RegistrationStatus;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod;
  originalFeeCents: number;
  discountCents: number;
  finalFeeCents: number;
  couponCode?: string;
  pixReportedDate?: string;
  pixReportedAmountCents?: number;
  pixTransactionId?: string;
  pixReportedAt?: Timestamp;
  reviewedBy?: string;
  reviewedByName?: string;
  reviewedAt?: Timestamp;
  rejectionReason?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface PaymentAuditLog {
  id: string;
  registrationId: string;
  courseId: string;
  courseTitle: string;
  studentId: string;
  studentName: string;
  action: PaymentAuditAction;
  amountCents: number;
  couponCode?: string;
  reason?: string;
  actorId: string;
  actorName: string;
  createdAt?: Timestamp;
}

export const REGISTRATION_STATUS_LABELS: Record<RegistrationStatus, string> = {
  pending_payment: 'Aguardando pagamento',
  pending_confirmation: 'Aguardando confirmação',
  pending_coupon_approval: 'Cupom em análise',
  active: 'Ativa',
  rejected: 'Recusada',
  cancelled: 'Cancelada',
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  aguardando_pagamento: 'Aguardando pagamento',
  aguardando_confirmacao: 'Aguardando confirmação',
  aprovado: 'Aprovado',
  recusado: 'Recusado',
  isento: 'Isento / Gratuito',
};

export const PIX_KEY_TYPE_LABELS: Record<PixKeyType, string> = {
  '': 'Não informado',
  cpf: 'CPF',
  cnpj: 'CNPJ',
  email: 'E-mail',
  telefone: 'Telefone',
  aleatoria: 'Chave aleatória',
};

export const PAYMENT_AUDIT_ACTION_LABELS: Record<PaymentAuditAction, string> = {
  pix_confirmed: 'PIX confirmado',
  pix_rejected: 'PIX recusado',
  coupon_approved: 'Cupom aprovado',
  coupon_rejected: 'Cupom recusado',
  cancelled: 'Inscrição cancelada',
};

export function getCourseEnrollmentFeeCents(
  course: Pick<Course, 'isFree' | 'enrollmentFeeCents'>
): number {
  if (course.isFree !== false) return 0;
  if (typeof course.enrollmentFeeCents === 'number' && Number.isFinite(course.enrollmentFeeCents)) {
    return Math.max(0, Math.min(1000000, Math.round(course.enrollmentFeeCents)));
  }
  return DEFAULT_ENROLLMENT_FEE_CENTS;
}

export function formatBRLFromCents(cents: number): string {
  const safe = Number.isFinite(cents) ? cents / 100 : 0;
  return safe.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function parseBRLToCents(raw: string): number | null {
  const clean = raw.replace(/[R$\s]/g, '').trim();
  if (!clean) return null;
  let normalized = clean;
  if (clean.includes(',') && clean.includes('.')) {
    normalized = clean.replace(/\./g, '').replace(',', '.');
  } else if (clean.includes(',')) {
    normalized = clean.replace(',', '.');
  }
  const num = Number(normalized);
  if (!Number.isFinite(num) || num < 0 || num > 10000) return null;
  return Math.round(num * 100);
}

export function normalizeCouponCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 40);
}

export function isValidCouponCodeFormat(code: string): boolean {
  return /^[A-Z0-9_-]{3,40}$/.test(code);
}

export function makeRegistrationId(studentId: string, courseId: string): string {
  return `${studentId.trim()}_${courseId.trim()}`;
}

export function makeCouponRedemptionId(code: string, studentId: string): string {
  return `${normalizeCouponCode(code)}_${studentId.trim()}`;
}

export interface CouponValidationResult {
  valid: boolean;
  reason?: string;
}

export function validateCouponEligibility(params: {
  coupon: Pick<
    Coupon,
    'code' | 'active' | 'startsAt' | 'endsAt' | 'maxUses' | 'usedCount' | 'appliesToAllCourses' | 'allowedCourseIds'
  > | null;
  courseId: string;
  todayIso?: string;
  alreadyUsedByStudent?: boolean;
}): CouponValidationResult {
  const { coupon, courseId, alreadyUsedByStudent } = params;
  const today = params.todayIso || new Date().toISOString().slice(0, 10);

  if (!coupon) {
    return { valid: false, reason: 'Cupom não encontrado. Confira o código digitado.' };
  }
  if (!coupon.active) {
    return { valid: false, reason: 'Este cupom está inativo no momento.' };
  }
  if (today < coupon.startsAt) {
    return {
      valid: false,
      reason: `Este cupom ainda não entrou em vigor (início em ${coupon.startsAt}).`,
    };
  }
  if (today > coupon.endsAt) {
    return {
      valid: false,
      reason: `Este cupom expirou em ${coupon.endsAt}.`,
    };
  }
  if (coupon.usedCount >= coupon.maxUses) {
    return {
      valid: false,
      reason: 'Este cupom atingiu o limite máximo de utilizações.',
    };
  }
  if (!coupon.appliesToAllCourses && !coupon.allowedCourseIds.includes(courseId)) {
    return {
      valid: false,
      reason: 'Este cupom não é válido para o curso selecionado.',
    };
  }
  if (alreadyUsedByStudent) {
    return {
      valid: false,
      reason: 'Você já utilizou este cupom anteriormente.',
    };
  }
  return { valid: true };
}
