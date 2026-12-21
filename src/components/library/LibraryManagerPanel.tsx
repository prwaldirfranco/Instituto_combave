import React, { useEffect, useState } from 'react';
import { BookMarked, BookOpen, ScrollText, Trash2, Upload } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { fetchCourseModules } from '../../lib/firestoreService';
import {
  createLibraryItem,
  createReadingPlan,
  createTheologicalTerm,
  deleteLibraryItem,
  deleteReadingPlan,
  deleteTheologicalTerm,
  fetchAllLibraryItems,
  fetchAllReadingPlans,
  fetchCourseLibraryItems,
  fetchCourseReadingPlans,
  fetchTheologicalTerms,
} from '../../lib/libraryService';
import { mapStorageError, uploadLibraryPdfFile } from '../../lib/storageService';
import { Course, CourseModule } from '../../types/academic';
import {
  COPYRIGHT_STATUS_LABELS,
  CopyrightStatus,
  LibraryAccessScope,
  LibraryItem,
  ReadingPlan,
  THEOLOGICAL_DISCIPLINES,
  TheologicalDiscipline,
  TheologicalTerm,
  isSafeExternalUrl,
} from '../../types/library';

interface Props {
  courses: Course[];
  isAdmin: boolean;
}

type MgrTab = 'acervo' | 'dicionario' | 'planos';

export function LibraryManagerPanel({ courses, isAdmin }: Props) {
  const { user } = useAuth();
  const [subTab, setSubTab] = useState<MgrTab>('acervo');
  const [items, setItems] = useState<LibraryItem[]>([]);
  const [terms, setTerms] = useState<TheologicalTerm[]>([]);
  const [plans, setPlans] = useState<ReadingPlan[]>([]);
  const [modules, setModules] = useState<CourseModule[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Library Item Form
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [discipline, setDiscipline] = useState<TheologicalDiscipline>('Teologia Bíblica');
  const [description, setDescription] = useState('');
  const [bibRef, setBibRef] = useState('');
  const [copyrightStatus, setCopyrightStatus] = useState<CopyrightStatus>('proprio');
  const [licenseNote, setLicenseNote] = useState('');
  const [copyrightConfirmed, setCopyrightConfirmed] = useState(false);
  const [accessScope, setAccessScope] = useState<LibraryAccessScope>(isAdmin ? 'publico' : 'restrito');
  const [primaryCourseId, setPrimaryCourseId] = useState(courses[0]?.id || '');
  const [linkedModuleId, setLinkedModuleId] = useState('');
  const [externalUrl, setExternalUrl] = useState('');
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [recommended, setRecommended] = useState(false);

  // Dictionary Form
  const [tTerm, setTTerm] = useState('');
  const [tCategory, setTCategory] = useState<TheologicalDiscipline>('Teologia Sistemática');
  const [tDef, setTDef] = useState('');
  const [tContext, setTContext] = useState('');
  const [tRefs, setTRefs] = useState('');

  // Reading Plan Form
  const [pTitle, setPTitle] = useState('');
  const [pPeriod, setPPeriod] = useState('30 dias');
  const [pDesc, setPDesc] = useState('');
  const [pIsPublic, setPIsPublic] = useState(isAdmin);
  const [pCourseId, setPCourseId] = useState(courses[0]?.id || '');
  const [pModuleId, setPModuleId] = useState('');
  const [pEntriesRaw, setPEntriesRaw] = useState('');

  useEffect(() => {
    if (!primaryCourseId && courses.length > 0) setPrimaryCourseId(courses[0].id);
    if (!pCourseId && courses.length > 0) setPCourseId(courses[0].id);
  }, [courses, primaryCourseId, pCourseId]);

  useEffect(() => {
    const cid = subTab === 'planos' ? pCourseId : primaryCourseId;
    if (!cid) {
      setModules([]);
      return;
    }
    fetchCourseModules(cid)
      .then((mods) => setModules(mods))
      .catch(() => setModules([]));
  }, [primaryCourseId, pCourseId, subTab]);

  async function reload() {
    try {
      const [loadedTerms] = await Promise.all([fetchTheologicalTerms()]);
      setTerms(loadedTerms);

      if (isAdmin) {
        const [allItems, allPlans] = await Promise.all([
          fetchAllLibraryItems(),
          fetchAllReadingPlans(),
        ]);
        setItems(allItems);
        setPlans(allPlans);
      } else {
        const scopedItems: LibraryItem[] = [];
        const scopedPlans: ReadingPlan[] = [];
        await Promise.all(
          courses.map(async (c) => {
            const [ci, cp] = await Promise.all([
              fetchCourseLibraryItems(c.id),
              fetchCourseReadingPlans(c.id),
            ]);
            scopedItems.push(...ci);
            scopedPlans.push(...cp);
          })
        );
        setItems(scopedItems);
        setPlans(scopedPlans);
      }
    } catch {
      setMsg({ type: 'err', text: 'Não foi possível carregar os registros da biblioteca.' });
    }
  }

  useEffect(() => {
    reload();
  }, [isAdmin, courses.length]);

  async function handleAddItem(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    if (!copyrightConfirmed) {
      setMsg({
        type: 'err',
        text: 'Confirme a conformidade de direitos autorais antes de cadastrar o material.',
      });
      return;
    }
    if ((accessScope === 'restrito' || !isAdmin) && !primaryCourseId) {
      setMsg({
        type: 'err',
        text: isAdmin
          ? 'Selecione um curso para materiais de acesso restrito.'
          : 'Professores precisam vincular o material a uma disciplina atribuída.',
      });
      return;
    }
    if (externalUrl.trim() && !isSafeExternalUrl(externalUrl)) {
      setMsg({ type: 'err', text: 'Informe um link externo válido iniciando com https:// ou http://.' });
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      let fileUrl: string | undefined;
      let storagePath: string | undefined;
      if (pdfFile) {
        try {
          const uploaded = await uploadLibraryPdfFile({
            disciplineSlug: discipline,
            file: pdfFile,
          });
          fileUrl = uploaded.fileUrl;
          storagePath = uploaded.storagePath;
        } catch (storageErr) {
          setMsg({
            type: 'err',
            text:
              storageErr instanceof Error &&
              (storageErr.message.includes('Formato') ||
                storageErr.message.includes('limite') ||
                storageErr.message.includes('vazio'))
                ? storageErr.message
                : mapStorageError(storageErr),
          });
          setBusy(false);
          return;
        }
      }

      const allowedIds = primaryCourseId ? [primaryCourseId] : [];
      await createLibraryItem({
        title,
        author,
        discipline,
        description,
        bibliographicReference: bibRef,
        copyrightStatus,
        licenseNote,
        accessScope,
        allowedCourseIds: accessScope === 'restrito' ? allowedIds : [],
        primaryCourseId: primaryCourseId || undefined,
        linkedModuleId: linkedModuleId || undefined,
        fileUrl,
        externalUrl: externalUrl.trim() || undefined,
        storagePath,
        recommended,
        createdBy: user.uid,
      });

      setTitle('');
      setAuthor('');
      setDescription('');
      setBibRef('');
      setLicenseNote('');
      setExternalUrl('');
      setPdfFile(null);
      setRecommended(false);
      setCopyrightConfirmed(false);
      setMsg({ type: 'ok', text: 'Material cadastrado na Biblioteca Teológica COMBAVE.' });
      await reload();
    } catch {
      setMsg({ type: 'err', text: 'Permissão negada ou erro ao salvar material no Firestore.' });
    } finally {
      setBusy(false);
    }
  }

  async function handleAddTerm(e: React.FormEvent) {
    e.preventDefault();
    if (!user || tTerm.trim().length < 2 || tDef.trim().length < 5) return;
    setBusy(true);
    setMsg(null);
    try {
      await createTheologicalTerm({
        term: tTerm,
        definition: tDef,
        biblicalContext: tContext,
        biblicalReferences: tRefs,
        category: tCategory,
        authorId: user.uid,
      });
      setTTerm('');
      setTDef('');
      setTContext('');
      setTRefs('');
      setMsg({ type: 'ok', text: 'Verbete adicionado ao Dicionário Teológico.' });
      await reload();
    } catch {
      setMsg({ type: 'err', text: 'Erro ao cadastrar termo no dicionário.' });
    } finally {
      setBusy(false);
    }
  }

  async function handleAddPlan(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    const entries = pEntriesRaw
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (entries.length === 0) {
      setMsg({ type: 'err', text: 'Informe ao menos uma leitura (uma por linha).' });
      return;
    }
    if (!isAdmin && !pCourseId) {
      setMsg({ type: 'err', text: 'Professores precisam vincular o plano a uma disciplina atribuída.' });
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      await createReadingPlan({
        title: pTitle,
        description: pDesc,
        targetPeriod: pPeriod,
        isPublic: isAdmin ? pIsPublic : false,
        courseId: pCourseId || undefined,
        moduleId: pModuleId || undefined,
        entries,
        authorId: user.uid,
      });
      setPTitle('');
      setPDesc('');
      setPEntriesRaw('');
      setMsg({ type: 'ok', text: 'Plano de leitura bíblica publicado.' });
      await reload();
    } catch {
      setMsg({ type: 'err', text: 'Erro ao salvar plano de leitura.' });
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

      <div className="flex flex-wrap gap-1 border-b border-line">
        {[
          { id: 'acervo' as MgrTab, label: `Acervo (${items.length})`, icon: BookOpen },
          { id: 'dicionario' as MgrTab, label: `Dicionário (${terms.length})`, icon: ScrollText },
          { id: 'planos' as MgrTab, label: `Planos de leitura (${plans.length})`, icon: BookMarked },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSubTab(item.id)}
              className={`inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors cursor-pointer ${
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

      {subTab === 'acervo' && (
        <div className="space-y-6">
          <form onSubmit={handleAddItem} className="bg-white border border-line p-6 space-y-4">
            <h3 className="font-display text-lg font-semibold text-navy-900">
              Cadastrar material na Biblioteca Teológica
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Título da obra ou apostila"
                className="md:col-span-2 px-3 py-2 border border-line-strong text-sm"
              />
              <input
                type="text"
                required
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                placeholder="Autor(a)"
                className="px-3 py-2 border border-line-strong text-sm"
              />
              <select
                value={discipline}
                onChange={(e) => setDiscipline(e.target.value as TheologicalDiscipline)}
                className="px-3 py-2 border border-line-strong text-sm bg-white"
              >
                {THEOLOGICAL_DISCIPLINES.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
              <select
                value={copyrightStatus}
                onChange={(e) => setCopyrightStatus(e.target.value as CopyrightStatus)}
                className="px-3 py-2 border border-line-strong text-sm bg-white"
              >
                <option value="proprio">{COPYRIGHT_STATUS_LABELS.proprio}</option>
                <option value="dominio_publico">{COPYRIGHT_STATUS_LABELS.dominio_publico}</option>
                <option value="licenciado">{COPYRIGHT_STATUS_LABELS.licenciado}</option>
              </select>
              <select
                value={accessScope}
                onChange={(e) => setAccessScope(e.target.value as LibraryAccessScope)}
                className="px-3 py-2 border border-line-strong text-sm bg-white"
              >
                <option value="publico">Acesso público (portal e alunos)</option>
                <option value="restrito">Restrito ao curso selecionado</option>
              </select>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-navy-900 mb-1">
                  Curso vinculado {accessScope === 'restrito' || !isAdmin ? '(obrigatório)' : '(opcional)'}
                </label>
                <select
                  value={primaryCourseId}
                  onChange={(e) => setPrimaryCourseId(e.target.value)}
                  className="w-full px-3 py-2 border border-line-strong text-sm bg-white"
                >
                  {isAdmin && <option value="">Sem vínculo específico</option>}
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-navy-900 mb-1">
                  Módulo associado (opcional)
                </label>
                <select
                  value={linkedModuleId}
                  onChange={(e) => setLinkedModuleId(e.target.value)}
                  className="w-full px-3 py-2 border border-line-strong text-sm bg-white"
                >
                  <option value="">Nenhum módulo específico</option>
                  {modules.map((m) => (
                    <option key={m.id} value={m.id}>
                      Módulo {m.order}: {m.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <textarea
              rows={2}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Descrição resumida do conteúdo e aplicabilidade nos estudos teológicos"
              className="w-full px-3 py-2 border border-line-strong text-sm"
            />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <input
                type="text"
                value={bibRef}
                onChange={(e) => setBibRef(e.target.value)}
                placeholder="Referência bibliográfica (ex.: ABNT)"
                className="px-3 py-2 border border-line-strong text-sm"
              />
              <input
                type="text"
                value={licenseNote}
                onChange={(e) => setLicenseNote(e.target.value)}
                placeholder="Observação de licença/origem (opcional)"
                className="px-3 py-2 border border-line-strong text-sm"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-end">
              <div>
                <label className="block text-xs text-ink-subtle mb-1">
                  Upload de PDF (Firebase Storage, máx. 15 MB — somente admin)
                </label>
                <input
                  type="file"
                  accept=".pdf,application/pdf"
                  disabled={!isAdmin}
                  onChange={(e) => setPdfFile(e.target.files?.[0] || null)}
                  className="w-full text-xs text-ink-muted disabled:opacity-50"
                />
              </div>
              <input
                type="url"
                value={externalUrl}
                onChange={(e) => setExternalUrl(e.target.value)}
                placeholder="Ou link externo autorizado (https://...)"
                className="px-3 py-2 border border-line-strong text-sm"
              />
            </div>

            <div className="flex flex-col gap-2 text-xs text-ink-muted">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={recommended}
                  onChange={(e) => setRecommended(e.target.checked)}
                />
                Destacar na lista de materiais recomendados
              </label>
              <label className="inline-flex items-start gap-2 cursor-pointer text-navy-900 font-medium">
                <input
                  type="checkbox"
                  required
                  checked={copyrightConfirmed}
                  onChange={(e) => setCopyrightConfirmed(e.target.checked)}
                  className="mt-0.5"
                />
                Declaro que este material é próprio, está em domínio público ou possui autorização legal de uso (vedado o envio de obras protegidas sem licença).
              </label>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-navy-900 text-white text-sm font-medium hover:bg-navy-800 disabled:opacity-50 cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              {busy ? 'Salvando...' : 'Publicar na biblioteca'}
            </button>
          </form>

          <div className="bg-white border border-line divide-y divide-line">
            {items.length === 0 ? (
              <p className="p-6 text-sm text-ink-muted">Nenhum material cadastrado ainda.</p>
            ) : (
              items.map((it) => (
                <div key={it.id} className="p-4 flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs text-gold-700 font-medium">
                      {it.discipline} · {COPYRIGHT_STATUS_LABELS[it.copyrightStatus]} ·{' '}
                      {it.accessScope === 'restrito' ? 'Restrito ao curso' : 'Público'}
                    </p>
                    <p className="text-sm font-semibold text-navy-900 mt-0.5">
                      {it.title} — <span className="font-normal text-ink-muted">{it.author}</span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteLibraryItem(it.id);
                      await reload();
                    }}
                    className="text-red-700 hover:text-red-900 cursor-pointer shrink-0"
                    aria-label={`Excluir ${it.title}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {subTab === 'dicionario' && (
        <div className="space-y-6">
          <form onSubmit={handleAddTerm} className="bg-white border border-line p-6 space-y-4">
            <h3 className="font-display text-lg font-semibold text-navy-900">
              Cadastrar verbete no Dicionário Teológico
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={tTerm}
                onChange={(e) => setTTerm(e.target.value)}
                placeholder="Termo teológico (ex.: Justificação, Aliança)"
                className="px-3 py-2 border border-line-strong text-sm"
              />
              <select
                value={tCategory}
                onChange={(e) => setTCategory(e.target.value as TheologicalDiscipline)}
                className="px-3 py-2 border border-line-strong text-sm bg-white"
              >
                {THEOLOGICAL_DISCIPLINES.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <textarea
              rows={3}
              required
              value={tDef}
              onChange={(e) => setTDef(e.target.value)}
              placeholder="Definição acadêmica e teológica clara"
              className="w-full px-3 py-2 border border-line-strong text-sm"
            />
            <textarea
              rows={2}
              value={tContext}
              onChange={(e) => setTContext(e.target.value)}
              placeholder="Contexto bíblico e histórico"
              className="w-full px-3 py-2 border border-line-strong text-sm"
            />
            <input
              type="text"
              value={tRefs}
              onChange={(e) => setTRefs(e.target.value)}
              placeholder="Referências bíblicas (ex.: Rm 3.21-26; Gl 2.16)"
              className="w-full px-3 py-2 border border-line-strong text-sm"
            />
            <button
              type="submit"
              disabled={busy}
              className="px-5 py-2.5 bg-navy-900 text-white text-sm font-medium hover:bg-navy-800 disabled:opacity-50 cursor-pointer"
            >
              Salvar verbete
            </button>
          </form>

          <div className="bg-white border border-line divide-y divide-line">
            {terms.length === 0 ? (
              <p className="p-6 text-sm text-ink-muted">Nenhum termo cadastrado no dicionário ainda.</p>
            ) : (
              terms.map((t) => (
                <div key={t.id} className="p-4 flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs text-gold-700 font-medium">{t.category}</p>
                    <p className="text-sm font-semibold text-navy-900">{t.term}</p>
                    <p className="text-xs text-ink-muted mt-0.5 line-clamp-2">{t.definition}</p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteTheologicalTerm(t.id);
                      await reload();
                    }}
                    className="text-red-700 hover:text-red-900 cursor-pointer shrink-0"
                    aria-label={`Excluir ${t.term}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {subTab === 'planos' && (
        <div className="space-y-6">
          <form onSubmit={handleAddPlan} className="bg-white border border-line p-6 space-y-4">
            <h3 className="font-display text-lg font-semibold text-navy-900">
              Criar Plano de Leitura Bíblica
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <input
                type="text"
                required
                value={pTitle}
                onChange={(e) => setPTitle(e.target.value)}
                placeholder="Título do plano (ex.: Leitura do Pentateuco)"
                className="md:col-span-2 px-3 py-2 border border-line-strong text-sm"
              />
              <input
                type="text"
                required
                value={pPeriod}
                onChange={(e) => setPPeriod(e.target.value)}
                placeholder="Período (ex.: 4 semanas)"
                className="px-3 py-2 border border-line-strong text-sm"
              />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <select
                value={pCourseId}
                onChange={(e) => setPCourseId(e.target.value)}
                className="px-3 py-2 border border-line-strong text-sm bg-white"
              >
                {isAdmin && <option value="">Plano geral (sem curso)</option>}
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
              <select
                value={pModuleId}
                onChange={(e) => setPModuleId(e.target.value)}
                className="px-3 py-2 border border-line-strong text-sm bg-white"
              >
                <option value="">Sem módulo específico</option>
                {modules.map((m) => (
                  <option key={m.id} value={m.id}>
                    Módulo {m.order}: {m.title}
                  </option>
                ))}
              </select>
            </div>
            <textarea
              rows={2}
              value={pDesc}
              onChange={(e) => setPDesc(e.target.value)}
              placeholder="Orientação pastoral e objetivo do plano"
              className="w-full px-3 py-2 border border-line-strong text-sm"
            />
            <div>
              <label className="block text-xs font-semibold text-navy-900 mb-1">
                Leituras (uma por linha — formato opcional: <code className="font-mono">Dia 1 | Gênesis 1–3 | Criação</code>)
              </label>
              <textarea
                rows={5}
                required
                value={pEntriesRaw}
                onChange={(e) => setPEntriesRaw(e.target.value)}
                placeholder={'Dia 1 | Gênesis 1–3 | Criação e queda\nDia 2 | Gênesis 4–7 | Descendência e dilúvio'}
                className="w-full px-3 py-2 border border-line-strong text-sm font-mono"
              />
            </div>
            {isAdmin && (
              <label className="inline-flex items-center gap-2 text-xs text-navy-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={pIsPublic}
                  onChange={(e) => setPIsPublic(e.target.checked)}
                />
                Disponível publicamente para todos os visitantes e alunos
              </label>
            )}
            <button
              type="submit"
              disabled={busy}
              className="px-5 py-2.5 bg-navy-900 text-white text-sm font-medium hover:bg-navy-800 disabled:opacity-50 cursor-pointer"
            >
              Publicar plano de leitura
            </button>
          </form>

          <div className="bg-white border border-line divide-y divide-line">
            {plans.length === 0 ? (
              <p className="p-6 text-sm text-ink-muted">Nenhum plano de leitura cadastrado ainda.</p>
            ) : (
              plans.map((p) => (
                <div key={p.id} className="p-4 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-xs text-gold-700 font-medium tabular-nums">
                      {p.targetPeriod} · {p.entries.length} leitura(s) ·{' '}
                      {p.isPublic ? 'Público' : 'Restrito ao curso'}
                    </p>
                    <p className="text-sm font-semibold text-navy-900">{p.title}</p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteReadingPlan(p.id);
                      await reload();
                    }}
                    className="text-red-700 hover:text-red-900 cursor-pointer shrink-0"
                    aria-label={`Excluir ${p.title}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
