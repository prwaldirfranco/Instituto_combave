import { useEffect, useState } from 'react';
import { ArrowRight, BookOpen, CheckCircle2, ShieldCheck } from 'lucide-react';
import {
  GENERATED_IMAGES,
  INSTITUTIONAL_INFO,
  OFFICIAL_CURRICULUM,
} from '../data/officialCurriculum';
import { fetchPublicAnnouncements } from '../lib/firestoreService';
import { Announcement } from '../types/academic';
import { AppRoute } from '../components/Navbar';
import { SafeImage } from '../components/SafeImage';

interface HomePageProps {
  onNavigate: (route: AppRoute) => void;
}

export function HomePage({ onNavigate }: HomePageProps) {
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);

  useEffect(() => {
    let active = true;
    fetchPublicAnnouncements()
      .then((list) => {
        if (active) setAnnouncements(list.slice(0, 3));
      })
      .catch(() => {
        // Silent fail on empty/unseeded announcements for public home
      });
    return () => {
      active = false;
    };
  }, []);

  const mainCourse = OFFICIAL_CURRICULUM[0];
  const freeCourses = OFFICIAL_CURRICULUM.slice(1);

  return (
    <div className="bg-canvas">
      {/* Hero Institucional */}
      <section className="relative bg-navy-950 text-white overflow-hidden">
        <div className="absolute inset-0">
          <SafeImage
            src={GENERATED_IMAGES.heroLibrary}
            alt="Biblioteca acadêmica do Instituto Teológico COMBAVE"
            className="w-full h-full object-cover object-center opacity-50"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-navy-950/95 via-navy-950/80 to-navy-900/45" />
        </div>

        <div className="relative max-w-7xl mx-auto px-6 py-24 lg:py-32">
          <div className="max-w-2xl">
            <p className="text-sm font-medium text-gold-300 tracking-wide mb-4">
              {INSTITUTIONAL_INFO.organization}
            </p>
            <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-semibold leading-[1.1] tracking-tight text-white mb-6">
              {INSTITUTIONAL_INFO.name}
            </h1>
            <p className="text-lg sm:text-xl text-white/90 leading-relaxed mb-8 font-normal">
              {INSTITUTIONAL_INFO.slogan}
            </p>
            <p className="text-sm sm:text-base text-white/75 leading-relaxed max-w-xl mb-10">
              Escola teológica digital, gratuita e aberta ao público. Estudo sério das Escrituras,
              estrutura modular e certificação com verificação pública de autenticidade.
            </p>

            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => onNavigate('inscricao')}
                className="inline-flex items-center gap-2 px-6 py-3 bg-gold-500 text-navy-950 font-semibold text-sm hover:bg-gold-400 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Inscrever-se gratuitamente
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('cursos')}
                className="inline-flex items-center gap-2 px-6 py-3 border border-white/35 text-white font-medium text-sm hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Explorar cursos
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Faixa Operacional Institucional */}
      <section className="bg-white border-b border-line">
        <div className="max-w-7xl mx-auto px-6 py-6 grid grid-cols-2 lg:grid-cols-4 gap-6 lg:gap-8">
          <div>
            <p className="text-xs text-ink-subtle mb-1">Acesso</p>
            <p className="text-sm font-semibold text-navy-900">Gratuito e aberto ao público</p>
          </div>
          <div>
            <p className="text-xs text-ink-subtle mb-1">Formação Principal</p>
            <p className="text-sm font-semibold text-navy-900 tabular-nums">8 meses · 8 módulos</p>
          </div>
          <div>
            <p className="text-xs text-ink-subtle mb-1">Cursos Livres</p>
            <p className="text-sm font-semibold text-navy-900 tabular-nums">3 meses cada · 6 trilhas</p>
          </div>
          <div>
            <p className="text-xs text-ink-subtle mb-1">Critério Acadêmico</p>
            <p className="text-sm font-semibold text-navy-900 tabular-nums">Média 7,0 (Prova 60% / Trabalho 40%)</p>
          </div>
        </div>
      </section>

      {/* Apresentação e Missão */}
      <section className="max-w-7xl mx-auto px-6 py-20 lg:py-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-sm font-semibold text-gold-700 mb-3">Nossa Missão</p>
            <h2 className="font-display text-3xl lg:text-4xl font-semibold text-navy-900 leading-tight mb-6">
              Formação sólida para servir com fidelidade à igreja local
            </h2>
            <p className="text-base text-ink-muted leading-relaxed mb-5">
              {INSTITUTIONAL_INFO.mission}
            </p>
            <p className="text-base text-ink-muted leading-relaxed mb-8">
              Administrado pela {INSTITUTIONAL_INFO.organization}, o instituto foi estruturado para
              integrar estudo bíblico aprofundado, acompanhamento docente, avaliações objetivas,
              trabalhos escritos e registro acadêmico transparente.
            </p>

            <div className="pt-6 border-t border-line grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-gold-600 shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-semibold text-navy-900 mb-1">Acesso democrático</h3>
                  <p className="text-sm text-ink-muted leading-relaxed">
                    Sem mensalidades e sem exigência de cartão de crédito para o percurso básico.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-gold-600 shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-semibold text-navy-900 mb-1">Certificação verificável</h3>
                  <p className="text-sm text-ink-muted leading-relaxed">
                    Código único de autenticidade com consulta pública online no próprio portal.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="h-72 sm:h-96 lg:h-full bg-navy-900 overflow-hidden border border-line">
              <SafeImage
                src={GENERATED_IMAGES.campusMission}
                alt="Ambiente institucional de estudo teológico"
                className="w-full h-full object-cover"
                fallbackTitle={INSTITUTIONAL_INFO.name}
              />
            </div>
          </div>
        </div>
      </section>

      {/* Formação Teológica Completa */}
      <section className="bg-white border-y border-line">
        <div className="max-w-7xl mx-auto px-6 py-20 lg:py-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
            <div className="lg:col-span-5">
              <p className="text-sm font-semibold text-gold-700 mb-3">Curso Principal</p>
              <h2 className="font-display text-3xl lg:text-4xl font-semibold text-navy-900 leading-tight mb-4">
                {mainCourse.title}
              </h2>
              <p className="text-xs text-ink-subtle tabular-nums mb-5">
                {mainCourse.durationMonths} meses · {mainCourse.modules.length} módulos · {mainCourse.workloadHours} horas · Certificado próprio
              </p>
              <p className="text-base text-ink-muted leading-relaxed mb-6">
                {mainCourse.summary}
              </p>
              <div className="aspect-[4/3] bg-navy-900 overflow-hidden border border-line mb-6">
                <SafeImage
                  src={mainCourse.image}
                  alt="Livros clássicos de teologia e Bíblia aberta"
                  className="w-full h-full object-cover"
                  fallbackTitle={mainCourse.title}
                />
              </div>
              <button
                type="button"
                onClick={() => onNavigate('inscricao')}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-navy-900 text-white text-sm font-medium hover:bg-navy-800 transition-colors cursor-pointer"
              >
                Solicitar matrícula
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            <div className="lg:col-span-7">
              <div className="border-t border-line">
                {mainCourse.modules.map((mod) => (
                  <div
                    key={mod.id}
                    className="py-5 border-b border-line grid grid-cols-12 gap-4 items-baseline"
                  >
                    <span className="col-span-2 sm:col-span-1 font-mono text-sm font-medium text-gold-700 tabular-nums">
                      {String(mod.order).padStart(2, '0')}
                    </span>
                    <div className="col-span-10 sm:col-span-9">
                      <h3 className="text-base font-semibold text-navy-900 mb-1">
                        {mod.title}
                      </h3>
                      <p className="text-sm text-ink-muted leading-relaxed">{mod.description}</p>
                    </div>
                    <span className="col-span-10 col-start-3 sm:col-span-2 sm:col-start-auto sm:text-right text-xs text-ink-subtle tabular-nums">
                      {mod.workloadHours}h
                    </span>
                  </div>
                ))}
              </div>
              <p className="text-xs text-ink-subtle mt-5 leading-relaxed">
                Cada módulo é estruturado para aulas, videoaulas, apostilas em PDF, leituras
                obrigatórias, uma prova (60%) e um trabalho acadêmico (40%).
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Cursos Livres */}
      <section className="max-w-7xl mx-auto px-6 py-20 lg:py-24">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-12">
          <div>
            <p className="text-sm font-semibold text-gold-700 mb-2">Formação Complementar</p>
            <h2 className="font-display text-3xl lg:text-4xl font-semibold text-navy-900">
              Cursos livres de três meses
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('cursos')}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-navy-900 hover:text-gold-700 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Ver grade completa
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {freeCourses.map((course, idx) => (
            <article
              key={course.id}
              className="bg-white border border-line flex flex-col justify-between transition-colors hover:border-navy-700/40"
            >
              <div>
                {course.image ? (
                  <div className="aspect-[16/10] bg-navy-900 overflow-hidden border-b border-line">
                    <SafeImage
                      src={course.image}
                      alt={course.title}
                      className="w-full h-full object-cover"
                      fallbackTitle={course.title}
                    />
                  </div>
                ) : (
                  <div className="px-6 pt-6 pb-2 flex items-center justify-between border-b border-line/60">
                    <span className="font-mono text-xs text-gold-700 tabular-nums">
                      Curso {String(idx + 1).padStart(2, '0')}
                    </span>
                    <BookOpen className="w-4 h-4 text-navy-700" strokeWidth={1.5} />
                  </div>
                )}

                <div className="p-6">
                  <p className="text-xs text-ink-subtle tabular-nums mb-2">
                    {course.durationMonths} meses · {course.workloadHours}h · {course.modules.length} módulos
                  </p>
                  <h3 className="font-display text-xl font-semibold text-navy-900 mb-3">
                    {course.title}
                  </h3>
                  <p className="text-sm text-ink-muted leading-relaxed">{course.summary}</p>
                </div>
              </div>

              <div className="px-6 pb-6 pt-2">
                <button
                  type="button"
                  onClick={() => onNavigate('cursos')}
                  className="text-sm font-medium text-navy-900 hover:text-gold-700 transition-colors cursor-pointer inline-flex items-center gap-1.5"
                >
                  Ver ementa
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Comunicados Oficiais (apenas dados reais do Firestore) */}
      {announcements.length > 0 && (
        <section className="bg-white border-t border-line">
          <div className="max-w-7xl mx-auto px-6 py-16">
            <p className="text-sm font-semibold text-gold-700 mb-2">Secretaria Acadêmica</p>
            <h2 className="font-display text-2xl lg:text-3xl font-semibold text-navy-900 mb-8">
              Comunicados oficiais
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {announcements.map((item) => (
                <article key={item.id} className="border border-line bg-canvas p-6">
                  <h3 className="text-base font-semibold text-navy-900 mb-2">{item.title}</h3>
                  <p className="text-sm text-ink-muted leading-relaxed mb-3">{item.body}</p>
                  {item.authorName && (
                    <p className="text-xs text-ink-subtle">Publicado por {item.authorName}</p>
                  )}
                </article>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Encerramento / Chamada */}
      <section className="bg-navy-900 text-white">
        <div className="max-w-7xl mx-auto px-6 py-16 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
          <div className="max-w-2xl">
            <h2 className="font-display text-3xl font-semibold text-white mb-3">
              Inicie sua jornada de formação teológica
            </h2>
            <p className="text-sm sm:text-base text-white/80 leading-relaxed">
              Crie sua conta gratuitamente para acessar o painel do aluno, acompanhar suas matrículas
              e consultar seu histórico acadêmico.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('login')}
              className="px-6 py-3 bg-gold-500 text-navy-950 text-sm font-semibold hover:bg-gold-400 transition-colors cursor-pointer whitespace-nowrap"
            >
              Acessar portal
            </button>
            <button
              type="button"
              onClick={() => onNavigate('certificados')}
              className="px-6 py-3 border border-white/30 text-white text-sm font-medium hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
            >
              Validar certificado
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
