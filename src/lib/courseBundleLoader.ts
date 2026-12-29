import {
  Assignment,
  CourseModule,
  Exam,
  Lesson,
  Material,
} from '../types/academic';

export interface CourseBundle {
  modules: CourseModule[];
  lessons: Lesson[];
  materials: Material[];
  exams: Exam[];
  assignments: Assignment[];
}

export type CourseBundleKey = keyof CourseBundle;

export type CourseBundleErrors = Partial<Record<CourseBundleKey, string>>;

export interface CourseBundleResult {
  bundle: CourseBundle;
  errors: CourseBundleErrors;
}

const BUNDLE_LABELS: Record<CourseBundleKey, string> = {
  modules: 'módulos',
  lessons: 'aulas',
  materials: 'materiais e apostilas',
  exams: 'avaliações',
  assignments: 'trabalhos',
};

export function extractFriendlyFirestoreMessage(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : String(err ?? '');
  let detail = raw;
  try {
    const parsed = JSON.parse(raw) as { error?: string };
    if (typeof parsed?.error === 'string' && parsed.error.trim()) {
      detail = parsed.error;
    }
  } catch {
    // plain text error
  }
  const lower = detail.toLowerCase();
  if (lower.includes('missing or insufficient permissions') || lower.includes('permission-denied')) {
    return `${fallback}: permissão negada. Verifique se seu e-mail está confirmado e se sua matrícula está ativa.`;
  }
  if (lower.includes('requires an index') || lower.includes('failed-precondition')) {
    return `${fallback}: índice de consulta ainda não disponível no Firestore.`;
  }
  if (lower.includes('quota exceeded')) {
    return `${fallback}: cota diária gratuita do Firestore atingida.`;
  }
  return fallback;
}

/**
 * Carrega módulos, aulas, materiais, provas e trabalhos de forma independente
 * usando Promise.allSettled, garantindo que uma falha em uma coleção (ex.: provas)
 * nunca apague ou esconda os dados das demais (ex.: materiais PDF).
 */
export async function loadCourseBundleSafely(loaders: {
  modules: () => Promise<CourseModule[]>;
  lessons: () => Promise<Lesson[]>;
  materials: () => Promise<Material[]>;
  exams: () => Promise<Exam[]>;
  assignments: () => Promise<Assignment[]>;
}): Promise<CourseBundleResult> {
  const [modulesRes, lessonsRes, materialsRes, examsRes, assignmentsRes] =
    await Promise.allSettled([
      loaders.modules(),
      loaders.lessons(),
      loaders.materials(),
      loaders.exams(),
      loaders.assignments(),
    ]);

  const errors: CourseBundleErrors = {};

  function resolvePart<T>(
    key: CourseBundleKey,
    res: PromiseSettledResult<T[]>
  ): T[] {
    if (res.status === 'fulfilled') {
      return res.value;
    }
    errors[key] = extractFriendlyFirestoreMessage(
      res.reason,
      `Não foi possível carregar ${BUNDLE_LABELS[key]}`
    );
    return [];
  }

  return {
    bundle: {
      modules: resolvePart('modules', modulesRes),
      lessons: resolvePart('lessons', lessonsRes),
      materials: resolvePart('materials', materialsRes),
      exams: resolvePart('exams', examsRes),
      assignments: resolvePart('assignments', assignmentsRes),
    },
    errors,
  };
}
