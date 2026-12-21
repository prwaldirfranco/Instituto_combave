import { useEffect, useState } from 'react';
import {
  BookMarked,
  BookOpen,
  CheckSquare,
  Compass,
  ExternalLink,
  History,
  ScrollText,
  Search,
  Square,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  CHRONOLOGY_MILESTONES,
  CHRONOLOGY_SECTIONS,
  ChronologySectionId,
  PAUL_JOURNEY_STOPS,
} from '../data/biblicalChronology';
import { fetchStudentEnrollments } from '../lib/firestoreService';
import {
  fetchCourseLibraryItems,
  fetchCourseReadingPlans,
  fetchPublicLibraryItems,
  fetchPublicReadingPlans,
  fetchStudentLibraryHistory,
  fetchStudentReadingProgress,
  fetchTheologicalTerms,
  recordLibraryConsultation,
  toggleReadingEntryProgress,
} from '../lib/libraryService';
import {
  COPYRIGHT_STATUS_LABELS,
  LibraryHistoryEntry,
  LibraryItem,
  ReadingPlan,
  ReadingProgress,
  THEOLOGICAL_DISCIPLINES,
  TheologicalTerm,
  canEmbedPdfUrl,
  isSafeExternalUrl,
  parseReadingEntry,
} from '../types/library';

type LibraryTab = 'acervo' | 'dicionario' | 'cronologia' | 'leitura';

export function LibraryPage() {
  const { user, emailUnverified } = useAuth();
  const [tab, setTab] = useState<LibraryTab>('acervo');
  const [items, setItems] = useState<LibraryItem[]>([]);
  const [terms, setTerms] = useState<TheologicalTerm[]>([]);
  const [plans, setPlans] = useState<ReadingPlan[]>([]);
  const [history, setHistory] = useState<LibraryHistoryEntry[]>([]);
  const [progressMap, setProgressMap] = useState<Record<string, ReadingProgress>>({});
  const [loading, setLoading] = useState(true);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Acervo filters
  const [searchQuery, setSearchQuery] = useState('');
  const [disciplineFilter, setDisciplineFilter] = useState('todos');
  const [onlyRecommended, setOnlyRecommended] = useState(false);
  const [onlyModuleLinked, setOnlyModuleLinked] = useState(false);
  const [viewingItem, setViewingItem] = useState<LibraryItem | null>(null);

  // Dicionário filters
  const [termQuery, setTermQuery] = useState('');
  const [termCategory, setTermCategory] = useState('todos');

  // Cronologia filters
  const [chronSection, setChronSection] = useState<ChronologySectionId>('todos');
  const [selectedJourney, setSelectedJourney] = useState<'all' | 1 | 2 | 3>('all');

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const [pubItems, loadedTerms, pubPlans] = await Promise.all([
          fetchPublicLibraryItems(),
          fetchTheologicalTerms(),
          fetchPublicReadingPlans(),
        ]);

        const itemMap = new Map<string, LibraryItem>();
        pubItems.forEach((i) => itemMap.set(i.id, i));

        const planMap = new Map<string, ReadingPlan>();
        pubPlans.forEach((p) => planMap.set(p.id, p));

        if (user) {
          try {
            const enrollments = await fetchStudentEnrollments(user.uid);
            await Promise.all(
              enrollments.map(async (enr) => {
                const [courseItems, coursePlans] = await Promise.all([
                  fetchCourseLibraryItems(enr.courseId).catch(() => []),
                  fetchCourseReadingPlans(enr.courseId).catch(() => []),
                ]);
                courseItems.forEach((ci) => itemMap.set(ci.id, ci));
                coursePlans.forEach((cp) => planMap.set(cp.id, cp));
              })
            );
            const [hist, progList] = await Promise.all([
              fetchStudentLibraryHistory(user.uid).catch(() => []),
              fetchStudentReadingProgress(user.uid).catch(() => []),
            ]);
            if (active) {
              setHistory(hist);
              const pMap: Record<string, ReadingProgress> = {};
              progList.forEach((p) => {
                pMap[p.planId] = p;
              });
              setProgressMap(pMap);
            }
          } catch {
            // Keep public content available even if private fetch fails
          }
        }

        if (active) {
          setItems(Array.from(itemMap.values()));
          setTerms(loadedTerms);
          setPlans(Array.from(planMap.values()));
        }
      } catch {
        if (active) setStatusMsg('Não foi possível carregar o acervo no momento.');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [user?.uid]);

  async function handleOpenItem(item: LibraryItem) {
    setViewingItem(item);
    if (user && !emailUnverified) {
      try {
        await recordLibraryConsultation({ studentId: user.uid, item });
        const refreshed = await fetchStudentLibraryHistory(user.uid);
        setHistory(refreshed);
      } catch {
        // Non-blocking history logging
      }
    }
  }

  async function handleToggleReading(plan: ReadingPlan, entryKey: string, entryLabel: string) {
    if (!user) {
      setStatusMsg('Entre na sua conta para salvar seu progresso de leitura bíblica.');
      return;
    }
    if (emailUnverified) {
      setStatusMsg('Confirme seu e-mail antes de registrar leituras concluídas.');
      return;
    }
    const existing = progressMap[plan.id];
    try {
      const updated = await toggleReadingEntryProgress({
        studentId: user.uid,
        plan,
        entryKey,
        entryLabel,
        currentCompleted: existing?.completedKeys || [],
        currentHistory: existing?.history || [],
      });
      setProgressMap((prev) => ({ ...prev, [plan.id]: updated }));
      setStatusMsg(null);
    } catch {
      setStatusMsg('Não foi possível atualizar o progresso de leitura.');
    }
  }

  const filteredItems = items.filter((item) => {
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      item.title.toLowerCase().includes(q) ||
      item.author.toLowerCase().includes(q) ||
      item.description.toLowerCase().includes(q) ||
      item.discipline.toLowerCase().includes(q);
    const matchesDisc = disciplineFilter === 'todos' || item.discipline === disciplineFilter;
    const matchesRec = !onlyRecommended || item.recommended;
    const matchesMod = !onlyModuleLinked || Boolean(item.linkedModuleId);
    return matchesSearch && matchesDisc && matchesRec && matchesMod;
  });

  const filteredTerms = terms.filter((t) => {
    const q = termQuery.trim().toLowerCase();
    const matchesQ =
      !q ||
      t.termLower.includes(q) ||
      t.definition.toLowerCase().includes(q) ||
      t.biblicalReferences.toLowerCase().includes(q);
    const matchesCat = termCategory === 'todos' || t.category === termCategory;
    return matchesQ && matchesCat;
  });

  const filteredMilestones = CHRONOLOGY_MILESTONES.filter((m) => {
    if (chronSection === 'todos') return true;
    if (chronSection === 'at') return m.eraGroup === 'at';
    if (chronSection === 'nt') return m.eraGroup === 'nt';
    return m.section === chronSection;
  });

  const visibleStops = PAUL_JOURNEY_STOPS.filter(
    (s) => selectedJourney === 'all' || s.journey === selectedJourney
  );

  return (
    <div className="bg-canvas min-h-[75vh]">
      <section className="bg-navy-900 text-white">
        <div className="max-w-7xl mx-auto px-6 py-14">
          <p className="text-sm font-medium text-gold-300 mb-2">Acervo & Apoio Bíblico</p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-white mb-3">
            Biblioteca Teológica COMBAVE
          </h1>
          <p className="text-sm sm:text-base text-white/80 max-w-2xl leading-relaxed">
            Materiais próprios, obras em domínio público e recursos licenciados, acompanhados de
            dicionário teológico, cronologia bíblica e planos de leitura integrados aos cursos.
          </p>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-6 py-10">
        {statusMsg && (
          <div className="mb-6 bg-white border border-red-700/40 p-4 text-sm text-red-900">
            {statusMsg}
          </div>
        )}

        {/* Abas principais */}
        <div className="flex flex-wrap gap-1 border-b border-line mb-8">
          {[
            { id: 'acervo' as LibraryTab, label: 'Acervo Digital', icon: BookOpen },
            { id: 'dicionario' as LibraryTab, label: 'Dicionário Teológico', icon: ScrollText },
            { id: 'cronologia' as LibraryTab, label: 'Mapas e Cronologia', icon: Compass },
            { id: 'leitura' as LibraryTab, label: 'Plano de Leitura Bíblica', icon: BookMarked },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                  tab === item.id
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

        {/* ABA 1: ACERVO DIGITAL */}
        {tab === 'acervo' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-8 space-y-6">
              <div className="bg-white border border-line p-5 space-y-4">
                <div className="flex flex-col sm:flex-row gap-3">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-ink-subtle absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Buscar por título, autor ou tema..."
                      className="w-full pl-9 pr-3 py-2 border border-line-strong text-sm focus:outline-none focus:border-navy-900"
                    />
                  </div>
                  <select
                    value={disciplineFilter}
                    onChange={(e) => setDisciplineFilter(e.target.value)}
                    className="px-3 py-2 border border-line-strong text-sm bg-white"
                  >
                    <option value="todos">Todas as disciplinas (11)</option>
                    {THEOLOGICAL_DISCIPLINES.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-wrap gap-x-6 gap-y-2 text-xs text-ink-muted">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={onlyRecommended}
                      onChange={(e) => setOnlyRecommended(e.target.checked)}
                    />
                    Somente recomendados
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={onlyModuleLinked}
                      onChange={(e) => setOnlyModuleLinked(e.target.checked)}
                    />
                    Associados a módulos
                  </label>
                </div>
              </div>

              {loading ? (
                <div className="bg-white border border-line p-10 text-center text-sm text-ink-muted">
                  Carregando acervo digital...
                </div>
              ) : filteredItems.length === 0 ? (
                <div className="bg-white border border-line p-8 text-sm text-ink-muted leading-relaxed">
                  Nenhum material encontrado para este filtro. Os livros, apostilas próprias e obras
                  em domínio público são publicados pela coordenação e professores autorizados.
                </div>
              ) : (
                <div className="space-y-4">
                  {filteredItems.map((item) => (
                    <article key={item.id} className="bg-white border border-line p-6 space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="text-xs text-gold-700 font-medium">
                            {item.discipline} · {COPYRIGHT_STATUS_LABELS[item.copyrightStatus]}
                            {item.recommended ? ' · Recomendado' : ''}
                            {item.accessScope === 'restrito' ? ' · Restrito ao curso' : ''}
                          </p>
                          <h2 className="font-display text-xl font-semibold text-navy-900 mt-1">
                            {item.title}
                          </h2>
                          <p className="text-xs text-ink-subtle mt-0.5">Autor(a): {item.author}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleOpenItem(item)}
                          className="px-4 py-2 bg-navy-900 text-white text-xs font-semibold hover:bg-navy-800 cursor-pointer whitespace-nowrap"
                        >
                          Consultar material
                        </button>
                      </div>
                      <p className="text-sm text-ink-muted leading-relaxed">{item.description}</p>
                      {item.bibliographicReference && (
                        <p className="text-xs text-ink-subtle border-t border-line pt-2">
                          Referência: {item.bibliographicReference}
                        </p>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </div>

            <aside className="lg:col-span-4 space-y-6">
              <div className="bg-white border border-line p-6">
                <div className="flex items-center gap-2 mb-3">
                  <History className="w-4 h-4 text-gold-700" />
                  <h2 className="text-sm font-semibold text-navy-900">Histórico de consultas</h2>
                </div>
                {!user ? (
                  <p className="text-xs text-ink-muted leading-relaxed">
                    Entre na sua conta para registrar automaticamente os materiais consultados.
                  </p>
                ) : history.length === 0 ? (
                  <p className="text-xs text-ink-muted">Nenhum material consultado ainda.</p>
                ) : (
                  <ul className="divide-y divide-line text-xs">
                    {history.slice(0, 8).map((h) => (
                      <li key={h.id} className="py-2.5 flex justify-between gap-2">
                        <span className="text-navy-900 font-medium truncate">{h.itemTitle}</span>
                        <span className="text-ink-subtle tabular-nums shrink-0">
                          {h.accessCount}x
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="bg-white border border-line p-6 text-xs text-ink-muted leading-relaxed space-y-2">
                <h2 className="text-sm font-semibold text-navy-900">Direitos autorais</h2>
                <p>
                  A Biblioteca Teológica COMBAVE disponibiliza exclusivamente materiais próprios,
                  obras em domínio público e títulos devidamente licenciados ou autorizados.
                </p>
              </div>
            </aside>
          </div>
        )}

        {/* ABA 2: DICIONÁRIO TEOLÓGICO */}
        {tab === 'dicionario' && (
          <div className="space-y-6">
            <div className="bg-white border border-line p-5 flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-ink-subtle absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={termQuery}
                  onChange={(e) => setTermQuery(e.target.value)}
                  placeholder="Pesquisar termo, definição ou referência bíblica..."
                  className="w-full pl-9 pr-3 py-2 border border-line-strong text-sm focus:outline-none focus:border-navy-900"
                />
              </div>
              <select
                value={termCategory}
                onChange={(e) => setTermCategory(e.target.value)}
                className="px-3 py-2 border border-line-strong text-sm bg-white"
              >
                <option value="todos">Todas as categorias</option>
                {THEOLOGICAL_DISCIPLINES.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            {filteredTerms.length === 0 ? (
              <div className="bg-white border border-line p-8 text-sm text-ink-muted">
                Nenhum verbete encontrado. Os termos teológicos são cadastrados e revisados pela
                coordenação e pelos professores no painel acadêmico.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredTerms.map((t) => (
                  <article key={t.id} className="bg-white border border-line p-6 space-y-2.5">
                    <p className="text-xs text-gold-700 font-medium">{t.category}</p>
                    <h2 className="font-display text-xl font-semibold text-navy-900">{t.term}</h2>
                    <p className="text-sm text-ink leading-relaxed">{t.definition}</p>
                    {t.biblicalContext && (
                      <p className="text-xs text-ink-muted leading-relaxed pt-2 border-t border-line">
                        <span className="font-semibold text-navy-900">Contexto bíblico:</span>{' '}
                        {t.biblicalContext}
                      </p>
                    )}
                    {t.biblicalReferences && (
                      <p className="text-xs font-mono text-gold-700">
                        Referências: {t.biblicalReferences}
                      </p>
                    )}
                  </article>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ABA 3: MAPAS E CRONOLOGIA BÍBLICA */}
        {tab === 'cronologia' && (
          <div className="space-y-8">
            <div className="flex flex-wrap gap-2">
              {CHRONOLOGY_SECTIONS.map((sec) => (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => setChronSection(sec.id)}
                  className={`px-3.5 py-2 text-xs font-medium border transition-colors cursor-pointer ${
                    chronSection === sec.id
                      ? 'bg-navy-900 text-white border-navy-900'
                      : 'bg-white text-ink-muted border-line hover:text-navy-900'
                  }`}
                >
                  {sec.label}
                </button>
              ))}
            </div>

            {(chronSection === 'todos' || chronSection === 'viagens_paulo' || chronSection === 'nt') && (
              <div className="bg-white border border-line p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-xl font-semibold text-navy-900">
                      Mapa esquemático — Viagens missionárias de Paulo
                    </h2>
                    <p className="text-xs text-ink-subtle mt-0.5">
                      Representação didática simplificada do Mediterrâneo Oriental (Atos 13–21).
                    </p>
                  </div>
                  <div className="flex gap-1.5 text-xs">
                    {(['all', 1, 2, 3] as const).map((j) => (
                      <button
                        key={String(j)}
                        type="button"
                        onClick={() => setSelectedJourney(j)}
                        className={`px-3 py-1.5 border cursor-pointer ${
                          selectedJourney === j
                            ? 'bg-gold-500 text-navy-950 border-gold-500 font-semibold'
                            : 'bg-canvas text-ink-muted border-line'
                        }`}
                      >
                        {j === 'all' ? 'Todas' : `${j}ª Viagem`}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="overflow-x-auto border border-line bg-canvas/60">
                  <svg viewBox="0 0 640 310" className="w-full min-w-[540px] h-auto" role="img" aria-label="Mapa esquemático das viagens missionárias de Paulo">
                    {/* Contornos esquemáticos simplificados */}
                    <rect x="0" y="0" width="640" height="310" fill="#EEF2F6" />
                    <path
                      d="M40,120 L150,70 L280,65 L320,120 L250,185 L180,210 L140,190 Z"
                      fill="#FFFFFF"
                      stroke="#CBD5E1"
                      strokeWidth="1.5"
                    />
                    <path
                      d="M300,110 L515,105 L560,165 L520,215 L445,205 L310,185 Z"
                      fill="#FFFFFF"
                      stroke="#CBD5E1"
                      strokeWidth="1.5"
                    />
                    <path
                      d="M500,205 L575,205 L560,305 L485,305 Z"
                      fill="#FFFFFF"
                      stroke="#CBD5E1"
                      strokeWidth="1.5"
                    />
                    <ellipse cx="455" cy="220" rx="22" ry="10" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />

                    {/* Rotas */}
                    {(selectedJourney === 'all' || selectedJourney === 1) && (
                      <polyline
                        points="520,185 455,220 410,135 520,185"
                        fill="none"
                        stroke="#0B1F3A"
                        strokeWidth="2.5"
                        strokeDasharray="6 4"
                      />
                    )}
                    {(selectedJourney === 'all' || selectedJourney === 2) && (
                      <polyline
                        points="520,185 410,135 245,80 195,95 205,170 170,190 300,155 510,270"
                        fill="none"
                        stroke="#B89130"
                        strokeWidth="2.5"
                      />
                    )}
                    {(selectedJourney === 'all' || selectedJourney === 3) && (
                      <polyline
                        points="520,185 410,135 300,155 245,80 170,190 300,155 510,270"
                        fill="none"
                        stroke="#1E3A5F"
                        strokeWidth="2"
                        strokeDasharray="3 3"
                      />
                    )}

                    {/* Cidades */}
                    {visibleStops.map((stop) => (
                      <g key={stop.id}>
                        <circle
                          cx={stop.x}
                          cy={stop.y}
                          r="6"
                          fill={stop.journey === 2 ? '#B89130' : '#0B1F3A'}
                          stroke="#FFFFFF"
                          strokeWidth="2"
                        />
                        <text
                          x={stop.x}
                          y={stop.y - 11}
                          textAnchor="middle"
                          fontSize="11"
                          fontWeight="600"
                          fill="#0B1F3A"
                        >
                          {stop.name}
                        </text>
                      </g>
                    ))}
                    <text x="345" y="255" fontSize="12" fill="#64748B" fontStyle="italic">
                      Mar Mediterrâneo
                    </text>
                  </svg>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  {visibleStops.map((s) => (
                    <div key={s.id} className="border border-line p-3 bg-canvas/40">
                      <p className="font-semibold text-navy-900">
                        {s.name} <span className="font-mono text-gold-700 font-normal">({s.ref})</span>
                      </p>
                      <p className="text-ink-muted mt-0.5">{s.note}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="bg-white border border-line divide-y divide-line">
              {filteredMilestones.map((m) => (
                <div key={m.id} className="p-5 flex flex-col sm:flex-row sm:items-start gap-4">
                  <span className="font-mono text-xs font-semibold text-gold-700 tabular-nums sm:w-44 shrink-0 pt-0.5">
                    {m.period}
                  </span>
                  <div className="flex-1">
                    <h3 className="text-base font-semibold text-navy-900">{m.title}</h3>
                    <p className="text-sm text-ink-muted mt-1 leading-relaxed">{m.description}</p>
                    <p className="text-xs font-mono text-navy-900/70 mt-1.5">{m.scriptureRef}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ABA 4: PLANO DE LEITURA BÍBLICA */}
        {tab === 'leitura' && (
          <div className="space-y-6">
            {plans.length === 0 ? (
              <div className="bg-white border border-line p-8 text-sm text-ink-muted">
                Nenhum plano de leitura bíblica publicado até o momento. Os planos são criados pela
                coordenação e professores vinculados aos módulos.
              </div>
            ) : (
              plans.map((plan) => {
                const prog = progressMap[plan.id];
                const doneKeys = prog?.completedKeys || [];
                const pct = prog?.progressPercent || 0;

                return (
                  <article key={plan.id} className="bg-white border border-line p-6 space-y-5">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <p className="text-xs text-gold-700 font-medium">
                          {plan.targetPeriod} · {plan.entries.length} leitura(s)
                          {plan.moduleId ? ' · Associado a módulo' : ''}
                        </p>
                        <h2 className="font-display text-2xl font-semibold text-navy-900 mt-1">
                          {plan.title}
                        </h2>
                        {plan.description && (
                          <p className="text-sm text-ink-muted mt-1 leading-relaxed">
                            {plan.description}
                          </p>
                        )}
                      </div>
                      <span className="font-mono text-lg font-medium text-navy-900 tabular-nums">
                        {pct}%
                      </span>
                    </div>

                    <div className="w-full h-2 bg-canvas overflow-hidden">
                      <div
                        className="h-full bg-navy-900 transition-all duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>

                    <ul className="divide-y divide-line border-t border-line">
                      {plan.entries.map((entry, idx) => {
                        const key = `e-${idx}`;
                        const parsed = parseReadingEntry(entry);
                        const done = doneKeys.includes(key);
                        return (
                          <li key={key} className="py-3 flex items-center justify-between gap-3">
                            <button
                              type="button"
                              onClick={() => handleToggleReading(plan, key, `${parsed.label} — ${parsed.passage}`)}
                              className="flex items-center gap-3 text-left cursor-pointer min-w-0"
                            >
                              {done ? (
                                <CheckSquare className="w-4 h-4 text-gold-700 shrink-0" />
                              ) : (
                                <Square className="w-4 h-4 text-ink-subtle shrink-0" />
                              )}
                              <div className="min-w-0">
                                <p className={`text-sm ${done ? 'line-through text-ink-subtle' : 'text-navy-900 font-medium'}`}>
                                  <span className="font-mono text-xs text-gold-700 mr-2">
                                    {parsed.label}
                                  </span>
                                  {parsed.passage}
                                </p>
                                {parsed.note && (
                                  <p className="text-xs text-ink-muted">{parsed.note}</p>
                                )}
                              </div>
                            </button>
                          </li>
                        );
                      })}
                    </ul>

                    {prog?.history && prog.history.length > 0 && (
                      <div className="bg-canvas/60 border border-line p-4 text-xs text-ink-muted space-y-1">
                        <p className="font-semibold text-navy-900">Histórico recente:</p>
                        {prog.history.slice(-4).reverse().map((line, i) => (
                          <p key={i}>{line}</p>
                        ))}
                      </div>
                    )}
                  </article>
                );
              })
            )}
          </div>
        )}
      </div>

      {/* Modal de visualização de material / PDF */}
      {viewingItem && (
        <div className="fixed inset-0 z-50 bg-navy-950/80 flex items-center justify-center p-4">
          <div className="bg-white border border-line max-w-4xl w-full max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 bg-navy-900 text-white flex items-start justify-between gap-4">
              <div>
                <p className="text-xs text-gold-300">
                  {viewingItem.discipline} · {COPYRIGHT_STATUS_LABELS[viewingItem.copyrightStatus]}
                </p>
                <h2 className="font-display text-lg font-semibold leading-tight mt-0.5">
                  {viewingItem.title}
                </h2>
                <p className="text-xs text-white/75 mt-0.5">{viewingItem.author}</p>
              </div>
              <button
                type="button"
                onClick={() => setViewingItem(null)}
                className="text-white/80 hover:text-white cursor-pointer"
                aria-label="Fechar visualizador"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto flex-1 space-y-4">
              <p className="text-sm text-ink-muted leading-relaxed">{viewingItem.description}</p>
              {viewingItem.bibliographicReference && (
                <p className="text-xs text-ink-subtle bg-canvas p-3 border border-line">
                  <span className="font-semibold text-navy-900">Referência bibliográfica:</span>{' '}
                  {viewingItem.bibliographicReference}
                </p>
              )}
              {viewingItem.licenseNote && (
                <p className="text-xs text-ink-subtle">Licença / origem: {viewingItem.licenseNote}</p>
              )}

              {viewingItem.fileUrl && canEmbedPdfUrl(viewingItem.fileUrl) ? (
                <div className="border border-line bg-canvas h-[55vh]">
                  <iframe
                    src={viewingItem.fileUrl}
                    title={viewingItem.title}
                    className="w-full h-full"
                  />
                </div>
              ) : null}

              <div className="flex flex-wrap gap-3 pt-2">
                {viewingItem.fileUrl && isSafeExternalUrl(viewingItem.fileUrl) && (
                  <a
                    href={viewingItem.fileUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-navy-900 text-white text-xs font-semibold hover:bg-navy-800"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Abrir arquivo PDF em nova aba
                  </a>
                )}
                {viewingItem.externalUrl && isSafeExternalUrl(viewingItem.externalUrl) && (
                  <a
                    href={viewingItem.externalUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2 border border-navy-900 text-navy-900 text-xs font-semibold hover:bg-navy-900 hover:text-white"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Acessar fonte externa
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
