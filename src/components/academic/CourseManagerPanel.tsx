import React, { useEffect, useState } from 'react';
import {
  Archive,
  BookOpen,
  ClipboardCheck,
  Edit3,
  Eye,
  EyeOff,
  Layers,
  Plus,
  Search,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import {
  assignCourseProfessor,
  createCourse,
  createModule,
  deleteCourse,
  deleteModule,
  fetchCourseModules,
  setCourseStatus,
  updateCourse,
  updateModule,
} from '../../lib/firestoreService';
import {
  COURSE_CATEGORY_LABELS,
  COURSE_MODALITY_LABELS,
  COURSE_STATUS_LABELS,
  CertificateRecord,
  Course,
  CourseCategory,
  CourseModality,
  CourseModule,
  CourseStatus,
  Enrollment,
  IssuerType,
  UserProfile,
  getCourseEffectiveStatus,
  isSafeAssetUrl,
} from '../../types/academic';
import {
  DEFAULT_ENROLLMENT_FEE_CENTS,
  formatBRLFromCents,
  getCourseEnrollmentFeeCents,
  parseBRLToCents,
} from '../../types/finance';
import { CourseContentEditor } from './CourseContentEditor';
import { ExamEditorAndGrader } from './ExamEditorAndGrader';

const OFFICIAL_COVER_PRESETS = [
  { label: 'Biblioteca', url: '/src/assets/images/hero_seminary_library_1797858939031.jpg' },
  { label: 'Formação', url: '/src/assets/images/course_teologia_completa_1797858939629.jpg' },
  { label: 'Pregadores', url: '/src/assets/images/course_pregadores_1797858938972.jpg' },
  { label: 'Liderança', url: '/src/assets/images/course_lideranca_1797858939138.jpg' },
  { label: 'Campus', url: '/src/assets/images/campus_mission_1797858940023.jpg' },
];

interface CourseManagerPanelProps {
  courses: Course[];
  users: UserProfile[];
  enrollments: Enrollment[];
  certificates: CertificateRecord[];
  onReloadAll: () => Promise<void>;
}

type StructureTab = 'modulos' | 'conteudo' | 'provas';

interface CourseFormState {
  title: string;
  category: CourseCategory;
  summary: string;
  coverImageUrl: string;
  durationMonths: number;
  workloadHours: number;
  modality: CourseModality;
  isFree: boolean;
  priceLabel: string;
  enrollmentFeeReais: string;
  minPassingGrade: number;
  examWeight: number;
  assignmentWeight: number;
  professorId: string;
  issuerType: IssuerType;
  partnerInstitution: string;
  status: CourseStatus;
  order: number;
}

const EMPTY_FORM: CourseFormState = {
  title: '',
  category: 'curso_livre',
  summary: '',
  coverImageUrl: '',
  durationMonths: 3,
  workloadHours: 60,
  modality: 'online',
  isFree: true,
  priceLabel: '',
  enrollmentFeeReais: '50,00',
  minPassingGrade: 7,
  examWeight: 60,
  assignmentWeight: 40,
  professorId: '',
  issuerType: 'proprio',
  partnerInstitution: '',
  status: 'rascunho',
  order: 10,
};

function courseToForm(c: Course): CourseFormState {
  const feeCents =
    typeof c.enrollmentFeeCents === 'number' && c.enrollmentFeeCents > 0
      ? c.enrollmentFeeCents
      : c.isFree === false
        ? getCourseEnrollmentFeeCents(c)
        : DEFAULT_ENROLLMENT_FEE_CENTS;
  return {
    title: c.title,
    category: c.category,
    summary: c.summary,
    coverImageUrl: c.coverImageUrl || '',
    durationMonths: c.durationMonths,
    workloadHours: c.workloadHours,
    modality: c.modality || 'online',
    isFree: c.isFree ?? true,
    priceLabel: c.priceLabel || '',
    enrollmentFeeReais: (feeCents / 100).toFixed(2).replace('.', ','),
    minPassingGrade: c.minPassingGrade ?? 7,
    examWeight: c.examWeight ?? 60,
    assignmentWeight: c.assignmentWeight ?? 40,
    professorId: c.professorId || '',
    issuerType: c.issuerType,
    partnerInstitution: c.partnerInstitution || '',
    status: getCourseEffectiveStatus(c),
    order: c.order ?? 10,
  };
}

export function CourseManagerPanel({
  courses,
  users,
  enrollments,
  certificates,
  onReloadAll,
}: CourseManagerPanelProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'todos' | CourseStatus>('todos');
  const [categoryFilter, setCategoryFilter] = useState<'todos' | CourseCategory>('todos');

  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Create / Edit Course form state
  const [formOpen, setFormOpen] = useState(false);
  const [editingCourseId, setEditingCourseId] = useState<string | null>(null);
  const [form, setForm] = useState<CourseFormState>(EMPTY_FORM);

  // Safe inline delete confirmation
  const [confirmDeleteCourseId, setConfirmDeleteCourseId] = useState<string | null>(null);

  // Selected course structure workspace
  const [structureCourseId, setStructureCourseId] = useState<string | null>(null);
  const [structureTab, setStructureTab] = useState<StructureTab>('modulos');
  const [modules, setModules] = useState<CourseModule[]>([]);
  const [loadingModules, setLoadingModules] = useState(false);

  // Module create/edit form
  const [editingModuleId, setEditingModuleId] = useState<string | null>(null);
  const [mOrder, setMOrder] = useState(1);
  const [mTitle, setMTitle] = useState('');
  const [mHours, setMHours] = useState(20);
  const [mReleaseDate, setMReleaseDate] = useState('');
  const [mDesc, setMDesc] = useState('');
  const [mReading, setMReading] = useState('');

  const professorCandidates = users.filter((u) => u.role === 'professor' || u.role === 'admin');
  const structureCourse = courses.find((c) => c.id === structureCourseId) || null;

  async function loadModulesForCourse(courseId: string) {
    setLoadingModules(true);
    try {
      const mods = await fetchCourseModules(courseId);
      setModules(mods);
      if (!editingModuleId) {
        setMOrder(mods.length + 1);
      }
    } catch {
      setModules([]);
      setFeedback({ type: 'err', text: 'Não foi possível carregar os módulos deste curso.' });
    } finally {
      setLoadingModules(false);
    }
  }

  useEffect(() => {
    if (structureCourseId) {
      loadModulesForCourse(structureCourseId);
    } else {
      setModules([]);
    }
  }, [structureCourseId]);

  function openNewCourseForm() {
    setEditingCourseId(null);
    setForm({ ...EMPTY_FORM, order: courses.length + 1 });
    setFormOpen(true);
    setFeedback(null);
  }

  function openEditCourseForm(course: Course) {
    setEditingCourseId(course.id);
    setForm(courseToForm(course));
    setFormOpen(true);
    setFeedback(null);
  }

  function resetModuleForm(nextOrder = modules.length + 1) {
    setEditingModuleId(null);
    setMOrder(nextOrder);
    setMTitle('');
    setMHours(20);
    setMReleaseDate('');
    setMDesc('');
    setMReading('');
  }

  function startEditModule(mod: CourseModule) {
    setEditingModuleId(mod.id);
    setMOrder(mod.order);
    setMTitle(mod.title);
    setMHours(mod.workloadHours);
    setMReleaseDate(mod.releaseDate || '');
    setMDesc(mod.description || '');
    setMReading(mod.requiredReading || '');
  }

  async function handleSubmitCourse(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);

    if (form.title.trim().length < 3) {
      setFeedback({ type: 'err', text: 'O nome do curso deve ter pelo menos 3 caracteres.' });
      return;
    }
    if (form.summary.trim().length < 10) {
      setFeedback({ type: 'err', text: 'A descrição do curso deve ter pelo menos 10 caracteres.' });
      return;
    }
    if (form.coverImageUrl.trim() && !isSafeAssetUrl(form.coverImageUrl)) {
      setFeedback({
        type: 'err',
        text: 'Informe uma URL de capa válida iniciando com https://, http:// ou selecione uma capa oficial.',
      });
      return;
    }
    const parsedFeeCents = form.isFree ? 0 : parseBRLToCents(form.enrollmentFeeReais);
    if (!form.isFree && (parsedFeeCents === null || parsedFeeCents <= 0)) {
      setFeedback({
        type: 'err',
        text: 'Informe uma taxa de inscrição válida em reais (padrão: 50,00).',
      });
      return;
    }
    if (form.issuerType === 'parceiro' && !form.partnerInstitution.trim()) {
      setFeedback({
        type: 'err',
        text: 'Informe o nome da instituição parceira para emissão de certificado.',
      });
      return;
    }

    const totalWeight = Number(form.examWeight) + Number(form.assignmentWeight);
    if (totalWeight !== 100) {
      setFeedback({
        type: 'err',
        text: `Os critérios de aprovação precisam somar 100% (atual: ${totalWeight}%).`,
      });
      return;
    }
    if (form.minPassingGrade < 0 || form.minPassingGrade > 10) {
      setFeedback({ type: 'err', text: 'A nota mínima deve estar entre 0 e 10.' });
      return;
    }

    const prof = professorCandidates.find((p) => p.uid === form.professorId);

    setBusy(true);
    try {
      const payload = {
        title: form.title,
        category: form.category,
        summary: form.summary,
        coverImageUrl: form.coverImageUrl.trim(),
        durationMonths: Number(form.durationMonths),
        workloadHours: Number(form.workloadHours),
        modality: form.modality,
        isFree: form.isFree,
        enrollmentFeeCents: form.isFree ? 0 : (parsedFeeCents ?? DEFAULT_ENROLLMENT_FEE_CENTS),
        priceLabel: form.isFree
          ? ''
          : form.priceLabel.trim() || formatBRLFromCents(parsedFeeCents ?? DEFAULT_ENROLLMENT_FEE_CENTS),
        minPassingGrade: Number(form.minPassingGrade),
        examWeight: Number(form.examWeight),
        assignmentWeight: Number(form.assignmentWeight),
        professorId: form.professorId,
        professorName: prof?.displayName || '',
        issuerType: form.issuerType,
        partnerInstitution: form.issuerType === 'parceiro' ? form.partnerInstitution.trim() : '',
        status: form.status,
        published: form.status === 'publicado',
        order: Number(form.order),
      };

      if (editingCourseId) {
        await updateCourse(editingCourseId, payload);
        setFeedback({ type: 'ok', text: `Curso "${form.title.trim()}" atualizado no Firestore.` });
      } else {
        const newId = await createCourse(payload);
        setFeedback({
          type: 'ok',
          text: `Curso "${form.title.trim()}" criado como ${COURSE_STATUS_LABELS[form.status].toLowerCase()}.`,
        });
        setStructureCourseId(newId);
        setStructureTab('modulos');
      }
      setFormOpen(false);
      setEditingCourseId(null);
      await onReloadAll();
    } catch {
      setFeedback({
        type: 'err',
        text: 'Erro ao salvar curso no Firestore. Verifique se você está autenticado como administrador.',
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleStatusChange(course: Course, status: CourseStatus) {
    setBusy(true);
    setFeedback(null);
    try {
      await setCourseStatus(course.id, status);
      setFeedback({
        type: 'ok',
        text: `Status de "${course.title}" alterado para ${COURSE_STATUS_LABELS[status]}.`,
      });
      await onReloadAll();
    } catch {
      setFeedback({ type: 'err', text: 'Não foi possível alterar o status do curso.' });
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteCourse(course: Course) {
    setBusy(true);
    setFeedback(null);
    try {
      const result = await deleteCourse(course.id);
      setConfirmDeleteCourseId(null);
      if (result.action === 'deleted' && structureCourseId === course.id) {
        setStructureCourseId(null);
      }
      setFeedback({
        type: 'ok',
        text:
          result.action === 'archived'
            ? `Curso "${course.title}" arquivado com segurança. ${result.reason}`
            : `Curso "${course.title}" e seus conteúdos dependentes foram excluídos. ${result.reason}`,
      });
      await onReloadAll();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error && err.message ? err.message : 'Erro ao excluir curso. Verifique suas permissões.',
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveModule(e: React.FormEvent) {
    e.preventDefault();
    if (!structureCourseId) return;
    if (mTitle.trim().length < 3) {
      setFeedback({ type: 'err', text: 'O título do módulo precisa ter ao menos 3 caracteres.' });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      if (editingModuleId) {
        await updateModule(editingModuleId, {
          order: Number(mOrder),
          title: mTitle,
          description: mDesc,
          workloadHours: Number(mHours),
          requiredReading: mReading,
          releaseDate: mReleaseDate,
        });
        setFeedback({ type: 'ok', text: `Módulo "${mTitle.trim()}" atualizado.` });
      } else {
        await createModule({
          courseId: structureCourseId,
          order: Number(mOrder),
          title: mTitle,
          description: mDesc,
          workloadHours: Number(mHours),
          requiredReading: mReading,
          releaseDate: mReleaseDate,
        });
        setFeedback({ type: 'ok', text: `Módulo "${mTitle.trim()}" adicionado ao curso.` });
      }
      const nextOrd = editingModuleId ? modules.length + 1 : modules.length + 2;
      resetModuleForm(nextOrd);
      await loadModulesForCourse(structureCourseId);
    } catch {
      setFeedback({ type: 'err', text: 'Não foi possível salvar o módulo.' });
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteModule(mod: CourseModule) {
    if (!structureCourseId) return;
    setBusy(true);
    setFeedback(null);
    try {
      await deleteModule(mod.id, structureCourseId);
      if (editingModuleId === mod.id) {
        resetModuleForm(Math.max(1, modules.length));
      }
      setFeedback({ type: 'ok', text: `Módulo "${mod.title}" e seus itens dependentes foram removidos.` });
      await loadModulesForCourse(structureCourseId);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error && err.message ? err.message : 'Não foi possível excluir o módulo.',
      });
    } finally {
      setBusy(false);
    }
  }

  const filteredCourses = courses.filter((c) => {
    const q = search.trim().toLowerCase();
    const effStatus = getCourseEffectiveStatus(c);
    const matchQ =
      !q ||
      c.title.toLowerCase().includes(q) ||
      c.summary.toLowerCase().includes(q) ||
      (c.professorName || '').toLowerCase().includes(q);
    const matchStatus = statusFilter === 'todos' || effStatus === statusFilter;
    const matchCat = categoryFilter === 'todos' || c.category === categoryFilter;
    return matchQ && matchStatus && matchCat;
  });

  const publishedCount = courses.filter((c) => getCourseEffectiveStatus(c) === 'publicado').length;
  const draftCount = courses.filter((c) => getCourseEffectiveStatus(c) === 'rascunho').length;
  const archivedCount = courses.filter((c) => getCourseEffectiveStatus(c) === 'arquivado').length;

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          className={`p-4 border text-sm ${
            feedback.type === 'ok'
              ? 'bg-white border-gold-500 text-navy-900'
              : 'bg-white border-red-700/40 text-red-900'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Cabeçalho e Filtros */}
      <div className="bg-white border border-line p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-semibold text-navy-900">Gerenciar Cursos</h2>
            <p className="text-xs text-ink-muted mt-0.5 tabular-nums">
              {courses.length} curso(s) · {publishedCount} publicado(s) · {draftCount} rascunho(s) ·{' '}
              {archivedCount} arquivado(s)
            </p>
          </div>
          <button
            type="button"
            onClick={openNewCourseForm}
            className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 bg-navy-900 text-white text-sm font-medium hover:bg-navy-800 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Novo curso
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 pt-2 border-t border-line">
          <div className="relative md:col-span-2">
            <Search className="w-4 h-4 text-ink-subtle absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por nome, descrição ou professor..."
              className="w-full pl-9 pr-3 py-2 border border-line-strong text-sm focus:outline-none focus:border-navy-900"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'todos' | CourseStatus)}
            className="px-3 py-2 border border-line-strong text-sm bg-white"
          >
            <option value="todos">Todos os status</option>
            <option value="publicado">Publicados</option>
            <option value="rascunho">Rascunhos</option>
            <option value="arquivado">Arquivados</option>
          </select>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'todos' | CourseCategory)}
            className="px-3 py-2 border border-line-strong text-sm bg-white"
          >
            <option value="todos">Todas as categorias</option>
            {(Object.entries(COURSE_CATEGORY_LABELS) as [CourseCategory, string][]).map(
              ([val, label]) => (
                <option key={val} value={val}>
                  {label}
                </option>
              )
            )}
          </select>
        </div>
      </div>

      {/* Formulário de Criação / Edição de Curso */}
      {formOpen && (
        <form onSubmit={handleSubmitCourse} className="bg-white border border-navy-900 p-6 space-y-5">
          <div className="flex items-start justify-between gap-4 border-b border-line pb-3">
            <div>
              <h3 className="font-display text-xl font-semibold text-navy-900">
                {editingCourseId ? 'Editar curso' : 'Cadastrar novo curso'}
              </h3>
              <p className="text-xs text-ink-muted mt-0.5">
                As alterações são salvas diretamente no Firestore e refletem na página pública
                quando o status for "Publicado".
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setFormOpen(false);
                setEditingCourseId(null);
              }}
              className="text-ink-subtle hover:text-navy-900 cursor-pointer"
              aria-label="Fechar formulário"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-navy-900 mb-1">Nome do curso *</label>
              <input
                type="text"
                required
                minLength={3}
                maxLength={160}
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="Ex.: Panorama do Novo Testamento"
                className="w-full px-3 py-2 border border-line-strong text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-navy-900 mb-1">Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as CourseStatus })}
                className="w-full px-3 py-2 border border-line-strong text-sm bg-white"
              >
                <option value="rascunho">Rascunho (oculto)</option>
                <option value="publicado">Publicado (público)</option>
                <option value="arquivado">Arquivado (oculto)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-navy-900 mb-1">
              Descrição / ementa *
            </label>
            <textarea
              rows={3}
              required
              minLength={10}
              maxLength={1500}
              value={form.summary}
              onChange={(e) => setForm({ ...form, summary: e.target.value })}
              placeholder="Apresente os objetivos, público-alvo e conteúdo programático do curso."
              className="w-full px-3 py-2 border border-line-strong text-sm"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold text-navy-900 mb-1">Categoria</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value as CourseCategory })}
                className="w-full px-3 py-2 border border-line-strong text-sm bg-white"
              >
                {(Object.entries(COURSE_CATEGORY_LABELS) as [CourseCategory, string][]).map(
                  ([val, label]) => (
                    <option key={val} value={val}>
                      {label}
                    </option>
                  )
                )}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-navy-900 mb-1">Modalidade</label>
              <select
                value={form.modality}
                onChange={(e) => setForm({ ...form, modality: e.target.value as CourseModality })}
                className="w-full px-3 py-2 border border-line-strong text-sm bg-white"
              >
                <option value="online">Online</option>
                <option value="presencial">Presencial</option>
                <option value="hibrido">Híbrido</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-navy-900 mb-1">
                Duração (meses)
              </label>
              <input
                type="number"
                min={1}
                max={48}
                value={form.durationMonths}
                onChange={(e) => setForm({ ...form, durationMonths: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-line-strong text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-navy-900 mb-1">
                Carga horária (h)
              </label>
              <input
                type="number"
                min={1}
                max={2000}
                value={form.workloadHours}
                onChange={(e) => setForm({ ...form, workloadHours: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-line-strong text-sm tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
            <div>
              <label className="block text-xs font-semibold text-navy-900 mb-1">Taxa de inscrição</label>
              <select
                value={form.isFree ? 'gratuito' : 'pago'}
                onChange={(e) => {
                  const nextFree = e.target.value === 'gratuito';
                  setForm({
                    ...form,
                    isFree: nextFree,
                    enrollmentFeeReais: nextFree ? '50,00' : form.enrollmentFeeReais || '50,00',
                    priceLabel: nextFree ? '' : form.priceLabel,
                  });
                }}
                className="w-full px-3 py-2 border border-line-strong text-sm bg-white"
              >
                <option value="gratuito">Gratuito / Isento</option>
                <option value="pago">Com taxa (padrão R$ 50,00)</option>
              </select>
            </div>
            {!form.isFree && (
              <div>
                <label className="block text-xs font-semibold text-navy-900 mb-1">
                  Valor da taxa (R$) *
                </label>
                <input
                  type="text"
                  maxLength={20}
                  value={form.enrollmentFeeReais}
                  onChange={(e) => setForm({ ...form, enrollmentFeeReais: e.target.value })}
                  placeholder="50,00"
                  className="w-full px-3 py-2 border border-line-strong text-sm tabular-nums"
                />
              </div>
            )}
            <div>
              <label className="block text-xs font-semibold text-navy-900 mb-1">
                Professor responsável
              </label>
              <select
                value={form.professorId}
                onChange={(e) => setForm({ ...form, professorId: e.target.value })}
                className="w-full px-3 py-2 border border-line-strong text-sm bg-white"
              >
                <option value="">Não atribuído</option>
                {professorCandidates.map((p) => (
                  <option key={p.uid} value={p.uid}>
                    {p.displayName} ({p.role})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-navy-900 mb-1">Ordem na lista</label>
              <input
                type="number"
                min={0}
                max={999}
                value={form.order}
                onChange={(e) => setForm({ ...form, order: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-line-strong text-sm tabular-nums"
              />
            </div>
          </div>

          {/* Imagem / Capa */}
          <div className="bg-canvas/70 border border-line p-4 space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
              <div className="md:col-span-2 space-y-2">
                <label className="block text-xs font-semibold text-navy-900">
                  Imagem ou capa do curso (URL HTTPS ou capa oficial abaixo)
                </label>
                <input
                  type="text"
                  maxLength={600}
                  value={form.coverImageUrl}
                  onChange={(e) => setForm({ ...form, coverImageUrl: e.target.value })}
                  placeholder="https://... ou clique em uma capa oficial"
                  className="w-full px-3 py-2 border border-line-strong text-sm bg-white"
                />
                <div className="flex flex-wrap gap-1.5">
                  {OFFICIAL_COVER_PRESETS.map((preset) => (
                    <button
                      key={preset.url}
                      type="button"
                      onClick={() => setForm({ ...form, coverImageUrl: preset.url })}
                      className={`px-2.5 py-1 text-xs border cursor-pointer ${
                        form.coverImageUrl === preset.url
                          ? 'bg-navy-900 text-white border-navy-900'
                          : 'bg-white text-ink-muted border-line hover:text-navy-900'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                  {form.coverImageUrl && (
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, coverImageUrl: '' })}
                      className="px-2.5 py-1 text-xs border border-line bg-white text-red-700 cursor-pointer"
                    >
                      Limpar
                    </button>
                  )}
                </div>
              </div>
              <div className="h-24 border border-line bg-white overflow-hidden flex items-center justify-center">
                {form.coverImageUrl && isSafeAssetUrl(form.coverImageUrl) ? (
                  <img
                    src={form.coverImageUrl}
                    alt="Pré-visualização da capa"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-xs text-ink-subtle">Sem capa selecionada</span>
                )}
              </div>
            </div>
          </div>

          {/* Certificação & Critérios de Aprovação */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-canvas/70 border border-line p-4 space-y-3">
              <p className="text-xs font-semibold text-navy-900">Certificação</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <select
                  value={form.issuerType}
                  onChange={(e) => setForm({ ...form, issuerType: e.target.value as IssuerType })}
                  className="px-3 py-2 border border-line-strong text-sm bg-white"
                >
                  <option value="proprio">Próprio (Instituto)</option>
                  <option value="parceiro">Instituição parceira</option>
                </select>
                {form.issuerType === 'parceiro' && (
                  <input
                    type="text"
                    maxLength={160}
                    value={form.partnerInstitution}
                    onChange={(e) => setForm({ ...form, partnerInstitution: e.target.value })}
                    placeholder="Nome da instituição parceira *"
                    className="px-3 py-2 border border-line-strong text-sm bg-white"
                  />
                )}
              </div>
            </div>

            <div className="bg-canvas/70 border border-line p-4 space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-navy-900">Critérios de aprovação</p>
                <span
                  className={`text-xs font-mono tabular-nums ${
                    Number(form.examWeight) + Number(form.assignmentWeight) === 100
                      ? 'text-emerald-700'
                      : 'text-red-700 font-semibold'
                  }`}
                >
                  Soma: {Number(form.examWeight) + Number(form.assignmentWeight)}%
                </span>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs text-ink-subtle mb-1">Nota mínima</label>
                  <input
                    type="number"
                    step="0.5"
                    min={0}
                    max={10}
                    value={form.minPassingGrade}
                    onChange={(e) =>
                      setForm({ ...form, minPassingGrade: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 border border-line-strong text-sm bg-white tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs text-ink-subtle mb-1">Prova (%)</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={form.examWeight}
                    onChange={(e) => {
                      const nextExam = Math.max(0, Math.min(100, Number(e.target.value)));
                      setForm({
                        ...form,
                        examWeight: nextExam,
                        assignmentWeight: Math.max(0, 100 - nextExam),
                      });
                    }}
                    className="w-full px-3 py-2 border border-line-strong text-sm bg-white tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs text-ink-subtle mb-1">Trabalho (%)</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={form.assignmentWeight}
                    onChange={(e) => setForm({ ...form, assignmentWeight: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-line-strong text-sm bg-white tabular-nums"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-line">
            <button
              type="submit"
              disabled={busy}
              className="px-6 py-2.5 bg-navy-900 text-white text-sm font-medium hover:bg-navy-800 disabled:opacity-50 cursor-pointer"
            >
              {busy ? 'Salvando...' : editingCourseId ? 'Salvar alterações' : 'Criar curso'}
            </button>
            <button
              type="button"
              onClick={() => {
                setFormOpen(false);
                setEditingCourseId(null);
              }}
              className="px-5 py-2.5 border border-line-strong text-sm text-ink-muted hover:text-navy-900 cursor-pointer"
            >
              Cancelar
            </button>
          </div>
        </form>
      )}

      {/* Lista de Cursos */}
      <div className="space-y-3">
        {filteredCourses.length === 0 ? (
          <div className="bg-white border border-line p-8 text-center text-sm text-ink-muted">
            {courses.length === 0
              ? 'Nenhum curso cadastrado ainda. Clique em "Novo curso" ou publique o catálogo oficial na aba Visão geral.'
              : 'Nenhum curso encontrado com os filtros aplicados.'}
          </div>
        ) : (
          filteredCourses.map((course) => {
            const effStatus = getCourseEffectiveStatus(course);
            const courseEnrollmentsCount = enrollments.filter((e) => e.courseId === course.id).length;
            const courseCertsCount = certificates.filter((ct) => ct.courseId === course.id).length;
            const isSelectedStructure = structureCourseId === course.id;
            const isConfirmingDelete = confirmDeleteCourseId === course.id;

            return (
              <article
                key={course.id}
                className={`bg-white border transition-colors ${
                  isSelectedStructure ? 'border-navy-900' : 'border-line'
                }`}
              >
                <div className="p-5 flex flex-col lg:flex-row gap-5">
                  {course.coverImageUrl && isSafeAssetUrl(course.coverImageUrl) && (
                    <div className="w-full lg:w-44 h-28 bg-canvas border border-line overflow-hidden shrink-0">
                      <img
                        src={course.coverImageUrl}
                        alt={course.title}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  )}

                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                      <span
                        className={`font-semibold ${
                          effStatus === 'publicado'
                            ? 'text-emerald-700'
                            : effStatus === 'arquivado'
                              ? 'text-ink-subtle'
                              : 'text-amber-800'
                        }`}
                      >
                        {COURSE_STATUS_LABELS[effStatus]}
                      </span>
                      <span className="text-ink-subtle">·</span>
                      <span className="text-gold-700 font-medium">
                        {COURSE_CATEGORY_LABELS[course.category] || course.category}
                      </span>
                      <span className="text-ink-subtle">·</span>
                      <span className="text-ink-muted">
                        {COURSE_MODALITY_LABELS[course.modality || 'online']}
                      </span>
                      <span className="text-ink-subtle">·</span>
                      <span className="font-medium text-navy-900">
                        {course.isFree === false && course.priceLabel
                          ? course.priceLabel
                          : 'Gratuito'}
                      </span>
                    </div>

                    <h3 className="font-display text-xl font-semibold text-navy-900">
                      {course.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-ink-muted line-clamp-2">{course.summary}</p>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1 text-xs text-ink-subtle tabular-nums">
                      <span>
                        {course.durationMonths}m · {course.workloadHours}h
                      </span>
                      <span>
                        Critério: média ≥ {course.minPassingGrade.toFixed(1).replace('.', ',')} (Prova{' '}
                        {course.examWeight}% · Trab. {course.assignmentWeight}%)
                      </span>
                      <span>{courseEnrollmentsCount} matrícula(s)</span>
                      <span>{courseCertsCount} certificado(s)</span>
                      <label className="inline-flex items-center gap-1.5 text-navy-900">
                        <span>Prof.:</span>
                        <select
                          value={course.professorId || ''}
                          onChange={async (e) => {
                            const uid = e.target.value;
                            const selectedProf = professorCandidates.find((p) => p.uid === uid);
                            try {
                              await assignCourseProfessor(
                                course.id,
                                uid,
                                selectedProf?.displayName || ''
                              );
                              setFeedback({
                                type: 'ok',
                                text: `Professor responsável atualizado para "${course.title}".`,
                              });
                              await onReloadAll();
                            } catch {
                              setFeedback({
                                type: 'err',
                                text: 'Erro ao atribuir professor ao curso.',
                              });
                            }
                          }}
                          className="px-2 py-0.5 border border-line-strong text-xs bg-white max-w-44"
                        >
                          <option value="">Não atribuído</option>
                          {professorCandidates.map((p) => (
                            <option key={p.uid} value={p.uid}>
                              {p.displayName}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                  </div>

                  <div className="flex flex-wrap lg:flex-col items-stretch justify-start gap-2 shrink-0 lg:min-w-44">
                    <button
                      type="button"
                      onClick={() => {
                        setStructureCourseId(isSelectedStructure ? null : course.id);
                        setStructureTab('modulos');
                      }}
                      className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap ${
                        isSelectedStructure
                          ? 'bg-gold-500 text-navy-950'
                          : 'bg-navy-900 text-white hover:bg-navy-800'
                      }`}
                    >
                      <Layers className="w-3.5 h-3.5" />
                      {isSelectedStructure ? 'Fechar estrutura' : 'Módulos e conteúdo'}
                    </button>

                    <button
                      type="button"
                      onClick={() => openEditCourseForm(course)}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 border border-line-strong text-xs font-medium text-navy-900 hover:bg-canvas cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Editar curso
                    </button>

                    <div className="flex items-center gap-1.5">
                      {effStatus !== 'publicado' ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleStatusChange(course, 'publicado')}
                          className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 border border-emerald-700/40 text-xs font-medium text-emerald-800 hover:bg-emerald-50 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Publicar
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleStatusChange(course, 'rascunho')}
                          className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 border border-amber-700/40 text-xs font-medium text-amber-800 hover:bg-amber-50 cursor-pointer"
                        >
                          <EyeOff className="w-3.5 h-3.5" />
                          Rascunho
                        </button>
                      )}
                      {effStatus !== 'arquivado' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleStatusChange(course, 'arquivado')}
                          className="px-2 py-1.5 border border-line text-xs text-ink-muted hover:text-navy-900 cursor-pointer"
                          title="Arquivar curso"
                          aria-label={`Arquivar ${course.title}`}
                        >
                          <Archive className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setConfirmDeleteCourseId(course.id)}
                        className="px-2 py-1.5 border border-line text-xs text-red-700 hover:bg-red-50 cursor-pointer"
                        title="Excluir curso"
                        aria-label={`Excluir ${course.title}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>

                {isConfirmingDelete && (
                  <div className="px-5 py-3 bg-red-50 border-t border-red-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-red-900">
                    <p>
                      Confirma a exclusão de <strong>{course.title}</strong>?
                      {courseEnrollmentsCount > 0 || courseCertsCount > 0
                        ? ` Atenção: há ${courseEnrollmentsCount} matrícula(s) e ${courseCertsCount} certificado(s) vinculados — considere arquivar em vez de excluir.`
                        : ' Esta ação remove o curso do catálogo.'}
                    </p>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleDeleteCourse(course)}
                        className="px-3 py-1.5 bg-red-800 text-white font-semibold cursor-pointer"
                      >
                        Confirmar exclusão
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteCourseId(null)}
                        className="px-3 py-1.5 bg-white border border-line-strong text-navy-900 cursor-pointer"
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                )}

                {/* Workspace Integrado de Módulos, Aulas, Materiais, Provas e Trabalhos */}
                {isSelectedStructure && structureCourse && (
                  <div className="border-t border-navy-900/20 bg-canvas/50 p-5 space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <p className="text-xs font-semibold text-navy-900">
                        Estrutura acadêmica de: <span className="text-gold-700">{structureCourse.title}</span>
                      </p>
                      <div className="flex flex-wrap gap-1 border border-line bg-white p-1">
                        {[
                          { id: 'modulos' as StructureTab, label: `Módulos (${modules.length})`, icon: Layers },
                          { id: 'conteudo' as StructureTab, label: 'Aulas, materiais e trabalhos', icon: Video },
                          { id: 'provas' as StructureTab, label: 'Provas e questões', icon: ClipboardCheck },
                        ].map((st) => {
                          const Icon = st.icon;
                          return (
                            <button
                              key={st.id}
                              type="button"
                              onClick={() => setStructureTab(st.id)}
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium cursor-pointer ${
                                structureTab === st.id
                                  ? 'bg-navy-900 text-white'
                                  : 'text-ink-muted hover:text-navy-900'
                              }`}
                            >
                              <Icon className="w-3.5 h-3.5" />
                              {st.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {structureTab === 'modulos' && (
                      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                        <form
                          onSubmit={handleSaveModule}
                          className="lg:col-span-5 bg-white border border-line p-5 space-y-3 h-fit"
                        >
                          <div className="flex items-center justify-between">
                            <h4 className="font-display text-base font-semibold text-navy-900">
                              {editingModuleId ? 'Editar módulo' : 'Adicionar módulo'}
                            </h4>
                            {editingModuleId && (
                              <button
                                type="button"
                                onClick={() => resetModuleForm()}
                                className="text-xs text-ink-subtle hover:text-navy-900 cursor-pointer"
                              >
                                Cancelar edição
                              </button>
                            )}
                          </div>
                          <div className="grid grid-cols-3 gap-2">
                            <div>
                              <label className="block text-xs text-ink-subtle mb-1">Ordem</label>
                              <input
                                type="number"
                                min={1}
                                max={100}
                                value={mOrder}
                                onChange={(e) => setMOrder(Number(e.target.value))}
                                className="w-full px-2.5 py-2 border border-line-strong text-sm tabular-nums"
                              />
                            </div>
                            <div>
                              <label className="block text-xs text-ink-subtle mb-1">Horas</label>
                              <input
                                type="number"
                                min={1}
                                max={500}
                                value={mHours}
                                onChange={(e) => setMHours(Number(e.target.value))}
                                className="w-full px-2.5 py-2 border border-line-strong text-sm tabular-nums"
                              />
                            </div>
                            <div>
                              <label className="block text-xs text-ink-subtle mb-1">Liberação</label>
                              <input
                                type="date"
                                value={mReleaseDate}
                                onChange={(e) => setMReleaseDate(e.target.value)}
                                className="w-full px-1.5 py-2 border border-line-strong text-xs"
                              />
                            </div>
                          </div>
                          <input
                            type="text"
                            required
                            minLength={3}
                            maxLength={160}
                            value={mTitle}
                            onChange={(e) => setMTitle(e.target.value)}
                            placeholder="Título do módulo *"
                            className="w-full px-3 py-2 border border-line-strong text-sm"
                          />
                          <textarea
                            rows={2}
                            maxLength={500}
                            value={mDesc}
                            onChange={(e) => setMDesc(e.target.value)}
                            placeholder="Descrição / ementa do módulo"
                            className="w-full px-3 py-2 border border-line-strong text-sm"
                          />
                          <input
                            type="text"
                            maxLength={600}
                            value={mReading}
                            onChange={(e) => setMReading(e.target.value)}
                            placeholder="Leitura obrigatória (opcional)"
                            className="w-full px-3 py-2 border border-line-strong text-sm"
                          />
                          <button
                            type="submit"
                            disabled={busy}
                            className="w-full py-2 bg-navy-900 text-white text-sm font-medium hover:bg-navy-800 disabled:opacity-50 cursor-pointer"
                          >
                            {editingModuleId ? 'Salvar módulo' : 'Adicionar módulo'}
                          </button>
                        </form>

                        <div className="lg:col-span-7 bg-white border border-line divide-y divide-line">
                          {loadingModules ? (
                            <p className="p-6 text-sm text-ink-muted">Carregando módulos...</p>
                          ) : modules.length === 0 ? (
                            <div className="p-6 text-sm text-ink-muted flex items-center gap-2">
                              <BookOpen className="w-4 h-4 text-gold-700 shrink-0" />
                              Nenhum módulo criado neste curso ainda. Adicione o primeiro ao lado.
                            </div>
                          ) : (
                            modules.map((mod) => (
                              <div key={mod.id} className="p-4 flex items-start justify-between gap-3">
                                <div className="space-y-1 min-w-0">
                                  <p className="text-sm font-semibold text-navy-900">
                                    <span className="font-mono text-gold-700 mr-2 tabular-nums">
                                      Módulo {mod.order}:
                                    </span>
                                    {mod.title}
                                  </p>
                                  {mod.description && (
                                    <p className="text-xs text-ink-muted">{mod.description}</p>
                                  )}
                                  <p className="text-xs text-ink-subtle tabular-nums">
                                    {mod.workloadHours}h
                                    {mod.releaseDate ? ` · Libera em ${mod.releaseDate}` : ''}
                                    {mod.requiredReading ? ` · Leitura: ${mod.requiredReading}` : ''}
                                  </p>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => startEditModule(mod)}
                                    className="text-xs text-navy-900 hover:text-gold-700 cursor-pointer"
                                    aria-label={`Editar módulo ${mod.title}`}
                                  >
                                    <Edit3 className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteModule(mod)}
                                    className="text-xs text-red-700 hover:text-red-900 cursor-pointer"
                                    aria-label={`Excluir módulo ${mod.title}`}
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    )}

                    {structureTab === 'conteudo' && (
                      <CourseContentEditor courses={[structureCourse]} />
                    )}

                    {structureTab === 'provas' && (
                      <ExamEditorAndGrader courses={[structureCourse]} />
                    )}
                  </div>
                )}
              </article>
            );
          })
        )}
      </div>
    </div>
  );
}
