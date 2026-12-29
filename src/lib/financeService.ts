import {
  Timestamp,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { Course } from '../types/academic';
import {
  Coupon,
  CouponRedemption,
  CourseRegistration,
  PaymentAuditAction,
  PaymentAuditLog,
  PaymentSettings,
  PixKeyType,
  getCourseEnrollmentFeeCents,
  isValidCouponCodeFormat,
  makeCouponRedemptionId,
  makeRegistrationId,
  normalizeCouponCode,
  validateCouponEligibility,
} from '../types/finance';
import { db, handleFirestoreError, OperationType } from './firebase';

class FinanceValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FinanceValidationError';
  }
}

function makeAuditId(): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `aud-${Date.now().toString(36)}-${rand}`;
}

function dateStartTimestamp(dateStr: string): Timestamp {
  return Timestamp.fromDate(new Date(`${dateStr}T00:00:00-03:00`));
}

function dateEndTimestamp(dateStr: string): Timestamp {
  return Timestamp.fromDate(new Date(`${dateStr}T23:59:59-03:00`));
}

function buildAuditDoc(params: {
  registration: CourseRegistration;
  action: PaymentAuditAction;
  amountCents: number;
  couponCode?: string;
  reason?: string;
  actorId: string;
  actorName: string;
}): Record<string, unknown> {
  const id = makeAuditId();
  const payload: Record<string, unknown> = {
    id,
    registrationId: params.registration.id,
    courseId: params.registration.courseId,
    courseTitle: params.registration.courseTitle.slice(0, 160),
    studentId: params.registration.studentId,
    studentName: params.registration.studentName.slice(0, 120),
    action: params.action,
    amountCents: Math.max(0, Math.round(params.amountCents)),
    actorId: params.actorId,
    actorName: params.actorName.trim().slice(0, 120) || 'Administração',
    createdAt: serverTimestamp(),
  };
  if (params.couponCode) payload.couponCode = params.couponCode.slice(0, 40);
  if (params.reason?.trim()) payload.reason = params.reason.trim().slice(0, 500);
  return payload;
}

// --- PIX Settings ---
export async function fetchPixSettings(): Promise<PaymentSettings | null> {
  try {
    const snap = await getDoc(doc(db, 'paymentSettings', 'pix'));
    if (!snap.exists()) return null;
    return snap.data() as PaymentSettings;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'paymentSettings/pix');
  }
}

export async function savePixSettings(input: {
  pixKey: string;
  pixKeyType: PixKeyType;
  receiverName: string;
  bankName?: string;
  instructions?: string;
  defaultFeeCents: number;
  updatedBy: string;
  updatedByName: string;
}): Promise<void> {
  const payload: Record<string, unknown> = {
    id: 'pix',
    pixKey: input.pixKey.trim().slice(0, 160),
    pixKeyType: input.pixKeyType,
    receiverName: input.receiverName.trim().slice(0, 140),
    defaultFeeCents: Math.max(0, Math.min(1000000, Math.round(input.defaultFeeCents))),
    updatedBy: input.updatedBy,
    updatedByName: input.updatedByName.trim().slice(0, 120) || 'Administração',
    updatedAt: serverTimestamp(),
  };
  if (input.bankName?.trim()) payload.bankName = input.bankName.trim().slice(0, 100);
  if (input.instructions?.trim()) payload.instructions = input.instructions.trim().slice(0, 800);

  try {
    await setDoc(doc(db, 'paymentSettings', 'pix'), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'paymentSettings/pix');
  }
}

// --- Coupons (100% discount) ---
export async function fetchAllCoupons(): Promise<Coupon[]> {
  try {
    const q = query(collection(db, 'coupons'), limit(200));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as Coupon)
      .sort((a, b) => (a.code > b.code ? 1 : -1));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'coupons');
  }
}

export async function fetchCouponByCode(rawCode: string): Promise<Coupon | null> {
  const code = normalizeCouponCode(rawCode);
  if (!isValidCouponCodeFormat(code)) return null;
  try {
    const snap = await getDoc(doc(db, 'coupons', code));
    if (!snap.exists()) return null;
    return snap.data() as Coupon;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `coupons/${code}`);
  }
}

export async function validateCouponForStudent(params: {
  rawCode: string;
  courseId: string;
  studentId: string;
}): Promise<{ valid: boolean; coupon?: Coupon; reason?: string }> {
  const code = normalizeCouponCode(params.rawCode);
  if (!isValidCouponCodeFormat(code)) {
    return { valid: false, reason: 'Informe um código válido (3 a 40 letras, números, _ ou -).' };
  }
  const coupon = await fetchCouponByCode(code);
  if (!coupon) {
    return { valid: false, reason: 'Cupom não encontrado. Confira o código digitado.' };
  }
  let alreadyUsed = false;
  try {
    const redId = makeCouponRedemptionId(code, params.studentId);
    const redSnap = await getDoc(doc(db, 'couponRedemptions', redId));
    alreadyUsed = redSnap.exists();
  } catch {
    alreadyUsed = false;
  }

  const check = validateCouponEligibility({
    coupon,
    courseId: params.courseId,
    alreadyUsedByStudent: alreadyUsed,
  });
  if (!check.valid) return { valid: false, reason: check.reason };
  return { valid: true, coupon };
}

export async function saveCoupon(input: {
  isEditing: boolean;
  code: string;
  description: string;
  startsAt: string;
  endsAt: string;
  maxUses: number;
  appliesToAllCourses: boolean;
  allowedCourseIds: string[];
  active: boolean;
  createdBy: string;
}): Promise<string> {
  const code = normalizeCouponCode(input.code);
  if (!isValidCouponCodeFormat(code)) {
    throw new Error('O código do cupom deve conter de 3 a 40 caracteres (A-Z, 0-9, _ ou -).');
  }
  if (input.endsAt < input.startsAt) {
    throw new Error('A data final do cupom deve ser igual ou posterior à data inicial.');
  }
  if (!input.appliesToAllCourses && input.allowedCourseIds.length === 0) {
    throw new Error('Selecione ao menos um curso ou marque "Válido para todos os cursos".');
  }

  const ref = doc(db, 'coupons', code);
  const safeMaxUses = Math.max(1, Math.min(100000, Math.round(input.maxUses)));
  const allowedIds = input.appliesToAllCourses ? [] : input.allowedCourseIds.slice(0, 50);

  try {
    if (input.isEditing) {
      await updateDoc(ref, {
        description: input.description.trim().slice(0, 300),
        startsAt: input.startsAt,
        endsAt: input.endsAt,
        startsAtTimestamp: dateStartTimestamp(input.startsAt),
        endsAtTimestamp: dateEndTimestamp(input.endsAt),
        maxUses: safeMaxUses,
        appliesToAllCourses: input.appliesToAllCourses,
        allowedCourseIds: allowedIds,
        active: input.active,
        updatedAt: serverTimestamp(),
      });
    } else {
      const existing = await getDoc(ref);
      if (existing.exists()) {
        throw new Error(`Já existe um cupom cadastrado com o código "${code}".`);
      }
      await setDoc(ref, {
        code,
        description: input.description.trim().slice(0, 300),
        discountPercent: 100,
        startsAt: input.startsAt,
        endsAt: input.endsAt,
        startsAtTimestamp: dateStartTimestamp(input.startsAt),
        endsAtTimestamp: dateEndTimestamp(input.endsAt),
        maxUses: safeMaxUses,
        usedCount: 0,
        appliesToAllCourses: input.appliesToAllCourses,
        allowedCourseIds: allowedIds,
        active: input.active,
        createdBy: input.createdBy,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return code;
  } catch (error) {
    if (error instanceof Error && (error.message.includes('Já existe') || error.message.includes('Selecione'))) {
      throw error;
    }
    handleFirestoreError(
      error,
      input.isEditing ? OperationType.UPDATE : OperationType.CREATE,
      `coupons/${code}`
    );
  }
}

export async function toggleCouponActive(code: string, active: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'coupons', code), {
      active,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `coupons/${code}`);
  }
}

// --- Registrations & Financial Records ---
export async function fetchStudentRegistrations(studentId: string): Promise<CourseRegistration[]> {
  try {
    const q = query(
      collection(db, 'courseRegistrations'),
      where('studentId', '==', studentId),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as CourseRegistration);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'courseRegistrations');
  }
}

export async function fetchAllRegistrations(): Promise<CourseRegistration[]> {
  try {
    const q = query(collection(db, 'courseRegistrations'), limit(300));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as CourseRegistration);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'courseRegistrations');
  }
}

export async function fetchAllRedemptions(): Promise<CouponRedemption[]> {
  try {
    const q = query(collection(db, 'couponRedemptions'), limit(300));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as CouponRedemption);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'couponRedemptions');
  }
}

export async function fetchPaymentAuditLogs(): Promise<PaymentAuditLog[]> {
  try {
    const q = query(collection(db, 'paymentAuditLogs'), limit(300));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as PaymentAuditLog)
      .sort((a, b) => {
        const ta = a.createdAt?.toMillis?.() ?? 0;
        const tb = b.createdAt?.toMillis?.() ?? 0;
        return tb - ta;
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'paymentAuditLogs');
  }
}

export async function createPixRegistration(input: {
  studentId: string;
  studentName: string;
  studentEmail: string;
  course: Course;
}): Promise<CourseRegistration> {
  const feeCents = getCourseEnrollmentFeeCents(input.course);
  if (feeCents <= 0) {
    throw new FinanceValidationError(
      'Este curso é gratuito ou isento de taxa e não exige pagamento via PIX.'
    );
  }
  const regId = makeRegistrationId(input.studentId, input.course.id);
  const regRef = doc(db, 'courseRegistrations', regId);
  const enrRef = doc(db, 'enrollments', regId);

  try {
    const created = await runTransaction(db, async (tx) => {
      const existingEnr = await tx.get(enrRef);
      if (existingEnr.exists() && existingEnr.data().status === 'ativa') {
        throw new FinanceValidationError('Você já possui matrícula ativa neste curso.');
      }
      const existingReg = await tx.get(regRef);
      if (existingReg.exists()) {
        const data = existingReg.data() as CourseRegistration;
        if (data.status === 'active') {
          throw new FinanceValidationError('Você já possui inscrição ativa neste curso.');
        }
        return data;
      }

      const payload: Record<string, unknown> = {
        id: regId,
        studentId: input.studentId,
        studentName: input.studentName.trim().slice(0, 120) || 'Aluno',
        studentEmail: input.studentEmail.trim().slice(0, 180),
        courseId: input.course.id,
        courseTitle: input.course.title.trim().slice(0, 160),
        status: 'pending_payment',
        paymentStatus: 'aguardando_pagamento',
        paymentMethod: 'pix',
        originalFeeCents: feeCents,
        discountCents: 0,
        finalFeeCents: feeCents,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      tx.set(regRef, payload);
      return payload as unknown as CourseRegistration;
    });
    return created;
  } catch (error) {
    if (error instanceof FinanceValidationError) {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, `courseRegistrations/${regId}`);
  }
}

export async function createCouponRegistration(input: {
  studentId: string;
  studentName: string;
  studentEmail: string;
  course: Course;
  rawCode: string;
}): Promise<CourseRegistration> {
  const code = normalizeCouponCode(input.rawCode);
  if (!isValidCouponCodeFormat(code)) {
    throw new FinanceValidationError('Código de cupom inválido.');
  }

  const courseFeeCents = getCourseEnrollmentFeeCents(input.course);
  const regId = makeRegistrationId(input.studentId, input.course.id);
  const redId = makeCouponRedemptionId(code, input.studentId);

  const regRef = doc(db, 'courseRegistrations', regId);
  const enrRef = doc(db, 'enrollments', regId);
  const couponRef = doc(db, 'coupons', code);
  const redRef = doc(db, 'couponRedemptions', redId);

  try {
    const result = await runTransaction(db, async (tx) => {
      const [enrSnap, regSnap, couponSnap, redSnap] = await Promise.all([
        tx.get(enrRef),
        tx.get(regRef),
        tx.get(couponRef),
        tx.get(redRef),
      ]);

      if (enrSnap.exists() && enrSnap.data().status === 'ativa') {
        throw new FinanceValidationError('Você já possui matrícula ativa neste curso.');
      }

      const existingRegData = regSnap.exists()
        ? (regSnap.data() as CourseRegistration)
        : null;

      if (existingRegData) {
        if (existingRegData.status === 'active') {
          throw new FinanceValidationError('Você já possui inscrição ativa neste curso.');
        }
        if (
          existingRegData.status === 'pending_coupon_approval' ||
          existingRegData.status === 'pending_confirmation'
        ) {
          throw new FinanceValidationError('Já existe uma solicitação em análise para este curso.');
        }
      } else if (courseFeeCents <= 0) {
        throw new FinanceValidationError(
          'Este curso é gratuito ou isento de taxa e não exige cupom.'
        );
      }

      const couponData = couponSnap.exists() ? (couponSnap.data() as Coupon) : null;
      const eligibility = validateCouponEligibility({
        coupon: couponData,
        courseId: input.course.id,
        alreadyUsedByStudent: redSnap.exists(),
      });
      if (!eligibility.valid || !couponData) {
        throw new FinanceValidationError(eligibility.reason || 'Cupom inválido.');
      }

      const effectiveOriginalFeeCents = existingRegData
        ? existingRegData.originalFeeCents
        : courseFeeCents;

      tx.update(couponRef, {
        usedCount: couponData.usedCount + 1,
        updatedAt: serverTimestamp(),
      });

      const redPayload: Record<string, unknown> = {
        id: redId,
        code,
        studentId: input.studentId,
        studentName: input.studentName.trim().slice(0, 120) || 'Aluno',
        courseId: input.course.id,
        courseTitle: input.course.title.trim().slice(0, 160),
        registrationId: regId,
        status: 'pending_coupon_approval',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      tx.set(redRef, redPayload);

      if (existingRegData) {
        // Preserva originalFeeCents e createdAt da inscrição original (não sobrescreve pela taxa atual do curso)
        tx.update(regRef, {
          status: 'pending_coupon_approval',
          paymentStatus: 'aguardando_confirmacao',
          paymentMethod: 'cupom_100',
          discountCents: effectiveOriginalFeeCents,
          finalFeeCents: 0,
          couponCode: code,
          updatedAt: serverTimestamp(),
        });
        return {
          ...existingRegData,
          status: 'pending_coupon_approval',
          paymentStatus: 'aguardando_confirmacao',
          paymentMethod: 'cupom_100',
          originalFeeCents: effectiveOriginalFeeCents,
          discountCents: effectiveOriginalFeeCents,
          finalFeeCents: 0,
          couponCode: code,
        } as CourseRegistration;
      }

      const regPayload: Record<string, unknown> = {
        id: regId,
        studentId: input.studentId,
        studentName: input.studentName.trim().slice(0, 120) || 'Aluno',
        studentEmail: input.studentEmail.trim().slice(0, 180),
        courseId: input.course.id,
        courseTitle: input.course.title.trim().slice(0, 160),
        status: 'pending_coupon_approval',
        paymentStatus: 'aguardando_confirmacao',
        paymentMethod: 'cupom_100',
        originalFeeCents: effectiveOriginalFeeCents,
        discountCents: effectiveOriginalFeeCents,
        finalFeeCents: 0,
        couponCode: code,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      tx.set(regRef, regPayload);
      return regPayload as unknown as CourseRegistration;
    });
    return result;
  } catch (error) {
    if (error instanceof FinanceValidationError) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `courseRegistrations/${regId}`);
  }
}

export async function submitPixPaymentReport(input: {
  registrationId: string;
  pixReportedDate: string;
  pixReportedAmountCents: number;
  pixTransactionId: string;
}): Promise<void> {
  const safeTxId = input.pixTransactionId.trim().slice(0, 120);
  if (safeTxId.length < 3) {
    throw new Error('Informe o identificador (ID) da transação PIX (mínimo 3 caracteres).');
  }
  if (input.pixReportedAmountCents <= 0) {
    throw new Error('Informe um valor pago válido maior que zero.');
  }
  try {
    await updateDoc(doc(db, 'courseRegistrations', input.registrationId), {
      status: 'pending_confirmation',
      paymentStatus: 'aguardando_confirmacao',
      pixReportedDate: input.pixReportedDate.trim().slice(0, 20),
      pixReportedAmountCents: Math.round(input.pixReportedAmountCents),
      pixTransactionId: safeTxId,
      pixReportedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `courseRegistrations/${input.registrationId}`);
  }
}

export async function cancelOwnRegistration(registrationId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'courseRegistrations', registrationId), {
      status: 'cancelled',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `courseRegistrations/${registrationId}`);
  }
}

// --- Admin Manual Approval / Rejection ---
export async function adminConfirmPixPayment(params: {
  registration: CourseRegistration;
  adminId: string;
  adminName: string;
}): Promise<void> {
  const regRef = doc(db, 'courseRegistrations', params.registration.id);
  const enrRef = doc(db, 'enrollments', params.registration.id);

  try {
    await runTransaction(db, async (tx) => {
      const [regSnap, enrSnap] = await Promise.all([tx.get(regRef), tx.get(enrRef)]);
      if (!regSnap.exists()) {
        throw new FinanceValidationError('Inscrição não encontrada.');
      }
      const regData = regSnap.data() as CourseRegistration;
      if (regData.status === 'active') {
        throw new FinanceValidationError('Esta inscrição já foi aprovada anteriormente.');
      }
      if (regData.paymentMethod !== 'pix' || regData.status !== 'pending_confirmation') {
        throw new FinanceValidationError(
          'Apenas inscrições via PIX com status aguardando confirmação podem ser aprovadas.'
        );
      }

      const auditPayload = buildAuditDoc({
        registration: regData,
        action: 'pix_confirmed',
        amountCents: regData.finalFeeCents,
        actorId: params.adminId,
        actorName: params.adminName,
      });
      const auditRef = doc(db, 'paymentAuditLogs', auditPayload.id as string);

      tx.update(regRef, {
        status: 'active',
        paymentStatus: 'aprovado',
        reviewedBy: params.adminId,
        reviewedByName: params.adminName.trim().slice(0, 120) || 'Administração',
        reviewedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      if (!enrSnap.exists()) {
        tx.set(enrRef, {
          id: regData.id,
          studentId: regData.studentId,
          studentName: regData.studentName,
          courseId: regData.courseId,
          courseTitle: regData.courseTitle,
          status: 'ativa',
          progressPercent: 0,
          selfDeclaredProgressPercent: 0,
          completedModuleIds: [],
          completedLessonIds: [],
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.update(enrRef, {
          status: 'ativa',
          updatedAt: serverTimestamp(),
        });
      }
      tx.set(auditRef, auditPayload);
    });
  } catch (error) {
    if (error instanceof FinanceValidationError) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `courseRegistrations/${params.registration.id}`);
  }
}

export async function adminRejectPixPayment(params: {
  registration: CourseRegistration;
  reason: string;
  adminId: string;
  adminName: string;
}): Promise<void> {
  const safeReason = params.reason.trim().slice(0, 500);
  if (safeReason.length < 5) {
    throw new FinanceValidationError('Informe uma justificativa com pelo menos 5 caracteres.');
  }
  const regRef = doc(db, 'courseRegistrations', params.registration.id);

  try {
    await runTransaction(db, async (tx) => {
      const regSnap = await tx.get(regRef);
      if (!regSnap.exists()) {
        throw new FinanceValidationError('Inscrição não encontrada.');
      }
      const regData = regSnap.data() as CourseRegistration;
      if (regData.status === 'active') {
        throw new FinanceValidationError('Não é possível recusar uma inscrição já aprovada.');
      }
      if (regData.paymentMethod !== 'pix') {
        throw new FinanceValidationError('Esta ação aplica-se apenas a inscrições via PIX.');
      }
      if (regData.status !== 'pending_confirmation' && regData.status !== 'pending_payment') {
        throw new FinanceValidationError(
          'Esta inscrição PIX não está pendente de análise ou já foi processada.'
        );
      }

      const auditPayload = buildAuditDoc({
        registration: regData,
        action: 'pix_rejected',
        amountCents: regData.finalFeeCents,
        reason: safeReason,
        actorId: params.adminId,
        actorName: params.adminName,
      });
      const auditRef = doc(db, 'paymentAuditLogs', auditPayload.id as string);

      tx.update(regRef, {
        status: 'rejected',
        paymentStatus: 'recusado',
        rejectionReason: safeReason,
        reviewedBy: params.adminId,
        reviewedByName: params.adminName.trim().slice(0, 120) || 'Administração',
        reviewedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      tx.set(auditRef, auditPayload);
    });
  } catch (error) {
    if (error instanceof FinanceValidationError) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `courseRegistrations/${params.registration.id}`);
  }
}

export async function adminApproveCoupon(params: {
  registration: CourseRegistration;
  adminId: string;
  adminName: string;
}): Promise<void> {
  const code = params.registration.couponCode;
  if (!code) {
    throw new FinanceValidationError('Esta inscrição não possui código de cupom vinculado.');
  }
  const regRef = doc(db, 'courseRegistrations', params.registration.id);
  const redRef = doc(
    db,
    'couponRedemptions',
    makeCouponRedemptionId(code, params.registration.studentId)
  );
  const enrRef = doc(db, 'enrollments', params.registration.id);

  try {
    await runTransaction(db, async (tx) => {
      const [regSnap, enrSnap, redSnap] = await Promise.all([
        tx.get(regRef),
        tx.get(enrRef),
        tx.get(redRef),
      ]);
      if (!regSnap.exists()) {
        throw new FinanceValidationError('Inscrição não encontrada.');
      }
      const regData = regSnap.data() as CourseRegistration;
      if (regData.status === 'active') {
        throw new FinanceValidationError('Esta inscrição já foi aprovada anteriormente.');
      }
      if (regData.paymentMethod !== 'cupom_100' || regData.status !== 'pending_coupon_approval') {
        throw new FinanceValidationError(
          'Apenas solicitações de cupom pendentes de análise podem ser aprovadas.'
        );
      }
      if (!regData.couponCode || regData.couponCode !== code) {
        throw new FinanceValidationError('Código de cupom inconsistente com o registro da inscrição.');
      }
      if (!redSnap.exists()) {
        throw new FinanceValidationError(
          'Registro de resgate do cupom não encontrado. Aprovação abortada por segurança.'
        );
      }
      const redData = redSnap.data() as CouponRedemption;
      if (
        redData.code !== code ||
        redData.studentId !== regData.studentId ||
        redData.courseId !== regData.courseId ||
        redData.registrationId !== regData.id
      ) {
        throw new FinanceValidationError(
          'Vínculo inconsistente entre a inscrição e o resgate do cupom. Aprovação abortada.'
        );
      }
      if (redData.status !== 'pending_coupon_approval') {
        throw new FinanceValidationError('Este resgate de cupom já foi processado anteriormente.');
      }

      const auditPayload = buildAuditDoc({
        registration: regData,
        action: 'coupon_approved',
        amountCents: 0,
        couponCode: code,
        actorId: params.adminId,
        actorName: params.adminName,
      });
      const auditRef = doc(db, 'paymentAuditLogs', auditPayload.id as string);

      tx.update(regRef, {
        status: 'active',
        paymentStatus: 'aprovado',
        reviewedBy: params.adminId,
        reviewedByName: params.adminName.trim().slice(0, 120) || 'Administração',
        reviewedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      tx.update(redRef, {
        status: 'approved',
        reviewedBy: params.adminId,
        reviewedByName: params.adminName.trim().slice(0, 120) || 'Administração',
        reviewedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      if (!enrSnap.exists()) {
        tx.set(enrRef, {
          id: regData.id,
          studentId: regData.studentId,
          studentName: regData.studentName,
          courseId: regData.courseId,
          courseTitle: regData.courseTitle,
          status: 'ativa',
          progressPercent: 0,
          selfDeclaredProgressPercent: 0,
          completedModuleIds: [],
          completedLessonIds: [],
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.update(enrRef, {
          status: 'ativa',
          updatedAt: serverTimestamp(),
        });
      }
      tx.set(auditRef, auditPayload);
    });
  } catch (error) {
    if (error instanceof FinanceValidationError) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `courseRegistrations/${params.registration.id}`);
  }
}

export async function adminRejectCoupon(params: {
  registration: CourseRegistration;
  reason: string;
  adminId: string;
  adminName: string;
}): Promise<void> {
  const safeReason = params.reason.trim().slice(0, 500);
  if (safeReason.length < 5) {
    throw new FinanceValidationError('Informe uma justificativa com pelo menos 5 caracteres.');
  }
  const code = params.registration.couponCode;
  if (!code) {
    throw new FinanceValidationError('Esta inscrição não possui código de cupom vinculado.');
  }
  const regRef = doc(db, 'courseRegistrations', params.registration.id);
  const redRef = doc(
    db,
    'couponRedemptions',
    makeCouponRedemptionId(code, params.registration.studentId)
  );
  const couponRef = doc(db, 'coupons', code);

  try {
    await runTransaction(db, async (tx) => {
      const [regSnap, redSnap, couponSnap] = await Promise.all([
        tx.get(regRef),
        tx.get(redRef),
        tx.get(couponRef),
      ]);
      if (!regSnap.exists()) {
        throw new FinanceValidationError('Inscrição não encontrada.');
      }
      const regData = regSnap.data() as CourseRegistration;
      if (regData.status === 'active') {
        throw new FinanceValidationError('Não é possível recusar uma inscrição já aprovada.');
      }
      if (regData.paymentMethod !== 'cupom_100' || regData.status !== 'pending_coupon_approval') {
        throw new FinanceValidationError(
          'Apenas solicitações de cupom pendentes de análise podem ser recusadas.'
        );
      }
      if (!regData.couponCode || regData.couponCode !== code) {
        throw new FinanceValidationError('Código de cupom inconsistente com o registro da inscrição.');
      }
      if (!redSnap.exists()) {
        throw new FinanceValidationError(
          'Registro de resgate do cupom não encontrado. Recusa abortada por segurança.'
        );
      }
      const redData = redSnap.data() as CouponRedemption;
      if (
        redData.code !== code ||
        redData.studentId !== regData.studentId ||
        redData.courseId !== regData.courseId ||
        redData.registrationId !== regData.id
      ) {
        throw new FinanceValidationError(
          'Vínculo inconsistente entre a inscrição e o resgate do cupom. Recusa abortada.'
        );
      }
      if (redData.status !== 'pending_coupon_approval') {
        throw new FinanceValidationError('Este resgate de cupom já foi processado anteriormente.');
      }

      const auditPayload = buildAuditDoc({
        registration: regData,
        action: 'coupon_rejected',
        amountCents: regData.originalFeeCents,
        couponCode: code,
        reason: safeReason,
        actorId: params.adminId,
        actorName: params.adminName,
      });
      const auditRef = doc(db, 'paymentAuditLogs', auditPayload.id as string);

      tx.update(regRef, {
        status: 'rejected',
        paymentStatus: 'recusado',
        rejectionReason: safeReason,
        reviewedBy: params.adminId,
        reviewedByName: params.adminName.trim().slice(0, 120) || 'Administração',
        reviewedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      tx.update(redRef, {
        status: 'rejected',
        reviewNote: safeReason,
        reviewedBy: params.adminId,
        reviewedByName: params.adminName.trim().slice(0, 120) || 'Administração',
        reviewedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      if (couponSnap.exists()) {
        const curUsed = Number(couponSnap.data().usedCount || 0);
        if (curUsed > 0) {
          tx.update(couponRef, {
            usedCount: curUsed - 1,
            updatedAt: serverTimestamp(),
          });
        }
      }
      tx.set(auditRef, auditPayload);
    });
  } catch (error) {
    if (error instanceof FinanceValidationError) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `courseRegistrations/${params.registration.id}`);
  }
}
