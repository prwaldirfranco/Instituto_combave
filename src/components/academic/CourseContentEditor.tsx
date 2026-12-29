import React, { useEffect, useRef, useState } from 'react';
import { Edit3, BookOpen, FileText, Trash2, Upload, Video } from 'lucide-react';
import {
  createAssignment,
  createLesson,
  createMaterial,
  deleteAssignment,
  deleteLesson,
  deleteMaterial,
  fetchCourseAssignments,
  fetchCourseLessons,
  fetchCourseMaterials,
  updateLesson,
} from '../../lib/academicService';
import { extractFriendlyFirestoreMessage } from '../../lib/courseBundleLoader';
import { fetchCourseModules, updateModuleReleaseDate } from '../../lib/firestoreService';
import {
  STORAGE_SPARK_ALTERNATIVE_NOTE,
  mapStorageError,
  uploadCourseMaterialFile,
} from '../../lib/storageService';
import {
  Assignment,
  Course,
  CourseModule,
  Lesson,
  MATERIAL_TITLE_MIN_LENGTH,
  MATERIAL_TYPE_LABELS,
  MATERIAL_URL_MAX_LENGTH,
  Material,
  MaterialType,
  extractYouTubeEmbedUrl,
  isSafeHttpsUrl,
  validateMaterialInput,
} from '../../types/academic';

interface Props {
  courses: Course[];
}

export function CourseContentEditor({ courses }: Props) {
  const [selectedCourseId, setSelectedCourseId] = useState(courses[0]?.id || '');
  const [modules, setModules] = useState<CourseModule[]>([]);
  const [selectedModuleId, setSelectedModuleId] = useState('');
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [materials, setMaterials] = useState<Material[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Module release date state
  const [modReleaseDate, setModReleaseDate] = useState('');

  // Lesson form
  const [editingLessonId, setEditingLessonId] = useState<string | null>(null);
  const [lOrder, setLOrder] = useState(1);
  const [lDiscipline, setLDiscipline] = useState('');
  const [lTitle, setLTitle] = useState('');
  const [lDuration, setLDuration] = useState(30);
  const [lVideoUrl, setLVideoUrl] = useState('');
  const [lReleaseDate, setLReleaseDate] = useState('');
  const [lSummary, setLSummary] = useState('');
  const [lContentText, setLContentText] = useState('');

  // Material form
  const [matTitle, setMatTitle] = useState('');
  const [matType, setMatType] = useState<MaterialType>('apostila_pdf');
  const [matUrl, setMatUrl] = useState('');
  const [matFile, setMatFile] = useState<File | null>(null);
  const [matDesc, setMatDesc] = useState('');

  // Assignment form
  const [asgTitle, setAsgTitle] = useState('');
  const [asgDueDate, setAsgDueDate] = useState('');
  const [asgInstructions, setAsgInstructions] = useState('');

  const loadSeqRef = useRef(0);
  const [loadingContent, setLoadingContent] = useState(false);

  useEffect(() => {
    if (!selectedCourseId && courses.length > 0) {
      setSelectedCourseId(courses[0].id);
    }
  }, [courses, selectedCourseId]);

  async function loadCourseContent(courseId: string, preferredModuleId?: string) {
    const reqId = ++loadSeqRef.current;
    if (!courseId) {
      setModules([]);
      setLessons([]);
      setMaterials([]);
      setAssignments([]);
      setSelectedModuleId('');
      setModReleaseDate('');
      setLoadingContent(false);
      return;
    }

    setLoadingContent(true);
    try {
      const [mods, les, mats, asgs] = await Promise.all([
        fetchCourseModules(courseId),
        fetchCourseLessons(courseId),
        fetchCourseMaterials(courseId),
        fetchCourseAssignments(courseId),
      ]);
      if (reqId !== loadSeqRef.current) return;

      setModules(mods);
      setLessons(les);
      setMaterials(mats);
      setAssignments(asgs);
      if (mods.length > 0) {
        const keepMod =
          (preferredModuleId && mods.find((m) => m.id === preferredModuleId)) ||
          mods[0];
        setSelectedModuleId(keepMod.id);
        setModReleaseDate(keepMod.releaseDate || '');
      } else {
        setSelectedModuleId('');
        setModReleaseDate('');
      }
    } catch (err) {
      if (reqId !== loadSeqRef.current) return;
      setMsg({
        type: 'err',
        text: extractFriendlyFirestoreMessage(
          err,
          'Não foi possível carregar o conteúdo deste curso'
        ),
      });
    } finally {
      if (reqId === loadSeqRef.current) {
        setLoadingContent(false);
      }
    }
  }

  function handleCourseChange(nextCourseId: string) {
    // Limpa imediatamente o estado do curso/módulo anterior para evitar race condition na gravação
    setSelectedCourseId(nextCourseId);
    setSelectedModuleId('');
    setModReleaseDate('');
    setModules([]);
    setLessons([]);
    setMaterials([]);
    setAssignments([]);
    setEditingLessonId(null);
    setMsg(null);
  }

  useEffect(() => {
    loadCourseContent(selectedCourseId);
  }, [selectedCourseId]);

  const activeMod = modules.find((m) => m.id === selectedModuleId);

  useEffect(() => {
    setModReleaseDate(activeMod?.releaseDate || '');
    const modLessons = lessons.filter((l) => l.moduleId === selectedModuleId);
    setLOrder(modLessons.length + 1);
  }, [selectedModuleId, activeMod?.releaseDate, lessons.length]);

  const modLessons = lessons.filter((l) => l.moduleId === selectedModuleId);
  const modMaterials = materials.filter((m) => m.moduleId === selectedModuleId);
  const modAssignments = assignments.filter((a) => a.moduleId === selectedModuleId);
  const previewEmbed = extractYouTubeEmbedUrl(lVideoUrl);

  async function handleSaveModRelease() {
    if (!selectedModuleId) return;
    setBusy(true);
    setMsg(null);
    try {
      await updateModuleReleaseDate(selectedModuleId, modReleaseDate);
      setMsg({ type: 'ok', text: 'Data de liberação do módulo atualizada.' });
      await loadCourseContent(selectedCourseId, selectedModuleId);
    } catch {
      setMsg({ type: 'err', text: 'Erro ao atualizar data de liberação.' });
    } finally {
      setBusy(false);
    }
  }

  const activeCourse = courses.find((c) => c.id === selectedCourseId);
  const assignmentWeight = activeCourse?.assignmentWeight ?? 40;

  function resetLessonForm() {
    setEditingLessonId(null);
    setLDiscipline('');
    setLTitle('');
    setLVideoUrl('');
    setLSummary('');
    setLContentText('');
    setLReleaseDate('');
    setLOrder(modLessons.length + 1);
  }

  function startEditLesson(les: Lesson) {
    setEditingLessonId(les.id);
    setLOrder(les.order);
    setLDiscipline(les.discipline || '');
    setLTitle(les.title);
    setLDuration(les.durationMinutes);
    setLVideoUrl(les.videoUrl || '');
    setLReleaseDate(les.releaseDate || '');
    setLSummary(les.contentSummary || '');
    setLContentText(les.contentText || '');
  }

  async function handleAddLesson(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedCourseId || !selectedModuleId || lTitle.trim().length < 3) return;
    setBusy(true);
    setMsg(null);
    try {
      if (editingLessonId) {
        await updateLesson(editingLessonId, {
          order: Number(lOrder),
          discipline: lDiscipline,
          title: lTitle,
          durationMinutes: Number(lDuration),
          videoUrl: lVideoUrl,
          releaseDate: lReleaseDate,
          contentSummary: lSummary,
          contentText: lContentText,
        });
        setMsg({ type: 'ok', text: 'Aula atualizada com sucesso.' });
      } else {
        await createLesson({
          courseId: selectedCourseId,
          moduleId: selectedModuleId,
          order: Number(lOrder),
          discipline: lDiscipline,
          title: lTitle,
          durationMinutes: Number(lDuration),
          videoUrl: lVideoUrl,
          releaseDate: lReleaseDate,
          contentSummary: lSummary,
          contentText: lContentText,
        });
        setMsg({ type: 'ok', text: 'Aula cadastrada com sucesso.' });
      }
      resetLessonForm();
      await loadCourseContent(selectedCourseId, selectedModuleId);
    } catch {
      setMsg({ type: 'err', text: 'Erro ao salvar aula. Verifique suas permissões.' });
    } finally {
      setBusy(false);
    }
  }

  async function handleAddMaterial(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedCourseId || !selectedModuleId) {
      setMsg({ type: 'err', text: 'Selecione um curso e um módulo válido antes de anexar o material.' });
      return;
    }
    const targetModule = modules.find(
      (m) => m.id === selectedModuleId && m.courseId === selectedCourseId
    );
    if (!targetModule) {
      setMsg({
        type: 'err',
        text: 'O módulo selecionado não pertence ao curso atual. Aguarde o carregamento e selecione novamente.',
      });
      return;
    }

    const cleanTitle = matTitle.trim();
    if (cleanTitle.length < MATERIAL_TITLE_MIN_LENGTH) {
      setMsg({
        type: 'err',
        text: `O título do material deve ter pelo menos ${MATERIAL_TITLE_MIN_LENGTH} caracteres.`,
      });
      return;
    }

    if (!matFile) {
      const check = validateMaterialInput({
        title: matTitle,
        fileUrl: matUrl,
      });
      if (!check.valid) {
        setMsg({
          type: 'err',
          text: check.error || 'Informe um link HTTPS válido com até 600 caracteres.',
        });
        return;
      }
    }

    setBusy(true);
    setMsg(null);
    try {
      let finalUrl = matUrl.trim();
      let storagePath: string | undefined;
      if (matFile) {
        try {
          const uploaded = await uploadCourseMaterialFile({
            courseId: selectedCourseId,
            moduleId: targetModule.id,
            file: matFile,
          });
          finalUrl = uploaded.fileUrl;
          storagePath = uploaded.storagePath;
        } catch (storageErr) {
          setMsg({
            type: 'err',
            text:
              storageErr instanceof Error && storageErr.message.includes('Formato')
                ? storageErr.message
                : mapStorageError(storageErr),
          });
          setBusy(false);
          return;
        }
      }

      const finalCheck = validateMaterialInput({
        title: cleanTitle,
        fileUrl: finalUrl,
      });
      if (!finalCheck.valid) {
        setMsg({
          type: 'err',
          text: finalCheck.error || 'URL do material inválida ou acima do limite permitido.',
        });
        setBusy(false);
        return;
      }

      await createMaterial({
        courseId: selectedCourseId,
        moduleId: targetModule.id,
        title: finalCheck.cleanTitle,
        materialType: matType,
        fileUrl: finalCheck.cleanUrl,
        storagePath,
        description: matDesc,
      });
      setMatTitle('');
      setMatUrl('');
      setMatFile(null);
      setMatDesc('');
      setMsg({ type: 'ok', text: 'Material anexado ao módulo com sucesso.' });
      await loadCourseContent(selectedCourseId, targetModule.id);
    } catch (err) {
      const friendly =
        err instanceof Error && !err.message.trim().startsWith('{')
          ? err.message
          : extractFriendlyFirestoreMessage(err, 'Erro ao salvar material no Firestore');
      setMsg({ type: 'err', text: friendly });
    } finally {
      setBusy(false);
    }
  }

  async function handleAddAssignment(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedCourseId || !selectedModuleId || asgTitle.trim().length < 3) return;
    setBusy(true);
    setMsg(null);
    try {
      await createAssignment({
        courseId: selectedCourseId,
        moduleId: selectedModuleId,
        title: asgTitle,
        instructions: asgInstructions,
        weight: assignmentWeight,
        dueDate: asgDueDate,
      });
      setAsgTitle('');
      setAsgDueDate('');
      setAsgInstructions('');
      setMsg({
        type: 'ok',
        text: `Trabalho acadêmico criado para o módulo (peso ${assignmentWeight}%).`,
      });
      await loadCourseContent(selectedCourseId, selectedModuleId);
    } catch {
      setMsg({ type: 'err', text: 'Erro ao criar trabalho acadêmico.' });
    } finally {
      setBusy(false);
    }
  }

  if (courses.length === 0) {
    return (
      <div className="bg-white border border-line p-8 text-sm text-ink-muted">
        Nenhum curso disponível para edição no momento.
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

      {/* Seletor de Curso e Módulo */}
      <div className="bg-white border border-line p-6 grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
        <div>
          <label className="block text-xs font-semibold text-navy-900 mb-1">Curso / Disciplina</label>
          <select
            value={selectedCourseId}
            onChange={(e) => handleCourseChange(e.target.value)}
            className="w-full px-3 py-2 border border-line-strong text-sm bg-white"
          >
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold text-navy-900 mb-1">Módulo</label>
          <select
            value={selectedModuleId}
            onChange={(e) => setSelectedModuleId(e.target.value)}
            className="w-full px-3 py-2 border border-line-strong text-sm bg-white"
          >
            {modules.length === 0 && <option value="">Sem módulos cadastrados</option>}
            {modules.map((m) => (
              <option key={m.id} value={m.id}>
                Módulo {m.order}: {m.title}
              </option>
            ))}
          </select>
        </div>
        <div className="flex items-end gap-2">
          <div className="flex-1">
            <label className="block text-xs font-semibold text-navy-900 mb-1">
              Liberação do módulo
            </label>
            <input
              type="date"
              value={modReleaseDate}
              onChange={(e) => setModReleaseDate(e.target.value)}
              className="w-full px-3 py-2 border border-line-strong text-sm"
            />
          </div>
          <button
            type="button"
            disabled={busy || !selectedModuleId}
            onClick={handleSaveModRelease}
            className="px-4 py-2 bg-navy-900 text-white text-xs font-medium hover:bg-navy-800 disabled:opacity-50 cursor-pointer whitespace-nowrap h-[38px]"
          >
            Salvar data
          </button>
        </div>
      </div>

      {loadingContent && (
        <div className="bg-white border border-line p-4 text-xs text-ink-muted">
          Carregando módulos e materiais do curso selecionado...
        </div>
      )}

      {!loadingContent && selectedModuleId && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Aulas & Videoaulas YouTube */}
          <div className="bg-white border border-line p-6 space-y-5">
            <div className="flex items-center gap-2 border-b border-line pb-3">
              <Video className="w-4 h-4 text-gold-700" />
              <h3 className="font-display text-lg font-semibold text-navy-900">
                Aulas e videoaulas ({modLessons.length})
              </h3>
            </div>

            <form onSubmit={handleAddLesson} className="space-y-3">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-navy-900 mb-1">Ordem</label>
                  <input
                    type="number"
                    min={1}
                    max={200}
                    value={lOrder}
                    onChange={(e) => setLOrder(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-line-strong text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-navy-900 mb-1">Duração (min)</label>
                  <input
                    type="number"
                    min={1}
                    max={600}
                    value={lDuration}
                    onChange={(e) => setLDuration(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-line-strong text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-navy-900 mb-1">Liberação</label>
                  <input
                    type="date"
                    value={lReleaseDate}
                    onChange={(e) => setLReleaseDate(e.target.value)}
                    className="w-full px-3 py-2 border border-line-strong text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  maxLength={120}
                  value={lDiscipline}
                  onChange={(e) => setLDiscipline(e.target.value)}
                  placeholder="Disciplina (opcional, ex.: Hermenêutica)"
                  className="w-full px-3 py-2 border border-line-strong text-sm"
                />
                <input
                  type="text"
                  required
                  value={lTitle}
                  onChange={(e) => setLTitle(e.target.value)}
                  placeholder="Título da aula *"
                  className="w-full px-3 py-2 border border-line-strong text-sm"
                />
              </div>
              <input
                type="url"
                value={lVideoUrl}
                onChange={(e) => setLVideoUrl(e.target.value)}
                placeholder="Link do YouTube (ex.: https://www.youtube.com/watch?v=...)"
                className="w-full px-3 py-2 border border-line-strong text-sm"
              />
              {previewEmbed && (
                <div className="aspect-video bg-navy-950 border border-line overflow-hidden">
                  <iframe
                    src={previewEmbed}
                    title="Pré-visualização da aula"
                    className="w-full h-full"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                </div>
              )}
              <textarea
                rows={2}
                maxLength={1200}
                value={lSummary}
                onChange={(e) => setLSummary(e.target.value)}
                placeholder="Resumo da aula e referências bíblicas (opcional)"
                className="w-full px-3 py-2 border border-line-strong text-sm"
              />
              <textarea
                rows={3}
                maxLength={4000}
                value={lContentText}
                onChange={(e) => setLContentText(e.target.value)}
                placeholder="Texto da aula / roteiro de estudo (opcional, exibido ao aluno)"
                className="w-full px-3 py-2 border border-line-strong text-sm"
              />
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 bg-navy-900 text-white text-sm font-medium hover:bg-navy-800 disabled:opacity-50 cursor-pointer"
                >
                  {editingLessonId ? 'Salvar aula' : 'Cadastrar aula'}
                </button>
                {editingLessonId && (
                  <button
                    type="button"
                    onClick={resetLessonForm}
                    className="px-4 py-2 border border-line-strong text-sm text-ink-muted hover:text-navy-900 cursor-pointer"
                  >
                    Cancelar
                  </button>
                )}
              </div>
            </form>

            <div className="divide-y divide-line border-t border-line pt-2">
              {modLessons.length === 0 ? (
                <p className="text-xs text-ink-muted py-3">Nenhuma aula cadastrada neste módulo.</p>
              ) : (
                modLessons.map((les) => (
                  <div key={les.id} className="py-3 flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-medium text-navy-900">
                        <span className="font-mono text-gold-700 mr-2 tabular-nums">
                          {String(les.order).padStart(2, '0')}
                        </span>
                        {les.title}
                      </p>
                      <p className="text-xs text-ink-subtle tabular-nums">
                        {les.discipline ? `${les.discipline} · ` : ''}
                        {les.durationMinutes} min
                        {les.videoUrl ? ' · Videoaula vinculada' : ''}
                        {les.contentText ? ' · Texto' : ''}
                        {les.releaseDate ? ` · Libera em ${les.releaseDate}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => startEditLesson(les)}
                        className="text-navy-900 hover:text-gold-700 cursor-pointer"
                        aria-label={`Editar aula ${les.title}`}
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteLesson(les.id);
                          await loadCourseContent(selectedCourseId, selectedModuleId);
                        }}
                        className="text-red-700 hover:text-red-900 cursor-pointer"
                        aria-label={`Remover aula ${les.title}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Apostilas, Leituras & Trabalhos */}
          <div className="space-y-6">
            <div className="bg-white border border-line p-6 space-y-4">
              <div className="flex items-center gap-2 border-b border-line pb-3">
                <FileText className="w-4 h-4 text-gold-700" />
                <h3 className="font-display text-lg font-semibold text-navy-900">
                  Apostilas e materiais ({modMaterials.length})
                </h3>
              </div>
              <form onSubmit={handleAddMaterial} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    value={matTitle}
                    onChange={(e) => setMatTitle(e.target.value)}
                    placeholder={`Título do material (mín. ${MATERIAL_TITLE_MIN_LENGTH} caracteres)`}
                    minLength={MATERIAL_TITLE_MIN_LENGTH}
                    maxLength={160}
                    className="w-full px-3 py-2 border border-line-strong text-sm"
                  />
                  <select
                    value={matType}
                    onChange={(e) => setMatType(e.target.value as MaterialType)}
                    className="w-full px-3 py-2 border border-line-strong text-sm bg-white"
                  >
                    <option value="apostila_pdf">Apostila em PDF</option>
                    <option value="leitura_obrigatoria">Leitura obrigatória</option>
                    <option value="complementar">Material complementar</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-ink-subtle mb-1">
                    Enviar PDF/DOCX (Firebase Storage, máx. 10 MB — requer Custom Claims)
                  </label>
                  <input
                    type="file"
                    accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                    onChange={(e) => setMatFile(e.target.files?.[0] || null)}
                    className="w-full text-xs text-ink-muted"
                  />
                </div>
                <div>
                  <input
                    type="url"
                    value={matUrl}
                    onChange={(e) => setMatUrl(e.target.value)}
                    placeholder={`Ou informe o link HTTPS externo (máx. ${MATERIAL_URL_MAX_LENGTH} caracteres)`}
                    className="w-full px-3 py-2 border border-line-strong text-sm"
                  />
                  {matUrl.trim().length > 0 && (
                    <p
                      className={`text-[11px] mt-1 tabular-nums ${
                        matUrl.trim().length > MATERIAL_URL_MAX_LENGTH
                          ? 'text-red-800 font-medium'
                          : 'text-ink-subtle'
                      }`}
                    >
                      {matUrl.trim().length}/{MATERIAL_URL_MAX_LENGTH} caracteres
                    </p>
                  )}
                </div>
                <p className="text-[11px] leading-relaxed text-ink-muted bg-canvas border border-line p-2.5">
                  {STORAGE_SPARK_ALTERNATIVE_NOTE}
                </p>
                <input
                  type="text"
                  maxLength={400}
                  value={matDesc}
                  onChange={(e) => setMatDesc(e.target.value)}
                  placeholder="Observação curta (opcional)"
                  className="w-full px-3 py-2 border border-line-strong text-sm"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-navy-900 text-white text-sm font-medium hover:bg-navy-800 disabled:opacity-50 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Anexar material
                </button>
              </form>
              <div className="divide-y divide-line border-t border-line pt-2">
                {modMaterials.length === 0 ? (
                  <p className="text-xs text-ink-muted py-2">Nenhum material anexado.</p>
                ) : (
                  modMaterials.map((m) => {
                    const hasSafeLink = isSafeHttpsUrl(m.fileUrl);
                    return (
                      <div key={m.id} className="py-2.5 flex items-start justify-between gap-3">
                        <div className="min-w-0 space-y-0.5">
                          {hasSafeLink ? (
                            <a
                              href={m.fileUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-sm font-medium text-navy-900 hover:text-gold-700 underline truncate block"
                            >
                              {m.title}
                            </a>
                          ) : (
                            <div>
                              <p className="text-sm font-medium text-navy-900 truncate">{m.title}</p>
                              <p className="text-[11px] text-red-800">
                                Link inválido ou inseguro (use apenas https://).
                              </p>
                            </div>
                          )}
                          <p className="text-xs text-ink-subtle">
                            {MATERIAL_TYPE_LABELS[m.materialType] || m.materialType.replace('_', ' ')}
                          </p>
                          {m.description && (
                            <p className="text-xs text-ink-muted">{m.description}</p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteMaterial(m.id);
                            await loadCourseContent(selectedCourseId, selectedModuleId);
                          }}
                          className="text-red-700 hover:text-red-900 cursor-pointer shrink-0"
                          aria-label={`Remover ${m.title}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            <div className="bg-white border border-line p-6 space-y-4">
              <div className="flex items-center gap-2 border-b border-line pb-3">
                <BookOpen className="w-4 h-4 text-gold-700" />
                <h3 className="font-display text-lg font-semibold text-navy-900">
                  Trabalhos acadêmicos ({modAssignments.length})
                </h3>
              </div>
              <form onSubmit={handleAddAssignment} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    required
                    value={asgTitle}
                    onChange={(e) => setAsgTitle(e.target.value)}
                    placeholder={`Título do trabalho (${assignmentWeight}%)`}
                    className="sm:col-span-2 w-full px-3 py-2 border border-line-strong text-sm"
                  />
                  <input
                    type="date"
                    value={asgDueDate}
                    onChange={(e) => setAsgDueDate(e.target.value)}
                    className="w-full px-3 py-2 border border-line-strong text-sm"
                  />
                </div>
                <textarea
                  rows={2}
                  value={asgInstructions}
                  onChange={(e) => setAsgInstructions(e.target.value)}
                  placeholder="Instruções de formatação e tema para o aluno (PDF/DOCX)"
                  className="w-full px-3 py-2 border border-line-strong text-sm"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 bg-navy-900 text-white text-sm font-medium hover:bg-navy-800 disabled:opacity-50 cursor-pointer"
                >
                  Criar trabalho do módulo
                </button>
              </form>
              <div className="divide-y divide-line border-t border-line pt-2">
                {modAssignments.length === 0 ? (
                  <p className="text-xs text-ink-muted py-2">Nenhum trabalho definido ainda.</p>
                ) : (
                  modAssignments.map((a) => (
                    <div key={a.id} className="py-2.5 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-medium text-navy-900">{a.title}</p>
                        <p className="text-xs text-ink-subtle tabular-nums">
                          Peso {a.weight ?? assignmentWeight}%{a.dueDate ? ` · Prazo ${a.dueDate}` : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          setMsg(null);
                          try {
                            await deleteAssignment(a.id, selectedCourseId);
                            setMsg({ type: 'ok', text: `Trabalho "${a.title}" removido.` });
                            await loadCourseContent(selectedCourseId, selectedModuleId);
                          } catch (err) {
                            setMsg({
                              type: 'err',
                              text:
                                err instanceof Error && err.message
                                  ? err.message
                                  : 'Não foi possível excluir este trabalho.',
                            });
                          }
                        }}
                        className="text-red-700 hover:text-red-900 cursor-pointer"
                        aria-label={`Remover ${a.title}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
