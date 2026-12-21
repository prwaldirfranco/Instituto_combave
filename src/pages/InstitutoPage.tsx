import { GENERATED_IMAGES, INSTITUTIONAL_INFO } from '../data/officialCurriculum';
import { AppRoute } from '../components/Navbar';
import { SafeImage } from '../components/SafeImage';

export function InstitutoPage({ onNavigate }: { onNavigate: (route: AppRoute) => void }) {
  return (
    <div className="bg-canvas">
      <section className="bg-navy-900 text-white">
        <div className="max-w-7xl mx-auto px-6 py-16 lg:py-20">
          <p className="text-sm font-medium text-gold-300 mb-3">Apresentação Institucional</p>
          <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-semibold text-white max-w-3xl leading-tight mb-4">
            {INSTITUTIONAL_INFO.name}
          </h1>
          <p className="text-base text-white/80 max-w-2xl leading-relaxed">
            {INSTITUTIONAL_INFO.slogan} Uma iniciativa educacional gratuita da{' '}
            {INSTITUTIONAL_INFO.organization}.
          </p>
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-6 py-16 space-y-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-6 space-y-6">
            <div>
              <h2 className="font-display text-2xl font-semibold text-navy-900 mb-3">
                Quem somos
              </h2>
              <p className="text-base text-ink-muted leading-relaxed">
                O Instituto Teológico COMBAVE nasceu do compromisso da Comunidade Batista Vida Efatá
                com o ensino fiel das Escrituras Sagradas. Nossa plataforma foi concebida para
                atender membros, líderes, diáconos, pregadores e todos os interessados em aprofundar
                o conhecimento bíblico sem barreiras financeiras.
              </p>
            </div>
            <div className="pt-6 border-t border-line">
              <h2 className="font-display text-2xl font-semibold text-navy-900 mb-3">
                Nossa missão
              </h2>
              <p className="text-base text-ink-muted leading-relaxed">{INSTITUTIONAL_INFO.mission}</p>
            </div>
            <div className="pt-6 border-t border-line">
              <h2 className="font-display text-2xl font-semibold text-navy-900 mb-3">
                Nossa visão
              </h2>
              <p className="text-base text-ink-muted leading-relaxed">{INSTITUTIONAL_INFO.vision}</p>
            </div>
          </div>
          <div className="lg:col-span-6">
            <div className="h-80 lg:h-full bg-navy-900 border border-line overflow-hidden">
              <SafeImage
                src={GENERATED_IMAGES.campusMission}
                alt="Pavilhão de estudos do Instituto Teológico COMBAVE"
                className="w-full h-full object-cover"
                fallbackTitle={INSTITUTIONAL_INFO.name}
              />
            </div>
          </div>
        </div>

        {/* Modelo Acadêmico */}
        <div className="bg-white border border-line p-8 lg:p-10">
          <h2 className="font-display text-2xl lg:text-3xl font-semibold text-navy-900 mb-6">
            Diretrizes acadêmicas e avaliação
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="border-t border-line pt-4">
              <p className="font-mono text-2xl font-medium text-navy-900 tabular-nums mb-1">60%</p>
              <h3 className="text-sm font-semibold text-navy-900 mb-2">Prova do módulo</h3>
              <p className="text-sm text-ink-muted leading-relaxed">
                Avaliações com questões de múltipla escolha e verdadeiro ou falso, com correção
                automática e controle de tentativas.
              </p>
            </div>
            <div className="border-t border-line pt-4">
              <p className="font-mono text-2xl font-medium text-navy-900 tabular-nums mb-1">40%</p>
              <h3 className="text-sm font-semibold text-navy-900 mb-2">Trabalho acadêmico</h3>
              <p className="text-sm text-ink-muted leading-relaxed">
                Envio de produção escrita em PDF ou DOCX com avaliação docente, comentários e
                registro oficial da nota.
              </p>
            </div>
            <div className="border-t border-line pt-4">
              <p className="font-mono text-2xl font-medium text-gold-700 tabular-nums mb-1">7,0</p>
              <h3 className="text-sm font-semibold text-navy-900 mb-2">Média mínima</h3>
              <p className="text-sm text-ink-muted leading-relaxed">
                A aprovação exige realização obrigatória das duas atividades e média ponderada igual
                ou superior a 7,0.
              </p>
            </div>
          </div>

          <div className="mt-8 pt-6 border-t border-line flex flex-wrap items-center justify-between gap-4">
            <p className="text-sm text-ink-muted">
              Os certificados digitais distinguem cursos próprios do COMBAVE e eventuais cursos de
              instituições parceiras.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('cursos')}
              className="px-5 py-2.5 bg-navy-900 text-white text-sm font-medium hover:bg-navy-800 transition-colors cursor-pointer"
            >
              Ver cursos disponíveis
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
