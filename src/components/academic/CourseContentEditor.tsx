import React, { useEffect, useState } from 'react';
import { BookOpen, FileText, Trash2, Upload, Video } from 'lucide-react';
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
} from '../../lib/academicService';
import { fetchCourseModules, updateModuleReleaseDate } from '../../lib/firestoreService';
import { mapStorageError, uploadCourseMaterialFile } from '../../lib/storageService';
import {
  Assignment,
  Course,
  CourseModule,
  Lesson,
  Material,
  MaterialType,
  extractYouTubeEmbedUrl,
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
  const [lOrder, setLOrder] = useState(1);
  const [lTitle, setLTitle] = useState('');
  const [lDuration, setLDuration] = useState(30);
  const [lVideoUrl, setLVideoUrl] = useState('');
  const [lReleaseDate, setLReleaseDate] = useState('');
  const [lSummary, setLSummary] = useState('');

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

  useEffect(() => {
    if (!selectedCourseId && courses.length > 0) {
      setSelectedCourseId(courses[0].id);
    }
  }, [courses, selectedCourseId]);

  async function loadCourseContent(courseId: string) {
    if (!courseId) return;
    try {
      const [mods, les, mats, asgs] = await Promise.all([
        fetchCourseModules(courseId),
        fetchCourseLessons(courseId),
        fetchCourseMaterials(courseId),
        fetchCourseAssignments(courseId),
      ]);
      setModules(mods);
      setLessons(les);
      setMaterials(mats);
      setAssignments(asgs);
      if (mods.length > 0) {
        const keepMod = mods.find((m) => m.id === selectedModuleId) || mods[0];
        setSelectedModuleId(keepMod.id);
        setModReleaseDate(keepMod.releaseDate || '');
      } else {
        setSelectedModuleId('');
        setModReleaseDate('');
      }
    } catch {
      setMsg({ type: 'err', text: 'Não foi possível carregar o conteúdo deste curso.' });
    }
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
      await loadCourseContent(selectedCourseId);
    } catch {
      setMsg({ type: 'err', text: 'Erro ao atualizar data de liberação.' });
    } finally {
      setBusy(false);
    }
  }

  async function handleAddLesson(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedCourseId || !selectedModuleId || lTitle.trim().length < 3) return;
    setBusy(true);
    setMsg(null);
    try {
      await createLesson({
        courseId: selectedCourseId,
        moduleId: selectedModuleId,
        order: Number(lOrder),
        title: lTitle,
        durationMinutes: Number(lDuration),
        videoUrl: lVideoUrl,
        releaseDate: lReleaseDate,
        contentSummary: lSummary,
      });
      setLTitle('');
      setLVideoUrl('');
      setLSummary('');
      setLReleaseDate('');
      setMsg({ type: 'ok', text: 'Aula cadastrada com sucesso.' });
      await loadCourseContent(selectedCourseId);
    } catch {
      setMsg({ type: 'err', text: 'Erro ao cadastrar aula. Verifique suas permissões.' });
    } finally {
      setBusy(false);
    }
  }

  async function handleAddMaterial(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedCourseId || !selectedModuleId || matTitle.trim().length < 3) return;
    if (!matFile && !matUrl.trim()) {
      setMsg({ type: 'err', text: 'Envie um arquivo PDF/DOCX ou informe o link da apostila.' });
      return;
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
            moduleId: selectedModuleId,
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

      await createMaterial({
        courseId: selectedCourseId,
        moduleId: selectedModuleId,
        title: matTitle,
        materialType: matType,
        fileUrl: finalUrl,
        storagePath,
        description: matDesc,
      });
      setMatTitle('');
      setMatUrl('');
      setMatFile(null);
      setMatDesc('');
      setMsg({ type: 'ok', text: 'Material anexado ao módulo.' });
      await loadCourseContent(selectedCourseId);
    } catch {
      setMsg({ type: 'err', text: 'Erro ao salvar material no Firestore.' });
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
        dueDate: asgDueDate,
      });
      setAsgTitle('');
      setAsgDueDate('');
      setAsgInstructions('');
      setMsg({ type: 'ok', text: 'Trabalho acadêmico criado para o módulo (peso 40%).' });
      await loadCourseContent(selectedCourseId);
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

      {selectedModuleId && (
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
              <input
                type="text"
                required
                value={lTitle}
                onChange={(e) => setLTitle(e.target.value)}
                placeholder="Título da aula"
                className="w-full px-3 py-2 border border-line-strong text-sm"
              />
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
                value={lSummary}
                onChange={(e) => setLSummary(e.target.value)}
                placeholder="Resumo da aula e referências bíblicas (opcional)"
                className="w-full px-3 py-2 border border-line-strong text-sm"
              />
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 bg-navy-900 text-white text-sm font-medium hover:bg-navy-800 disabled:opacity-50 cursor-pointer"
              >
                Cadastrar aula
              </button>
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
                        {les.durationMinutes} min
                        {les.videoUrl ? ' · Videoaula vinculada' : ''}
                        {les.releaseDate ? ` · Libera em ${les.releaseDate}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteLesson(les.id);
                        await loadCourseContent(selectedCourseId);
                      }}
                      className="text-red-700 hover:text-red-900 cursor-pointer"
                      aria-label={`Remover aula ${les.title}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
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
                    placeholder="Título do material"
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
                    Enviar PDF/DOCX (Firebase Storage, máx. 10 MB)
                  </label>
                  <input
                    type="file"
                    accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                    onChange={(e) => setMatFile(e.target.files?.[0] || null)}
                    className="w-full text-xs text-ink-muted"
                  />
                </div>
                <input
                  type="url"
                  value={matUrl}
                  onChange={(e) => setMatUrl(e.target.value)}
                  placeholder="Ou informe o link externo do PDF/documento"
                  className="w-full px-3 py-2 border border-line-strong text-sm"
                />
                <input
                  type="text"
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
                  modMaterials.map((m) => (
                    <div key={m.id} className="py-2.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <a
                          href={m.fileUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-sm font-medium text-navy-900 hover:text-gold-700 underline truncate block"
                        >
                          {m.title}
                        </a>
                        <p className="text-xs text-ink-subtle">{m.materialType.replace('_', ' ')}</p>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteMaterial(m.id);
                          await loadCourseContent(selectedCourseId);
                        }}
                        className="text-red-700 hover:text-red-900 cursor-pointer shrink-0"
                        aria-label={`Remover ${m.title}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))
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
                    placeholder="Título do trabalho (40%)"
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
                          Peso 40%{a.dueDate ? ` · Prazo ${a.dueDate}` : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteAssignment(a.id);
                          await loadCourseContent(selectedCourseId);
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
