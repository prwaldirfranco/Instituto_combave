import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  calculateModuleAverage,
  getCourseEffectiveStatus,
  isSafeAssetUrl,
  isSafeHttpsUrl,
  makeExamAttemptId,
  MATERIAL_URL_MAX_LENGTH,
  validateMaterialInput,
} from '../src/types/academic';
import {
  extractFriendlyFirestoreMessage,
  loadCourseBundleSafely,
} from '../src/lib/courseBundleLoader';

function run(name: string, fn: () => void) {
  fn();
  console.log(`PASS: ${name}`);
}

// 1. Deterministic exam attempt IDs & legacy compatibility
run('makeExamAttemptId generates deterministic, sanitized IDs within bounds', () => {
  const id1 = makeExamAttemptId('uid_123', 'prova-abc', 1);
  const id2 = makeExamAttemptId('uid_123', 'prova-abc', 1);
  assert.equal(id1, 'uid_123_prova-abc_1');
  assert.equal(id1, id2);
  assert.equal(makeExamAttemptId('uid/123', 'prova?abc', 2), 'uid123_provaabc_2');
  assert.equal(makeExamAttemptId('stu', 'ex', 0), 'stu_ex_1');
  assert.equal(makeExamAttemptId('stu', 'ex', 99), 'stu_ex_10');
  assert.notEqual(
    makeExamAttemptId('stu1', 'ex1', 1),
    makeExamAttemptId('stu1', 'ex1', 2)
  );
  // Ensure legacy attempt IDs cannot collide with deterministic pattern
  assert.equal(/^tent-/.test(id1), false);
});

// 2. URL validation (Spark external links & cover assets)
run('isSafeHttpsUrl allows only https URLs and blocks unsafe schemes', () => {
  assert.equal(isSafeHttpsUrl('https://drive.google.com/file/d/abc/view'), true);
  assert.equal(isSafeHttpsUrl('https://onedrive.live.com/doc.pdf'), true);
  assert.equal(isSafeHttpsUrl('http://example.com/file.pdf'), false);
  assert.equal(isSafeHttpsUrl('javascript:alert(1)'), false);
  assert.equal(isSafeHttpsUrl('data:text/html,<script>alert(1)</script>'), false);
  assert.equal(isSafeHttpsUrl(''), false);
  assert.equal(isSafeHttpsUrl('/src/assets/banner.jpg'), false);
});

run('isSafeAssetUrl accepts internal /src/assets/ paths and http/https only', () => {
  assert.equal(isSafeAssetUrl('/src/assets/course-cover.jpg'), true);
  assert.equal(isSafeAssetUrl('https://cdn.example.com/cover.png'), true);
  assert.equal(isSafeAssetUrl('javascript:void(0)'), false);
  assert.equal(isSafeAssetUrl('data:image/svg+xml;base64,PHN2Zz4='), false);
});

// 3. Course effective status helper (backward compatibility)
run('getCourseEffectiveStatus handles legacy courses without status field', () => {
  assert.equal(getCourseEffectiveStatus({ published: true }), 'publicado');
  assert.equal(getCourseEffectiveStatus({ published: false }), 'rascunho');
  assert.equal(getCourseEffectiveStatus({ status: 'arquivado', published: true }), 'arquivado');
  assert.equal(getCourseEffectiveStatus({ status: 'rascunho', published: true }), 'rascunho');
  assert.equal(getCourseEffectiveStatus({ status: 'publicado', published: false }), 'publicado');
});

// 4. Module average calculation with custom course criteria
run('calculateModuleAverage honors default and custom approval criteria', () => {
  const def = calculateModuleAverage(8, 6);
  assert.equal(def.finalAverage, 7.2);
  assert.equal(def.status, 'aprovado');

  const custom50 = calculateModuleAverage(6, 6, undefined, {
    examWeight: 50,
    assignmentWeight: 50,
    minPassingGrade: 6,
  });
  assert.equal(custom50.finalAverage, 6);
  assert.equal(custom50.status, 'aprovado');

  const custom70 = calculateModuleAverage(7, 9, undefined, {
    examWeight: 70,
    assignmentWeight: 30,
    minPassingGrade: 8,
  });
  assert.equal(custom70.finalAverage, 7.6);
  assert.equal(custom70.status, 'em_recuperacao');

  const rec = calculateModuleAverage(4, 5, 7.5, {
    examWeight: 60,
    assignmentWeight: 40,
    minPassingGrade: 7,
  });
  assert.equal(rec.baseAverage, 4.4);
  assert.equal(rec.finalAverage, 7.5);
  assert.equal(rec.status, 'aprovado');

  const pending = calculateModuleAverage(8, undefined);
  assert.equal(pending.finalAverage, null);
  assert.equal(pending.status, 'pendente');
});

// 5. Static security assertions on firestore.rules & storage.rules
const rootDir = process.cwd();
const firestoreRules = fs.readFileSync(path.join(rootDir, 'firestore.rules'), 'utf8');
const storageRules = fs.readFileSync(path.join(rootDir, 'storage.rules'), 'utf8');

run('firestore.rules checks active status on privileged roles and enrollments', () => {
  assert.match(firestoreRules, /status\s*==\s*'ativo'/);
  assert.match(firestoreRules, /status\s*==\s*'ativa'/);
  assert.match(firestoreRules, /isVerified\(\)/);
});

run('firestore.rules enforces deterministic exam attempt ID and maxAttempts', () => {
  assert.match(
    firestoreRules,
    /attemptId\s*==\s*incoming\(\)\.studentId\s*\+\s*'_'\s*\+\s*incoming\(\)\.examId\s*\+\s*'_'\s*\+\s*string\(incoming\(\)\.attemptNumber\)/
  );
  assert.match(firestoreRules, /attemptNumber\s*<=\s*get\(/);
});

run('firestore.rules isolates questionKeys and restricts draft exam questions', () => {
  assert.match(firestoreRules, /match \/questionKeys\/\{questionId\}/);
  assert.match(firestoreRules, /published\s*==\s*true/);
  assert.match(firestoreRules, /canManageCourse\(existing\(\)\.courseId\)/);
  assert.match(firestoreRules, /function isAssignedProfessor\(courseId\)/);
  assert.match(firestoreRules, /function canManageCourse\(courseId\)/);
});

run('firestore.rules protects validated progress and course weight sum', () => {
  assert.match(firestoreRules, /data\.examWeight\s*\+\s*data\.assignmentWeight\s*==\s*100/);
  assert.match(firestoreRules, /validatedProgressPercent/);
  assert.match(firestoreRules, /validatedCompletedModuleIds/);
  assert.match(firestoreRules, /academicCompletionStatus/);
  assert.match(firestoreRules, /isValidStudentProgressUpdate/);
});

run('firestore.rules blocks free self-enrollment on paid courses', () => {
  assert.match(firestoreRules, /isFree\s*==\s*true/);
});

run('firestore.rules enforces atomic certificate/verification cleanup on delete', () => {
  assert.match(
    firestoreRules,
    /!existsAfter\(\/databases\/\$\(database\)\/documents\/certificateVerifications\//
  );
});

run('storage.rules does NOT grant broad signed-in read access on private paths', () => {
  const materialsBlock = storageRules.match(/match \/materials\/[\s\S]*?(?=match \/|$)/)?.[0] ?? '';
  assert.ok(materialsBlock.length > 0, 'materials block must exist in storage.rules');
  assert.equal(/allow read:\s*if isSignedIn\(\)/.test(materialsBlock), false);
});

// 6. Financial Module Checks (Fees, PIX, 100% Coupons, Independent Registrations)
import {
  DEFAULT_ENROLLMENT_FEE_CENTS,
  formatBRLFromCents,
  getCourseEnrollmentFeeCents,
  isValidCouponCodeFormat,
  makeCouponRedemptionId,
  makeRegistrationId,
  normalizeCouponCode,
  parseBRLToCents,
  validateCouponEligibility,
} from '../src/types/finance';

run('Course fee helper returns R$ 50,00 default, custom fees, and 0 for free/exempt courses', () => {
  assert.equal(DEFAULT_ENROLLMENT_FEE_CENTS, 5000);
  assert.equal(getCourseEnrollmentFeeCents({ isFree: true }), 0);
  assert.equal(getCourseEnrollmentFeeCents({}), 0);
  assert.equal(getCourseEnrollmentFeeCents({ isFree: false }), 5000);
  assert.equal(getCourseEnrollmentFeeCents({ isFree: false, enrollmentFeeCents: 9700 }), 9700);
  assert.equal(getCourseEnrollmentFeeCents({ isFree: false, enrollmentFeeCents: 0 }), 0);
  assert.equal(parseBRLToCents('50,00'), 5000);
  assert.equal(parseBRLToCents('R$ 125,50'), 12550);
  assert.equal(parseBRLToCents('abc'), null);
  assert.match(formatBRLFromCents(5000), /50,00/);
});

run('Independent registrations isolate two courses for the same student', () => {
  const regA = makeRegistrationId('stu-1', 'curso-a');
  const regB = makeRegistrationId('stu-1', 'curso-b');
  assert.equal(regA, 'stu-1_curso-a');
  assert.equal(regB, 'stu-1_curso-b');
  assert.notEqual(regA, regB);
  assert.equal(makeCouponRedemptionId('bolsa 2026!', 'stu-1'), 'BOLSA2026_stu-1');
  assert.equal(isValidCouponCodeFormat(normalizeCouponCode('bolsa_2026')), true);
  assert.equal(isValidCouponCodeFormat('AB'), false);
});

const baseCoupon = {
  code: 'BOLSA2026',
  active: true,
  startsAt: '2026-01-01',
  endsAt: '2026-12-31',
  maxUses: 10,
  usedCount: 2,
  appliesToAllCourses: false,
  allowedCourseIds: ['curso-a'],
};

run('Coupon validation handles valid, expired, missing, reused, exhausted, inactive, and course-scoped cases', () => {
  assert.equal(
    validateCouponEligibility({ coupon: baseCoupon, courseId: 'curso-a', todayIso: '2026-06-15' }).valid,
    true
  );
  // Missing coupon
  assert.equal(
    validateCouponEligibility({ coupon: null, courseId: 'curso-a', todayIso: '2026-06-15' }).valid,
    false
  );
  // Expired coupon
  assert.equal(
    validateCouponEligibility({ coupon: baseCoupon, courseId: 'curso-a', todayIso: '2027-01-01' }).valid,
    false
  );
  // Not started yet
  assert.equal(
    validateCouponEligibility({ coupon: baseCoupon, courseId: 'curso-a', todayIso: '2025-12-31' }).valid,
    false
  );
  // Already used by same student
  assert.equal(
    validateCouponEligibility({
      coupon: baseCoupon,
      courseId: 'curso-a',
      todayIso: '2026-06-15',
      alreadyUsedByStudent: true,
    }).valid,
    false
  );
  // Exhausted limit
  assert.equal(
    validateCouponEligibility({
      coupon: { ...baseCoupon, usedCount: 10 },
      courseId: 'curso-a',
      todayIso: '2026-06-15',
    }).valid,
    false
  );
  // Wrong course
  assert.equal(
    validateCouponEligibility({ coupon: baseCoupon, courseId: 'curso-b', todayIso: '2026-06-15' }).valid,
    false
  );
  // Inactive
  assert.equal(
    validateCouponEligibility({
      coupon: { ...baseCoupon, active: false },
      courseId: 'curso-a',
      todayIso: '2026-06-15',
    }).valid,
    false
  );
});

run('firestore.rules secures PIX settings, coupons, redemptions, registrations, and audit trail', () => {
  // Payment settings: verified email read, admin-only write, no delete
  assert.match(firestoreRules, /match \/paymentSettings\/\{settingId\}/);
  assert.match(firestoreRules, /settingId == 'pix' && isVerified\(\)/);
  assert.match(
    firestoreRules,
    /match \/paymentSettings\/\{settingId\}[\s\S]*?allow create, update:\s*if settingId == 'pix'[\s\S]*?isAdmin\(\)/
  );

  // Coupons: no student list enumeration, atomic single-use increment only
  assert.match(firestoreRules, /match \/coupons\/\{code\}[\s\S]*?allow list:\s*if isAdmin\(\);/);
  assert.match(firestoreRules, /incoming\(\)\.usedCount == existing\(\)\.usedCount \+ 1/);
  assert.match(firestoreRules, /incoming\(\)\.usedCount <= existing\(\)\.maxUses/);
  assert.match(firestoreRules, /request\.time >= existing\(\)\.startsAtTimestamp/);
  assert.match(firestoreRules, /request\.time <= existing\(\)\.endsAtTimestamp/);

  // Coupon redemptions: deterministic ID, pending status only, no delete
  assert.match(firestoreRules, /match \/couponRedemptions\/\{redemptionId\}/);
  assert.match(firestoreRules, /redemptionId == incoming\(\)\.code \+ '_' \+ request\.auth\.uid/);
  assert.match(firestoreRules, /allow delete:\s*if false;/);

  // Course registrations: exact fee check, student cannot self-approve, no delete, no active -> pending revert
  assert.match(firestoreRules, /function expectedCourseFeeCents\(courseId\)/);
  assert.match(firestoreRules, /incoming\(\)\.originalFeeCents == expectedCourseFeeCents\(incoming\(\)\.courseId\)/);
  assert.match(firestoreRules, /incoming\(\)\.status == 'pending_confirmation'/);
  assert.match(firestoreRules, /incoming\(\)\.paymentStatus == 'aguardando_confirmacao'/);
  assert.match(
    firestoreRules,
    /!\(existing\(\)\.status == 'active'[\s\S]*?incoming\(\)\.status in \['pending_payment', 'pending_confirmation', 'pending_coupon_approval'\]\)/
  );
  assert.match(firestoreRules, /match \/courseRegistrations\/\{registrationId\}[\s\S]*?allow delete:\s*if false;/);

  // Free enrollment rule blocks paid enrollmentFeeCents > 0
  assert.match(firestoreRules, /enrollmentFeeCents == 0/);

  // Audit logs immutable & admin-only
  assert.match(firestoreRules, /match \/paymentAuditLogs\/\{auditId\}[\s\S]*?allow update, delete:\s*if false;/);
});

const financeService = fs.readFileSync(path.join(rootDir, 'src', 'lib', 'financeService.ts'), 'utf8');

run('financeService enforces transactional state guards and preserves zero-fee / originalFeeCents semantics', () => {
  // No `|| DEFAULT_ENROLLMENT_FEE_CENTS` fallback turning zero-fee courses into R$ 50,00
  assert.equal(/\|\|\s*DEFAULT_ENROLLMENT_FEE_CENTS/.test(financeService), false);

  // adminConfirmPixPayment reads regRef inside transaction and requires pending_confirmation
  assert.match(
    financeService,
    /async function adminConfirmPixPayment[\s\S]*?tx\.get\(regRef\)[\s\S]*?regData\.status !== 'pending_confirmation'/
  );

  // adminRejectPixPayment reads regRef inside transaction and validates pending state
  assert.match(
    financeService,
    /async function adminRejectPixPayment[\s\S]*?tx\.get\(regRef\)[\s\S]*?regData\.status === 'active'/
  );

  // adminApproveCoupon reads regRef + redRef inside transaction and aborts when missing/inconsistent/processed
  assert.match(
    financeService,
    /async function adminApproveCoupon[\s\S]*?tx\.get\(regRef\)[\s\S]*?tx\.get\(redRef\)[\s\S]*?!redSnap\.exists\(\)[\s\S]*?redData\.status !== 'pending_coupon_approval'/
  );

  // adminRejectCoupon reads regRef + redRef + couponRef inside transaction before decrementing usedCount
  assert.match(
    financeService,
    /async function adminRejectCoupon[\s\S]*?tx\.get\(regRef\)[\s\S]*?tx\.get\(redRef\)[\s\S]*?tx\.get\(couponRef\)[\s\S]*?!redSnap\.exists\(\)[\s\S]*?redData\.status !== 'pending_coupon_approval'[\s\S]*?usedCount:\s*curUsed - 1/
  );

  // createCouponRegistration preserves existing originalFeeCents on retry
  assert.match(
    financeService,
    /existingRegData\s*\?\s*existingRegData\.originalFeeCents\s*:\s*courseFeeCents/
  );
  const couponRetryUpdateBlock =
    financeService.match(/if \(existingRegData\) \{[\s\S]*?tx\.update\(regRef,\s*\{([\s\S]*?)\}\);/)?.[1] ?? '';
  assert.ok(couponRetryUpdateBlock.length > 0, 'existingRegData tx.update block must exist');
  assert.equal(/originalFeeCents\s*:/.test(couponRetryUpdateBlock), false);
});

const checkoutModal = fs.readFileSync(
  path.join(rootDir, 'src', 'components', 'finance', 'CourseCheckoutModal.tsx'),
  'utf8'
);
const studentDashboard = fs.readFileSync(
  path.join(rootDir, 'src', 'pages', 'StudentDashboard.tsx'),
  'utf8'
);

run('Student UI hides old rejectionReason while a new request is pending', () => {
  assert.match(checkoutModal, /registration\.status === 'rejected' && registration\.rejectionReason/);
  assert.match(studentDashboard, /reg\.status === 'rejected' && reg\.rejectionReason/);
});

// 7. Course Materials (PDFs), Promise.allSettled Isolation, Indexes & Certificate Download
run('validateMaterialInput enforces title length, HTTPS scheme, and 600-char limit without truncation', () => {
  assert.equal(MATERIAL_URL_MAX_LENGTH, 600);

  const ok = validateMaterialInput({
    title: '  Apostila de Hermenêutica  ',
    fileUrl: '  https://drive.google.com/file/d/abc123/view?usp=sharing  ',
  });
  assert.equal(ok.valid, true);
  assert.equal(ok.cleanTitle, 'Apostila de Hermenêutica');
  assert.equal(ok.cleanUrl, 'https://drive.google.com/file/d/abc123/view?usp=sharing');

  // Exactly 600 characters must pass untouched (no truncation)
  const prefix = 'https://drive.google.com/file/';
  const url600 = prefix + 'a'.repeat(600 - prefix.length);
  assert.equal(url600.length, 600);
  const ok600 = validateMaterialInput({ title: 'PDF 600', fileUrl: url600 });
  assert.equal(ok600.valid, true);
  assert.equal(ok600.cleanUrl, url600);

  // 601 characters must be rejected without truncation
  const url601 = prefix + 'a'.repeat(601 - prefix.length);
  assert.equal(url601.length, 601);
  const fail601 = validateMaterialInput({ title: 'PDF 601', fileUrl: url601 });
  assert.equal(fail601.valid, false);
  assert.match(fail601.error ?? '', /600/);

  // Non-HTTPS schemes must be rejected
  assert.equal(
    validateMaterialInput({ title: 'HTTP Inválido', fileUrl: 'http://example.com/doc.pdf' }).valid,
    false
  );
  assert.equal(
    validateMaterialInput({ title: 'JS Inválido', fileUrl: 'javascript:alert(1)' }).valid,
    false
  );

  // Short title must be rejected
  assert.equal(
    validateMaterialInput({ title: 'AB', fileUrl: 'https://example.com/doc.pdf' }).valid,
    false
  );
});

run('extractFriendlyFirestoreMessage maps permission, index, and quota errors clearly', () => {
  const permMsg = extractFriendlyFirestoreMessage(
    new Error(JSON.stringify({ error: 'Missing or insufficient permissions.' })),
    'Não foi possível carregar materiais e apostilas'
  );
  assert.match(permMsg, /permissão negada/i);
  assert.match(permMsg, /e-mail está confirmado/i);

  const idxMsg = extractFriendlyFirestoreMessage(
    new Error('The query requires an index.'),
    'Não foi possível carregar avaliações'
  );
  assert.match(idxMsg, /índice/i);

  const quotaMsg = extractFriendlyFirestoreMessage(
    new Error('Quota exceeded.'),
    'Erro'
  );
  assert.match(quotaMsg, /cota/i);
});

const academicService = fs.readFileSync(path.join(rootDir, 'src', 'lib', 'academicService.ts'), 'utf8');
const courseContentEditor = fs.readFileSync(
  path.join(rootDir, 'src', 'components', 'academic', 'CourseContentEditor.tsx'),
  'utf8'
);
const firestoreIndexes = fs.readFileSync(path.join(rootDir, 'firestore.indexes.json'), 'utf8');
const firebaseJson = fs.readFileSync(path.join(rootDir, 'firebase.json'), 'utf8');
const certificateGenerator = fs.readFileSync(
  path.join(rootDir, 'src', 'lib', 'certificateGenerator.ts'),
  'utf8'
);

run('firestore.rules, academicService, and indexes align on 600-char materials URL and course binding', () => {
  // firestore.rules allows <= 600 while preserving enrollment, email verification & course binding
  assert.match(firestoreRules, /function isValidMaterial[\s\S]*?data\.fileUrl\.size\(\)\s*<=\s*600/);
  assert.match(firestoreRules, /match \/materials\/\{materialId\}[\s\S]*?isEnrolledIn\(existing\(\)\.courseId\)/);
  assert.match(firestoreRules, /function isEnrolledIn\(courseId\)[\s\S]*?isVerified\(\)/);
  assert.match(firestoreRules, /match \/materials\/\{materialId\}[\s\S]*?moduleBelongsToCourse\(incoming\(\)\.moduleId,\s*incoming\(\)\.courseId\)/);

  // academicService does NOT truncate fileUrl with .slice(0, 500)
  assert.equal(/\.slice\(0,\s*500\)/.test(academicService), false);
  assert.match(academicService, /validateMaterialInput\(/);

  // firestore.indexes.json declares exams (courseId, published) composite index
  const parsedIndexes = JSON.parse(firestoreIndexes) as {
    indexes: Array<{ collectionGroup: string; fields: Array<{ fieldPath: string; order: string }> }>;
  };
  const hasExamsIndex = parsedIndexes.indexes.some(
    (idx) =>
      idx.collectionGroup === 'exams' &&
      idx.fields.some((f) => f.fieldPath === 'courseId') &&
      idx.fields.some((f) => f.fieldPath === 'published')
  );
  assert.equal(hasExamsIndex, true, 'exams (courseId, published) composite index must exist');
  assert.match(firebaseJson, /"indexes":\s*"firestore\.indexes\.json"/);

  // storage.rules remains locked on /materials (no broad signed-in read)
  const materialsBlock = storageRules.match(/match \/materials\/[\s\S]*?(?=match \/|$)/)?.[0] ?? '';
  assert.ok(materialsBlock.length > 0, 'materials block must exist in storage.rules');
  assert.equal(/allow read:\s*if isSignedIn\(\)/.test(materialsBlock), false);
});

run('CourseContentEditor, StudentDashboard, and certificateGenerator uphold isolation and safety', () => {
  // CourseContentEditor clears previous state on course change and checks module ownership
  assert.match(courseContentEditor, /function handleCourseChange\(/);
  assert.match(courseContentEditor, /m\.id === selectedModuleId && m\.courseId === selectedCourseId/);
  assert.match(courseContentEditor, /isSafeHttpsUrl\(/);

  // StudentDashboard uses loadCourseBundleSafely, reloads after email verification, and renders CertificateDownloadModal
  assert.match(studentDashboard, /loadCourseBundleSafely\(/);
  assert.match(studentDashboard, /await refreshUserProfile\(\)[\s\S]*?await loadDashboard\(\)/);
  assert.match(studentDashboard, /CertificateDownloadModal/);
  assert.match(studentDashboard, /isSafeHttpsUrl\(/);

  // Certificate generator avoids window.open and window.alert
  assert.equal(/window\.open/.test(certificateGenerator), false);
  assert.equal(/window\.alert/.test(certificateGenerator), false);
});

async function runAsyncChecks() {
  const sampleMaterial = {
    id: 'mat-1',
    courseId: 'curso-1',
    moduleId: 'mod-1',
    title: 'Apostila PDF',
    materialType: 'apostila_pdf' as const,
    fileUrl: 'https://drive.google.com/file/d/123/view',
  };

  // Case A: all collections succeed (including exams)
  const okResult = await loadCourseBundleSafely({
    modules: async () => [],
    lessons: async () => [],
    materials: async () => [sampleMaterial],
    exams: async () => [],
    assignments: async () => [],
  });
  assert.equal(okResult.bundle.materials.length, 1);
  assert.equal(Object.keys(okResult.errors).length, 0);
  console.log('PASS: loadCourseBundleSafely returns all collections when exams succeed');

  // Case B: exams fails with permission-denied, materials remain intact
  const examPermFail = await loadCourseBundleSafely({
    modules: async () => [],
    lessons: async () => [],
    materials: async () => [sampleMaterial],
    exams: async () => {
      throw new Error('Missing or insufficient permissions.');
    },
    assignments: async () => [],
  });
  assert.equal(examPermFail.bundle.materials.length, 1);
  assert.equal(examPermFail.bundle.materials[0].title, 'Apostila PDF');
  assert.match(examPermFail.errors.exams ?? '', /permissão negada/i);
  assert.equal(examPermFail.errors.materials, undefined);
  console.log('PASS: loadCourseBundleSafely preserves materials when exams fails with permission-denied');

  // Case C: exams fails with missing index, materials remain intact
  const examIdxFail = await loadCourseBundleSafely({
    modules: async () => [],
    lessons: async () => [],
    materials: async () => [sampleMaterial],
    exams: async () => {
      throw new Error('The query requires an index.');
    },
    assignments: async () => [],
  });
  assert.equal(examIdxFail.bundle.materials.length, 1);
  assert.match(examIdxFail.errors.exams ?? '', /índice/i);
  console.log('PASS: loadCourseBundleSafely preserves materials when exams requires an index');

  // Case D: materials fails with permission-denied, friendly error reported
  const matPermFail = await loadCourseBundleSafely({
    modules: async () => [],
    lessons: async () => [],
    materials: async () => {
      throw new Error('Missing or insufficient permissions.');
    },
    exams: async () => [],
    assignments: async () => [],
  });
  assert.equal(matPermFail.bundle.materials.length, 0);
  assert.match(matPermFail.errors.materials ?? '', /e-mail está confirmado/i);
  console.log('PASS: loadCourseBundleSafely reports clear error when materials query is denied');

  console.log('\nAll security & integrity checks passed.');
}

runAsyncChecks().catch((err) => {
  console.error('FAIL:', err);
  process.exit(1);
});
